import { choisirLApparence, nouvellePartie } from '@patalight/coeur';
import { creatures, rampe, veille48 } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { LUEUR } from '../src/mesures';
import { CYCLE_DU_PRISME, cycleDuPrisme, tableAutreLueur, tableDeTeinte, tableDuPrisme, teindre } from '../src/variantes';

const rvb = (h: string) => parseInt(h.slice(1), 16);

describe('les variantes (section 4.9)', () => {
  it('chaque créature en jeu a sa lueur, faite de vraies rampes d’élément, et son Autre-lueur change de rampe', () => {
    const elements = new Set<string>(CYCLE_DU_PRISME);
    for (const d of creatures) {
      const paires = LUEUR[d.id];
      expect(paires, d.id).toBeDefined();
      for (const [de, vers] of paires!) {
        expect(() => rampe(veille48, de)).not.toThrow();
        expect(elements.has(vers), `${d.id} : ${vers} n’est pas un élément`).toBe(true);
        expect(vers).not.toBe(de);
      }
    }
  });

  it('l’Autre-lueur remplace couleur pour couleur, sauf la plus sombre (le contour reste)', () => {
    const t = tableDeTeinte([['braise', 'onde']]);
    const b = rampe(veille48, 'braise').couleurs;
    const o = rampe(veille48, 'onde').couleurs;
    expect(t.size).toBe(4);
    expect(t.has(rvb(b[0]!))).toBe(false);
    for (let i = 1; i < 5; i++) expect(t.get(rvb(b[i]!))).toBe(rvb(o[i]!));
    const px = new Uint8ClampedArray([0xa5, 0x1f, 0x1e, 255, 0x5b, 0x16, 0x1f, 255, 0xa5, 0x1f, 0x1e, 0, 1, 2, 3, 255]);
    expect(teindre(px, t)).toBe(1);
    expect([...px.slice(0, 4)]).toEqual([0x08, 0x54, 0x91, 255]);
    // le contour, un pixel transparent et une couleur étrangère ne bougent pas
    expect([...px.slice(4)]).toEqual([0x5b, 0x16, 0x1f, 255, 0xa5, 0x1f, 0x1e, 0, 1, 2, 3, 255]);
  });

  it('le Prisme parcourt les rampes, sans jamais repasser par l’ordinaire', () => {
    expect(CYCLE_DU_PRISME).toHaveLength(6);
    // la rampe de sa propre lueur sort du cycle : cinq teintes, toutes différentes, toutes visibles
    expect(cycleDuPrisme('braise')).toHaveLength(5);
    expect(cycleDuPrisme('braise')).not.toContain('braise');
    const etapes = cycleDuPrisme('braise').map((_, k) => tableDuPrisme('braise', k));
    expect(etapes.every((t) => t.size === 4)).toBe(true);
    expect(new Set(etapes.map((t) => [...t.values()].join())).size).toBe(5);
    // une lueur qui n'est pas une rampe d'élément (le bec d'Aiglot) garde les six
    expect(cycleDuPrisme('aigle')).toHaveLength(6);
    expect(tableAutreLueur('mante').size).toBe(12);
  });

  it('l’apparence se choisit parmi les variantes trouvées, et revient à l’ordinaire', () => {
    let p = nouvellePartie(['azur'], 1);
    p = { ...p, collection: { ...p.collection, azur: { eveil: 0, eclats: 0, variantes: ['autre-lueur'] } } };
    expect(choisirLApparence(p, 'azur', 'prisme')).toBe(p);
    expect(choisirLApparence(p, 'givre', 'autre-lueur')).toBe(p);
    const q = choisirLApparence(p, 'azur', 'autre-lueur');
    expect(q.collection.azur!.apparence).toBe('autre-lueur');
    const r = choisirLApparence(q, 'azur', 'ordinaire');
    expect('apparence' in r.collection.azur!).toBe(false);
  });
});
