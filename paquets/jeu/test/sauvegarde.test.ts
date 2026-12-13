import { APPEL, nouvellePartie, plafondDeLaReserve, releverLaReserve, remplirLaReserve } from '@patalight/coeur';
import { equilibrage, equipeDeDepart } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { calculerAbsence, PAS_D_ABSENCE } from '../src/absence';
import { absenceDepuis, depuisSauvegarde, lireSauvegarde, SauvegardeIllisible, versSauvegarde, type EtatSauvegarde } from '../src/sauvegarde';

const etatDeTest = (): EtatSauvegarde => ({
  partie: { ...nouvellePartie(['rempart', 'braise', 'azur', 'givre'], 77), lueur: 840.5, flamme: 23, franchies: 26, combats: 310, cire: 250, reserve: { lueur: 12.5, cire: 3, secondes: 600 } },
  etape: 25,
  reculs: 1,
  equipe: equipeDeDepart.map((c) => [...c] as (typeof equipeDeDepart)[number]),
  vitesse: 2,
  son: false,
  enchainer: true,
});

describe('la sauvegarde', () => {
  it('fait l’aller et retour sans rien perdre', () => {
    const e = etatDeTest();
    const s = versSauvegarde(e, new Date('2026-12-20T21:30:02Z'), '2026-12-20T14:58:11Z');
    expect(s.version).toBe(2);
    expect(depuisSauvegarde(lireSauvegarde(JSON.stringify(s)))).toEqual(e);
  });

  it('garde les Cœurs de lueur et les stades (étape T), et refuse un stade ou des Cœurs faux', () => {
    const e = etatDeTest();
    e.partie = { ...e.partie, coeurs: 7, collection: { ...e.partie.collection, braise: { ...e.partie.collection.braise!, stade: 2 }, azur: { ...e.partie.collection.azur!, stade: 3 } } };
    const s = versSauvegarde(e, new Date('2026-12-20T21:30:02Z'));
    const relu = depuisSauvegarde(lireSauvegarde(JSON.stringify(s)));
    expect(relu.partie.coeurs).toBe(7);
    expect(relu.partie.collection.braise!.stade).toBe(2);
    expect(relu.partie.collection.azur!.stade).toBe(3);
    expect(relu.partie.collection.givre!.stade).toBeUndefined();
    expect(() => lireSauvegarde(JSON.stringify({ ...s, monnaies: { ...s.monnaies, coeurs: 2.5 } }))).toThrow();
    expect(() => lireSauvegarde(JSON.stringify({ ...s, collection: { ...s.collection, braise: { ...s.collection.braise, stade: 4 } } }))).toThrow();
    // une sauvegarde d’avant l’étape T se lit, sans Cœurs ni stades
    const ancienne = JSON.parse(JSON.stringify(versSauvegarde(etatDeTest(), new Date())));
    delete ancienne.monnaies.coeurs;
    expect(depuisSauvegarde(lireSauvegarde(JSON.stringify(ancienne))).partie.coeurs ?? 0).toBe(0);
  });

  it('garde les breloques, leurs porteurs et le défi relevé (étape U), et refuse un porteur de trop', () => {
    const e = etatDeTest();
    e.partie = { ...e.partie, breloques: { verre: 1, loupe: 2 }, defiReleve: 2950, collection: { ...e.partie.collection, braise: { ...e.partie.collection.braise!, breloque: 'verre' } } };
    const s = versSauvegarde(e, new Date('2026-12-20T21:30:02Z'));
    const relu = depuisSauvegarde(lireSauvegarde(JSON.stringify(s)));
    expect(relu.partie.breloques).toEqual({ verre: 1, loupe: 2 });
    expect(relu.partie.collection.braise!.breloque).toBe('verre');
    expect(relu.partie.defiReleve).toBe(2950);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, collection: { ...s.collection, azur: { ...s.collection.azur, breloque: 'verre' } } }))).toThrow(/plus de fois/);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, breloques: { licorne: 1 } }))).toThrow(/inconnue/);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, collection: { ...s.collection, braise: { ...s.collection.braise, breloque: 'parapluie' } } }))).toThrow(/breloque/);
  });

  it('refuse un fichier qui n’en est pas une, ou venu d’une version future, sans planter', () => {
    expect(() => lireSauvegarde('bonjour')).toThrow(SauvegardeIllisible);
    expect(() => lireSauvegarde('{"version": 99}')).toThrow(/plus récente/);
    const s = versSauvegarde(etatDeTest(), new Date());
    expect(() => lireSauvegarde(JSON.stringify({ ...s, flamme: -3 }))).toThrow(/Flamme/);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, equipe: [['licorne', 'avant', 0]] }))).toThrow(/équipe/);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, equipe: [['givre', 'avant', 0], ['azur', 'avant', 0]] }))).toThrow(/même case/);
  });

  it('compte l’absence depuis la dernière écriture ; une horloge qui recule compte pour zéro', () => {
    const s = versSauvegarde(etatDeTest(), new Date('2026-12-20T10:00:00Z'));
    expect(absenceDepuis(s, new Date('2026-12-20T13:30:00Z'))).toBe(3.5 * 3_600_000);
    expect(absenceDepuis(s, new Date('2026-12-19T10:00:00Z'))).toBe(0);
  });
});

