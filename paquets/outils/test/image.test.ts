import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { cadreCentral, coteParDefaut, grilleDAlignement } from '../src/alignement';
import { depuisHex, ecartLab, plusProche, versHex, versOklab } from '../src/couleur';
import { agrandir, ecrirePng, identiques, lirePixel, lirePng } from '../src/image';
import { palette, spriteDeSynthese } from './fabrique';

const dossier = mkdtempSync(join(tmpdir(), 'patalight-'));
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe('images PNG', () => {
  it('relit à l’identique ce qu’il a écrit', () => {
    const sprite = spriteDeSynthese(96, 2);
    const chemin = join(dossier, 'sous-dossier', 'sprite.png');
    ecrirePng(chemin, sprite);
    expect(identiques(lirePng(chemin), sprite)).toBe(true);
  });

  it('refuse un fichier qui n’est pas un PNG, avec un conseil', () => {
    const chemin = join(dossier, 'capture.jpg');
    writeFileSync(chemin, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0]));
    expect(() => lirePng(chemin)).toThrow(/n’est pas un PNG/);
  });

  it('agrandit au plus proche voisin', () => {
    const sprite = spriteDeSynthese(96, 2);
    const grand = agrandir(sprite, 8);
    expect(grand.largeur).toBe(768);
    expect(lirePixel(grand, 8 * 30 + 7, 8 * 40 + 7)).toEqual(lirePixel(sprite, 30, 40));
  });
});

describe('couleurs', () => {
  it('convertit les codes hexadécimaux dans les deux sens', () => {
    expect(depuisHex('#f8962d')).toEqual([248, 150, 45]);
    expect(versHex([248, 150, 45])).toBe('#f8962d');
    expect(() => depuisHex('orange')).toThrow(/invalide/);
  });

  it('place le noir et le blanc aux deux bouts de la clarté OKLab', () => {
    expect(versOklab([0, 0, 0])[0]).toBeCloseTo(0, 5);
    expect(versOklab([255, 255, 255])[0]).toBeCloseTo(1, 3);
    expect(ecartLab(versOklab([255, 255, 255]), versOklab([0, 0, 0]))).toBeCloseTo(100, 0);
  });

  it('retrouve chaque couleur de la palette, même un peu bruitée', () => {
    for (const couleur of palette.couleurs) {
      const [r, g, b] = couleur.rgb;
      expect(plusProche(palette, [r, g, b]).couleur.hex).toBe(couleur.hex);
      expect(plusProche(palette, [Math.min(255, r + 3), Math.max(0, g - 3), b]).couleur.hex).toBe(couleur.hex);
    }
  });
});

describe('grilles d’alignement', () => {
  it('dessine des cases vides séparées par des traits magenta', () => {
    const grille = grilleDAlignement({ colonnes: 3, rangees: 2, cote: 512, trait: 4 });
    expect([grille.largeur, grille.hauteur]).toEqual([1536, 1024]);
    expect(lirePixel(grille, 0, 0)).toEqual([255, 0, 255, 255]); // bord
    expect(lirePixel(grille, 256, 256)).toEqual([0, 0, 0, 0]); // milieu d’une case
    expect(lirePixel(grille, 512, 300)).toEqual([255, 0, 255, 255]); // frontière entre deux cases
    expect(lirePixel(grille, 510, 300)[3]).toBe(255);
    expect(lirePixel(grille, 509, 300)[3]).toBe(0);
    expect(lirePixel(grille, 513, 300)[3]).toBe(255);
    expect(lirePixel(grille, 514, 300)[3]).toBe(0);
  });

  it('choisit des cases entières pour les planches du plan', () => {
    expect(coteParDefaut(3, 2) * 3).toBe(1536);
    expect(coteParDefaut(4, 4) * 4).toBe(1024);
    expect(coteParDefaut(6, 6) * 6).toBe(1152);
    expect(coteParDefaut(96, 96) * 96).toBe(1152);
  });

  it('dessine le gabarit d’une toile : un cadre d’une case autour de la zone centrale', () => {
    const cadre = cadreCentral({ cases: 128, zone: 96, cote: 4 });
    expect([cadre.largeur, cadre.hauteur]).toEqual([512, 512]);
    expect(lirePixel(cadre, 15 * 4, 15 * 4)).toEqual([255, 0, 255, 255]); // coin du cadre, case 15
    expect(lirePixel(cadre, 16 * 4, 16 * 4)[3]).toBe(0); // première case de la zone
    expect(lirePixel(cadre, 111 * 4 + 3, 111 * 4 + 3)[3]).toBe(0); // dernière case de la zone
    expect(lirePixel(cadre, 112 * 4, 64 * 4)).toEqual([255, 0, 255, 255]); // bord droit du cadre
    expect(lirePixel(cadre, 14 * 4 + 3, 64 * 4)[3]).toBe(0); // hors du cadre
    expect(() => cadreCentral({ cases: 128, zone: 95, cote: 4 })).toThrow(RangeError);
  });

  it('refuse un trait qui mangerait la case', () => {
    expect(() => grilleDAlignement({ colonnes: 96, rangees: 96, cote: 12, trait: 6 })).toThrow(RangeError);
  });
});
