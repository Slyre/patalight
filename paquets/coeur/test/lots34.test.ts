import { describe, expect, it } from 'vitest';
import { simulerCombat, type Evenement, type FicheDeCombat, type Placement } from '../src/index';

/**
 * Les mécaniques que les lots 3 et 4 ajoutent au moteur (étape C2), chacune
 * isolée dans un petit combat : Haute tension, Dernier rempart, Meute, Danse
 * des lames, rebond, critique garanti sous 50 % de PV, Réduction des dégâts,
 * effets sur « les autres alliés ».
 */

function fiche(id: string, partiel: Partial<FicheDeCombat> = {}): FicheDeCombat {
  return {
    id,
    nom: id,
    element: 'braise',
    famille: 'follets',
    role: 'assaillant',
    portee: 'distance',
    temperament: 'vaillant',
    stats: { pv: 300, atq: 50, def: 30, vit: 100 },
    base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    speciale: { nom: 'Rien', cout: 999, cible: 'soi', effets: [{ type: 'energie', montant: 1 }] },
    ...partiel,
  };
}
const en = (f: FicheDeCombat, colonne: 'avant' | 'arriere', rangee: 0 | 1 | 2): Placement => ({ fiche: f, colonne, rangee });
const de = <T extends Evenement['type']>(j: Evenement[], t: T) => j.filter((e): e is Extract<Evenement, { type: T }> => e.type === t);
const mannequins = (n: number, pv = 300): Placement[] => [0, 1, 2].slice(0, n).map((r) => en(fiche(`m${r}`, { stats: { pv, atq: 1, def: 30, vit: 10 } }), 'avant', r as 0 | 1 | 2));

