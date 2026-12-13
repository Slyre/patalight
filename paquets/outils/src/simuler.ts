import { creerAleatoire, REGLES_DE_COMBAT, simulerCombat, type Placement } from '@patalight/coeur';
import { creatures, formes, type CreatureDeDonnees } from '@patalight/donnees';
import { ficheDeCombat } from '../../jeu/src/creatures';

/**
 * La commande simuler (section 9.6) : des milliers de combats entre équipes
 * tirées au hasard, à Flamme égale, et le taux de victoire de chaque créature
 * (la part des combats gagnés par les équipes qui la comptent). Une créature
 * hors de la plage de 42 à 60 % est signalée.
 *
 * Les équipes respectent les règles de formation : cinq créatures différentes,
 * au moins une devant ; les Remparts vont devant de préférence, les soigneurs
 * derrière, comme un joueur les placerait.
 */

export interface LigneDeSimulation {
  id: string;
  nom: string;
  combats: number;
  victoires: number;
  taux: number;
  horsPlage: boolean;
}

export interface ResultatDeSimulation {
  lignes: LigneDeSimulation[];
  combats: number;
  dureeMoyenne: number;
  nuls: number;
  /** Combats gagnés par le camp « joueur » : les équipes sont tirées pareil des deux côtés, l’écart à la moitié vient du départage. */
  victoiresJoueur: number;
}

export const PLAGE: [number, number] = [0.42, 0.6];

/** Une formation plausible pour cinq créatures : le contact et les Remparts devant, le reste derrière. */
export function former(choix: readonly CreatureDeDonnees[], flamme: number, tirer: (n: number) => number, stade = 1): Placement[] {
  const poids = (d: CreatureDeDonnees) => (d.role === 'rempart' ? 0 : d.portee === 'contact' ? 1 : d.role === 'guerisseur' ? 4 : 3);
  const tries = [...choix].sort((a, b) => poids(a) - poids(b) || tirer(3) - 1);
  // une colonne n’a que trois cases : avec cinq créatures, au moins deux vont devant
  const devant = Math.max(1, tries.length - 3, Math.min(3, tries.filter((d) => poids(d) <= 1).length || 2));
  const rangees = (n: number) => (n === 1 ? [1] : n === 2 ? [0, 2] : [0, 1, 2]);
  const avant = rangees(devant);
  const arriere = rangees(tries.length - devant);
  return tries.map((d, i) => ({
    fiche: ficheDeCombat(d, flamme, 0, stade),
    colonne: i < devant ? 'avant' : 'arriere',
    rangee: (i < devant ? avant[i] : arriere[i - devant]) as 0 | 1 | 2,
  }));
}

/** stade : toutes les créatures au même stade (2 ou 3 : leurs formes évoluées, étape T0). */
export function simuler(nombre: number, flamme: number, graine = 1, liste: readonly CreatureDeDonnees[] = creatures, stade = 1): ResultatDeSimulation {
  const alea = creerAleatoire(graine);
  const tirer = (n: number) => Math.floor(alea.suivant() * n);
  const tirage = (): CreatureDeDonnees[] => {
    const pool = [...liste];
    const out: CreatureDeDonnees[] = [];
    while (out.length < Math.min(5, pool.length)) out.push(pool.splice(tirer(pool.length), 1)[0]!);
    return out;
  };
  const stats = new Map(liste.map((d) => [d.id, { combats: 0, victoires: 0 }]));
  let actions = 0;
  let nuls = 0;
  let victoiresJoueur = 0;
  for (let n = 0; n < nombre; n++) {
    const a = tirage();
    const b = tirage();
    const r = simulerCombat(former(a, flamme, tirer, stade), former(b, flamme, tirer, stade), 10_000 + n);
    actions += r.actions;
    // à la limite d’actions, le moteur donne la victoire à l’adversaire : on compte ces combats comme nuls
    const nul = r.actions >= REGLES_DE_COMBAT.actionsMax;
    if (nul) nuls++;
    else if (r.vainqueur === 'joueur') victoiresJoueur++;
    for (const d of a) {
      const s = stats.get(d.id)!;
      s.combats++;
      if (!nul && r.vainqueur === 'joueur') s.victoires++;
    }
    for (const d of b) {
      const s = stats.get(d.id)!;
      s.combats++;
      if (!nul && r.vainqueur === 'adversaire') s.victoires++;
    }
  }
  const lignes = liste
    .map((d) => {
      const s = stats.get(d.id)!;
      const taux = s.combats ? s.victoires / s.combats : 0;
      return { id: d.id, nom: stade > 1 ? (formes.find((f) => f.lignee === d.id && f.stade === stade)?.nom ?? d.nom) : d.nom, combats: s.combats, victoires: s.victoires, taux, horsPlage: taux < PLAGE[0] || taux > PLAGE[1] };
    })
    .sort((x, y) => y.taux - x.taux);
  return { lignes, combats: nombre, dureeMoyenne: actions / nombre, nuls, victoiresJoueur };
}

export function rapportDeSimulation(r: ResultatDeSimulation, flamme: number): string {
  const lignes = [
    `${r.combats} combats à la Flamme ${flamme}, ${Math.round(r.dureeMoyenne)} actions en moyenne, ${r.nuls} nuls`,
    `plage visée : ${PLAGE[0] * 100} à ${PLAGE[1] * 100} % de victoires`,
    '',
    ...r.lignes.map((l) => `${l.horsPlage ? '!!' : '  '} ${l.nom.padEnd(12)} ${(l.taux * 100).toFixed(1).padStart(5)} %   (${l.victoires}/${l.combats})`),
  ];
  const hors = r.lignes.filter((l) => l.horsPlage);
  lignes.push('', hors.length ? `${hors.length} créature(s) hors plage : ${hors.map((l) => l.nom).join(', ')}` : 'Toutes les créatures sont dans la plage.');
  return lignes.join('\n');
}
