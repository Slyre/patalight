import { describe, expect, it } from 'vitest';
import { compact, groupe, insecable, partsArrondies } from '../src/textes';

describe('textes', () => {
  it('abrège les grands nombres en trois chiffres', () => {
    expect([657, 9876, 10_000, 36_712, 593_000, 2_964_400, 8_899_801].map(compact)).toEqual(['657', '9876', '10,0\u00a0k', '36,7\u00a0k', '593\u00a0k', '2,96\u00a0M', '8,90\u00a0M']);
  });
  it('reste à trois chiffres aux bornes', () => {
    expect([99_960, 999_600, 9_996_000].map(compact)).toEqual(['100\u00a0k', '1,00\u00a0M', '10,0\u00a0M']);
  });
  it('lie les signes à ce qui les précède', () => {
    expect(insecable('+10 % d’ATQ : 2,2 × ATQ ; fin')).toBe('+10 % d’ATQ : 2,2 × ATQ ; fin');
  });
});

describe('les parts arrondies', () => {
  it('font toujours 100 % au dixième près (audit : « Aujourd’hui » faisait 100,1 %)', () => {
    const r = partsArrondies({ commune: 0.60049, rare: 0.30049, epique: 0.08449, legendaire: 0.01453 });
    expect(Math.round((r.commune + r.rare + r.epique + r.legendaire) * 1000)).toBe(1000);
    expect(r.legendaire).toBe(0.015);
    const s = partsArrondies({ a: 1 / 3, b: 1 / 3, c: 1 / 3 });
    expect(Math.round((s.a + s.b + s.c) * 1000)).toBe(1000);
    expect(partsArrondies({ a: 0.6, b: 0.3, c: 0.085, d: 0.015 })).toEqual({ a: 0.6, b: 0.3, c: 0.085, d: 0.015 });
  });
});

describe('les nombres groupés', () => {
  it('groupent par trois chiffres (audit D20 : « 522589 »)', () => {
    expect([7, 7101, 43645, 522589, 1234567].map(groupe)).toEqual(['7', '7\u00a0101', '43\u00a0645', '522\u00a0589', '1\u00a0234\u00a0567']);
  });
});
