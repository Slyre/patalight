/**
 * Images de synthèse pour les tests : un sprite logique dessiné à la main par
 * le code, puis agrandi comme le ferait un modèle d'images, avec ses défauts.
 */
import { creerAleatoire } from '@patalight/coeur';
import { veille48 } from '@patalight/donnees';
import { depuisHex, indexerPalette, type PaletteIndexee } from '../src/couleur';
import { creerImage, type Image } from '../src/image';

export const palette: PaletteIndexee = indexerPalette(veille48);

function poser(image: Image, x: number, y: number, hex: string): void {
  if (x < 0 || y < 0 || x >= image.largeur || y >= image.hauteur) return;
  const [r, g, b] = depuisHex(hex);
  const i = (y * image.largeur + x) * 4;
  image.rgba[i] = r;
  image.rgba[i + 1] = g;
  image.rgba[i + 2] = b;
  image.rgba[i + 3] = 255;
}

function opaque(image: Image, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < image.largeur && y < image.hauteur && image.rgba[(y * image.largeur + x) * 4 + 3] === 255;
}

/**
 * Un sprite logique : un corps, une tête, une carapace à bandes, une lueur,
 * deux yeux, et un contour sombre d'un pixel. Une douzaine de couleurs de la
 * palette, ou davantage avec `teintes`.
 */
export function spriteDeSynthese(taille = 96, graine = 1, teintes = 0): Image {
  const alea = creerAleatoire(graine);
  const image = creerImage(taille, taille);
  const u = taille / 96;
  const ellipse = (cx: number, cy: number, rx: number, ry: number, couleur: (x: number, y: number) => string): void => {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) poser(image, x, y, couleur(x, y));
      }
    }
  };
  const terre = ['#3d241e', '#66402e', '#916343', '#b98f67', '#dac09d'];
  const braise = ['#5b161f', '#a51f1e', '#df500c', '#f8962d', '#fdd990'];
  // corps, éclairé en haut à gauche
  ellipse(50 * u, 58 * u, 27 * u, 20 * u, (x, y) => terre[x + y < 100 * u ? 3 : x + y < 118 * u ? 2 : 1]!);
  // tête
  ellipse(30 * u, 40 * u, 13 * u, 12 * u, (x, y) => terre[x + y < 62 * u ? 4 : 3]!);
  // carapace à bandes
  ellipse(58 * u, 48 * u, 20 * u, 16 * u, (x) => braise[Math.floor(x / (6 * u)) % 2 === 0 ? 1 : 0]!);
  // lueur des fentes
  ellipse(60 * u, 46 * u, 7 * u, 6 * u, (x, y) => braise[(x - 60 * u) ** 2 + (y - 46 * u) ** 2 < (3 * u) ** 2 ? 4 : 3]!);
  // texture : quelques pixels d'un ton voisin
  for (let n = 0; n < 60 * u * u; n++) {
    const x = alea.entier(taille);
    const y = alea.entier(taille);
    if (opaque(image, x, y)) poser(image, x, y, terre[2]!);
  }
  // teintes en plus, pour tester la limite de couleurs
  const autres = palette.couleurs.filter((c) => !terre.includes(c.hex) && !braise.includes(c.hex) && c.hex !== '#ffffff' && c.hex !== '#0e0d1c');
  for (let t = 0; t < teintes; t++) {
    const couleur = autres[t % autres.length]!.hex;
    const x0 = Math.round((38 + 4 * (t % 6)) * u);
    const y0 = Math.round((62 + 4 * Math.floor(t / 6)) * u);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) poser(image, x0 + dx, y0 + dy, couleur);
  }
  // yeux avec reflet blanc
  poser(image, Math.round(25 * u), Math.round(38 * u), '#0e0d1c');
  poser(image, Math.round(26 * u), Math.round(38 * u), '#0e0d1c');
  poser(image, Math.round(25 * u), Math.round(37 * u), '#ffffff');
  // contour : tout pixel opaque qui touche le vide devient sombre
  const bord: Array<[number, number]> = [];
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      if (!opaque(image, x, y)) continue;
      if (!opaque(image, x - 1, y) || !opaque(image, x + 1, y) || !opaque(image, x, y - 1) || !opaque(image, x, y + 1)) bord.push([x, y]);
    }
  }
  for (const [x, y] of bord) poser(image, x, y, '#0e0d1c');
  return image;
}

