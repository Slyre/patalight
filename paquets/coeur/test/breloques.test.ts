import { describe, expect, it } from 'vitest';
import { breloquesLibres, finirCombat, nouvellePartie, porterBreloque, primeDeLEtape, simulerCombat, type EtatDePartie, type Evenement, type FicheDeCombat, type Placement } from '../src/index';

/** Les huit breloques (section 4.10, étape U), chacune isolée dans un petit combat. */

function fiche(id: string, partiel: Partial<FicheDeCombat> = {}): FicheDeCombat {
  return {
    id,
    nom: id,
    element: 'braise',
    famille: 'follets',
    role: 'assaillant',
    portee: 'distance',
    temperament: 'vaillant',
    stats: { pv: 3000, atq: 50, def: 30, vit: 100 },
    base: { nom: 'Coup', cible: 'temperament', effets: [{ type: 'degats', coef: 1 }] },
    speciale: { nom: 'Rien', cout: 999, cible: 'soi', effets: [{ type: 'energie', montant: 1 }] },
    ...partiel,
  };
}
const en = (f: FicheDeCombat, colonne: 'avant' | 'arriere' = 'avant', rangee: 0 | 1 | 2 = 0): Placement => ({ fiche: f, colonne, rangee });
const de = <T extends Evenement['type']>(j: Evenement[], t: T) => j.filter((e): e is Extract<Evenement, { type: T }> => e.type === t);
const duel = (a: FicheDeCombat, b: FicheDeCombat) => simulerCombat([en(a)], [en(b)], 7).journal;

describe('les breloques en combat', () => {
  it('Mèche tressée : 20 d’énergie au départ ; Grelot : Provocation 1 tour au départ', () => {
    const j = duel(fiche('j', { breloque: 'meche' }), fiche('a', { breloque: 'grelot' }));
    const debut = j.find((e) => e.type === 'debut') as Extract<Evenement, { type: 'debut' }>;
    expect(debut.unites.find((u) => u.fiche === 'j')!.energie).toBe(20);
    expect(de(j, 'passif').map((e) => e.nom)).toEqual(expect.arrayContaining(['Mèche tressée', 'Grelot']));
    expect(de(j, 'statut').find((e) => e.statut === 'provocation')?.tours).toBe(1);
  });

  it('Verre fumé : moins de dégâts reçus ; Loupe : plus de critiques ; Ressort : joue plus tôt', () => {
    const sans = de(duel(fiche('j'), fiche('a')), 'degats').filter((e) => e.cible.includes('joueur'));
    const avec = de(duel(fiche('j', { breloque: 'verre' }), fiche('a')), 'degats').filter((e) => e.cible.includes('joueur'));
    expect(avec[0]!.montant).toBeLessThan(sans[0]!.montant);
    const critiques = (b?: FicheDeCombat['breloque']) =>
      Array.from({ length: 40 }, (_, g) => de(simulerCombat([en(fiche('j', b ? { breloque: b } : {}))], [en(fiche('a'))], g).journal, 'degats').filter((e) => e.source.includes('joueur') && e.critique).length).reduce((t, n) => t + n, 0);
    expect(critiques('loupe')).toBeGreaterThan(critiques());
    // à VIT égale, le Ressort fait jouer le joueur le premier
    const j = duel(fiche('j', { breloque: 'ressort' }), fiche('a'));
    expect((j.find((e) => e.type === 'action') as Extract<Evenement, { type: 'action' }>).acteur).toContain('joueur');
  });

  it('Briquet : la première attaque seulement brûle ; Éteignoir : chaque attaque retire 10 d’énergie', () => {
    const j = duel(fiche('j', { breloque: 'briquet', stats: { pv: 3000, atq: 50, def: 30, vit: 300 } }), fiche('a'));
    expect(de(j, 'statut').filter((e) => e.statut === 'brulure' && e.cible.includes('adversaire'))).toHaveLength(1);
    const k = duel(fiche('j', { breloque: 'eteignoir', stats: { pv: 3000, atq: 50, def: 30, vit: 100 } }), fiche('a', { stats: { pv: 3000, atq: 50, def: 30, vit: 300 } }));
    // l'adversaire, plus rapide, gagne de l'énergie en frappant ; chaque coup du joueur lui en reprend
    const coups = de(k, 'degats').filter((e) => e.source.includes('joueur')).length;
    const baisses = de(k, 'energie').filter((e, i) => e.cible.includes('adversaire') && i > 0).length;
    expect(coups).toBeGreaterThan(0);
    expect(baisses).toBeGreaterThan(0);
  });

  it('Éteignoir : une fois par attaque et par cible, même quand l’attaque frappe plusieurs fois', () => {
    const multi = fiche('j', {
      breloque: 'eteignoir',
      stats: { pv: 3000, atq: 50, def: 30, vit: 50 },
      speciale: { nom: 'Rafale', cout: 0, cible: 'temperament', effets: [{ type: 'frappes', nombre: 4, coef: 0.2 }] },
    });
    // l'adversaire part avec 60 d'énergie et ne la dépense pas
    const cible = fiche('a', { stats: { pv: 3000, atq: 1, def: 30, vit: 1 }, passif: { nom: 'Affût', type: 'energie_initiale', montant: 60 } });
    const j = simulerCombat([en(multi)], [en(cible)], 3).journal;
    const i = j.findIndex((e) => e.type === 'action');
    const fin = j.findIndex((e, k) => k > i && e.type === 'action');
    const action = j.slice(i, fin);
    expect(de(action, 'degats').filter((e) => e.source.includes('joueur')).length).toBe(4);
    const energies = de(action, 'energie').filter((e) => e.cible.includes('adversaire')).map((e) => e.energie);
    // 60, +1 par coup reçu… mais un seul retrait de 10
    expect(Math.min(...energies)).toBeGreaterThanOrEqual(50);
  });

  it('Fiole de rosée : 3 % des PV max au début de son tour, une fois blessé', () => {
    const j = duel(fiche('j', { breloque: 'fiole' }), fiche('a'));
    const soins = de(j, 'soin').filter((e) => e.cible.includes('joueur'));
    expect(soins.length).toBeGreaterThan(0);
    // 3 % de 3 000, sans dépasser ce qui manque
    expect(soins.every((e) => e.montant > 0 && e.montant <= 90)).toBe(true);
    expect(Math.max(...soins.map((e) => e.montant))).toBe(90);
  });
});

