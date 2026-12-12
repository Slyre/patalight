/**
 * Les déblocages de la Route (section 4.10) : ils se déduisent des étapes
 * franchies, la sauvegarde n'a donc rien à en garder. Les breloques (2-10), les
 * Phares d'élément et le défi de la semaine (3-10) sont venus à l'étape U.
 */

export interface Deblocage {
  /** Le nombre d'étapes franchies qui l'ouvre : 3 pour l'étape 1-3. */
  apres: number;
  cle: 'vitesse_x2' | 'case_4' | 'case_5' | 'vitesse_x4' | 'phares_et_defi';
  titre: string;
  detail: string;
}

export const DEBLOCAGES: readonly Deblocage[] = [
  { apres: 3, cle: 'vitesse_x2', titre: 'Vitesse ×2', detail: 'Le bouton en bas à droite du combat accélère la partie.' },
  { apres: 5, cle: 'case_4', titre: 'Une quatrième place', detail: 'Ton équipe peut compter quatre créatures.' },
  { apres: 10, cle: 'case_5', titre: 'Une cinquième place', detail: 'Ton équipe est au complet : cinq créatures.' },
  { apres: 20, cle: 'vitesse_x4', titre: 'Breloques, vitesse ×4 et Réserve de 10 h', detail: 'Chaque créature peut porter une breloque (sur sa fiche, au Registre) ; la Réserve se remplit deux heures de plus.' },
  // le plan ouvrait le défi à l'étape 4-10 ; le prototype s'arrête au chapitre 3 (étape U)
  { apres: 30, cle: 'phares_et_defi', titre: 'Phares d’élément et défi de la semaine', detail: 'L’Appel peut viser un élément ; chaque semaine, un défi rapporte 500 Cire et une breloque.' },
];

/** Les breloques se portent après le deuxième Gardien (2-10) ; les Phares et le défi après le troisième (3-10). */
export const breloquesOuvertes = (franchies: number): boolean => franchies >= 20;
export const pharesOuverts = (franchies: number): boolean => franchies >= 30;

/** Trois places au départ, quatre après l'étape 1-5, cinq après le premier Gardien. */
export const placesDEquipe = (franchies: number): number => (franchies >= 10 ? 5 : franchies >= 5 ? 4 : 3);

export const vitessesOuvertes = (franchies: number): number[] => [1, ...(franchies >= 3 ? [2] : []), ...(franchies >= 20 ? [4] : [])];

/** Ce qu'une victoire vient d'ouvrir. */
export const nouveauxDeblocages = (avant: number, apres: number): Deblocage[] => DEBLOCAGES.filter((d) => avant < d.apres && apres >= d.apres);

/** Une équipe plus grande que ses places (vieille sauvegarde, adresse d'essai) garde ses premières créatures. */
export const dansLesPlaces = <T>(equipe: readonly T[], franchies: number): T[] => equipe.slice(0, placesDEquipe(franchies));