export interface Defauts {
  /** Décalage de la trame, en pixels d'image. */
  decalage?: number;
  /** Bruit de couleur, en niveaux par canal. */
  bruit?: number;
  /** Bruit d'alpha sur les pixels vides, comme le fait Nano Banana 3 (1 à 5). */
  bruitAlpha?: number;
  /** Part des pixels vides touchés par ce bruit, en pourcentage (30 par défaut). */
  densiteDuBruitAlpha?: number;
  /** Flou d'un pixel sur les arêtes. */
  flou?: boolean;
  /** Cases de largeur irrégulière : 0 = trame parfaite, 0,4 = faux pixel art. */
  irregularite?: number;
  graine?: number;
}

/** Agrandit un sprite logique vers une image de `largeur` × `hauteur`, avec les défauts demandés. */
export function agrandirVers(logique: Image, largeur: number, hauteur: number, defauts: Defauts = {}): Image {
  const alea = creerAleatoire(defauts.graine ?? 7);
  const decalage = defauts.decalage ?? 0;
  // frontières des cases sur chaque axe
  const frontieres = (cases: number, taille: number): number[] => {
    const pas = taille / cases;
    const f = [decalage];
    for (let c = 1; c <= cases; c++) {
      const ecart = defauts.irregularite ? (alea.suivant() * 2 - 1) * defauts.irregularite * pas : 0;
      f.push(decalage + c * pas + ecart);
    }
    return f;
  };
  const fx = frontieres(logique.largeur, largeur);
  const fy = frontieres(logique.hauteur, hauteur);
  const caseDe = (f: number[], p: number): number => {
    const centre = p + 0.5;
    if (centre < f[0]! || centre >= f[f.length - 1]!) return -1;
    let c = 0;
    while (centre >= f[c + 1]!) c += 1;
    return c;
  };
  const colonneDe = Array.from({ length: largeur }, (_, x) => caseDe(fx, x));
  const rangeeDe = Array.from({ length: hauteur }, (_, y) => caseDe(fy, y));

  let image = creerImage(largeur, hauteur);
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const cx = colonneDe[x]!;
      const cy = rangeeDe[y]!;
      if (cx < 0 || cy < 0) continue;
      const s = (cy * logique.largeur + cx) * 4;
      const o = (y * largeur + x) * 4;
      for (let k = 0; k < 4; k++) image.rgba[o + k] = logique.rgba[s + k]!;
    }
  }

  if (defauts.flou) {
    // flou en croix sur les couleurs prémultipliées : les arêtes bavent d'un pixel
    const flou = creerImage(largeur, hauteur);
    const lire = (x: number, y: number, k: number): number => {
      if (x < 0 || y < 0 || x >= largeur || y >= hauteur) return 0;
      const i = (y * largeur + x) * 4;
      return k === 3 ? image.rgba[i + 3]! : (image.rgba[i + k]! * image.rgba[i + 3]!) / 255;
    };
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const o = (y * largeur + x) * 4;
        const v = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) {
          v[k] = (2 * lire(x, y, k) + lire(x - 1, y, k) + lire(x + 1, y, k) + lire(x, y - 1, k) + lire(x, y + 1, k)) / 6;
        }
        const a = v[3]!;
        flou.rgba[o] = a > 0 ? (v[0]! * 255) / a : 0;
        flou.rgba[o + 1] = a > 0 ? (v[1]! * 255) / a : 0;
        flou.rgba[o + 2] = a > 0 ? (v[2]! * 255) / a : 0;
        flou.rgba[o + 3] = a;
      }
    }
    image = flou;
  }

  const bruit = defauts.bruit ?? 0;
  const bruitAlpha = defauts.bruitAlpha ?? 0;
  if (bruit > 0 || bruitAlpha > 0) {
    for (let i = 0; i < image.rgba.length; i += 4) {
      if (image.rgba[i + 3]! === 0) {
        if (bruitAlpha > 0 && alea.chance(defauts.densiteDuBruitAlpha ?? 30)) {
          image.rgba[i] = alea.entier(256);
          image.rgba[i + 1] = alea.entier(256);
          image.rgba[i + 2] = alea.entier(256);
          image.rgba[i + 3] = 1 + alea.entier(bruitAlpha);
        }
      } else if (bruit > 0) {
        for (let k = 0; k < 3; k++) image.rgba[i + k] = image.rgba[i + k]! + alea.entier(2 * bruit + 1) - bruit;
      }
    }
  }
  return image;
}
