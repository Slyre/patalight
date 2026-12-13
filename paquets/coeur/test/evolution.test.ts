import { describe, expect, it } from 'vitest';
import { COEURS_DE_PRIME, evoluer, EVOLUTION, finirCombat, manquePourEvoluer, nouvellePartie, stadeDe } from '../src';

const partie = (flamme: number, coeurs: number) => ({ ...nouvellePartie(['braise', 'azur'], 5), flamme, coeurs });

describe("l’évolution (étape T)", () => {
  it('dit ce qui manque, et rien quand la Flamme et les Cœurs suffisent', () => {
    expect(manquePourEvoluer(partie(10, 2), 'braise')).toEqual({ flamme: EVOLUTION[2].flamme, coeurs: EVOLUTION[2].coeurs - 2 });
    expect(manquePourEvoluer(partie(20, 2), 'braise')).toEqual({ coeurs: 3 });
    expect(manquePourEvoluer(partie(20, 5), 'braise')).toBeNull();
    expect(manquePourEvoluer(partie(20, 5), 'loup')).toBe('inconnue');
    // une lignée sans forme dessinée s’arrête là
    expect(manquePourEvoluer(partie(20, 5), 'braise', () => false)).toBe('fini');
  });

  it('paie les Cœurs, monte d’un stade, et s’arrête au stade 3', () => {
    let p = evoluer(partie(40, 20), 'braise');
    expect(stadeDe(p, 'braise')).toBe(2);
    expect(p.coeurs).toBe(15);
    p = evoluer(p, 'braise');
    expect(stadeDe(p, 'braise')).toBe(3);
    expect(p.coeurs).toBe(0);
    expect(manquePourEvoluer(p, 'braise')).toBe('fini');
    expect(evoluer(p, 'braise')).toBe(p);
    // sans assez, rien ne bouge
    const pauvre = partie(40, 4);
    expect(evoluer(pauvre, 'azur')).toBe(pauvre);
  });

  it('donne les Cœurs de la prime à la première victoire seulement', () => {
    const p = partie(1, 0);
    const prime = { lueur: 0, cire: 20, coeurs: COEURS_DE_PRIME.etape };
    const une = finirCombat(p, p.franchies, true, 10, 50, prime);
    expect(une.coeurs).toBe(1);
    // la même étape gagnée encore : pas de nouveau Cœur
    const deux = finirCombat(une, p.franchies, true, 10, 50, prime);
    expect(deux.coeurs).toBe(1);
    // une défaite non plus
    expect(finirCombat(p, p.franchies, false, 10, 50, prime).coeurs).toBe(0);
  });
});

describe("l’évolution, sans forme dessinée", () => {
  it('ne monte pas vers un stade qui n’existe pas', () => {
    const p = partie(40, 20);
    expect(evoluer(p, 'braise', () => false)).toBe(p);
  });
});

describe('les Cœurs de la Réserve (décidé le 12 décembre)', () => {
  it('mûrissent un Cœur toutes les deux heures, se relèvent entiers et gardent le reste', async () => {
    const { remplirLaReserve, releverLaReserve, plafondDeLaReserve } = await import('../src');
    const { equilibrage } = await import('@patalight/donnees');
    let p = partie(1, 0);
    p = remplirLaReserve(p, 5 * 3600 * 1000, equilibrage.economie);
    expect(p.reserve.coeurs).toBeCloseTo(2.5);
    const r = releverLaReserve(p);
    expect(r.coeurs).toBe(2);
    expect(r.etat.coeurs).toBe(2);
    expect(r.etat.reserve.coeurs).toBeCloseTo(0.5);
    // une Réserve pleine n’en mûrit pas plus que son plafond
    const plein = remplirLaReserve(partie(1, 0), 100 * 3600 * 1000, equilibrage.economie);
    expect(plein.reserve.coeurs).toBeCloseTo(plafondDeLaReserve(0) / 7200);
  });
});
