import { describe, expect, it } from 'vitest';
import {
  coutDeLaFlamme,
  lueurParMinute,
  puissance,
  statsAuNiveau,
  type ReglesDeStats,
  type ReglesEconomie,
  type Stats,
} from '../src/index';

// Les constantes du plan, recopiées ici : le cœur ne lit aucun fichier de données.
const stats: ReglesDeStats = {
  croissance_par_niveau: 1.05,
  bonus_par_etoile: 0.06,
  rarete: { commune: 1.0, rare: 1.05, epique: 1.1, legendaire: 1.16 },
};
const economie: ReglesEconomie = {
  lueur_par_minute_base: 10,
  lueur_croissance_par_etape: 1.08,
  flamme_cout_base: 30,
  flamme_croissance_du_cout: 1.18,
};

const rempart: Stats = { pv: 180, atq: 36, def: 60, vit: 92 };
const assaillant: Stats = { pv: 115, atq: 62, def: 30, vit: 104 };
const tireur: Stats = { pv: 104, atq: 62, def: 30, vit: 104 };
const guerisseur: Stats = { pv: 105, atq: 48, def: 26, vit: 100 };
const soutien: Stats = { pv: 110, atq: 46, def: 32, vit: 102 };

const arrondi = (s: Stats) => ({
  pv: Math.round(s.pv),
  atq: Math.round(s.atq),
  def: Math.round(s.def),
  vit: s.vit,
});

describe('stats', () => {
  it('laisse le gabarit intact au niveau 1 sans éveil', () => {
    expect(statsAuNiveau(rempart, 'commune', 1, 0, stats)).toEqual(rempart);
  });

  it('retrouve la fiche du n° 3 : Flamme 23, éveil 2 étoiles', () => {
    expect(arrondi(statsAuNiveau(rempart, 'commune', 23, 2, stats))).toEqual({
      pv: 590,
      atq: 118,
      def: 197,
      vit: 92,
    });
  });

  it('ne fait jamais monter la vitesse', () => {
    expect(statsAuNiveau(assaillant, 'legendaire', 60, 5, stats).vit).toBe(104);
  });

  it('met une Commune à 3 étoiles au-dessus d’une Légendaire sans étoile', () => {
    const commune = statsAuNiveau(rempart, 'commune', 10, 3, stats);
    const legendaire = statsAuNiveau(rempart, 'legendaire', 10, 0, stats);
    expect(commune.pv).toBeGreaterThan(legendaire.pv);
  });

  it('refuse une Flamme ou un éveil hors bornes', () => {
    expect(() => statsAuNiveau(rempart, 'commune', 0, 0, stats)).toThrow(RangeError);
    expect(() => statsAuNiveau(rempart, 'commune', 1, 6, stats)).toThrow(RangeError);
  });
});

describe('puissance', () => {
  it('retrouve les 1 505 de la maquette de l’écran d’équipe', () => {
    const equipe = [
      statsAuNiveau(rempart, 'commune', 23, 2, stats), // n° 3
      statsAuNiveau(assaillant, 'commune', 23, 0, stats), // n° 6
      statsAuNiveau(soutien, 'rare', 23, 0, stats), // n° 1
      statsAuNiveau(tireur, 'commune', 23, 0, stats), // n° 2
      statsAuNiveau(guerisseur, 'commune', 23, 0, stats), // n° 7
    ];
    expect(Math.round(puissance(equipe))).toBe(1505);
  });

  it('vaut zéro pour une équipe vide', () => {
    expect(puissance([])).toBe(0);
  });
});

describe('économie', () => {
  it('retrouve la Lueur par minute du tableau des repères', () => {
    const attendu: Array<[number, number]> = [
      [10, 22],
      [20, 47],
      [30, 101],
      [40, 217],
      [50, 469],
      [60, 1013],
    ];
    for (const [etape, lueur] of attendu) {
      expect(Math.round(lueurParMinute(etape, economie))).toBe(lueur);
    }
    expect(Math.round(lueurParMinute(26, economie))).toBe(74); // maquette de la Route, étape 3-7
  });

  it('retrouve le coût de la Flamme devant chaque Gardien', () => {
    // Devant le Gardien de l’étape k, la Flamme visée est k + 2.
    expect(Math.round(coutDeLaFlamme(12, economie))).toBe(185);
    expect(Math.round(coutDeLaFlamme(22, economie))).toBe(970);
    expect(coutDeLaFlamme(32, economie)).toBeGreaterThan(5000);
    expect(coutDeLaFlamme(32, economie)).toBeLessThan(5200);
    expect(coutDeLaFlamme(1, economie)).toBe(30);
  });
});
