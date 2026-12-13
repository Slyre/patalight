/**
 * Pixelisation d’une illustration : quand Gemini rend un dessin lisse au lieu de vrai pixel art,
 * on réduit nous-mêmes la créature à la taille d’un sprite, on la ramène à la palette du jeu,
 * on retire ce qui flotte autour, puis on l’entoure d’un contour d’un pixel.
 *
 *  1. alpha rendu binaire, puis cadrage sur la créature ;
 *  2. réduction par moyenne de surface : chaque pixel du sprite moyenne le bloc d’illustration qu’il couvre ;
 *  3. chaque pixel prend la couleur la plus proche de la palette, puis l’image est limitée à N couleurs ;
 *  4. les îlots détachés du corps (étincelles, gouttes, pollen) sont effacés ;
 *  5. contour extérieur d’un pixel, puis pose sur la toile, le bas sur la ligne de sol.
 */
import type { CouleurDePalette, PaletteIndexee, Rgb } from './couleur';
import { plusProche } from './couleur';
import { creerImage, type Image } from './image';

export interface OptionsDePixelisation {
  palette: PaletteIndexee;
  /** Plus grand côté de la créature, contour non compris. */
  cote?: number;
  /** Côté de la toile ; 0 pour rendre le sprite cadré au plus juste. */
  toile?: number;
  /** Ligne de sol de la toile : le bas de la créature y repose. */
  sol?: number;
  /** Nombre de couleurs au plus, contour compris. */
  couleursMax?: number;
  /** Un îlot plus petit que cette part du plus grand morceau est effacé. */
  ilotRelatif?: number;
  /** Seuil d’opacité, de 0 à 255. */
  seuilAlpha?: number;
}

export interface MesuresDePixelisation {
  taille: [number, number];
  echelle: number;
  couleurs: number;
  ilotsEffaces: number;
  pixelsEffaces: number;
}

export interface Pixelisation {
  image: Image;
  mesures: MesuresDePixelisation;
}

