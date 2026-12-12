import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { veille48 } from '@patalight/donnees';
import { indexerPalette } from './couleur';
import { agrandir, ecrirePng, lirePng, type Image } from './image';
import { pixeliser } from './pixeliser';

/**
 * Étape 2 sur 2 des 48 stades (jalon 6, étapes 33 et 35) : pixelise les trois
 * stades de chaque lignée à la même échelle, pour garder les écarts de taille
 * que Gemini a dessinés (section 6.2).
 *
 * L'échelle d'une lignée est celle de son stade 1 en jeu : son plus grand côté,
 * contour non compris, rapporté à celui de son illustration. Le stade 1 d'une
 * lignée qui n'est pas encore en jeu (lot 4) vise 52 pixels. Un stade 3 qui
 * dépasserait 94 pixels (le carré de 96, contour compris) est ramené à 94 et
 * le stade 2 suit à proportion, entre le stade 1 et le stade 3.
 */

export const COTE_MAX = 94;
export const COTE_DU_LOT_4 = 52;

/** Le plus grand côté de ce qui est opaque. */
export function coteOpaque(image: Image, seuil = 128): number {
  let x0 = image.largeur, y0 = image.hauteur, x1 = -1, y1 = -1;
  for (let y = 0; y < image.hauteur; y++)
    for (let x = 0; x < image.largeur; x++)
      if (image.rgba[(y * image.largeur + x) * 4 + 3]! >= seuil) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
  return x1 < 0 ? 0 : Math.max(x1 - x0 + 1, y1 - y0 + 1);
}

/**
 * Les trois côtés visés d'une lignée, à partir des côtés des illustrations et
 * du côté visé pour le stade 1.
 */
export function cotesDeLaLignee(illustrations: readonly [number, number, number], cote1: number, max = COTE_MAX): [number, number, number] {
  const f = cote1 / illustrations[0];
  let c2 = illustrations[1] * f;
  let c3 = illustrations[2] * f;
  if (c3 > max) {
    // le stade 3 plafonne ; le stade 2 garde sa place relative entre les deux autres
    const t = (c2 - cote1) / Math.max(1e-9, c3 - cote1);
    c3 = max;
    c2 = cote1 + t * (max - cote1);
  }
  return [cote1, Math.min(max, Math.round(c2)), Math.round(c3)];
}

export interface StadePixelise {
  id: string;
  stade: number;
  cote: number;
  taille: [number, number];
  couleurs: number;
}

/**
 * Pixelise toutes les lignées de `brut` (fichiers <id>-<1|2|3>.png) vers
 * `sortie`. `enJeu` donne, pour une lignée déjà jouée, le sprite du stade 1
 * en jeu (sa taille fixe l'échelle). Le stade 1 d'une lignée en jeu n'est pas
 * réécrit : le jeu garde le sien.
 */
export function pixeliserLesStades(brut: string, sortie: string, lignees: readonly string[], enJeu: (id: string) => string | undefined): StadePixelise[] {
  const palette = indexerPalette(veille48);
  mkdirSync(sortie, { recursive: true });
  const bilan: StadePixelise[] = [];
  for (const id of lignees) {
    const ill = [1, 2, 3].map((k) => lirePng(join(brut, `${id}-${k}.png`)));
    const cotes = ill.map((i) => coteOpaque(i)) as [number, number, number];
    const sprite = enJeu(id);
    // contour d'un pixel de chaque côté : le côté en jeu moins 2
    const cote1 = sprite && existsSync(sprite) ? coteOpaque(lirePng(sprite), 1) - 2 : COTE_DU_LOT_4;
    const vises = cotesDeLaLignee(cotes, cote1);
    for (let k = 1; k <= 3; k++) {
      if (k === 1 && sprite) continue;
      const { image, mesures } = pixeliser(ill[k - 1]!, { palette, cote: vises[k - 1]!, couleursMax: 16 });
      ecrirePng(join(sortie, `${id}-${k}.png`), image);
      ecrirePng(join(sortie, `${id}-${k}.x4.png`), agrandir(image, 4));
      bilan.push({ id, stade: k, cote: vises[k - 1]!, taille: mesures.taille as [number, number], couleurs: mesures.couleurs });
    }
  }
  writeFileSync(join(sortie, 'rapport.json'), JSON.stringify(bilan, null, 1) + '\n');
  return bilan;
}