describe('la Réserve pendant une courte absence (audit : 6 min, 0 Lueur ?)', () => {
  it('six minutes à l’étape 1-2 mettent six minutes de Lueur dans la Réserve, et un peu de Cire', () => {
    const p = { ...nouvellePartie(equipeDeDepart.map(([id]) => id), 5), franchies: 1, flamme: 2 };
    const { partie, resume } = calculerAbsence(p, equipeDeDepart, 6 * 60 * 1000);
    const parMinute = 10 * 1.08; // le rythme de l’étape 1-2
    expect(resume.lueur).toBeGreaterThanOrEqual(6 * parMinute - 1e-6);
    expect(partie.reserve.lueur).toBeCloseTo(resume.lueur, 6);
    expect(resume.cire).toBeGreaterThanOrEqual(1.5 - 1e-9);
  });
});

describe('les paliers du Registre rapprochés', () => {
  it('une ancienne partie qui en atteint déjà de nouveaux les reçoit au chargement, Cire comprise, une seule fois', () => {
    const s = versSauvegarde(etatDeTest(), new Date('2026-12-20T21:30:02Z'), '2026-12-20T14:58:11Z');
    // neuf entrées (quatre de l’état de test et cinq de plus), un seul palier payé sous l’ancienne règle (6 entrées)
    const plus = Object.fromEntries(['orage', 'aigle', 'flammeche', 'cobra', 'lames'].map((id) => [id, { eveil: 0, eclats: 0, variantes: [] }]));
    const ancienne = { ...s, collection: { ...s.collection, ...plus }, appels: { ...s.appels, paliers: 1 } };
    const n = Object.keys(ancienne.collection).length;
    const dus = APPEL.paliersDuRegistre.filter((p) => n >= p.entrees);
    const e = depuisSauvegarde(ancienne);
    expect(dus).toHaveLength(2);
    expect(e.partie.appels.paliers).toBe(2);
    expect(e.partie.cire).toBe(ancienne.monnaies.cire + dus.slice(1).reduce((t, p) => t + p.cire, 0));
    // relue, elle ne paie plus rien
    const relue = depuisSauvegarde(versSauvegarde(e, new Date('2026-12-20T21:31:00Z'), '2026-12-20T14:58:11Z'));
    expect(relue.partie.cire).toBe(e.partie.cire);
  });
});

describe('la migration vers la version 2 (l’Appel)', () => {
  it('garde les onze créatures d’avant, ajoute le cadeau de départ, et donne toujours la même graine', () => {
    const v2 = versSauvegarde(etatDeTest(), new Date('2026-12-20T21:30:02Z'), '2026-12-20T14:58:11Z');
    const { collection: _c, appels: _a, ...reste } = v2;
    const v1 = { ...reste, version: 1 };
    const lue = lireSauvegarde(JSON.stringify(v1));
    expect(lue.version).toBe(2);
    expect(Object.keys(lue.collection)).toHaveLength(11);
    // le cadeau, et les paliers des quatre et huit entrées que les onze atteignent déjà
    expect(lue.monnaies.cire).toBe(250 + 1000 + 100 + 200);
    expect(lue.appels.paliers).toBe(2);
    // l’équipe d’avant reste valide : toutes ses créatures sont dans la collection
    expect(() => depuisSauvegarde(lue)).not.toThrow();
    expect(lue.equipe.every(([id]) => lue.collection[id])).toBe(true);
    expect(lue.appels.total).toBe(0);
    expect(lireSauvegarde(JSON.stringify(v1)).appels.graine).toBe(lue.appels.graine);
  });

  it('refuse une équipe qui aligne une créature qu’on ne possède pas', () => {
    const s = versSauvegarde(etatDeTest(), new Date());
    expect(() => lireSauvegarde(JSON.stringify({ ...s, equipe: [['mante', 'avant', 0]] }))).toThrow(/équipe/);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, collection: { ...s.collection, licorne: { eveil: 0, eclats: 0, variantes: [] } } }))).toThrow(/licorne/);
    // un Éveil ou un compteur non entier est refusé à la lecture (il ferait planter les stats plus loin)
    expect(() => lireSauvegarde(JSON.stringify({ ...s, collection: { ...s.collection, rempart: { eveil: 2.5, eclats: 0, variantes: [] } } }))).toThrow(/Éveil/);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, appels: { ...s.appels, sansEpique: 1.5 } }))).toThrow(/Appels/);
  });

  it('garde l’apparence choisie, et refuse une apparence qu’on n’a pas trouvée', () => {
    const e = etatDeTest();
    e.partie = { ...e.partie, collection: { ...e.partie.collection, azur: { eveil: 1, eclats: 0, variantes: ['autre-lueur', 'prisme'], apparence: 'prisme' } } };
    const s = versSauvegarde(e, new Date('2026-12-20T21:30:02Z'));
    expect(depuisSauvegarde(lireSauvegarde(JSON.stringify(s))).partie.collection.azur).toEqual({ eveil: 1, eclats: 0, variantes: ['autre-lueur', 'prisme'], apparence: 'prisme' });
    // sans apparence, rien n’est écrit : les sauvegardes d’avant se relisent telles quelles
    expect('apparence' in s.collection.rempart!).toBe(false);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, collection: { ...s.collection, rempart: { eveil: 0, eclats: 0, variantes: [], apparence: 'prisme' } } }))).toThrow(/apparence/);
    expect(() => lireSauvegarde(JSON.stringify({ ...s, collection: { ...s.collection, rempart: { eveil: 0, eclats: 0, variantes: ['autre-lueur'], apparence: 'doree' } } }))).toThrow(/apparence/);
  });
});

