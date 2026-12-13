import { creerAleatoire, REGLES_DE_COMBAT, simulerCombat } from '@patalight/coeur';
import { creatures, formes, type CreatureDeDonnees } from '@patalight/donnees';
import { former } from './simuler';

/**
 * Le tournoi (critère de sortie W, « aucune équipe ne domine toutes les autres ») : des équipes tirées au hasard,
 * plus les équipes qu’un joueur bâtit pour ses synergies (un élément, une famille), s’affrontent toutes, deux fois
 * par paire en changeant de côté, à Flamme et stade égaux. Puis l’élite (les 16 premières) rejoue entre elle,
 * cinquante fois par paire et par côté, les nuls écartés : c’est là qu’une équipe dominerait vraiment, un joueur ne
 * gardant que les meilleures. Le critère du plan tient si, dans l’élite, la meilleure équipe a au moins un contre
 * significatif : une équipe qui la bat avec une borne basse de Wilson (95 %) au-dessus de la moitié. Le verdict se
 * prend sur plusieurs graines (trois par défaut) : il tombe si l’une d’elles le fait tomber.
 * Limites assumées : chaque équipe a un seul placement (celui de `former`, sans hasard) et aucun Éveil ; c’est une
 * pré-alerte pour l’étape W, pas l’avis d’un joueur qui essaierait d’autres placements.
 */

export interface EquipeDuTournoi {
  ids: string[];
  origine: 'hasard' | 'element' | 'famille';
  victoires: number;
  combats: number;
  /** Les équipes qui l’ont battue au moins une fois. */
  battuePar: Set<number>;
}

export interface ResultatDuTournoi {
  equipes: EquipeDuTournoi[];
  combats: number;
  nuls: number;
  /** La part des combats gagnés par la tête du classement général (le verdict, lui, porte sur l’élite). */
  meilleure: number;
  /** L’élite rejouée : ses équipes, de la meilleure à la moins bonne, avec leur part de victoires et leurs contres. */
  elite: { equipe: EquipeDuTournoi; taux: number; contres: { equipe: EquipeDuTournoi; taux: number; borne: number }[] }[];
  /** Les combats nuls de l’élite (écartés). */
  nulsElite: number;
  /** Les créatures, par présence dans le dixième de tête rapportée à leur présence moyenne. */
  surrepresentees: { id: string; rapport: number }[];
  tient: boolean;
}

/** Les rencontres de l’élite, par paire et par côté. */
export const PAR_COTE = 50;

/** La borne basse de Wilson à 95 % d’une proportion de k succès sur n. */
export function borneBasse(k: number, n: number): number {
  if (n === 0) return 0;
  const z = 1.96;
  const p = k / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
}

const nomDe = (id: string, stade: number) => (stade > 1 ? formes.find((f) => f.lignee === id && f.stade === stade)?.nom : undefined) ?? creatures.find((c) => c.id === id)!.nom;

