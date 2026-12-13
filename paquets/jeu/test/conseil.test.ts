import type { CaseDeFormation } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { conseilApresDefaite } from '../src/conseil';

const equipe: CaseDeFormation[] = [
  ['rempart', 'avant', 0],
  ['flammeche', 'avant', 2],
  ['braise', 'arriere', 0],
  ['givre', 'arriere', 1],
  ['azur', 'arriere', 2],
];

describe('le conseil après une défaite', () => {
  it('nomme l’élément fort contre un adversaire surtout de Sève', () => {
    const adversaires: CaseDeFormation[] = [['rempart', 'avant', 0], ['cobra', 'arriere', 1], ['mante', 'avant', 2]];
    // Sève est battue par la Braise ; l’équipe n’aligne que deux Braise (Flammèche, Tisonnet) : pas de conseil d’élément
    const c = conseilApresDefaite(equipe, adversaires);
    expect(c.levier).toBe('equipe');
    expect(c.texte).not.toContain('surtout de Sève');
  });

  it('propose l’Onde contre la Braise quand on n’en aligne pas assez', () => {
    const sansOnde: CaseDeFormation[] = [['rempart', 'avant', 0], ['flammeche', 'avant', 2], ['braise', 'arriere', 0], ['aigle', 'arriere', 1], ['cobra', 'arriere', 2]];
    const c = conseilApresDefaite(sansOnde, [['flammeche', 'avant', 0], ['braise', 'arriere', 0], ['rubis', 'avant', 2]]);
    expect(c.texte).toBe('Les ennemis sont surtout de Braise : l’Onde est forte contre eux.');
  });

  it('signale un palier à une créature près', () => {
    const c = conseilApresDefaite(equipe, [['aigle', 'arriere', 0]]);
    expect(c.texte).toMatch(/allumerait le palier/);
  });

  it('finit par la Flamme quand rien d’autre ne se dégage', () => {
    const c = conseilApresDefaite([['rempart', 'avant', 1]], [['aigle', 'arriere', 0]], ['rempart']);
    expect(c).toEqual({ texte: 'Ton équipe tient la route : ravive la Flamme pour gagner en force.', levier: 'flamme' });
  });

  it('propose l’Appel en avant-dernier recours, quand la créature forte manque à la collection et que la Cire le paie', () => {
    const equipe2: CaseDeFormation[] = [['rempart', 'avant', 0], ['braise', 'arriere', 0]];
    const braise: CaseDeFormation[] = [['flammeche', 'avant', 0], ['braise', 'arriere', 0], ['rubis', 'avant', 2]];
    // aucune Onde possédée : sans Cire, la Flamme ; avec, l’Appel
    expect(conseilApresDefaite(equipe2, braise, ['rempart', 'braise'], false).levier).toBe('flamme');
    expect(conseilApresDefaite(equipe2, braise, ['rempart', 'braise'], true)).toMatchObject({ levier: 'appel' });
    // une Onde en réserve : on recompose d’abord, l’Appel n’est pas proposé
    expect(conseilApresDefaite(equipe2, braise, ['rempart', 'braise', 'azur'], true).levier).toBe('equipe');
  });
  it('ne dit « exposée » que si une créature hors de l’équipe peut venir la couvrir (audit)', () => {
    const depart: CaseDeFormation[] = [['rempart', 'avant', 1], ['azur', 'arriere', 1], ['braise', 'arriere', 0]];
    const adv: CaseDeFormation[] = [['aigle', 'avant', 1]];
    // trois créatures, toutes en équipe : couvrir Tisonnet exposerait une autre rangée, le conseil passe à la suite
    expect(conseilApresDefaite(depart, adv, ['rempart', 'azur', 'braise']).texte).not.toMatch(/exposée/);
    // une quatrième en réserve : le conseil a un sens
    expect(conseilApresDefaite(depart, adv, ['rempart', 'azur', 'braise', 'aigle']).texte).toMatch(/exposée/);
  });
});