const VOISINS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export function pixeliser(origine: Image, options: OptionsDePixelisation): Pixelisation {
  const { palette } = options;
  const cote = options.cote ?? 92;
  const toile = options.toile ?? 128;
  const sol = options.sol ?? 111;
  const couleursMax = options.couleursMax ?? 16;
  const ilotRelatif = options.ilotRelatif ?? 0.03;
  const seuilAlpha = options.seuilAlpha ?? 128;

  // 1. cadrage sur ce qui est opaque
  const { largeur: L, hauteur: H, rgba: src } = origine;
  let x0 = L, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < L; x++) {
      if (src[(y * L + x) * 4 + 3]! >= seuilAlpha) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) throw new Error('Image vide : aucune créature à pixeliser.');
  const lc = x1 - x0 + 1;
  const hc = y1 - y0 + 1;
  const echelle = cote / Math.max(lc, hc);
  const l = Math.max(1, Math.round(lc * echelle));
  const h = Math.max(1, Math.round(hc * echelle));

  // 2. réduction par moyenne de surface, pondérée par l’alpha
  const opaque = new Uint8Array(l * h);
  const rgb: Rgb[] = new Array(l * h);
  for (let j = 0; j < h; j++) {
    const sy0 = y0 + (j * hc) / h;
    const sy1 = y0 + ((j + 1) * hc) / h;
    for (let i = 0; i < l; i++) {
      const sx0 = x0 + (i * lc) / l;
      const sx1 = x0 + ((i + 1) * lc) / l;
      let r = 0, g = 0, b = 0, poids = 0, surface = 0;
      for (let y = Math.floor(sy0); y < Math.ceil(sy1); y++) {
        const fy = Math.min(y + 1, sy1) - Math.max(y, sy0);
        for (let x = Math.floor(sx0); x < Math.ceil(sx1); x++) {
          const fx = Math.min(x + 1, sx1) - Math.max(x, sx0);
          const k = (y * L + x) * 4;
          const a = (src[k + 3]! / 255) * fx * fy;
          r += src[k]! * a;
          g += src[k + 1]! * a;
          b += src[k + 2]! * a;
          poids += a;
          surface += fx * fy;
        }
      }
      const p = j * l + i;
      if (poids / surface >= 0.5) {
        opaque[p] = 1;
        rgb[p] = [r / poids, g / poids, b / poids];
      }
    }
  }

  // 3. palette, puis limite du nombre de couleurs (le contour est ajouté à part, il compte pour une)
  const choix: (CouleurDePalette | undefined)[] = new Array(l * h);
  const usage = new Map<CouleurDePalette, number>();
  for (let p = 0; p < l * h; p++) {
    if (!opaque[p]) continue;
    const c = plusProche(palette, rgb[p]!).couleur;
    choix[p] = c;
    usage.set(c, (usage.get(c) ?? 0) + 1);
  }
  const garder = couleursMax > 0 ? couleursMax - 1 : Infinity;
  while (usage.size > garder) {
    // la couleur la moins employée rejoint la plus proche des autres ; le blanc des reflets reste
    const candidates = [...usage.entries()].filter(([c]) => c.rampe !== 'blanc').sort((a, b) => a[1] - b[1]);
    const perdue = candidates[0]?.[0];
    if (!perdue) break;
    const restantes = [...usage.keys()].filter((c) => c !== perdue);
    const cible = plusProche(palette, perdue.rgb, restantes).couleur;
    for (let p = 0; p < l * h; p++) if (choix[p] === perdue) choix[p] = cible;
    usage.set(cible, (usage.get(cible) ?? 0) + (usage.get(perdue) ?? 0));
    usage.delete(perdue);
  }

  // 4. îlots détachés : composantes à 4 voisins, comparées au plus grand morceau
  const etiquette = new Int32Array(l * h).fill(-1);
  const tailles: number[] = [];
  for (let p = 0; p < l * h; p++) {
    if (!opaque[p] || etiquette[p] !== -1) continue;
    const id = tailles.length;
    let n = 0;
    const pile = [p];
    etiquette[p] = id;
    while (pile.length) {
      const q = pile.pop()!;
      n += 1;
      const qx = q % l, qy = (q - qx) / l;
      for (const [dx, dy] of VOISINS) {
        const nx = qx + dx, ny = qy + dy;
        if (nx < 0 || ny < 0 || nx >= l || ny >= h) continue;
        const v = ny * l + nx;
        if (opaque[v] && etiquette[v] === -1) {
          etiquette[v] = id;
          pile.push(v);
        }
      }
    }
    tailles.push(n);
  }
  const plusGrand = Math.max(...tailles);
  let ilotsEffaces = 0, pixelsEffaces = 0;
  const efface = tailles.map((n) => n < plusGrand * ilotRelatif);
  efface.forEach((e, id) => {
    if (e) {
      ilotsEffaces += 1;
      pixelsEffaces += tailles[id]!;
    }
  });
  for (let p = 0; p < l * h; p++) if (opaque[p] && efface[etiquette[p]!]) opaque[p] = 0;

  // 5. contour extérieur d’un pixel, sur un sprite agrandi d’une marge
  const ls = l + 2, hs = h + 2;
  const sprite = creerImage(ls, hs);
  const contour = palette.contour.rgb;
  const plein = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < l && j < h && opaque[j * l + i] === 1;
  for (let j = 0; j < hs; j++) {
    for (let i = 0; i < ls; i++) {
      const k = (j * ls + i) * 4;
      const si = i - 1, sj = j - 1;
      let couleur: Rgb | null = null;
      if (plein(si, sj)) couleur = choix[sj * l + si]!.rgb;
      else if (VOISINS.some(([dx, dy]) => plein(si + dx, sj + dy))) couleur = contour;
      if (couleur) {
        sprite.rgba[k] = couleur[0];
        sprite.rgba[k + 1] = couleur[1];
        sprite.rgba[k + 2] = couleur[2];
        sprite.rgba[k + 3] = 255;
      }
    }
  }

  // cadrage final (les îlots effacés ont pu laisser du vide) puis pose sur la toile
  let a0 = ls, b0 = hs, a1 = -1, b1 = -1;
  for (let j = 0; j < hs; j++)
    for (let i = 0; i < ls; i++)
      if (sprite.rgba[(j * ls + i) * 4 + 3]) {
        if (i < a0) a0 = i;
        if (i > a1) a1 = i;
        if (j < b0) b0 = j;
        if (j > b1) b1 = j;
      }
  const lf = a1 - a0 + 1, hf = b1 - b0 + 1;
  const couleurs = new Set<number>();
  const poser = (sortie: Image, ox: number, oy: number): void => {
    for (let j = 0; j < hf; j++)
      for (let i = 0; i < lf; i++) {
        const k = ((j + b0) * ls + (i + a0)) * 4;
        if (!sprite.rgba[k + 3]) continue;
        const x = ox + i, y = oy + j;
        if (x < 0 || y < 0 || x >= sortie.largeur || y >= sortie.hauteur) continue;
        sortie.rgba.set(sprite.rgba.subarray(k, k + 4), (y * sortie.largeur + x) * 4);
        couleurs.add((sprite.rgba[k]! << 16) | (sprite.rgba[k + 1]! << 8) | sprite.rgba[k + 2]!);
      }
  };
  let image: Image;
  if (toile > 0) {
    if (lf > toile || hf > sol + 1) throw new Error(`Créature de ${lf} × ${hf} px : elle ne tient pas sur la toile de ${toile}.`);
    image = creerImage(toile, toile);
    poser(image, Math.floor((toile - lf) / 2), sol + 1 - hf);
  } else {
    image = creerImage(lf, hf);
    poser(image, 0, 0);
  }
  return { image, mesures: { taille: [lf, hf], echelle, couleurs: couleurs.size, ilotsEffaces, pixelsEffaces } };
}