export function tournoiDeSortie(nombre = 120, flamme = 30, stade = 1, graine = 7): ResultatDuTournoi {
  const alea = creerAleatoire(graine);
  const tirer = (n: number) => Math.floor(alea.suivant() * n);
  const equipes: EquipeDuTournoi[] = [];
  const vues = new Set<string>();
  const ajouter = (ids: string[], origine: EquipeDuTournoi['origine']) => {
    const cle = [...ids].sort().join(',');
    if (vues.has(cle) || ids.length === 0) return;
    vues.add(cle);
    equipes.push({ ids, origine, victoires: 0, combats: 0, battuePar: new Set() });
  };
  const completer = (base: CreatureDeDonnees[]) => {
    const pool = creatures.filter((c) => !base.includes(c));
    const out = [...base];
    while (out.length < 5) out.push(pool.splice(tirer(pool.length), 1)[0]!);
    return out.slice(0, 5).map((c) => c.id);
  };
  // les équipes de synergie : chaque élément (ses créatures, complétées), chaque famille (cinq de ses créatures)
  for (const el of ['braise', 'onde', 'seve', 'foudre'] as const) {
    const membres = creatures.filter((c) => c.element === el);
    for (let k = 0; k < 3; k++) {
      // jusqu’à cinq créatures de l’élément, tirées au hasard, puis complétées
      const pool = [...membres];
      const base: CreatureDeDonnees[] = [];
      while (base.length < Math.min(5, membres.length)) base.push(pool.splice(tirer(pool.length), 1)[0]!);
      ajouter(completer(base), 'element');
    }
  }
  for (const fa of ['follets', 'mechas', 'ombres'] as const) {
    const membres = creatures.filter((c) => c.famille === fa);
    for (let k = 0; k < 3; k++) {
      const pool = [...membres];
      const ids: string[] = [];
      while (ids.length < Math.min(5, membres.length)) ids.push(pool.splice(tirer(pool.length), 1)[0]!.id);
      ajouter(ids, 'famille');
    }
  }
  while (equipes.length < nombre) ajouter(completer([]), 'hasard');

  const fixe = () => 1;
  const placements = equipes.map((e) => former(e.ids.map((id) => creatures.find((c) => c.id === id)!), flamme, fixe, stade));
  let combats = 0;
  let nuls = 0;
  for (let a = 0; a < equipes.length; a++)
    for (let b = a + 1; b < equipes.length; b++)
      for (const [j, adv] of [
        [a, b],
        [b, a],
      ] as const) {
        const r = simulerCombat(placements[j]!, placements[adv]!, 1 + a * 7919 + b * 104_729 + (j === a ? 0 : 1));
        combats++;
        equipes[a]!.combats++;
        equipes[b]!.combats++;
        if (r.actions >= REGLES_DE_COMBAT.actionsMax) {
          nuls++;
          continue;
        }
        const gagnant = r.vainqueur === 'joueur' ? j : adv;
        const perdant = gagnant === a ? b : a;
        equipes[gagnant]!.victoires++;
        equipes[perdant]!.battuePar.add(gagnant);
      }
  equipes.sort((x, y) => y.victoires / y.combats - x.victoires / x.combats);
  // les indices de battuePar visent l’ordre d’avant le tri : on ne s’en sert que pour compter
  const meilleure = equipes[0]!.victoires / equipes[0]!.combats;
  const tete = equipes.slice(0, Math.max(1, Math.round(equipes.length / 10)));
  const part = (liste: EquipeDuTournoi[], id: string) => liste.filter((e) => e.ids.includes(id)).length / liste.length;
  const surrepresentees = creatures
    .map((c) => ({ id: nomDe(c.id, stade), rapport: part(equipes, c.id) > 0 ? part(tete, c.id) / part(equipes, c.id) : 0 }))
    .sort((x, y) => y.rapport - x.rapport);
  // l’élite : les 16 premières, cinquante rencontres par paire et par côté, les nuls écartés
  const E = equipes.slice(0, Math.min(16, equipes.length));
  const pE = E.map((e) => former(e.ids.map((id) => creatures.find((c) => c.id === id)!), flamme, fixe, stade));
  const v = E.map(() => 0);
  const m = E.map(() => 0);
  // contre[i] : le nombre d’équipes de l’élite qui battent i plus d’une fois sur deux
  const duel = E.map(() => E.map(() => 0));
  let nulsElite = 0;
  for (let a = 0; a < E.length; a++)
    for (let b = a + 1; b < E.length; b++)
      for (let n = 0; n < PAR_COTE; n++)
        for (const [j, adv] of [
          [a, b],
          [b, a],
        ] as const) {
          const r = simulerCombat(pE[j]!, pE[adv]!, graine * 1_000_003 + 500_000 + a * 7919 + b * 104_729 + n * 13 + (j === a ? 0 : 1));
          if (r.actions >= REGLES_DE_COMBAT.actionsMax) {
            nulsElite++;
            continue;
          }
          m[a]!++;
          m[b]!++;
          const g = r.vainqueur === 'joueur' ? j : adv;
          v[g]!++;
          duel[g]![g === a ? b : a]!++;
        }
  // un contre significatif : k bat i avec une borne basse de Wilson au-dessus de la moitié
  const contresDe = (i: number) =>
    E.map((_, k) => k)
      .filter((k) => k !== i && duel[k]![i]! + duel[i]![k]! > 0 && borneBasse(duel[k]![i]!, duel[k]![i]! + duel[i]![k]!) > 0.5)
      .map((k) => ({ equipe: E[k]!, taux: duel[k]![i]! / (duel[k]![i]! + duel[i]![k]!), borne: borneBasse(duel[k]![i]!, duel[k]![i]! + duel[i]![k]!) }));
  const elite = E.map((equipe, i) => ({ equipe, taux: v[i]! / m[i]!, contres: contresDe(i) })).sort((x, y) => y.taux - x.taux);
  const tete2 = elite[0]!;
  return { equipes, combats, nuls, nulsElite, meilleure, elite, surrepresentees, tient: tete2.contres.length > 0 };
}

