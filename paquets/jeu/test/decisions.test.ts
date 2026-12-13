import { simulerCombat, type FicheDeCombat, type Placement } from '@patalight/coeur';
import { creatures } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { ficheDeCombat } from '../src/creatures';

/**
 * Les décisions du 11 décembre sur le lot 3 et Tisonnet : la spéciale de
 * Brumet coûte 80, celle de Tisonnet embrase aussi les voisins de sa cible.
 */

const donnees = (id: string) => creatures.find((c) => c.id === id)!;

describe('décisions du 11 décembre', () => {
  it('Ballet des lames coûte 80 d’énergie, à tous les Éveils (le renfort ★3 ne touche pas au coût)', () => {
    expect(donnees('spectre').speciale.cout).toBe(80);
    for (const eveil of [0, 3, 5]) expect(ficheDeCombat(donnees('spectre'), 10, eveil).speciale.cout).toBe(80);
  });

  it('Jet de braises embrase la cible et ses deux voisins', () => {
    const tisonnet: FicheDeCombat = { ...ficheDeCombat(donnees('braise'), 10), speciale: { ...ficheDeCombat(donnees('braise'), 10).speciale, cout: 0 } };
    const mannequin = (id: string, pv: number): FicheDeCombat => ({ ...ficheDeCombat(donnees('rempart'), 1), id, stats: { pv, atq: 1, def: 30, vit: 1 }, passif: undefined });
    const joueur: Placement[] = [{ fiche: tisonnet, colonne: 'arriere', rangee: 1 }];
    // Tisonnet est sournois : il vise l’arrière le plus faible, ici celui du milieu
    const adversaire: Placement[] = [
      { fiche: mannequin('haut', 5000), colonne: 'arriere', rangee: 0 },
      { fiche: mannequin('milieu', 4000), colonne: 'arriere', rangee: 1 },
      { fiche: mannequin('bas', 5000), colonne: 'arriere', rangee: 2 },
    ];
    const r = simulerCombat(joueur, adversaire, 3);
    const i = r.journal.findIndex((e) => e.type === 'action' && e.acteur === 'joueur-arriere-1');
    const suite = r.journal.slice(i + 1, r.journal.findIndex((e, k) => k > i && e.type === 'action'));
    const brules = suite.filter((e) => e.type === 'statut' && e.statut === 'brulure').map((e) => (e as { cible: string }).cible);
    expect(brules.sort()).toEqual(['adversaire-arriere-0', 'adversaire-arriere-1', 'adversaire-arriere-2']);
  });
});
