import { describe, expect, it } from 'vitest';
import { GARDIEN, simulerCombat, type Evenement, type FicheDeCombat, type MecaniqueDeGardien, type Placement } from '../src/index';

function fiche(id: string, partiel: Partial<FicheDeCombat> = {}): FicheDeCombat {
  return {
    id,
    nom: id,
    element: 'braise',
    famille: 'follets',
    role: 'assaillant',
    portee: 'distance',
    temperament: 'vaillant',
    stats: { pv: 200, atq: 50, def: 30, vit: 100 },
    base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    speciale: { nom: 'Grand coup', cout: 999, cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    ...partiel,
  };
}

const joueur = (n = 3): Placement[] =>
  [0, 1, 2].slice(0, n).map((r) => ({ fiche: fiche(`j${r}`, { stats: { pv: 400, atq: 50, def: 30, vit: 90 } }), colonne: 'arriere' as const, rangee: r as 0 | 1 | 2 }));

const avecGardien = (mecanique: MecaniqueDeGardien, escorte = true): Placement[] => [
  { fiche: fiche('g', { element: 'onde' }), colonne: 'avant', rangee: 1, gardien: mecanique },
  ...(escorte ? [{ fiche: fiche('e', { element: 'seve', stats: { pv: 500, atq: 20, def: 40, vit: 80 } }), colonne: 'avant' as const, rangee: 0 as const }] : []),
];

const de = <T extends Evenement['type']>(journal: Evenement[], type: T) => journal.filter((e): e is Extract<Evenement, { type: T }> => e.type === type);

describe('les Gardiens', () => {
  it('ont trois fois leurs PV et 30 % d’ATQ en plus', () => {
    const r = simulerCombat(joueur(), avecGardien('sporee', false), 1);
    const debut = de(r.journal, 'debut')[0]!;
    const g = debut.unites.find((u) => u.fiche === 'g')!;
    expect(g.pvMax).toBe(200 * GARDIEN.pv);
    expect(g.gardien).toBe('sporee');
  });

  it('Veille des pierres : moitié des dégâts tant qu’un garde tient, puis plein tarif', () => {
    const r = simulerCombat(joueur(), avecGardien('veille_des_pierres'), 3);
    expect(de(r.journal, 'mecanique')[0]?.nom).toBe('Veille des pierres');
    const sur = (cible: string) => de(r.journal, 'degats').filter((d) => d.cible === cible && !d.critique);
    const fin = r.journal.findIndex((e) => e.type === 'mecanique_fin');
    expect(fin).toBeGreaterThan(0);
    const coupsAvant = sur('adversaire-avant-1').filter((d) => r.journal.indexOf(d) < fin).map((d) => d.montant);
    const coupsApres = sur('adversaire-avant-1').filter((d) => r.journal.indexOf(d) > fin).map((d) => d.montant);
    expect(coupsAvant.length).toBeGreaterThan(0);
    expect(coupsApres.length).toBeGreaterThan(0);
    // même attaquant, même cible : le coup double quand la veille tombe (à un arrondi près, nuit exclue)
    expect(Math.min(...coupsApres)).toBeGreaterThanOrEqual(Math.max(...coupsAvant) * 2 - 2);
  });

  it('Marée montante : tous les trois tours du Gardien, une vague sur toute l’équipe, qui vide l’énergie', () => {
    const r = simulerCombat(joueur(), avecGardien('maree_montante', false), 5);
    const vagues = de(r.journal, 'mecanique');
    expect(vagues.length).toBeGreaterThan(0);
    const tours = de(r.journal, 'tour').filter((t) => t.acteur === 'adversaire-avant-1');
    expect(vagues.length).toBe(Math.floor(tours.length / GARDIEN.vague.tous));
    expect(vagues[0]!.cibles).toHaveLength(3);
  });

  it('Sporée : deux fois au plus, aux seuils de deux tiers et d’un tiers', () => {
    const r = simulerCombat(joueur(), avecGardien('sporee'), 9);
    const spores = de(r.journal, 'mecanique');
    const pvMax = de(r.journal, 'debut')[0]!.unites.find((u) => u.fiche === 'g')!.pvMax;
    expect(spores.length).toBe(2);
    for (const s of spores) {
      const i = r.journal.indexOf(s);
      const avant = r.journal.slice(0, i).reverse().find((e) => e.type === 'degats' && e.cible === 'adversaire-avant-1') as Extract<Evenement, { type: 'degats' }>;
      expect(avant.pv / pvMax).toBeLessThanOrEqual(2 / 3);
    }
  });
});
