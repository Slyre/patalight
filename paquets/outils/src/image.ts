/**
 * Une image en mémoire : quatre octets par pixel (rouge, vert, bleu, alpha),
 * alpha non prémultiplié, lignes de haut en bas.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PNG } from 'pngjs';

export interface Image {
  largeur: number;
  hauteur: number;
  rgba: Uint8ClampedArray;
}

export type Rgba = readonly [number, number, number, number];

export function creerImage(largeur: number, hauteur: number): Image {
  if (!Number.isInteger(largeur) || !Number.isInteger(hauteur) || largeur <= 0 || hauteur <= 0) {
    throw new RangeError(`Taille d’image invalide : ${largeur}×${hauteur}`);
  }
  return { largeur, hauteur, rgba: new Uint8ClampedArray(largeur * hauteur * 4) };
}

export function copier(image: Image): Image {
  return { largeur: image.largeur, hauteur: image.hauteur, rgba: new Uint8ClampedArray(image.rgba) };
}

export function lirePixel(image: Image, x: number, y: number): Rgba {
  const i = (y * image.largeur + x) * 4;
  const d = image.rgba;
  return [d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!];
}

export function ecrirePixel(image: Image, x: number, y: number, couleur: Rgba): void {
  const i = (y * image.largeur + x) * 4;
  const d = image.rgba;
  d[i] = couleur[0];
  d[i + 1] = couleur[1];
  d[i + 2] = couleur[2];
  d[i + 3] = couleur[3];
}

export function lirePng(chemin: string): Image {
  const octets = readFileSync(chemin);
  const estPng = octets.length > 8 && octets.readUInt32BE(0) === 0x89504e47;
  if (!estPng) {
    throw new Error(
      `${chemin} n’est pas un PNG. Télécharge l’image d’origine depuis Gemini : une capture ou un JPEG perd la transparence.`,
    );
  }
  const png = PNG.sync.read(octets);
  return { largeur: png.width, hauteur: png.height, rgba: new Uint8ClampedArray(png.data) };
}

export function ecrirePng(chemin: string, image: Image): void {
  const png = new PNG({ width: image.largeur, height: image.hauteur });
  png.data = Buffer.from(image.rgba.buffer, image.rgba.byteOffset, image.rgba.byteLength);
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, PNG.sync.write(png));
}

/** Agrandit une image par un facteur entier, au plus proche voisin, pour la regarder. */
export function agrandir(image: Image, facteur: number): Image {
  if (!Number.isInteger(facteur) || facteur < 1) throw new RangeError(`Facteur invalide : ${facteur}`);
  const sortie = creerImage(image.largeur * facteur, image.hauteur * facteur);
  for (let y = 0; y < sortie.hauteur; y++) {
    const ys = Math.floor(y / facteur);
    for (let x = 0; x < sortie.largeur; x++) {
      const xs = Math.floor(x / facteur);
      const i = (ys * image.largeur + xs) * 4;
      const o = (y * sortie.largeur + x) * 4;
      sortie.rgba[o] = image.rgba[i]!;
      sortie.rgba[o + 1] = image.rgba[i + 1]!;
      sortie.rgba[o + 2] = image.rgba[i + 2]!;
      sortie.rgba[o + 3] = image.rgba[i + 3]!;
    }
  }
  return sortie;
}

/** Vrai si les deux images ont la même taille et les mêmes pixels. */
export function identiques(a: Image, b: Image): boolean {
  if (a.largeur !== b.largeur || a.hauteur !== b.hauteur) return false;
  for (let i = 0; i < a.rgba.length; i++) if (a.rgba[i] !== b.rgba[i]) return false;
  return true;
}
