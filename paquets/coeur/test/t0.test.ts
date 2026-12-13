import { describe, expect, it } from 'vitest';
import { simulerCombat, type Evenement, type FicheDeCombat, type Placement } from '../src/index';

/**
 * Les mécaniques nouvelles des 32 spéciales des stades 2 et 3 (étape T0),
 * chacune isolée dans un petit combat : volets « suite », frappes multiples,
 * enchaînement sur K.O., retrait de bonus et de statuts, condition sur un
 * statut, Riposte, Renvoi, Sursis, cibles nouvelles, case d’en face.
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
/** Une spéciale qui part au premier tour. */
const lanceur = (id: string, speciale: FicheDeCombat['speciale'], partiel: Partial<FicheDeCombat> = {}) =>
  fiche(id, { stats: { pv: 999, atq: 50, def: 30, vit: 300 }, speciale: { ...speciale, cout: 0 }, ...partiel });
const mannequin = (id: string, pv = 999, partiel: Partial<FicheDeCombat> = {}) => fiche(id, { stats: { pv, atq: 1, def: 30, vit: 1 }, ...partiel });
/** Les événements de la première action du lanceur, jusqu’à l’action suivante. */
function premiereAction(j: Evenement[], acteur: string): Evenement[] {
  const i = j.findIndex((e) => e.type === 'action' && e.acteur === acteur);
  const fin = j.findIndex((e, k) => k > i && e.type === 'action');
  return j.slice(i, fin < 0 ? undefined : fin);
}

