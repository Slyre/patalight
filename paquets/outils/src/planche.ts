/**
 * Découpe d'une planche en cases égales, puis nettoyage de chaque case.
 * La planche de casting du bestiaire fait 6 colonnes sur 4 rangées : une rangée par lot.
 */
import { creerImage, type Image } from './image';
import { nettoyer, type Nettoyage, type OptionsDeNettoyage } from './nettoyer';

export function rogner(image: Image, x0: number, y0: number, largeur: number, hauteur: number): Image {
  const sortie = creerImage(largeur, hauteur);
  for (let y = 0; y < hauteur; y++) {
    const debut = ((y + y0) * image.largeur + x0) * 4;
    sortie.rgba.set(image.rgba.subarray(debut, debut + largeur * 4), y * largeur * 4);
  }
  return sortie;
}

/** Les cases d'une planche, dans l'ordre de lecture. */
export function couperPlanche(image: Image, colonnes: number, rangees: number): Image[] {
  const cases: Image[] = [];
  for (let r = 0; r < rangees; r++) {
    const y0 = Math.round((r * image.hauteur) / rangees);
    const y1 = Math.round(((r + 1) * image.hauteur) / rangees);
    for (let c = 0; c < colonnes; c++) {
      const x0 = Math.round((c * image.largeur) / colonnes);
      const x1 = Math.round(((c + 1) * image.largeur) / colonnes);
      cases.push(rogner(image, x0, y0, x1 - x0, y1 - y0));
    }
  }
  return cases;
}

export interface CaseNettoyee {
  numero: number;
  vide: boolean;
  resultat: Nettoyage | null;
  erreur?: string;
}

/** Nettoie chaque case non vide ; une case vide ou illisible est signalée sans arrêter les autres. */
export function nettoyerPlanche(
  image: Image,
  colonnes: number,
  rangees: number,
  options: Omit<OptionsDeNettoyage, 'colonnes' | 'rangees'>,
): CaseNettoyee[] {
  return couperPlanche(image, colonnes, rangees).map((cellule, i) => {
    let opaques = 0;
    const d = cellule.rgba;
    for (let k = 0; k < d.length; k += 4) {
      // les traits magenta d'une grille oubliée ne comptent pas comme un dessin
      const magenta = d[k]! >= 200 && d[k + 2]! >= 200 && d[k + 1]! <= 90;
      if (d[k + 3]! >= 16 && !magenta) opaques += 1;
    }
    if (opaques < 20) return { numero: i + 1, vide: true, resultat: null };
    try {
      return { numero: i + 1, vide: false, resultat: nettoyer(cellule, { ...options, effacerLeGabarit: true }) };
    } catch (e) {
      return { numero: i + 1, vide: false, resultat: null, erreur: e instanceof Error ? e.message : String(e) };
    }
  });
}