describe('l’inventaire des breloques', () => {
  it('un Gardien en donne une à sa première défaite, une seule fois', () => {
    let p = { ...nouvellePartie(['braise', 'azur'], 3), franchies: 9 };
    const prime = primeDeLEtape(p, true, { lueurParMinuteBase: 10, croissanceParEtape: 0.1, coutFlammeBase: 10, croissanceFlamme: 1.1 } as never);
    expect(prime.breloque).toBe('meche');
    p = finirCombat(p, 9, true, 10, 30, prime);
    expect(p.breloques?.meche).toBe(1);
    p = finirCombat(p, 9, true, 10, 30, prime);
    expect(p.breloques?.meche).toBe(1);
  });

  it('un exemplaire se porte par une seule créature ; l’échanger est libre', () => {
    let p: EtatDePartie = { ...nouvellePartie(['braise', 'azur'], 3), breloques: { verre: 1 } };
    p = porterBreloque(p, 'braise', 'verre');
    expect(p.collection.braise!.breloque).toBe('verre');
    expect(breloquesLibres(p, 'verre')).toBe(0);
    // le second porteur n'en a pas : rien ne change
    expect(porterBreloque(p, 'azur', 'verre')).toBe(p);
    p = porterBreloque(p, 'braise', null);
    expect(p.collection.braise!.breloque).toBeUndefined();
    p = porterBreloque(p, 'azur', 'verre');
    expect(p.collection.azur!.breloque).toBe('verre');
    // une sorte qu'on n'a pas
    expect(porterBreloque(p, 'braise', 'loupe')).toBe(p);
  });
});
