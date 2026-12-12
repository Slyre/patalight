import { describe, expect, it } from 'vitest';
import { lireSynergies, palierDe, puissanceDEquipe, SYNERGIES, simulerCombat, type Element, type FicheDeCombat, type Famille } from '../src/index';

const membre = (id: string, element: string, famille: string) => ({ id, element, famille });
const stats = { pv: 120, atq: 50, def: 30, vit: 100 };

describe('synergies lues par l’interface', () => {
  it('les paliers sont ceux de la section 4.5 : 2 et 4 créatures différentes', () => {
    expect([0, 1, 2, 3, 4, 5].map(palierDe)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('un doublon ne compte qu’une fois, et le manque vise le palier suivant', () => {
    const lues = lireSynergies([membre('a', 'braise', 'ombres'), membre('a', 'braise', 'ombres'), membre('b', 'braise', 'ombres'), membre('c', 'onde', 'ombres')]);
    const braise = lues.find((s) => s.cle === 'braise')!;
    const ombres = lues.find((s) => s.cle === 'ombres')!;
    expect(braise.membres).toEqual(['a', 'b']);
    expect([braise.palier, braise.manque]).toEqual([1, 2]);
    expect([ombres.palier, ombres.manque]).toEqual([1, 1]);
  });

  it('chaque synergie a ses deux textes et sa version courte', () => {
    expect(SYNERGIES).toHaveLength(7);
    for (const s of SYNERGIES) for (const t of [s.palier2, s.palier4, s.bref4]) expect(t.length).toBeGreaterThan(10);
  });

  it('la puissance monte quand un palier s’allume', () => {
    const seul = puissanceDEquipe([{ ...membre('a', 'braise', 'ombres'), stats }, { ...membre('b', 'onde', 'mechas'), stats }]);
    const paire = puissanceDEquipe([{ ...membre('a', 'braise', 'ombres'), stats }, { ...membre('b', 'braise', 'mechas'), stats }]);
    expect(paire).toBeGreaterThan(seul);
  });

  it('le moteur applique le palier que l’interface annonce (Follets à 2 : +15 d’énergie au départ)', () => {
    const fiche = (id: string): FicheDeCombat => ({
      id, nom: id, element: 'onde', famille: 'follets', role: 'assaillant', portee: 'contact', temperament: 'vaillant',
      stats: { pv: 400, atq: 50, def: 30, vit: 100 },
      base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
      speciale: { nom: 'Grand coup', cout: 100, cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    });
    const annonce = lireSynergies([membre('a', 'onde', 'follets'), membre('b', 'onde', 'follets')]).find((s) => s.cle === 'follets')!;
    expect(annonce.palier).toBe(1);
    const r = simulerCombat([{ fiche: fiche('a'), colonne: 'avant', rangee: 0 }, { fiche: fiche('b'), colonne: 'avant', rangee: 1 }], [{ fiche: { ...fiche('c'), famille: 'mechas' }, colonne: 'avant', rangee: 1 }], 1);
    const debut = r.journal.find((e) => e.type === 'debut')!;
    if (debut.type !== 'debut') throw new Error();
    expect(debut.unites.filter((u) => u.camp === 'joueur').every((u) => u.energie === 15)).toBe(true);
  });
});

describe('le moteur tient ce que les textes annoncent', () => {
  const fiche = (id: string, element: Element, famille: Famille): FicheDeCombat => ({
    id, nom: id, element, famille, role: 'assaillant', portee: 'contact', temperament: 'vaillant',
    stats: { pv: 400, atq: 50, def: 30, vit: 100 },
    base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    speciale: { nom: 'Grand coup', cout: 100, cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
  });
  const debut = (n: number, element: Element, famille: Famille) => {
    const equipe = Array.from({ length: n }, (_, i) => ({ fiche: fiche(`m${i}`, element, famille), colonne: (i < 3 ? 'avant' : 'arriere') as 'avant' | 'arriere', rangee: (i % 3) as 0 | 1 | 2 }));
    const r = simulerCombat(equipe, [{ fiche: fiche('x', 'seve', 'ombres'), colonne: 'avant', rangee: 1 }], 1);
    const d = r.journal.find((e) => e.type === 'debut')!;
    if (d.type !== 'debut') throw new Error();
    return d.unites.filter((u) => u.camp === 'joueur');
  };
  it.each([
    [2, 1.15],
    [4, 1.3],
  ])('Onde à %i : PV × %f', (n, k) => {
    expect(debut(n, 'onde', 'follets').every((u) => Math.abs(u.pvMax - 400 * k) < 0.01)).toBe(true);
  });
  it('Méchas à 4 : un Bouclier de 10 % des PV max au départ', () => {
    expect(debut(4, 'seve', 'mechas').every((u) => Math.abs(u.bouclier - u.pvMax * 0.1) < 0.01)).toBe(true);
  });
  it('Foudre à 4 : 25 d’énergie au départ pour toute l’équipe (40 avant le tournoi du 12 décembre)', () => {
    expect(debut(4, 'foudre', 'ombres').every((u) => u.energie === 25)).toBe(true);
  });
  it('Follets à 4 : +30 d’énergie au départ', () => {
    expect(debut(4, 'seve', 'follets').every((u) => u.energie === 30)).toBe(true);
  });
});
