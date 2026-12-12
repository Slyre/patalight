import { describe, expect, it } from 'vitest';
import { etapeJouable, finirCombat, lueurEcoulee, monterLaFlamme, nouvellePartie, peutMonterLaFlamme, prixDeLaFlamme } from '../src/index';

const regles = { lueur_par_minute_base: 10, lueur_croissance_par_etape: 1.08, flamme_cout_base: 30, flamme_croissance_du_cout: 1.18 };

describe('partie', () => {
  it('commence à la Flamme 1, sans Lueur, avec la seule première étape', () => {
    const p = nouvellePartie();
    expect(p).toMatchObject({ lueur: 0, flamme: 1, franchies: 0 });
    expect(etapeJouable(p, 0)).toBe(true);
    expect(etapeJouable(p, 1)).toBe(false);
  });

  it('une victoire paie et débloque la suite ; une défaite ne coûte rien', () => {
    let p = finirCombat(nouvellePartie(), 0, true, 35, 5);
    expect(p.lueur).toBe(35);
    expect(etapeJouable(p, 1)).toBe(true);
    p = finirCombat(p, 1, false, 45, 5);
    expect(p.lueur).toBe(35);
    expect(p.franchies).toBe(1);
    expect(p.combats).toBe(2);
  });

  it('rejouer une étape franchie paie encore sans rien débloquer', () => {
    let p = finirCombat(nouvellePartie(), 0, true, 35, 5);
    p = finirCombat(p, 0, true, 35, 5);
    expect(p).toMatchObject({ lueur: 70, franchies: 1 });
  });

  it('refuse une étape verrouillée', () => {
    expect(() => finirCombat(nouvellePartie(), 2, true, 60, 5)).toThrow();
  });

  it('la Flamme coûte 30 puis 36, et monte seulement si on peut payer', () => {
    let p = { ...nouvellePartie(), lueur: 40 };
    expect(prixDeLaFlamme(p, regles)).toBe(30);
    p = monterLaFlamme(p, regles);
    expect(p).toMatchObject({ lueur: 10, flamme: 2 });
    expect(prixDeLaFlamme(p, regles)).toBe(36);
    expect(peutMonterLaFlamme(p, regles)).toBe(false);
    expect(() => monterLaFlamme(p, regles)).toThrow();
  });

  it('la Lueur s’écoule à 10 par minute au départ', () => {
    expect(lueurEcoulee(nouvellePartie(), 60000, regles).lueur).toBeCloseTo(10);
  });
});