describe('les mécaniques des lots 3 et 4', () => {
  it('Haute tension : au début, les alliés adjacents (voisins et case d’en face) gagnent 30 d’énergie', () => {
    const orage = fiche('orage', { passif: { nom: 'Haute tension', type: 'energie_adjacents_debut', montant: 30 } });
    const r = simulerCombat([en(orage, 'arriere', 1), en(fiche('a'), 'arriere', 0), en(fiche('b'), 'avant', 1), en(fiche('c'), 'avant', 0)], mannequins(1), 1);
    const i = r.journal.findIndex((e) => e.type === 'passif' && e.nom === 'Haute tension');
    expect(i).toBeGreaterThan(0);
    const gagnes = r.journal.slice(i + 1, i + 3).map((e) => (e as { cible: string }).cible).sort();
    // a (voisin) et b (en face) ; c n'est ni l'un ni l'autre
    expect(gagnes).toEqual(['joueur-arriere-0', 'joueur-avant-1']);
  });

  it('Dernier rempart : une seule fois, sous 50 % de PV, un Bouclier de 25 % des PV max', () => {
    const paladin = fiche('paladin', { stats: { pv: 1000, atq: 1, def: 10, vit: 10 }, passif: { nom: 'Dernier rempart', type: 'bouclier_sous_seuil', seuil: 50, pct: 25 } });
    const brute = fiche('brute', { stats: { pv: 9999, atq: 120, def: 30, vit: 200 } });
    const r = simulerCombat([en(paladin, 'avant', 1)], [en(brute, 'avant', 1)], 2);
    const passifs = de(r.journal, 'passif').filter((p) => p.nom === 'Dernier rempart');
    expect(passifs).toHaveLength(1);
    const i = r.journal.indexOf(passifs[0]!);
    const coup = r.journal.slice(0, i).reverse().find((e) => e.type === 'degats') as Extract<Evenement, { type: 'degats' }>;
    expect(coup.pv).toBeLessThan(500);
    expect((r.journal[i + 1] as Extract<Evenement, { type: 'bouclier' }>).bouclier).toBe(250);
  });

  it('Meute : 25 d’énergie à chaque ennemi qui tombe, même sous les coups d’un autre', () => {
    const loup = fiche('loup', { stats: { pv: 999, atq: 1, def: 30, vit: 1 }, passif: { nom: 'Meute', type: 'energie_par_ko_ennemi', montant: 25 } });
    const tueur = fiche('tueur', { stats: { pv: 999, atq: 400, def: 30, vit: 300 } });
    const r = simulerCombat([en(loup, 'avant', 0), en(tueur, 'avant', 1)], mannequins(3, 50), 3);
    expect(de(r.journal, 'ko')).toHaveLength(3);
    expect(de(r.journal, 'passif').filter((p) => p.nom === 'Meute')).toHaveLength(3);
  });

  it('Danse des lames : +10 de VIT, et +15 % d’ATQ par K.O. qu’il inflige, trois fois au plus', () => {
    const lames = fiche('lames', { stats: { pv: 9999, atq: 300, def: 30, vit: 100 }, passif: { nom: 'Danse des lames', type: 'danse_des_lames', vit: 10, atqParKo: 15, max: 3 } });
    const cibles = [0, 1, 2].map((r) => en(fiche(`m${r}`, { stats: { pv: 20, atq: 1, def: 1, vit: 1 } }), 'avant', r as 0 | 1 | 2));
    const autres = [0, 1].map((r) => en(fiche(`n${r}`, { stats: { pv: 20, atq: 1, def: 1, vit: 1 } }), 'arriere', r as 0 | 1 | 2));
    const r = simulerCombat([en(lames, 'avant', 1)], [...cibles, ...autres], 4);
    expect(de(r.journal, 'ko')).toHaveLength(5);
    const bonus = de(r.journal, 'bonus').filter((b) => b.cible === 'joueur-avant-1');
    expect(bonus).toHaveLength(3);
    expect(bonus.every((b) => b.pct === 15)).toBe(true);
  });

  it('Rebond : 1,4 × ATQ sur la cible, puis 0,6 × ATQ sur deux autres ennemis, cible exclue', () => {
    const lames = fiche('lames', { stats: { pv: 999, atq: 60, def: 30, vit: 200 } });
    lames.base = { nom: 'Double entaille', cible: 'temperament', effets: [{ type: 'degats', coef: 1.4 }, { type: 'rebond', nombre: 2, coef: 0.6 }] };
    const r = simulerCombat([en(lames, 'avant', 1)], mannequins(3, 5000), 5);
    const premiers = de(r.journal, 'degats').slice(0, 3);
    expect(new Set(premiers.map((d) => d.cible)).size).toBe(3);
    expect(premiers[1]!.montant).toBeLessThan(premiers[0]!.montant);
  });

  it('Critique garanti sous 50 % des PV de la cible (Curée), et pas au-dessus', () => {
    const loup = fiche('loup', { stats: { pv: 999, atq: 50, def: 30, vit: 200 } });
    loup.base = { nom: 'Curée', cible: 'temperament', effets: [{ type: 'degats', coef: 1, critiqueSous: 0.5 }] };
    const r = simulerCombat([en(loup, 'avant', 1)], [en(fiche('cible', { stats: { pv: 400, atq: 1, def: 30, vit: 1 } }), 'avant', 1)], 6);
    for (const [i, d] of de(r.journal, 'degats').entries()) {
      const avant = i === 0 ? 400 : de(r.journal, 'degats')[i - 1]!.pv;
      if (avant / 400 < 0.5) expect(d.critique).toBe(true);
    }
  });

  it('Réduction des dégâts : −25 % pendant 2 tours, puis plein tarif', () => {
    const paladin = fiche('paladin', { stats: { pv: 9999, atq: 1, def: 50, vit: 1 } });
    paladin.base = { nom: 'Rempart doré', cible: 'soi', effets: [{ type: 'reduction', pct: 25, tours: 2 }, { type: 'soin_pct', pct: 15 }] };
    const frappeur = fiche('f', { stats: { pv: 9999, atq: 50, def: 30, vit: 100 } });
    const r = simulerCombat([en(paladin, 'avant', 1)], [en(frappeur, 'avant', 1)], 7);
    expect(de(r.journal, 'bonus').some((b) => b.stat === 'reduction' && b.pct === 25)).toBe(true);
    const coups = de(r.journal, 'degats').filter((d) => d.cible === 'joueur-avant-1' && !d.critique && d.avantage === 1).map((d) => d.montant);
    expect(Math.min(...coups)).toBeLessThan(Math.max(...coups));
  });

  it('« Aux autres alliés » et « à toute l’équipe » dans la même capacité (Surcharge)', () => {
    const orage = fiche('orage', { stats: { pv: 999, atq: 50, def: 30, vit: 300 } });
    orage.speciale = { nom: 'Surcharge', cout: 0, cible: 'soi', effets: [{ type: 'sur', cible: 'autres_allies', effets: [{ type: 'energie', montant: 50 }] }, { type: 'sur', cible: 'tous_allies', effets: [{ type: 'bonus', stat: 'vit', pct: 15, tours: 2 }] }] } as FicheDeCombat['speciale'];
    const r = simulerCombat([en(orage, 'arriere', 1), en(fiche('a'), 'avant', 0), en(fiche('b'), 'avant', 2)], mannequins(1, 99999), 8);
    const debut = r.journal.findIndex((e) => e.type === 'action' && e.nom === 'Surcharge');
    const fin = r.journal.findIndex((e, k) => k > debut && e.type === 'tour');
    const suite = r.journal.slice(debut, fin);
    const energie = suite.filter((e) => e.type === 'energie' && e.energie >= 50).map((e) => (e as { cible: string }).cible);
    expect(energie).toEqual(['joueur-avant-0', 'joueur-avant-2']);
    expect(suite.filter((e) => e.type === 'bonus')).toHaveLength(3);
  });
});
