import { readFileSync, existsSync } from 'node:fs';
import { creatures, squelettes } from '@patalight/donnees';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { HAUTEUR, LARGEUR, LUEUR, SPECIALES, YEUX } from '../../jeu/src/mesures';
import { tableAutreLueur, tableDuPrisme, teindre } from '../../jeu/src/variantes';
import { EFFETS_ANIMES_DE_SPECIALES } from './assets-attendus';

const PUBLIC = new URL('../../jeu/public/combat/', import.meta.url);
const png = (chemin: string) => PNG.sync.read(readFileSync(new URL(chemin, PUBLIC)));

/** La boîte des pixels visibles d’une toile 128 × 128. */
function boite(chemin: string) {
  const { data, width, height } = png(chemin);
  let x0 = width, x1 = -1, y0 = height, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3]! > 0) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
  return { x0, x1, y0, y1 };
}

describe('chaque créature en jeu a tout ce qu’il lui faut', () => {
  for (const d of creatures) {
    it(d.id, () => {
      // le sprite, sa pose, et ses mesures égales à sa boîte (le sol est à y = 112)
      expect(existsSync(new URL(`creatures/${d.id}.png`, PUBLIC))).toBe(true);
      expect(existsSync(new URL(`poses/${d.id}.png`, PUBLIC))).toBe(true);
      const b = boite(`creatures/${d.id}.png`);
      expect(HAUTEUR[d.id], 'HAUTEUR').toBe(112 - b.y0);
      expect(LARGEUR[d.id], 'LARGEUR').toBe(b.x1 - b.x0 + 1);
      // centrée dans sa toile : le jeu la pose par le milieu (origine 0,5), ombre et barre de vie comprises
      expect(Math.abs((b.x0 + b.x1) / 2 - 63.5), 'centre horizontal').toBeLessThanOrEqual(1);
      // sa pose de combat ne s’écarte pas non plus de la case
      const p = boite(`poses/${d.id}.png`);
      expect(Math.abs((p.x0 + p.x1) / 2 - 63.5), 'centre de la pose').toBeLessThanOrEqual(4);
      // ses calques, autant que son squelette en annonce
      const s = squelettes[d.id]!;
      for (let k = 1; k <= s.calques; k++) expect(existsSync(new URL(`calques/${d.id}-${k}.png`, PUBLIC)), `calque ${k}`).toBe(true);
      expect(existsSync(new URL(`calques/${d.id}-${s.calques + 1}.png`, PUBLIC)), 'calque en trop').toBe(false);
      // les yeux d’un Mécha : un calque fermé, un calque touché ; les vivants n’en ont pas
      if (YEUX[d.id]) for (const r of ['ferme', 'touche']) expect(existsSync(new URL(`calques/${d.id}-${YEUX[d.id]}-${r}.png`, PUBLIC)), r).toBe(true);
      if (d.famille !== 'mechas') expect(YEUX[d.id]).toBeUndefined();
      // l’effet de sa spéciale, et sa planche
      const fx = SPECIALES[d.id];
      expect(fx, 'SPECIALES').toBeDefined();
      expect(EFFETS_ANIMES_DE_SPECIALES).toContain(fx!.fx);
      expect(existsSync(new URL(`effets-animes/${fx!.fx}.png`, PUBLIC))).toBe(true);
      // ses variantes se voient (section 4.9) : l’Autre-lueur et l’image fixe du Prisme (sa première teinte)
      // repeignent chacune au moins 8 % des pixels visibles du sprite
      expect(LUEUR[d.id], 'LUEUR').toBeDefined();
      const donneesSprite = png(`creatures/${d.id}.png`).data;
      let visibles = 0;
      for (let i = 3; i < donneesSprite.length; i += 4) if (donneesSprite[i]) visibles++;
      expect(teindre(new Uint8ClampedArray(donneesSprite), tableAutreLueur(d.id)), 'Autre-lueur').toBeGreaterThanOrEqual(0.08 * visibles);
      expect(teindre(new Uint8ClampedArray(donneesSprite), tableDuPrisme(d.id, 0)), 'Prisme fixe').toBeGreaterThanOrEqual(0.08 * visibles);
    });
  }
});
