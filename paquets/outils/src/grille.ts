/**
 * Détection de la grille de pixels d'une image de pixel art agrandie.
 *
 * Une image de 1 024 pixels qui montre un dessin de 96 cases a un pas de
 * 10,67 pixels par case : ses arêtes de couleur tombent sur une trame
 * régulière. On mesure donc l'énergie des arêtes colonne par colonne (puis
 * ligne par ligne), et on cherche le pas et le décalage du peigne qui en
 * ramasse le plus.
 */
import type { Image } from './image';

export type Axe = 'x' | 'y';

export interface AxeDeGrille {
  /** Pixels d'image par case. */
  pas: number;
  /** Position de la première ligne de la trame, entre −pas/2 et +pas/2. */
  origine: number;
  /** Nombre de cases que couvre l'image sur cet axe. */
  cases: number;
  /** Part de l'énergie des arêtes posée sur la trame, de 0 à 1. */
  confiance: number;
  /** Distance moyenne des arêtes à la trame, en pixels d'image. */
  ecartMoyen: number;
  /** 95 % de l'énergie des arêtes est à moins de cette distance de la trame. */
  ecart95: number;
}

export interface OptionsDeDetection {
  /** Nombre de cases attendu ; absent, la recherche est libre. */
  casesAttendues?: number;
  /** Marge autour du pas attendu : 0,2 cherche entre −20 % et +20 %. */
  marge?: number;
  /** Bornes de la recherche libre, en pixels par case. */
  pasMin?: number;
  pasMax?: number;
  /** En dessous de cette valeur, l'alpha compte pour zéro. */
  seuilAlpha?: number;
}

/** Écart sous lequel deux pixels voisins sont tenus pour identiques : le bruit du modèle. */
const BRUIT = 24;

/**
 * Énergie des arêtes : pour chaque frontière entre deux colonnes (ou deux
 * lignes) voisines, la somme des écarts de couleur le long de cette frontière.
 * La valeur d'indice k décrit la frontière entre les pixels k − 1 et k.
 */
export function profilDesAretes(image: Image, axe: Axe, seuilAlpha = 16): Float64Array {
  const { largeur, hauteur, rgba } = image;
  const n = axe === 'x' ? largeur : hauteur;
  const profil = new Float64Array(n + 1);
  const pasVoisin = axe === 'x' ? 4 : largeur * 4;
  const debutX = axe === 'x' ? 1 : 0;
  const debutY = axe === 'y' ? 1 : 0;
  for (let y = debutY; y < hauteur; y++) {
    for (let x = debutX; x < largeur; x++) {
      const i = (y * largeur + x) * 4;
      const j = i - pasVoisin;
      const a1 = rgba[i + 3]! < seuilAlpha ? 0 : rgba[i + 3]!;
      const a0 = rgba[j + 3]! < seuilAlpha ? 0 : rgba[j + 3]!;
      // couleurs prémultipliées : un pixel transparent n'a pas de couleur
      const d =
        Math.abs(rgba[i]! * a1 - rgba[j]! * a0) / 255 +
        Math.abs(rgba[i + 1]! * a1 - rgba[j + 1]! * a0) / 255 +
        Math.abs(rgba[i + 2]! * a1 - rgba[j + 2]! * a0) / 255 +
        Math.abs(a1 - a0);
      if (d > BRUIT) profil[axe === 'x' ? x : y]! += d - BRUIT;
    }
  }
  return profil;
}

function lisser(profil: Float64Array): Float64Array {
  const n = profil.length;
  const lisse = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    lisse[k] = 0.25 * (profil[k - 1] ?? 0) + 0.5 * profil[k]! + 0.25 * (profil[k + 1] ?? 0);
  }
  return lisse;
}

function interpoler(profil: Float64Array, position: number): number {
  const k = Math.floor(position);
  if (k < 0 || k + 1 >= profil.length) return profil[k] ?? 0;
  const f = position - k;
  return profil[k]! + (profil[k + 1]! - profil[k]!) * f;
}

/** Énergie ramassée par un peigne de pas et d'origine donnés, rapportée au total. */
function ramasser(lisse: Float64Array, taille: number, total: number, pas: number, origine: number): number {
  let x = origine;
  while (x < 0.5) x += pas;
  let somme = 0;
  for (; x <= taille - 0.5; x += pas) somme += interpoler(lisse, x);
  // un pic parfait vaut 0,5 après lissage : on ramène la part ramassée entre 0 et 1
  return (2 * somme) / total;
}

/**
 * Trouve le pas et l'origine de la trame sur un axe.
 * Le score retire la part qu'un peigne ramasserait par hasard (2 / pas) : sans
 * cela, un peigne deux fois plus fin gagnerait toujours.
 */
