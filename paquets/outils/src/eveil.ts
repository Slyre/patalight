import { creerAleatoire, REGLES_DE_COMBAT, simulerCombat, type Placement } from '@patalight/coeur';
import { creatures, type CreatureDeDonnees } from '@patalight/donnees';
import { renforcerLaSpeciale, renforcerLePassif } from '../../jeu/src/creatures';
import { former } from './simuler';

/**
 * Ce que vaut un renfort d’Éveil (section 4.10), créature par créature : les
 * mêmes combats tirés au hasard sont joués deux fois, la créature avec et sans
 * son renfort (passif à ★1, ou spéciale à ★3), stats inchangées. L’écart de
 * taux de victoire mesure le renfort seul.
 */
export interface LigneDEveil {
  id: string;
  nom: string;
  sans: number;
  avec: number;
  ecart: number;
  /** Combats dont l’issue change (gagnés seulement avec, perdus seulement avec). */
  gagnes: number;
  perdus: number;
  /** Demi-largeur de l’intervalle à 95 % sur l’écart (combats appariés, à la McNemar). */
  marge: number;
}

/**
 * Pose la créature à sa place naturelle : devant au milieu pour un Rempart ou
 * une créature de contact, derrière un allié sinon (Épines, Four vivant, Vent
 * arrière et Veille bleue ne jouent qu’à leur place). On échange avec qui y était.
 */
function aSaPlace(equipe: Placement[], id: string): Placement[] {
  const moi = equipe.find((p) => p.fiche.id === id)!;
  const devant = moi.fiche.role === 'rempart' || moi.fiche.portee === 'contact';
  const rangeesDevant = equipe.filter((p) => p.colonne === 'avant' && p.fiche.id !== id).map((p) => p.rangee);
  const cible = devant ? { colonne: 'avant' as const, rangee: 1 as const } : { colonne: 'arriere' as const, rangee: (rangeesDevant[0] ?? 1) as 0 | 1 | 2 };
  const occupant = equipe.find((p) => p.colonne === cible.colonne && p.rangee === cible.rangee);
  return equipe.map((p) => (p === moi ? { ...p, ...cible } : p === occupant ? { ...p, colonne: moi.colonne, rangee: moi.rangee } : p));
}

export function mesurerLesRenforts(quoi: 'passif' | 'speciale', combats: number, flamme: number, liste: readonly CreatureDeDonnees[] = creatures, placer = false): LigneDEveil[] {
  return liste.map((cible) => {
    const alea = creerAleatoire(4242);
    const tirer = (n: number) => Math.floor(alea.suivant() * n);
    let sans = 0;
    let avec = 0;
    let gagnes = 0;
    let perdus = 0;
    for (let n = 0; n < combats; n++) {
      const autres = liste.filter((c) => c.id !== cible.id);
      const pool = [...autres];
      const equipe: CreatureDeDonnees[] = [cible];
      while (equipe.length < 5) equipe.push(pool.splice(tirer(pool.length), 1)[0]!);
      const pool2 = [...liste];
      const adverse: CreatureDeDonnees[] = [];
      while (adverse.length < 5) adverse.push(pool2.splice(tirer(pool2.length), 1)[0]!);
      const graineFormation = tirer(1000);
      const forme = former(equipe, flamme, () => graineFormation % 3);
      const a = placer ? aSaPlace(forme, cible.id) : forme;
      const b = former(adverse, flamme, () => graineFormation % 3);
      const renforce: Placement[] = a.map((p) =>
        p.fiche.id !== cible.id
          ? p
          : {
              ...p,
              fiche: quoi === 'passif' && p.fiche.passif
                ? { ...p.fiche, passif: renforcerLePassif(p.fiche.passif as unknown as Record<string, unknown>) as unknown as typeof p.fiche.passif }
                : quoi === 'speciale'
                  ? { ...p.fiche, speciale: renforcerLaSpeciale(p.fiche.speciale as unknown as { effets: Record<string, unknown>[] }) as unknown as typeof p.fiche.speciale }
                  : p.fiche,
            },
      );
      const graine = 50_000 + n;
      const r0 = simulerCombat(a, b, graine);
      const r1 = simulerCombat(renforce, b, graine);
      const v0 = r0.vainqueur === 'joueur' && r0.actions < REGLES_DE_COMBAT.actionsMax;
      const v1 = r1.vainqueur === 'joueur' && r1.actions < REGLES_DE_COMBAT.actionsMax;
      if (v0) sans++;
      if (v1) avec++;
      if (v1 && !v0) gagnes++;
      if (v0 && !v1) perdus++;
    }
    const n = combats;
    const marge = (1.96 * Math.sqrt(Math.max(0, gagnes + perdus - (gagnes - perdus) ** 2 / n))) / n;
    return { id: cible.id, nom: cible.nom, sans: sans / n, avec: avec / n, ecart: (avec - sans) / n, gagnes, perdus, marge };
  });
}

export function rapportDesRenforts(lignes: LigneDEveil[], quoi: string): string {
  const pc = (v: number) => `${(v * 100).toFixed(1)} %`;
  return [
    `Renfort ${quoi} : taux de victoire de l’équipe sans et avec, mêmes combats (± : intervalle à 95 %)`,
    ...[...lignes]
      .sort((a, b) => b.ecart - a.ecart)
      .map((l) => `   ${l.nom.padEnd(12)} ${pc(l.sans).padStart(7)} → ${pc(l.avec).padStart(7)}   ${((l.ecart >= 0 ? '+' : '') + (l.ecart * 100).toFixed(2)).padStart(6)} ± ${(l.marge * 100).toFixed(2)} pt   (issues changées : +${l.gagnes} / −${l.perdus})`),
  ].join('\n');
}
