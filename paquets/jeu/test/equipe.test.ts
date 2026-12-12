import type { CaseDeFormation } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { equipeApresGeste, exposees } from '../src/equipe';

const base: CaseDeFormation[] = [
  ['rempart', 'avant', 0],
  ['flammeche', 'avant', 2],
  ['braise', 'arriere', 0],
  ['givre', 'arriere', 1],
  ['azur', 'arriere', 2],
];

describe('le geste de l’écran d’Équipe', () => {
  it('depuis la réserve, remplace l’occupant de la case', () => {
    const e = equipeApresGeste(base, { de: 'reserve', id: 'prisme' }, { colonne: 'avant', rangee: 0 })!;
    expect(e).toHaveLength(5);
    expect(e.find(([, c, r]) => c === 'avant' && r === 0)![0]).toBe('prisme');
    expect(e.some(([id]) => id === 'rempart')).toBe(false);
  });

  it('refuse une case libre quand l’équipe est pleine, l’accepte sinon', () => {
    expect(equipeApresGeste(base, { de: 'reserve', id: 'prisme' }, { colonne: 'avant', rangee: 1 })).toBeUndefined();
    const quatre = base.slice(0, 4);
    expect(equipeApresGeste(quatre, { de: 'reserve', id: 'prisme' }, { colonne: 'avant', rangee: 1 })).toHaveLength(5);
  });

  it('refuse une créature déjà dans l’équipe venue de la réserve', () => {
    expect(equipeApresGeste(base, { de: 'reserve', id: 'givre' }, { colonne: 'avant', rangee: 1 })).toBeUndefined();
  });

  it('depuis une case, échange avec l’occupant ou va sur la case libre', () => {
    const echange = equipeApresGeste(base, { de: 'case', id: 'rempart', colonne: 'avant', rangee: 0 }, { colonne: 'arriere', rangee: 1 })!;
    expect(echange.find(([id]) => id === 'rempart')!.slice(1)).toEqual(['arriere', 1]);
    expect(echange.find(([id]) => id === 'givre')!.slice(1)).toEqual(['avant', 0]);
    const libre = equipeApresGeste(base, { de: 'case', id: 'rempart', colonne: 'avant', rangee: 0 }, { colonne: 'avant', rangee: 1 })!;
    expect(libre.find(([id]) => id === 'rempart')!.slice(1)).toEqual(['avant', 1]);
    expect(libre).toHaveLength(5);
  });

  it('ne change rien quand on repose sur la même case', () => {
    expect(equipeApresGeste(base, { de: 'case', id: 'rempart', colonne: 'avant', rangee: 0 }, { colonne: 'avant', rangee: 0 })).toBeUndefined();
  });

  it('retire une créature reposée dans la réserve, mais en garde toujours une', () => {
    expect(equipeApresGeste(base, { de: 'case', id: 'givre', colonne: 'arriere', rangee: 1 }, 'reserve')).toHaveLength(4);
    expect(equipeApresGeste([['givre', 'arriere', 1]], { de: 'case', id: 'givre', colonne: 'arriere', rangee: 1 }, 'reserve')).toBeUndefined();
    expect(equipeApresGeste(base, { de: 'reserve', id: 'prisme' }, 'reserve')).toBeUndefined();
  });

  it('repère les créatures de l’arrière sans Abri', () => {
    expect(exposees(base)).toEqual(['givre']);
  });
});
