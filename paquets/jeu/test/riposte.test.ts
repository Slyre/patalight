import { creatures } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { ficheDeCombat, statutDeLaRiposte } from '../src/creatures';

const fiche = (id: string, stade: number) => ficheDeCombat(creatures.find((c) => c.id === id)!, 10, 0, stade);

describe('la teinte de la Riposte (manifeste F)', () => {
  it('suit le statut rendu, pas l’élément du porteur', () => {
    // Fournaise (Flammèche, stade 3) rend une Brûlure ; Carmagol (Rubis, stade 2, élément Braise) rend un Ralentissement
    expect(statutDeLaRiposte(fiche('flammeche', 3).speciale)).toBe('brulure');
    expect(fiche('rubis', 2).element).toBe('braise');
    expect(statutDeLaRiposte(fiche('rubis', 2).speciale)).toBe('ralentissement');
    // une spéciale sans Riposte
    expect(statutDeLaRiposte(fiche('braise', 1).speciale)).toBeUndefined();
  });
});
