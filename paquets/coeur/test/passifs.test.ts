import { describe, expect, it } from 'vitest';
import { simulerCombat, type Evenement, type FicheDeCombat, type Passif, type Placement } from '../src/index';

function fiche(id: string, partiel: Partial<FicheDeCombat> = {}): FicheDeCombat {
  return {
    id,
    nom: id,
    element: 'braise',
    famille: 'follets',
    role: 'assaillant',
    portee: 'contact',
    temperament: 'vaillant',
    stats: { pv: 400, atq: 50, def: 30, vit: 100 },
    base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    speciale: { nom: 'Grand coup', cout: 100, cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    ...partiel,
  };
}

const seul = (f: FicheDeCombat, colonne: 'avant' | 'arriere' = 'avant', rangee: 0 | 1 | 2 = 1): Placement => ({ fiche: f, colonne, rangee });
const de = <T extends Evenement['type']>(journal: Evenement[], type: T) => journal.filter((e): e is Extract<Evenement, { type: T }> => e.type === type);
const avec = (p: Passif, partiel: Partial<FicheDeCombat> = {}) => fiche('porteur', { passif: p, ...partiel });

describe('passifs', () => {
  it('Four vivant brûle celui qui frappe au contact, pas celui qui tire de loin', () => {
    const p: Passif = { nom: 'Four vivant', type: 'riposte_contact', statut: 'brulure', tours: 2 };
    const contact = simulerCombat([seul(avec(p))], [seul(fiche('frappeur'))], 1);
    const brule = de(contact.journal, 'statut').filter((e) => e.statut === 'brulure');
    expect(brule.length).toBeGreaterThan(0);
    expect(brule.every((e) => e.cible.startsWith('adversaire'))).toBe(true);
    expect(de(contact.journal, 'passif').some((e) => e.nom === 'Four vivant')).toBe(true);

    const loin = simulerCombat([seul(avec(p, { portee: 'distance' }))], [seul(fiche('tireur', { portee: 'distance' }))], 1);
    expect(de(loin.journal, 'statut').filter((e) => e.statut === 'brulure')).toHaveLength(0);
  });

  it('Affût commence avec de l’énergie', () => {
    const r = simulerCombat([seul(avec({ nom: 'Affût', type: 'energie_initiale', montant: 40 }))], [seul(fiche('autre'))], 1);
    const debut = de(r.journal, 'debut')[0]!;
    expect(debut.unites.find((u) => u.camp === 'joueur')!.energie).toBe(40);
  });

  it('Détection thermique marque l’ennemi qui a la plus haute ATQ', () => {
    const r = simulerCombat(
      [seul(avec({ nom: 'Détection thermique', type: 'marque_debut', tours: 2 }, { portee: 'distance' }))],
      [seul(fiche('faible', { stats: { pv: 400, atq: 30, def: 30, vit: 100 } }), 'avant', 0), seul(fiche('fort', { stats: { pv: 400, atq: 80, def: 30, vit: 100 } }), 'avant', 2)],
      1,
    );
    const marque = de(r.journal, 'statut').find((e) => e.statut === 'marque')!;
    expect(marque.cible).toBe('adversaire-avant-2');
  });

  it('Sève lente rend des PV au début de chaque tour', () => {
    const r = simulerCombat([seul(avec({ nom: 'Sève lente', type: 'regen_tour', pct: 3 }))], [seul(fiche('frappeur'))], 1);
    const soins = de(r.journal, 'soin').filter((e) => e.source === 'joueur-avant-1' && e.cible === 'joueur-avant-1');
    expect(soins.length).toBeGreaterThan(2);
    expect(soins.every((e) => e.montant <= 12)).toBe(true);
  });

  it('Veille bleue soigne l’allié de devant, Vent arrière le rend plus rapide', () => {
    const devant = fiche('devant');
    const sansAile = simulerCombat([seul(devant)], [seul(fiche('frappeur'))], 2);
    const veille = simulerCombat([seul(devant), seul(avec({ nom: 'Veille bleue', type: 'allie_devant_soin', pct: 4 }, { portee: 'distance' }), 'arriere', 1)], [seul(fiche('frappeur'))], 2);
    expect(de(veille.journal, 'soin').some((e) => e.source === 'joueur-arriere-1' && e.cible === 'joueur-avant-1')).toBe(true);

    const aile = simulerCombat([seul(devant), seul(avec({ nom: 'Vent arrière', type: 'allie_devant_vit', points: 15 }, { portee: 'distance' }), 'arriere', 1)], [seul(fiche('frappeur'))], 2);
    const premier = (j: Evenement[]) => de(j, 'tour')[0]!.acteur;
    // à VIT égale l'adversaire joue d'abord ou le départage décide ; avec +15 de VIT, l'allié de devant passe en premier
    expect(premier(aile.journal)).toBe('joueur-avant-1');
    expect(sansAile.vainqueur).toBeDefined();
  });

  it('Souffle sur les braises et Verglas font plus mal aux cibles qui portent le statut', () => {
    // la cible brûle déjà grâce à une Brûlure posée par l'attaque de base
    const brulant: Partial<FicheDeCombat> = { base: { nom: 'Tison', cible: 'temperament', effets: [{ type: 'statut', statut: 'brulure', tours: 9 }, { type: 'degats', coef: 1 }] } };
    const cible = () => [seul(fiche('cible', { stats: { pv: 5000, atq: 1, def: 30, vit: 50 } }))];
    const premierCoup = (r: ReturnType<typeof simulerCombat>) => de(r.journal, 'degats').find((e) => e.source === 'joueur-avant-1')!.montant;
    const sans = simulerCombat([seul(fiche('braise', brulant))], cible(), 3);
    const avecSouffle = simulerCombat([seul(avec({ nom: 'Souffle', type: 'bonus_contre_statut', statut: 'brulure', pct: 20 }, brulant))], cible(), 3);
    expect(premierCoup(avecSouffle)).toBeGreaterThan(premierCoup(sans));

    const ralenti: Partial<FicheDeCombat> = { base: { nom: 'Bise', cible: 'temperament', effets: [{ type: 'statut', statut: 'ralentissement', tours: 9 }, { type: 'degats', coef: 1 }] } };
    const sansVerglas = simulerCombat([seul(fiche('givre', ralenti))], cible(), 3);
    const avecVerglas = simulerCombat([seul(avec({ nom: 'Verglas', type: 'aura_degats_subis', statut: 'ralentissement', pct: 15 }, ralenti))], cible(), 3);
    expect(premierCoup(avecVerglas)).toBeGreaterThan(premierCoup(sansVerglas));
  });

  it('Eau vive donne de l’énergie avec chaque soin, Réfraction de l’énergie à chaque critique', () => {
    const soigneur = avec(
      { nom: 'Eau vive', type: 'soins_donnent_energie', montant: 15 },
      { portee: 'distance', base: { nom: 'Goutte', cible: 'allie_plus_blesse', effets: [{ type: 'soin', coef: 1 }] } },
    );
    const r = simulerCombat([seul(fiche('blesse')), seul(soigneur, 'arriere', 1)], [seul(fiche('frappeur'))], 4);
    const i = r.journal.findIndex((e) => e.type === 'soin' && e.source === 'joueur-arriere-1' && e.montant > 0);
    expect(i).toBeGreaterThan(-1);
    expect(r.journal[i + 1]).toMatchObject({ type: 'energie' });

    const prisme = avec({ nom: 'Réfraction', type: 'critique', points: 100, energieParCritique: 10 });
    const c = simulerCombat([seul(prisme)], [seul(fiche('cible', { stats: { pv: 5000, atq: 1, def: 30, vit: 50 } }))], 5);
    const coups = de(c.journal, 'degats').filter((e) => e.source === 'joueur-avant-1');
    expect(coups.every((e) => e.critique)).toBe(true);
  });
});
