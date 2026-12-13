import { describe, expect, it } from 'vitest';
import { couleursDe, equilibrage, rampe, veille48 } from '../src/index';

describe('palette Veille 48', () => {
  const couleurs = couleursDe(veille48);

  it('compte 48 couleurs, toutes différentes', () => {
    expect(couleurs).toHaveLength(48);
    expect(new Set(couleurs).size).toBe(48);
  });

  it("n’utilise que des codes hexadécimaux en minuscules", () => {
    for (const couleur of couleurs) expect(couleur).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('range le contour en tête de la rampe Nuit', () => {
    expect(rampe(veille48, 'nuit').couleurs[0]).toBe(veille48.contour);
  });

  it('donne cinq tons à chacun des quatre éléments du prototype', () => {
    for (const id of ['braise', 'onde', 'seve', 'foudre']) {
      expect(rampe(veille48, id).couleurs).toHaveLength(5);
    }
  });

  it('refuse une rampe qui n’existe pas', () => {
    expect(() => rampe(veille48, 'neon')).toThrow(/Rampe inconnue/);
  });
});

describe('équilibrage', () => {
  it('reprend les constantes du plan', () => {
    expect(equilibrage.stats.croissance_par_niveau).toBe(1.05);
    expect(equilibrage.stats.rarete.legendaire).toBe(1.16);
    expect(equilibrage.economie.flamme_croissance_du_cout).toBe(1.18);
  });
});
