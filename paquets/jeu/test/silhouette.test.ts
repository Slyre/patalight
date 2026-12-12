import { describe, expect, it } from 'vitest';
import { eteindre, PART_ALLUMEE } from '../src/silhouette';

/** Une image RGBA de l×h, remplie par une fonction (x, y) → couleur ou rien. */
function image(l: number, h: number, f: (x: number, y: number) => [number, number, number] | undefined): Uint8ClampedArray {
  const p = new Uint8ClampedArray(l * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const c = f(x, y);
      if (!c) continue;
      p.set([...c, 255], (y * l + x) * 4);
    }
  return p;
}
const opaquesDe = (p: Uint8ClampedArray, couleur: [number, number, number]) => {
  let n = 0;
  for (let i = 0; i < p.length; i += 4) if (p[i + 3] === 255 && p[i] === couleur[0] && p[i + 1] === couleur[1] && p[i + 2] === couleur[2]) n++;
  return n;
};

describe('les silhouettes du Registre', () => {
  it('garde allumés au plus 12 % des pixels, les plus vifs', () => {
    // un disque gris, avec une bande vive (orange) qui en couvre un tiers
    const p = image(40, 40, (x, y) => ((x - 20) ** 2 + (y - 20) ** 2 < 225 ? (y < 14 ? [250, 140, 20] : [120, 120, 130]) : undefined));
    const r = eteindre(p, 40, 40, 0xff0000);
    expect(r.allumes).toBe(Math.round(r.opaques * PART_ALLUMEE));
    expect(r.coeur).toBe(false);
    expect(opaquesDe(p, [250, 140, 20])).toBe(r.allumes);
  });

  it('une forme sans lueur reçoit un cœur, même en anneau (sur le pixel opaque le plus proche du centre)', () => {
    const anneau = image(40, 40, (x, y) => {
      const d = (x - 20) ** 2 + (y - 20) ** 2;
      return d < 225 && d > 100 ? [110, 110, 120] : undefined;
    });
    const r = eteindre(anneau, 40, 40, 0x46c7df);
    expect(r.allumes).toBe(0);
    expect(r.coeur).toBe(true);
    expect(opaquesDe(anneau, [0x46, 0xc7, 0xdf])).toBeGreaterThan(0);
  });
});