describe('la Réserve', () => {
  it('se remplit au rythme de l’étape atteinte, 15 Cire par heure, jusqu’à son plafond', () => {
    let p = { ...nouvellePartie(), franchies: 5 };
    p = remplirLaReserve(p, 3_600_000, equilibrage.economie);
    expect(p.reserve.secondes).toBe(3600);
    expect(p.reserve.cire).toBeCloseTo(15);
    expect(p.reserve.lueur).toBeCloseTo(60 * 10 * 1.08 ** 5);
    p = remplirLaReserve(p, 20 * 3_600_000, equilibrage.economie);
    expect(p.reserve.secondes).toBe(plafondDeLaReserve(5));
    expect(plafondDeLaReserve(5)).toBe(8 * 3600);
    expect(plafondDeLaReserve(20)).toBe(10 * 3600);
  });

  it('la relève vide la Réserve dans les compteurs, et la remet à zéro', () => {
    let p = remplirLaReserve({ ...nouvellePartie(), cire: 0, franchies: 3 }, 7_200_000, equilibrage.economie);
    const avant = p.reserve.lueur;
    const r = releverLaReserve(p);
    p = r.etat;
    expect(r.lueur).toBe(Math.floor(avant));
    expect(p.lueur).toBe(Math.floor(avant));
    expect(p.cire).toBe(30);
    expect(p.reserve.secondes).toBe(0);
    expect(p.reserve.lueur).toBeLessThan(1);
  });
});

describe('le calcul hors ligne', () => {
  it('une nuit : la Réserve se remplit jusqu’au plafond, l’équipe avance puis s’arrête devant le Gardien', () => {
    const p = { ...nouvellePartie(), flamme: 18, franchies: 5 };
    const { partie, resume } = calculerAbsence(p, equipeDeDepart, 11 * 3_600_000);
    expect(resume.compte).toBe(8 * 3_600_000);
    expect(partie.reserve.secondes).toBe(8 * 3600);
    expect(resume.franchiesApres).toBeGreaterThan(5);
    expect(resume.franchiesApres).toBeLessThanOrEqual(9);
    // le Gardien de la lande (étape 10) n’est jamais tenté hors ligne
    expect(resume.arret === 'gardien' || resume.arret === 'echecs').toBe(true);
    // les gains vont dans la Réserve, les compteurs ne bougent pas
    expect(partie.lueur).toBe(p.lueur);
    expect(partie.cire).toBe(p.cire);
    expect(resume.lueur).toBeCloseTo(partie.reserve.lueur);
  });

  it('s’arrête après trois échecs de suite', () => {
    const p = { ...nouvellePartie(), flamme: 1, franchies: 25 };
    const { resume } = calculerAbsence(p, equipeDeDepart, 2 * 3_600_000);
    expect(resume.arret).toBe('echecs');
    expect(resume.combats).toBe(3);
  });

  it('moins de cinq minutes : la Réserve se remplit, aucun combat', () => {
    const { resume } = calculerAbsence(nouvellePartie(), equipeDeDepart, PAS_D_ABSENCE - 1000);
    expect(resume.combats).toBe(0);
    expect(resume.lueur).toBeGreaterThan(0);
  });

  it('est déterministe', () => {
    const p = { ...nouvellePartie(), flamme: 9, franchies: 3 };
    expect(calculerAbsence(p, equipeDeDepart, 5 * 3_600_000)).toEqual(calculerAbsence(p, equipeDeDepart, 5 * 3_600_000));
  });
});
