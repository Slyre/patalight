import { describe, expect, it } from 'vitest';
import { simulerCombat, type Evenement, type FicheDeCombat, type Placement } from '../src/index';

/** Les durées et les cibles de la section 4.6, vérifiées sur le journal. */
function fiche(id: string, partiel: Partial<FicheDeCombat> = {}): FicheDeCombat {
  return {
    id,
    nom: id,
    element: 'onde',
    famille: 'mechas',
    role: 'assaillant',
    portee: 'contact',
    temperament: 'vaillant',
    stats: { pv: 5000, atq: 10, def: 30, vit: 100 },
    base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    speciale: { nom: 'Grand coup', cout: 1000, cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    ...partiel,
  };
}
const ici = (f: FicheDeCombat, colonne: 'avant' | 'arriere' = 'avant', rangee: 0 | 1 | 2 = 1): Placement => ({ fiche: f, colonne, rangee });
const de = <T extends Evenement['type']>(journal: Evenement[], type: T) => journal.filter((e): e is Extract<Evenement, { type: T }> => e.type === type);
/** Combien de fois chaque unité agit dans les n premières actions. */
const tours = (journal: Evenement[], n: number) => {
  const c = new Map<string, number>();
  for (const a of de(journal, 'action').slice(0, n)) c.set(a.acteur, (c.get(a.acteur) ?? 0) + 1);
  return c;
};

describe('durées et cibles', () => {
  it('un Ralentissement d’un tour retarde vraiment le tour suivant', () => {
    const sans = simulerCombat([ici(fiche('lent'))], [ici(fiche('cible'))], 1);
    const avec = simulerCombat(
      [ici(fiche('lent', { base: { nom: 'Bise', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }, { type: 'statut', statut: 'ralentissement', tours: 1 }] } }))],
      [ici(fiche('cible'))],
      1,
    );
    expect(tours(avec.journal, 60).get('adversaire-avant-1')!).toBeLessThan(tours(sans.journal, 60).get('adversaire-avant-1')!);
  });

  it('une Provocation que l’on se donne couvre deux tours adverses entiers', () => {
    const provoc = fiche('mur', {
      base: { nom: 'Défi', cible: 'soi', effets: [{ type: 'statut', statut: 'provocation', tours: 2 }] },
      speciale: { nom: '—', cout: 100000, cible: 'soi', effets: [] },
    });
    const r = simulerCombat([ici(provoc)], [ici(fiche('autre'))], 1);
    const j = r.journal;
    const pose = j.findIndex((e) => e.type === 'statut' && e.statut === 'provocation');
    const fin = j.findIndex((e, i) => i > pose && e.type === 'statut_fin' && e.statut === 'provocation');
    const actionsAdverses = de(j.slice(pose, fin === -1 ? undefined : fin), 'action').filter((a) => a.acteur.startsWith('adversaire')).length;
    expect(actionsAdverses).toBeGreaterThanOrEqual(2);
  });

  it('les voisins reçoivent l’effet « autour » même si la cible tombe sous le coup', () => {
    const venin = fiche('cobra', {
      stats: { pv: 5000, atq: 400, def: 30, vit: 200 },
      portee: 'distance',
      base: { nom: 'Venin', cible: 'temperament', effets: [{ type: 'degats', coef: 5 }, { type: 'autour', zone: 'voisins', effets: [{ type: 'bonus', stat: 'atq', pct: -25, tours: 2 }] }] },
    });
    const fragile = fiche('fragile', { stats: { pv: 10, atq: 10, def: 0, vit: 50 } });
    const r = simulerCombat([ici(venin)], [ici(fragile, 'avant', 1), ici(fiche('voisin', { stats: { pv: 5000, atq: 10, def: 30, vit: 50 } }), 'avant', 0)], 1);
    const premiere = de(r.journal, 'action')[0]!;
    expect(premiere.cibles).toEqual(['adversaire-avant-1']);
    expect(de(r.journal, 'bonus').some((b) => b.cible === 'adversaire-avant-0' && b.pct === -25)).toBe(true);
  });

  it('la prise vise l’ennemi le plus fort même derrière la Garde', () => {
    const mante = fiche('mante', { speciale: { nom: 'Prise', cout: 0, cible: 'ennemi_plus_forte_atq', effets: [{ type: 'degats', coef: 1 }] } });
    const r = simulerCombat(
      [ici(mante)],
      [ici(fiche('garde', { stats: { pv: 5000, atq: 10, def: 30, vit: 50 } }), 'avant', 1), ici(fiche('fort', { stats: { pv: 5000, atq: 90, def: 30, vit: 50 } }), 'arriere', 1)],
      1,
    );
    expect(de(r.journal, 'action').find((a) => a.nom === 'Prise')!.cibles).toEqual(['adversaire-arriere-1']);
  });
});
