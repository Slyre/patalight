import { coutDeLaFlamme, lueurParMinute, statsAuNiveau } from '@patalight/coeur';
import { equilibrage } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';

/**
 * Le cœur et les données, branchés ensemble comme le fait le jeu :
 * les constantes du fichier d'équilibrage redonnent les chiffres du plan.
 */
describe('cœur et données ensemble', () => {
  it('redonne la fiche du n° 3 avec les constantes du fichier', () => {
    const s = statsAuNiveau({ pv: 180, atq: 36, def: 60, vit: 92 }, 'commune', 23, 2, equilibrage.stats);
    expect([Math.round(s.pv), Math.round(s.atq), Math.round(s.def), s.vit]).toEqual([590, 118, 197, 92]);
  });

  it('redonne les repères de l’économie', () => {
    expect(Math.round(lueurParMinute(26, equilibrage.economie))).toBe(74);
    expect(Math.round(coutDeLaFlamme(12, equilibrage.economie))).toBe(185);
  });
});