export function detecterAxe(brut: Float64Array, options: OptionsDeDetection = {}): AxeDeGrille {
  const taille = brut.length - 1;
  // Le bruit de couleur du modèle laisse un fond d'énergie à peu près uniforme :
  // on le retire, en prenant pour fond la médiane du profil. Sur une vraie trame,
  // la plupart des frontières entre pixels ne portent aucune arête et la médiane est nulle.
  const tri = Array.from(brut.subarray(1, taille)).sort((u, v) => u - v);
  const fond = tri.length > 0 ? tri[Math.floor(tri.length / 2)]! : 0;
  const profil = brut.map((e) => Math.max(0, e - fond));
  const lisse = lisser(profil);
  let total = 0;
  for (let k = 0; k < lisse.length; k++) total += lisse[k]!;
  if (total <= 0) {
    throw new Error("L'image n'a aucune arête : elle est vide ou d'une seule couleur.");
  }

  let min: number;
  let max: number;
  if (options.casesAttendues) {
    const marge = options.marge ?? 0.2;
    min = taille / (options.casesAttendues * (1 + marge));
    max = taille / (options.casesAttendues * (1 - marge));
  } else {
    min = options.pasMin ?? 3;
    max = options.pasMax ?? Math.min(64, taille / 8);
  }

  let meilleur = { pas: min, origine: 0, score: -Infinity };
  const essayer = (pas: number, origine: number): void => {
    const score = ramasser(lisse, taille, total, pas, origine) - 2 / pas;
    if (score > meilleur.score) meilleur = { pas, origine, score };
  };

  // 1. balayage large
  for (let pas = min; pas <= max; pas += 0.02) {
    for (let origine = 0; origine < pas; origine += 0.25) essayer(pas, origine);
  }
  // 2. deux affinages autour du meilleur candidat
  for (const [dPas, fin, dOrigine, finOrigine] of [
    [0.03, 0.002, 0.5, 0.05],
    [0.003, 0.0002, 0.06, 0.01],
  ] as const) {
    const centre = { ...meilleur };
    for (let pas = centre.pas - dPas; pas <= centre.pas + dPas; pas += fin) {
      if (pas < min * 0.98 || pas > max * 1.02) continue;
      for (let o = centre.origine - dOrigine; o <= centre.origine + dOrigine; o += finOrigine) {
        essayer(pas, o);
      }
    }
  }

  const { pas } = meilleur;
  // origine ramenée entre −pas/2 et +pas/2 : la première ligne de la trame est près du bord
  let origine = meilleur.origine % pas;
  if (origine > pas / 2) origine -= pas;
  if (origine <= -pas / 2) origine += pas;
  const cases = Math.max(1, Math.round((taille - origine) / pas));

  // distance des arêtes à la trame, pondérée par leur énergie
  const distances: Array<[number, number]> = [];
  let energie = 0;
  let moment = 0;
  for (let k = 1; k < taille; k++) {
    const e = profil[k]!;
    if (e <= 0) continue;
    const r = (((k - origine) % pas) + pas) % pas;
    const d = Math.min(r, pas - r);
    distances.push([d, e]);
    energie += e;
    moment += d * e;
  }
  distances.sort((a, b) => a[0] - b[0]);
  let cumul = 0;
  let ecart95 = 0;
  for (const [d, e] of distances) {
    cumul += e;
    ecart95 = d;
    if (cumul >= 0.95 * energie) break;
  }

  return {
    pas,
    origine,
    cases,
    confiance: Math.max(0, Math.min(1, ramasser(lisse, taille, total, pas, origine))),
    ecartMoyen: energie > 0 ? moment / energie : 0,
    ecart95,
  };
}

export interface Grille {
  x: AxeDeGrille;
  y: AxeDeGrille;
}

export function detecterGrille(
  image: Image,
  attendu: { colonnes?: number; rangees?: number } = {},
  options: Omit<OptionsDeDetection, 'casesAttendues'> = {},
): Grille {
  const seuil = options.seuilAlpha ?? 16;
  return {
    x: detecterAxe(profilDesAretes(image, 'x', seuil), { ...options, casesAttendues: attendu.colonnes }),
    y: detecterAxe(profilDesAretes(image, 'y', seuil), { ...options, casesAttendues: attendu.rangees }),
  };
}

/** Les pixels d'image qui forment l'intérieur de chaque case d'un axe : [début, fin). */
export function interieursDesCases(axe: AxeDeGrille, taille: number): Array<[number, number]> {
  const marge = Math.max(1, 0.2 * axe.pas);
  const plages: Array<[number, number]> = [];
  for (let c = 0; c < axe.cases; c++) {
    const debut = axe.origine + c * axe.pas;
    const fin = debut + axe.pas;
    // on garde les pixels dont le centre est à plus d'une marge des bords de la case
    let a = Math.ceil(debut + marge - 0.5);
    let b = Math.floor(fin - marge - 0.5) + 1;
    if (b <= a) {
      a = Math.floor((debut + fin) / 2);
      b = a + 1;
    }
    a = Math.max(0, Math.min(taille - 1, a));
    b = Math.max(a + 1, Math.min(taille, b));
    plages.push([a, b]);
  }
  return plages;
}
