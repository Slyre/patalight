import { describe, expect, it } from 'vitest';
import { compact, insecable } from '../src/textes';

describe('textes', () => {
  it('abrège les grands nombres en trois chiffres', () => {
    expect([657, 9876, 10_000, 36_712, 593_000, 2_964_400, 8_899_801].map(compact)).toEqual(['657', '9876', '10,0k', '36,7k', '593k', '2,96M', '8,90M']);
  });
  it('reste à trois chiffres aux bornes', () => {
    expect([99_960, 999_600, 9_996_000].map(compact)).toEqual(['100k', '1,00M', '10,0M']);
  });
  it('lie les signes à ce qui les précède', () => {
    expect(insecable('+10 % d’ATQ : 2,2 × ATQ ; fin')).toBe('+10 % d’ATQ : 2,2 × ATQ ; fin');
  });
});
