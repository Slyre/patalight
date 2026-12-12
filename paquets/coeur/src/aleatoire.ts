/**
 * Générateur aléatoire à graine.
 *
 * Tout le hasard du jeu passe par ici : à graine égale, un combat se déroule
 * toujours de la même façon, à l'écran comme dans le calcul hors ligne.
 * L'algorithme est mulberry32 : un état de 32 bits, rapide, largement suffisant
 * pour des critiques et des cibles tirées au sort.
 */
export interface Aleatoire {
  /** Un nombre dans [0, 1). */
  suivant(): number;
  /** Un entier dans [0, max). */
  entier(max: number): number;
  /** Vrai avec la probabilité donnée, en pourcentage. */
  chance(pourcent: number): boolean;
  /** L'état courant, pour reprendre la suite plus tard. */
  etat(): number;
}

export function creerAleatoire(graine: number): Aleatoire {
  let etat = graine >>> 0;

  const suivant = (): number => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    suivant,
    entier(max: number): number {
      if (!Number.isInteger(max) || max <= 0) {
        throw new RangeError(`entier(max) attend un entier strictement positif, reçu ${max}`);
      }
      return Math.floor(suivant() * max);
    },
    chance(pourcent: number): boolean {
      return suivant() * 100 < pourcent;
    },
    etat: () => etat,
  };
}

/**
 * Fabrique une graine à partir de plusieurs entiers, par exemple la graine de
 * la sauvegarde, le numéro de l'étape et le numéro de la tentative.
 * Deux listes différentes donnent, sauf malchance, deux graines différentes.
 */
export function graineDe(...parties: number[]): number {
  let h = 0x811c9dc5;
  for (const partie of parties) {
    let v = partie >>> 0;
    for (let i = 0; i < 4; i++) {
      h ^= v & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      v >>>= 8;
    }
  }
  return h >>> 0;
}
