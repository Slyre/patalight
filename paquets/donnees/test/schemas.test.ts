import { describe, expect, it } from 'vitest';
import { chapitre1, chapitres, creatures, formes, lot3, squelettes, verifierDonnees } from '../src/index';

describe('les données', () => {
  it('passent toutes les schémas et les références croisées', () => {
    expect(verifierDonnees({ creatures, chapitres, squelettes, formes })).toEqual([]);
    // le lot 3 est en jeu, avec ses squelettes
    expect(lot3.every((c) => creatures.includes(c) && squelettes[c.id])).toBe(true);
  });

  it('le lot 4 et les 32 formes des stades 2 et 3 passent les schémas, et chaque lignée a ses deux formes', () => {
    expect(verifierDonnees({ creatures, chapitres: [], squelettes: {}, formes })).toEqual([]);
    expect(formes).toHaveLength(32);
    // une forme sans lignée, ou une lignée sans stade 3, est relevée
    const e = verifierDonnees({ creatures, chapitres: [], squelettes: {}, formes: formes.filter((f) => f.id !== 'braise-s3').concat([{ ...formes[0]!, id: 'licorne-s2', lignee: 'licorne' }]) });
    expect(e).toContain('licorne-s2 : lignée inconnue « licorne »');
    expect(e).toContain('braise : il manque son stade 3');
  });

  it('refusent une étape qui cite une créature inconnue', () => {
    const faux = { ...chapitre1, etapes: [{ ...chapitre1.etapes[0]!, adversaires: [['licorne', 'avant', 0]] }] };
    expect(verifierDonnees({ creatures, chapitres: [faux], squelettes: {} })).toContain(`${chapitre1.nom} · ${chapitre1.etapes[0]!.nom} : créature inconnue « licorne »`);
  });

  it('refusent un statut qui n’existe pas et un calque de trop', () => {
    const c = JSON.parse(JSON.stringify(creatures[0])) as { base: { effets: unknown[] } };
    c.base.effets = [{ type: 'statut', statut: 'gel', tours: 1 }];
    const e = verifierDonnees({ creatures: [c, ...creatures.slice(1)], chapitres: [], squelettes: { flammeche: { calques: 2, pieces: [{ calque: [3], preset: 'respiration' }] } } });
    expect(e.some((l) => l.includes('base.effets.0.statut'))).toBe(true);
    expect(e.some((l) => l.includes('calque 3 au-delà des 2 calques'))).toBe(true);
  });
});
