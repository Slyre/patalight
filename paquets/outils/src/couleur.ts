/**
 * Couleurs : conversion vers OKLab pour mesurer des écarts perceptifs,
 * et recherche de la couleur la plus proche dans une palette.
 */
import { couleursDe, type Palette } from '@patalight/donnees';

export type Rgb = readonly [number, number, number];
export type Lab = readonly [number, number, number];

export interface CouleurDePalette {
  hex: string;
  rgb: Rgb;
  lab: Lab;
  /** Identifiant de la rampe d'origine, par exemple « braise ». */
  rampe: string;
}

export interface PaletteIndexee {
  nom: string;
  couleurs: CouleurDePalette[];
  contour: CouleurDePalette;
  /** Mémoire des recherches déjà faites, par couleur source. */
  memoire: Map<number, { couleur: CouleurDePalette; distance: number }>;
}

export function depuisHex(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Code de couleur invalide : ${hex}`);
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

export function versHex(rgb: Rgb): string {
  return '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
}

function lineaire(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** sRGB sur 8 bits vers OKLab (Björn Ottosson, 2020). */
export function versOklab(rgb: Rgb): Lab {
  const r = lineaire(rgb[0]);
  const g = lineaire(rgb[1]);
  const b = lineaire(rgb[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Écart perceptif entre deux couleurs OKLab, multiplié par 100 : 2 se voit à peine. */
export function ecartLab(a: Lab, b: Lab): number {
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Plus grand écart sur un canal, en niveaux de 0 à 255. */
export function ecartCanal(a: Rgb, b: Rgb): number {
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

export function indexerPalette(palette: Palette): PaletteIndexee {
  const couleurs: CouleurDePalette[] = [];
  for (const rampe of palette.rampes) {
    for (const hex of rampe.couleurs) {
      const rgb = depuisHex(hex);
      couleurs.push({ hex: hex.toLowerCase(), rgb, lab: versOklab(rgb), rampe: rampe.id });
    }
  }
  if (couleurs.length !== couleursDe(palette).length || couleurs.length === 0) {
    throw new Error(`Palette vide ou incohérente : ${palette.nom}`);
  }
  const contour = couleurs.find((c) => c.hex === palette.contour.toLowerCase());
  if (!contour) throw new Error(`Le contour ${palette.contour} n'est pas dans la palette ${palette.nom}`);
  return { nom: palette.nom, couleurs, contour, memoire: new Map() };
}

/** La couleur de la palette la plus proche d'une couleur donnée, au sens d'OKLab. */
export function plusProche(
  palette: PaletteIndexee,
  rgb: Rgb,
  parmi: readonly CouleurDePalette[] = palette.couleurs,
): { couleur: CouleurDePalette; distance: number } {
  const complet = parmi === palette.couleurs;
  const cle = (Math.round(rgb[0]) << 16) | (Math.round(rgb[1]) << 8) | Math.round(rgb[2]);
  if (complet) {
    const connu = palette.memoire.get(cle);
    if (connu) return connu;
  }
  const lab = versOklab(rgb);
  let meilleure = parmi[0]!;
  let distance = Infinity;
  for (const candidate of parmi) {
    const d = ecartLab(lab, candidate.lab);
    if (d < distance) {
      distance = d;
      meilleure = candidate;
    }
  }
  const resultat = { couleur: meilleure, distance };
  if (complet) palette.memoire.set(cle, resultat);
  return resultat;
}
