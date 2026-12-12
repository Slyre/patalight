import { describe, expect, it } from 'vitest';
import { creerAleatoire, graineDe } from '../src/index';

describe('générateur à graine', () => {
  it('redonne la même suite pour la même graine', () => {
    const a = creerAleatoire(482913774);
    const b = creerAleatoire(482913774);
    for (let i = 0; i < 1000; i++) expect(a.suivant()).toBe(b.suivant());
  });

  it('donne des suites différentes pour deux graines voisines', () => {
    const a = creerAleatoire(1);
    const b = creerAleatoire(2);
    const pareils = Array.from({ length: 100 }, () => a.suivant() === b.suivant()).filter(Boolean);
    expect(pareils.length).toBeLessThan(3);
  });

  it('reste dans [0, 1) et se répartit à peu près uniformément', () => {
    const alea = creerAleatoire(20261209);
    const cases = new Array<number>(10).fill(0);
    const tirages = 100_000;
    for (let i = 0; i < tirages; i++) {
      const v = alea.suivant();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      cases[Math.floor(v * 10)]! += 1;
    }
    for (const n of cases) expect(Math.abs(n - tirages / 10)).toBeLessThan(tirages * 0.01);
  });

  it('reprend la suite à partir de son état', () => {
    const a = creerAleatoire(7);
    for (let i = 0; i < 10; i++) a.suivant();
    // un générateur relancé sur l'état de `a` continue exactement la suite de `a`
    const b = creerAleatoire(a.etat());
    for (let i = 0; i < 20; i++) expect(b.suivant()).toBe(a.suivant());
  });

  it('tire des entiers dans les bornes et respecte les pourcentages', () => {
    const alea = creerAleatoire(99);
    let critiques = 0;
    for (let i = 0; i < 50_000; i++) {
      const n = alea.entier(6);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(6);
      if (alea.chance(5)) critiques += 1;
    }
    expect(critiques / 50_000).toBeGreaterThan(0.045);
    expect(critiques / 50_000).toBeLessThan(0.055);
    expect(() => alea.entier(0)).toThrow(RangeError);
  });

  it('fabrique des graines distinctes selon la sauvegarde, l’étape et la tentative', () => {
    const graines = new Set<number>();
    for (let etape = 1; etape <= 60; etape++) {
      for (let tentative = 1; tentative <= 5; tentative++) {
        graines.add(graineDe(482913774, etape, tentative));
      }
    }
    expect(graines.size).toBe(300);
    expect(graineDe(1, 2, 3)).toBe(graineDe(1, 2, 3));
    expect(graineDe(1, 2, 3)).not.toBe(graineDe(3, 2, 1));
  });
});
