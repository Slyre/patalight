import { describe, expect, it } from 'vitest';
import { avantageElementaire, degatsDeBase, simulerCombat, type FicheDeCombat, type Placement } from '../src/index';

function fiche(id: string, partiel: Partial<FicheDeCombat> = {}): FicheDeCombat {
  return {
    id,
    nom: id,
    element: 'braise',
    famille: 'follets',
    role: 'assaillant',
    portee: 'contact',
    temperament: 'vaillant',
    stats: { pv: 115, atq: 62, def: 30, vit: 104 },
    base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 0.9 }] },
    speciale: { nom: 'Grand coup', cout: 100, cible: 'temperament', effets: [{ type: 'degats', coef: 1.6 }] },
    ...partiel,
  };
}

const equipe = (prefixe: string, element: FicheDeCombat['element']): Placement[] => [
  { fiche: fiche(`${prefixe}-a`, { element, role: 'rempart', stats: { pv: 180, atq: 36, def: 60, vit: 92 } }), colonne: 'avant', rangee: 1 },
  { fiche: fiche(`${prefixe}-b`, { element, portee: 'distance' }), colonne: 'arriere', rangee: 0 },
  {
    fiche: fiche(`${prefixe}-c`, {
      element,
      portee: 'distance',
      temperament: 'bienveillant',
      speciale: { nom: 'Soin', cout: 60, cible: 'allie_plus_blesse', effets: [{ type: 'soin', coef: 2.2 }] },
    }),
    colonne: 'arriere',
    rangee: 2,
  },
];

describe('combat', () => {
  it('une DEF égale à l’ATQ divise les dégâts par deux', () => {
    expect(degatsDeBase(60, 60, 1)).toBe(30);
    expect(degatsDeBase(60, 0, 1)).toBe(60);
  });

  it('suit le cycle Onde > Braise > Sève > Foudre > Onde', () => {
    expect(avantageElementaire('onde', 'braise')).toBe(1.25);
    expect(avantageElementaire('braise', 'seve')).toBe(1.25);
    expect(avantageElementaire('seve', 'foudre')).toBe(1.25);
    expect(avantageElementaire('foudre', 'onde')).toBe(1.25);
    expect(avantageElementaire('braise', 'onde')).toBe(0.8);
    expect(avantageElementaire('braise', 'foudre')).toBe(1);
  });

  it('est déterministe à graine égale', () => {
    const a = simulerCombat(equipe('j', 'onde'), equipe('a', 'braise'), 42);
    const b = simulerCombat(equipe('j', 'onde'), equipe('a', 'braise'), 42);
    expect(a).toEqual(b);
  });

  it('finit toujours, et l’avantage élémentaire pèse', () => {
    let victoires = 0;
    for (let graine = 1; graine <= 50; graine++) {
      const r = simulerCombat(equipe('j', 'onde'), equipe('a', 'braise'), graine);
      expect(r.actions).toBeLessThanOrEqual(300);
      expect(r.journal.at(-1)?.type).toBe('fin');
      if (r.vainqueur === 'joueur') victoires++;
    }
    expect(victoires).toBeGreaterThan(40);
  });

  it('protège l’arrière au contact tant que l’avant tient', () => {
    const r = simulerCombat(equipe('j', 'foudre'), equipe('a', 'foudre'), 7);
    const ko = new Set<string>();
    for (const e of r.journal) {
      if (e.type === 'ko') ko.add(e.cible);
      if (e.type === 'action' && e.portee === 'contact' && !e.speciale) {
        const camp = e.acteur.startsWith('joueur') ? 'adversaire' : 'joueur';
        for (const c of e.cibles) {
          if (c.includes('arriere')) expect(ko.has(`${camp}-avant-1`)).toBe(true);
        }
      }
    }
  });

  it('un étourdi passe son tour', () => {
    const etourdisseur = fiche('e', {
      portee: 'distance',
      stats: { pv: 115, atq: 10, def: 30, vit: 150 },
      base: { nom: 'Choc', cible: 'temperament', effets: [{ type: 'statut', statut: 'etourdissement', tours: 1 }] },
    });
    const r = simulerCombat(
      [{ fiche: etourdisseur, colonne: 'avant', rangee: 1 }],
      [{ fiche: fiche('cible'), colonne: 'avant', rangee: 1 }],
      3,
    );
    expect(r.journal.some((e) => e.type === 'passe')).toBe(true);
  });

  it('la nuit tombe et le combat s’arrête à 300 actions', () => {
    const mur = fiche('mur', { stats: { pv: 99999, atq: 1, def: 999, vit: 100 } });
    const r = simulerCombat([{ fiche: mur, colonne: 'avant', rangee: 1 }], [{ fiche: { ...mur, id: 'mur2' }, colonne: 'avant', rangee: 1 }], 1);
    expect(r.journal.some((e) => e.type === 'nuit')).toBe(true);
    expect(r.actions).toBe(300);
    expect(r.vainqueur).toBe('adversaire');
  });
});