describe('les mécaniques des stades 2 et 3', () => {
  it('suite : les autres volets jouent une fois chacun, chacun avec sa cible (Bobine relais)', () => {
    const b = lanceur('orage', { nom: 'Bobine relais', cout: 0, cible: 'autres_allies', effets: [{ type: 'energie', montant: 50 }], suite: [{ cible: 'tous_allies', effets: [{ type: 'bonus', stat: 'vit', pct: 15, tours: 2 }] }, { cible: 'colonne_avant_ennemie', effets: [{ type: 'degats', coef: 0.7 }] }] });
    const r = simulerCombat([en(b, 'arriere', 1), en(mannequin('a'), 'avant', 1)], [en(mannequin('x'), 'avant', 0), en(mannequin('y'), 'avant', 2), en(mannequin('z'), 'arriere', 1)], 1);
    const a = premiereAction(r.journal, 'joueur-arriere-1');
    expect(de(a, 'energie').map((e) => e.cible)).toContain('joueur-avant-1');
    expect(de(a, 'bonus').filter((e) => e.stat === 'vit')).toHaveLength(2);
    // l’arc frappe la colonne avant seulement
    expect(de(a, 'degats').map((e) => e.cible).sort()).toEqual(['adversaire-avant-0', 'adversaire-avant-2']);
  });

  it('frappes : sept frappes sur la cible ; ou chacune sur l’ennemi Marqué le plus faible (Ronde des quatre épées)', () => {
    const sept = lanceur('prisme', { nom: 'Sept éclats', cout: 0, cible: 'temperament', effets: [{ type: 'frappes', nombre: 7, coef: 0.45 }] });
    const r = simulerCombat([en(sept, 'avant', 1)], [en(mannequin('x'), 'avant', 1)], 2);
    expect(de(premiereAction(r.journal, 'joueur-avant-1'), 'degats')).toHaveLength(7);
    const ronde = lanceur('spectre', { nom: 'Ronde', cout: 0, cible: 'temperament', effets: [{ type: 'statut', statut: 'marque', tours: 2 }, { type: 'frappes', nombre: 4, coef: 0.6, vise: 'marque_moins_de_pv' }] }, { temperament: 'vaillant' });
    // la cible du Vaillant (devant, rangée 1) est marquée ; la plus faible non marquée n’est pas visée
    const r2 = simulerCombat([en(ronde, 'arriere', 1)], [en(mannequin('fort', 999), 'avant', 1), en(mannequin('faible', 100), 'arriere', 0)], 3);
    expect(new Set(de(premiereAction(r2.journal, 'joueur-arriere-1'), 'degats').map((e) => e.cible))).toEqual(new Set(['adversaire-avant-1']));
  });

  it('enchaîner : tant qu’il met K.O., il bondit sur l’ennemi le plus faible, trois fois au plus (Hallali)', () => {
    const loup = lanceur('loup', { nom: 'Hallali', cout: 0, cible: 'ennemi_moins_de_pv', effets: [{ type: 'degats', coef: 2 }, { type: 'enchainer', coef: 1.2, max: 3 }] }, { stats: { pv: 999, atq: 500, def: 30, vit: 300 } });
    const faibles = [0, 1, 2].map((k) => en(mannequin(`f${k}`, 20 + k), 'avant', k as 0 | 1 | 2));
    const r = simulerCombat([en(loup, 'avant', 1)], [...faibles, en(mannequin('dernier', 30), 'arriere', 0), en(mannequin('solide', 9999), 'arriere', 1)], 4);
    const a = premiereAction(r.journal, 'joueur-avant-1');
    // 1 coup + 3 bonds, quatre K.O. ; le solide n’est pas touché
    expect(de(a, 'degats')).toHaveLength(4);
    expect(de(a, 'ko')).toHaveLength(4);
    expect(de(a, 'degats').some((e) => e.cible === 'adversaire-arriere-1')).toBe(false);
  });

  it('retirer bonus : la cible perd ses bonus et son Bouclier, garde ses malus ; et 30 d’énergie (Crochets d’acier)', () => {
    const cobra = lanceur('cobra', { nom: 'Crochets', cout: 0, cible: 'temperament', effets: [{ type: 'retirer_bonus' }, { type: 'energie', montant: -30 }] }, { stats: { pv: 999, atq: 50, def: 30, vit: 10 } });
    // la cible se donne d’abord un bonus et un Bouclier (elle joue avant)
    const garde = fiche('garde', { stats: { pv: 999, atq: 1, def: 30, vit: 500 }, base: { nom: 'Garde', cible: 'soi', effets: [{ type: 'bonus', stat: 'def', pct: 50, tours: 5 }, { type: 'bouclier', pct: 20 }, { type: 'energie', montant: 80 }, { type: 'statut', statut: 'regeneration', tours: 5 }, { type: 'renvoi', pct: 20, duree: 5 }] } });
    const r = simulerCombat([en({ ...cobra, speciale: { ...cobra.speciale, cout: 0 } }, 'arriere', 1)], [en(garde, 'avant', 1)], 5);
    const a = premiereAction(r.journal, 'joueur-arriere-1');
    expect(de(a, 'bouclier').at(-1)!.bouclier).toBe(0);
    // ses statuts favorables tombent aussi (décidé le 12 décembre : « ça enlève tout »)
    expect(de(a, 'statut_fin').map((e) => e.statut).sort()).toEqual(['regeneration', 'renvoi']);
    const energie = de(a, 'energie').filter((e) => e.cible === 'adversaire-avant-1').at(-1)!;
    expect(energie.energie).toBeGreaterThanOrEqual(0);
  });

  it('si statut : Brûlure à tous si la cible brûlait, sinon à elle et ses voisins (Crinière ardente)', () => {
    const criniere = { nom: 'Crinière', cout: 0, cible: 'temperament' as const, effets: [{ type: 'si_statut' as const, statut: 'brulure' as const, alors: [{ type: 'sur' as const, cible: 'tous_ennemis' as const, effets: [{ type: 'statut' as const, statut: 'brulure' as const, tours: 2 }] }], sinon: [{ type: 'statut' as const, statut: 'brulure' as const, tours: 2 }] }] };
    const ennemis = [en(mannequin('a'), 'avant', 1), en(mannequin('b'), 'arriere', 0), en(mannequin('c'), 'arriere', 2)];
    const sans = simulerCombat([en(lanceur('d', criniere), 'avant', 1)], ennemis, 6);
    expect(de(premiereAction(sans.journal, 'joueur-avant-1'), 'statut')).toHaveLength(1);
    // la cible brûle déjà : un complice l’embrase d’abord
    const allumeur = fiche('allumeur', { stats: { pv: 999, atq: 1, def: 30, vit: 900 }, base: { nom: 'Étincelle', cible: 'temperament', effets: [{ type: 'statut', statut: 'brulure', tours: 3 }] } });
    const avec = simulerCombat([en(lanceur('d', criniere), 'avant', 1), en(allumeur, 'arriere', 1)], ennemis, 6);
    expect(de(premiereAction(avec.journal, 'joueur-avant-1'), 'statut')).toHaveLength(3);
  });

  it('si statut lu au lancement : sur une cible qui ne brûlait pas, le coup ne profite pas de la Brûlure posée après (Crinière ardente)', () => {
    const criniere = { nom: 'Crinière', cout: 0, cible: 'temperament' as const, effets: [{ type: 'degats' as const, coef: 2.4 }, { type: 'si_statut' as const, statut: 'brulure' as const, alors: [{ type: 'sur' as const, cible: 'tous_ennemis' as const, effets: [{ type: 'statut' as const, statut: 'brulure' as const, tours: 2 }] }], sinon: [{ type: 'statut' as const, statut: 'brulure' as const, tours: 2 }] }] };
    const souffle = { nom: 'Souffle', type: 'bonus_contre_statut' as const, statut: 'brulure' as const, pct: 20 };
    const coup = (passif?: typeof souffle) => {
      const r = simulerCombat([en(lanceur('d', criniere, passif ? { passif } : {}), 'avant', 1)], [en(mannequin('a', 5000), 'avant', 1)], 14);
      return de(premiereAction(r.journal, 'joueur-avant-1'), 'degats')[0]!.montant;
    };
    expect(coup(souffle)).toBe(coup());
  });

  it('Riposte : qui le frappe, même à distance, reçoit le statut, tant qu’elle dure (Forge vivante)', () => {
    const forge = lanceur('forge', { nom: 'Forge', cout: 0, cible: 'soi', effets: [{ type: 'riposte', statut: 'brulure', tours: 2, duree: 3 }] }, { stats: { pv: 9999, atq: 1, def: 30, vit: 300 } });
    const tireur = fiche('tireur', { stats: { pv: 999, atq: 30, def: 30, vit: 100 }, portee: 'distance' });
    const r = simulerCombat([en(forge, 'avant', 1)], [en(tireur, 'arriere', 1)], 7);
    const i = r.journal.findIndex((e) => e.type === 'degats' && e.cible === 'joueur-avant-1');
    expect(r.journal.slice(i, i + 4).some((e) => e.type === 'statut' && e.statut === 'brulure' && e.cible === 'adversaire-arriere-1')).toBe(true);
  });

  it('Renvoi : une part des dégâts de contact revient à l’attaquant, rien à distance (Dos d’épines)', () => {
    const dos = lanceur('dos', { nom: 'Dos', cout: 0, cible: 'soi', effets: [{ type: 'renvoi', pct: 20, duree: 3 }] }, { stats: { pv: 9999, atq: 1, def: 30, vit: 300 } });
    const contact = fiche('contact', { stats: { pv: 999, atq: 80, def: 30, vit: 100 }, portee: 'contact' });
    const r = simulerCombat([en(dos, 'avant', 1)], [en(contact, 'avant', 1)], 8);
    const coup = r.journal.find((e) => e.type === 'degats' && e.cible === 'joueur-avant-1') as Extract<Evenement, { type: 'degats' }>;
    const renvoi = r.journal.find((e) => e.type === 'degats' && e.cible === 'adversaire-avant-1') as Extract<Evenement, { type: 'degats' }>;
    expect(renvoi.montant).toBe(Math.max(1, Math.round(coup.montant * 0.2)));
    const tireur = fiche('tireur', { stats: { pv: 999, atq: 80, def: 30, vit: 100 }, portee: 'distance' });
    const r2 = simulerCombat([en(dos, 'avant', 1)], [en(tireur, 'arriere', 1)], 8);
    expect(r2.journal.some((e) => e.type === 'degats' && e.cible === 'adversaire-arriere-1')).toBe(false);
  });

  it('Sursis : une fois, au lieu de tomber, il reste à 1 PV et récupère 30 % de ses PV max (Veille éternelle)', () => {
    // la spéciale part une seule fois : 100 d’énergie au départ, puis plus assez avant la fin du combat
    const veille = fiche('veille', { stats: { pv: 100, atq: 1, def: 1, vit: 110 }, speciale: { nom: 'Veille', cout: 100, cible: 'soi', effets: [{ type: 'sursis', pct: 30, duree: 3 }] }, passif: { nom: 'Prête', type: 'energie_initiale', montant: 100 } });
    const brute = fiche('brute', { stats: { pv: 9999, atq: 400, def: 30, vit: 100 } });
    const r = simulerCombat([en(veille, 'avant', 1)], [en(brute, 'avant', 1)], 9);
    const i = r.journal.findIndex((e) => e.type === 'passif' && e.nom === 'Sursis');
    expect(i).toBeGreaterThan(0);
    const soin = r.journal.slice(i).find((e) => e.type === 'soin') as Extract<Evenement, { type: 'soin' }>;
    expect(soin.pv).toBe(1 + 30);
    // une fois seulement : le coup suivant le met K.O.
    expect(de(r.journal, 'passif').filter((e) => e.nom === 'Sursis')).toHaveLength(1);
    expect(de(r.journal, 'ko').map((e) => e.cible)).toContain('joueur-avant-1');
  });

  it('cibles nouvelles : en face, deux alliés les plus blessés, l’autre ennemi à la plus haute ATQ, lui et l’allié derrière lui', () => {
    // Éclats de verglas : la cible et l’ennemi de la même rangée dans l’autre colonne
    const verglas = lanceur('givre', { nom: 'Verglas', cout: 0, cible: 'temperament', effets: [{ type: 'degats', coef: 1 }, { type: 'autour', zone: 'en_face', effets: [{ type: 'degats', coef: 1 }] }] });
    const r = simulerCombat([en(verglas, 'arriere', 1)], [en(mannequin('a'), 'avant', 1), en(mannequin('b'), 'arriere', 1), en(mannequin('c'), 'arriere', 0)], 10);
    expect(de(premiereAction(r.journal, 'joueur-arriere-1'), 'degats').map((e) => e.cible).sort()).toEqual(['adversaire-arriere-1', 'adversaire-avant-1']);
    // Double faux : la plus haute ATQ, puis l’autre plus haute ATQ, Garde ignorée
    const faux = lanceur('mante', { nom: 'Faux', cout: 0, cible: 'ennemi_plus_forte_atq', effets: [{ type: 'degats', coef: 1 }, { type: 'sur', cible: 'autre_ennemi_plus_forte_atq', effets: [{ type: 'degats', coef: 1 }] }] }, { portee: 'contact' });
    const fort = (id: string, atq: number) => fiche(id, { stats: { pv: 999, atq, def: 30, vit: 1 } });
    const r2 = simulerCombat([en(faux, 'avant', 1)], [en(fort('devant', 1), 'avant', 1), en(fort('a', 90), 'arriere', 0), en(fort('b', 70), 'arriere', 2)], 11);
    expect(de(premiereAction(r2.journal, 'joueur-avant-1'), 'degats').map((e) => e.cible)).toEqual(['adversaire-arriere-0', 'adversaire-arriere-2']);
    // Bastion vivant : lui et l’allié derrière lui
    const bastion = lanceur('rempart', { nom: 'Bastion', cout: 0, cible: 'soi_et_allie_derriere', effets: [{ type: 'bonus', stat: 'def', pct: 40, tours: 3 }] });
    const r3 = simulerCombat([en(bastion, 'avant', 1), en(mannequin('derriere'), 'arriere', 1), en(mannequin('ailleurs'), 'arriere', 0)], [en(mannequin('x'), 'avant', 1)], 12);
    expect(de(premiereAction(r3.journal, 'joueur-avant-1'), 'bonus').map((e) => e.cible).sort()).toEqual(['joueur-arriere-1', 'joueur-avant-1']);
  });

  it('rebond avec cumuls : le coefficient monte avec la Danse des lames comptée au lancement (Lames en cascade)', () => {
    const lames = lanceur('lames', { nom: 'Cascade', cout: 0, cible: 'temperament', effets: [{ type: 'degats', coef: 1 }, { type: 'rebond', nombre: 4, coef: 0.7, parCumul: 0.1 }] });
    const r = simulerCombat([en(lames, 'avant', 1)], [en(mannequin('a'), 'avant', 1), en(mannequin('b'), 'avant', 0), en(mannequin('c'), 'avant', 2)], 13);
    expect(de(premiereAction(r.journal, 'joueur-avant-1'), 'degats')).toHaveLength(3);
  });
});
