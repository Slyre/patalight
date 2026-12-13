/**
 * Grilles d’alignement à joindre aux prompts de planche : des cases vides
 * délimitées par des traits magenta sur fond transparent. Le magenta n’est pas
 * dans la palette du jeu : un trait oublié par le modèle se repère tout de suite.
 */
import { creerImage, type Image, type Rgba } from './image';

export interface OptionsDAlignement {
  colonnes: number;
  rangees: number;
  /** Côté d’une case, en pixels. */
  cote: number;
  /** Épaisseur des traits, en pixels. */
  trait: number;
  couleur?: Rgba;
}

/** Côté de case par défaut : des images de 1 024 à 1 536 pixels, aux cases entières. */
export function coteParDefaut(colonnes: number, rangees: number): number {
  const plus = Math.max(colonnes, rangees);
  if (plus <= 3) return 512;
  if (plus <= 4) return 256;
  if (plus <= 6) return 192;
  if (plus <= 8) return 128;
  if (plus <= 16) return 64;
  // au-delà, c’est une trame de pixels : 12 pixels par case, soit 1 152 pour 96 cases
  return 12;
}

export function grilleDAlignement(options: OptionsDAlignement): Image {
  const { colonnes, rangees, cote, trait } = options;
  for (const [nom, v] of Object.entries({ colonnes, rangees, cote, trait })) {
    if (!Number.isInteger(v) || v < 1) throw new RangeError(`${nom} doit être un entier positif, reçu ${v}`);
  }
  if (trait * 2 >= cote) throw new RangeError(`Un trait de ${trait} px ne laisse pas de place dans une case de ${cote} px`);
  const couleur = options.couleur ?? [255, 0, 255, 255];
  const image = creerImage(colonnes * cote, rangees * cote);

  // distance d’un pixel à la frontière de case la plus proche, sur un axe
  const surTrait = (p: number, taille: number): boolean => {
    const dansCase = p % cote;
    const avant = Math.floor(trait / 2);
    const apres = trait - avant;
    if (p < trait || p >= taille - trait) return true; // bord extérieur, trait entier vers l’intérieur
    return dansCase < apres || dansCase >= cote - avant;
  };

  for (let y = 0; y < image.hauteur; y++) {
    const ligne = surTrait(y, image.hauteur);
    for (let x = 0; x < image.largeur; x++) {
      if (!ligne && !surTrait(x, image.largeur)) continue;
      const i = (y * image.largeur + x) * 4;
      image.rgba[i] = couleur[0];
      image.rgba[i + 1] = couleur[1];
      image.rgba[i + 2] = couleur[2];
      image.rgba[i + 3] = couleur[3];
    }
  }
  return image;
}

/**
 * Gabarit d’une toile : un cadre magenta d’une case d’épaisseur, posé juste
 * autour de la zone centrale où la créature doit tenir. Pour une toile de 128
 * cases et une zone de 96, l’intérieur du cadre fait exactement 96 × 96 cases.
 */
export function cadreCentral(options: { cases: number; zone: number; cote: number; couleur?: Rgba }): Image {
  const { cases, zone, cote } = options;
  for (const [nom, v] of Object.entries({ cases, zone, cote })) {
    if (!Number.isInteger(v) || v < 1) throw new RangeError(`${nom} doit être un entier positif, reçu ${v}`);
  }
  if ((cases - zone) % 2 !== 0 || zone + 2 > cases) {
    throw new RangeError(`Une zone de ${zone} cases ne se centre pas, cadre compris, dans une toile de ${cases}`);
  }
  const couleur = options.couleur ?? [255, 0, 255, 255];
  const image = creerImage(cases * cote, cases * cote);
  const debut = (cases - zone) / 2 - 1; // la case du cadre, juste avant la zone
  const fin = debut + zone + 1; // la case du cadre, juste après la zone
  for (let y = 0; y < image.hauteur; y++) {
    const cy = Math.floor(y / cote);
    for (let x = 0; x < image.largeur; x++) {
      const cx = Math.floor(x / cote);
      const surLeCadre =
        ((cx === debut || cx === fin) && cy >= debut && cy <= fin) || ((cy === debut || cy === fin) && cx >= debut && cx <= fin);
      if (!surLeCadre) continue;
      const i = (y * image.largeur + x) * 4;
      image.rgba[i] = couleur[0];
      image.rgba[i + 1] = couleur[1];
      image.rgba[i + 2] = couleur[2];
      image.rgba[i + 3] = couleur[3];
    }
  }
  return image;
}
