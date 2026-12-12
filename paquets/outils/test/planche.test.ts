import { describe, expect, it } from 'vitest';
import { grilleDAlignement } from '../src/alignement';
import { creerImage, identiques } from '../src/image';
import { couperPlanche, nettoyerPlanche } from '../src/planche';
import { agrandirVers, palette, spriteDeSynthese } from './fabrique';

describe('planche', () => {
  it('découpe en cases égales, dans l’ordre de lecture', () => {
    const cases = couperPlanche(creerImage(1536, 1024), 6, 4);
    expect(cases).toHaveLength(24);
    expect([cases[0]!.largeur, cases[0]!.hauteur]).toEqual([256, 256]);
  });

  it('nettoie chaque créature d’une planche, malgré les traits du gabarit oubliés', () => {
    // une planche 3×2 : quatre créatures, deux cases vides
    const planche = creerImage(1536, 1024);
    const sprites = [1, 2, 3, 4].map((g) => spriteDeSynthese(80, g));
    sprites.forEach((s, i) => {
      const cellule = agrandirVers(s, 512, 512, { bruit: 4 });
      const x0 = (i % 3) * 512;
      const y0 = Math.floor(i / 3) * 512;
      for (let y = 0; y < 512; y++) planche.rgba.set(cellule.rgba.subarray(y * 512 * 4, (y + 1) * 512 * 4), ((y0 + y) * 1536 + x0) * 4);
    });
    const traits = grilleDAlignement({ colonnes: 3, rangees: 2, cote: 512, trait: 4 });
    for (let i = 0; i < traits.rgba.length; i += 4) if (traits.rgba[i + 3] === 255) planche.rgba.set(traits.rgba.subarray(i, i + 4), i);

    const resultat = nettoyerPlanche(planche, 3, 2, { palette, toile: 128, zone: 96 });
    expect(resultat.map((c) => c.vide)).toEqual([false, false, false, false, true, true]);
    for (const c of resultat.slice(0, 4)) {
      expect(c.resultat!.mesures.verdict.accepte).toBe(true);
      expect(c.resultat!.mesures.gabarit).toBeGreaterThan(0);
      expect(c.resultat!.mesures.grille.retenue).toEqual({ colonnes: 80, rangees: 80 });
    }
    expect(identiques(resultat[0]!.resultat!.image, resultat[0]!.resultat!.image)).toBe(true);
  });
});