export function rapportDeSortie(r: ResultatDuTournoi, flamme: number, stade: number): string {
  const pc = (v: number) => `${(v * 100).toFixed(1)} %`;
  const nom = (e: EquipeDuTournoi) => e.ids.map((id) => nomDe(id, stade)).join(', ');
  const lignes = [
    `${r.equipes.length} équipes, ${r.combats} combats à la Flamme ${flamme}, stade ${stade} ; ${r.nuls} nuls`,
    '',
    'Classement général (deux combats par paire) :',
    ...r.equipes.slice(0, 8).map((e, i) => `  ${String(i + 1).padStart(2)}. ${pc(e.victoires / e.combats).padStart(7)}  ${nom(e)}  (${e.origine}, battue par ${e.battuePar.size} équipe${e.battuePar.size > 1 ? 's' : ''})`),
    '',
    `En queue : ${pc(r.equipes.at(-1)!.victoires / r.equipes.at(-1)!.combats)}  ${nom(r.equipes.at(-1)!)}`,
    `Créatures les plus présentes en tête (présence dans le dixième de tête / présence moyenne) : ${r.surrepresentees.slice(0, 5).map((s) => `${s.id} ×${s.rapport.toFixed(1)}`).join(', ')}`,
    `Les moins présentes : ${r.surrepresentees.slice(-3).map((s) => `${s.id} ×${s.rapport.toFixed(1)}`).join(', ')}`,
    '',
    `L’élite (les 16 premières, ${PAR_COTE} rencontres par paire et par côté, ${r.nulsElite} nuls écartés) :`,
    ...r.elite.slice(0, 5).map((e, i) => `  ${String(i + 1).padStart(2)}. ${pc(e.taux).padStart(7)}  ${nom(e.equipe)}  (${e.contres.length} contre${e.contres.length > 1 ? 's' : ''} significatif${e.contres.length > 1 ? 's' : ''})`),
    ...r.elite[0]!.contres.map((c) => `      contre : ${pc(c.taux)} (borne basse ${pc(c.borne)})  ${nom(c.equipe)}  (${c.equipe.ids.filter((id) => r.elite[0]!.equipe.ids.includes(id)).length} créatures en commun)`),
    // un contre « d’un autre style » ne partage pas plus de deux créatures avec la meilleure équipe
    r.elite[0]!.contres.length ? `      contre d’un autre style (2 créatures communes au plus) : ${r.elite[0]!.contres.some((c) => c.equipe.ids.filter((id) => r.elite[0]!.equipe.ids.includes(id)).length <= 2) ? 'oui' : 'non, à surveiller'}` : '',
    '',
    r.tient
      ? `Tenu : la meilleure équipe de l’élite (${pc(r.elite[0]!.taux)}) a ${r.elite[0]!.contres.length} contre${r.elite[0]!.contres.length > 1 ? 's' : ''} significatif${r.elite[0]!.contres.length > 1 ? 's' : ''}${r.elite[0]!.taux > 0.85 ? ' ; écart à surveiller' : ''}.`
      : `NON tenu : la meilleure équipe de l’élite (${pc(r.elite[0]!.taux)}) n’a aucun contre significatif.`,
  ];
  return lignes.join('\n');
}
