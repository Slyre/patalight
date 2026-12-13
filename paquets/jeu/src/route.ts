import { type EtatDePartie, type Placement } from '@patalight/coeur';
import { chapitres, creatures, equipeDeDepart, type CaseDeFormation, type EtapeDeRoute } from '@patalight/donnees';
import { ficheDeCombat } from './creatures';

/** Une étape de la Route, avec sa place : chapitre (compté de 0), rang dans le chapitre, numéro affiché « 2-7 ». */
export interface EtapeDeLaRoute extends EtapeDeRoute {
  chapitre: number;
  rang: number;
  numero: string;
}

/** Les trente étapes à la suite : l’état de la partie les compte d’un seul tenant. */
export const ROUTE: readonly EtapeDeLaRoute[] = chapitres.flatMap((c, chapitre) =>
  c.etapes.map((e, rang) => ({ ...e, chapitre, rang, numero: `${chapitre + 1}-${rang + 1}` })),
);

export const etapeDeLaRoute = (etape: number): EtapeDeLaRoute => {
  const e = ROUTE[etape];
  if (!e) throw new Error(`Pas d’étape ${etape + 1}`);
  return e;
};

/** Les étapes d’un chapitre, avec leur indice dans la Route. */
export const etapesDuChapitre = (chapitre: number): { e: EtapeDeLaRoute; i: number }[] =>
  ROUTE.map((e, i) => ({ e, i })).filter(({ e }) => e.chapitre === chapitre);

/** Les deux formations d’un combat de la Route. */
export function formations(etat: EtatDePartie, etape: number, equipe: readonly CaseDeFormation[] = equipeDeDepart): { joueur: Placement[]; adversaire: Placement[] } {
  const e = etapeDeLaRoute(etape);
  const poser = (cases: readonly CaseDeFormation[], flamme: number, gardien?: EtapeDeRoute['gardien'], eveils?: EtatDePartie['collection']): Placement[] =>
    cases.map(([id, colonne, rangee], n) => {
      const d = creatures.find((c) => c.id === id);
      if (!d) throw new Error(`Créature inconnue : ${id}`);
      const b = eveils?.[id]?.breloque;
      return { fiche: { ...ficheDeCombat(d, flamme, eveils?.[id]?.eveil ?? 0, eveils?.[id]?.stade ?? 1), ...(b ? { breloque: b } : {}) }, colonne, rangee, ...(gardien && gardien.case === n ? { gardien: gardien.mecanique } : {}) };
    });
  return { joueur: poser(equipe, etat.flamme, undefined, etat.collection), adversaire: poser(e.adversaires, e.flamme, e.gardien) };
}

/**
 * Le choix de l’enchaînement automatique : la première étape pas encore
 * franchie. Chaque défaite d’affilée fait reculer d’une étape, le temps de
 * gagner de la Lueur là où l’on gagne ; une victoire remet le compteur à zéro.
 */
export function etapeAutomatique(etat: EtatDePartie, reculs = 0): number {
  const nouvelle = Math.min(etat.franchies, ROUTE.length - 1);
  return Math.max(0, nouvelle - reculs);
}

/** Les Gardiens attendent le joueur (section 3) : l’enchaînement ne lance pas tout seul un Gardien jamais vaincu. */
export const attendLeJoueur = (etat: EtatDePartie, etape: number): boolean => Boolean(etapeDeLaRoute(etape).gardien) && etape >= etat.franchies;

/** La graine d’un combat : la même partie rejoue les mêmes combats. */
export function graineDuCombat(etat: EtatDePartie, etape: number): number {
  return 1000 * (etape + 1) + etat.combats + 1;
}
