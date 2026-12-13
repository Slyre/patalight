import { describe, expect, it } from 'vitest';
import { dansLesPlaces, nouveauxDeblocages, placesDEquipe, vitessesOuvertes } from '../src/deblocages';
import { equipeApresGeste } from '../src/equipe';
import { equipeDeDepart } from '@patalight/donnees';

describe('les déblocages (section 4.10)', () => {
  it('trois places au départ, quatre après 1-5, cinq après le premier Gardien', () => {
    expect(equipeDeDepart).toHaveLength(3);
    expect([0, 4, 5, 9, 10, 30].map(placesDEquipe)).toEqual([3, 3, 4, 4, 5, 5]);
  });

  it('la vitesse ×2 après 1-3, ×4 après le Gardien du marais', () => {
    expect(vitessesOuvertes(2)).toEqual([1]);
    expect(vitessesOuvertes(3)).toEqual([1, 2]);
    expect(vitessesOuvertes(20)).toEqual([1, 2, 4]);
  });

  it('une victoire annonce seulement ce qu’elle vient d’ouvrir', () => {
    expect(nouveauxDeblocages(2, 3).map((d) => d.cle)).toEqual(['vitesse_x2']);
    expect(nouveauxDeblocages(3, 4)).toEqual([]);
    // une absence peut en ouvrir plusieurs d’un coup
    expect(nouveauxDeblocages(4, 10).map((d) => d.cle)).toEqual(['case_4', 'case_5']);
  });

  it('une créature de plus que les places ne peut pas entrer ; une vieille équipe trop grande est raccourcie', () => {
    const pleine = equipeDeDepart.map((c) => [...c] as (typeof equipeDeDepart)[number]);
    expect(equipeApresGeste(pleine, { de: 'reserve', id: 'givre' }, { colonne: 'avant', rangee: 0 }, 3)).toBeUndefined();
    expect(equipeApresGeste(pleine, { de: 'reserve', id: 'givre' }, { colonne: 'avant', rangee: 0 }, 4)).toHaveLength(4);
    expect(dansLesPlaces([1, 2, 3, 4, 5], 0)).toEqual([1, 2, 3]);
  });
});
