import { veille48 } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { indexerPalette } from '../src/couleur';
import { creerImage, ecrirePixel, lirePixel } from '../src/image';
import { pixeliser } from '../src/pixeliser';

const palette = indexerPalette(veille48);

/** Un disque orange lisse de 400 px de diamètre, avec une étincelle détachée. */
function illustration() {
  const image = creerImage(600, 600);
  for (let y = 0; y < 600; y++)
    for (let x = 0; x < 600; x++) {
      const d = Math.hypot(x - 300, y - 320);
      if (d < 200) ecrirePixel(image, x, y, [250 - Math.round(d / 4), 140, 40, 255]);
      if (Math.hypot(x - 560, y - 60) < 6) ecrirePixel(image, x, y, [255, 255, 200, 255]);
    }
  return image;
}

describe('pixeliser', () => {
  it('réduit, ramène à la palette, efface les îlots et pose sur la ligne de sol', () => {
    const { image, mesures } = pixeliser(illustration(), { palette, cote: 60, couleursMax: 6 });
    expect(image.largeur).toBe(128);
    expect(mesures.ilotsEffaces).toBe(1);
    expect(mesures.couleurs).toBeLessThanOrEqual(6);
    expect(mesures.taille[0]).toBeLessThanOrEqual(62);
    const permises = new Set(palette.couleurs.map((c) => c.hex));
    let basse = -1;
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const [r, g, b, a] = lirePixel(image, x, y);
        if (!a) continue;
        expect(a).toBe(255);
        expect(permises.has('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''))).toBe(true);
        basse = Math.max(basse, y);
      }
    expect(basse).toBe(111);
    // le bord est le contour
    const [r, g, b] = lirePixel(image, 64, 111);
    expect([r, g, b]).toEqual(palette.contour.rgb);
  });

  it('refuse une image vide', () => {
    expect(() => pixeliser(creerImage(10, 10), { palette })).toThrow();
  });
});
