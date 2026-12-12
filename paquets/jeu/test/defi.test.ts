import { nouvellePartie } from '@patalight/coeur';
import { creatures } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { CONTRAINTES, DEFI, defiDeLaSemaine, defiOuvert, empechement, flammeDuDefi, formationsDuDefi, releverLeDefi, semaineDe, stadeDuDefi } from '../src/defi';

describe('le défi de la semaine (étape U)', () => {
  it('se déduit de la semaine seule : même semaine, même défi ; les semaines changent de contrainte et de breloque', () => {
    const lundi = Date.UTC(2026, 11, 14, 0, 0, 1);
    expect(semaineDe(lundi)).toBe(semaineDe(Date.UTC(2026, 11, 20, 23, 59, 59)));
    expect(semaineDe(lundi)).toBe(semaineDe(Date.UTC(2026, 11, 13, 23, 59, 59)) + 1);
    const a = defiDeLaSemaine(semaineDe(lundi));
    expect(defiDeLaSemaine(a.semaine)).toEqual(a);
    expect(new Set(a.adversaires.map(([id]) => id)).size).toBe(a.contrainte.cle === 'trois' ? 3 : 5);
    const b = defiDeLaSemaine(a.semaine + 1);
    expect(b.contrainte.cle).not.toBe(a.contrainte.cle);
    expect(b.breloque).not.toBe(a.breloque);
  });

  it('chaque contrainte refuse ce qu’elle doit refuser', () => {
    const d = (id: string) => creatures.find((c) => c.id === id)!;
    const c = Object.fromEntries(CONTRAINTES.map((x) => [x.cle, x]));
    expect(c.sans_guerisseur!.respectee([d('braise'), d('azur')])).toBe(d('azur').role !== 'guerisseur');
    expect(c.trois!.respectee([d('braise'), d('azur'), d('rempart'), d('givre')])).toBe(false);
    expect(c.une_famille!.respectee([d('orage'), d('spectre')])).toBe(d('orage').famille === d('spectre').famille);
    expect(c.communes_rares!.respectee([d('orage')])).toBe(false);
    const defi = { ...defiDeLaSemaine(1), contrainte: c.trois! };
    expect(empechement(defi, [['braise', 'avant', 0], ['azur', 'avant', 1], ['rempart', 'avant', 2], ['givre', 'arriere', 0]])).toMatch(/ne respecte pas la contrainte « Trois créatures »/);
    expect(empechement(defi, [['braise', 'avant', 0]])).toBeNull();
  });

  it('s’ouvre après le dernier Gardien ; la prime ne vient qu’une fois par semaine', () => {
    const p = { ...nouvellePartie(['braise', 'azur'], 3), franchies: 29 };
    expect(defiOuvert(p)).toBe(false);
    expect(defiOuvert({ ...p, franchies: 30 })).toBe(true);
    const defi = defiDeLaSemaine(2900);
    const une = releverLeDefi(p, defi);
    expect(une.cire).toBe(p.cire + DEFI.cire);
    expect(une.breloques?.[defi.breloque]).toBe(1);
    expect(releverLeDefi(une, defi)).toBe(une);
    // la semaine suivante, de nouveau
    expect(releverLeDefi(une, defiDeLaSemaine(2901)).cire).toBe(une.cire + DEFI.cire);
  });

  it('l’équipe adverse joue à ta Flamme (36 au moins), au stade 1 ; à trois contre trois pour « Trois créatures »', () => {
    const p = nouvellePartie(['braise', 'azur'], 3);
    const defi = defiDeLaSemaine(CONTRAINTES.findIndex((c) => c.cle !== 'trois') + 4 * 700);
    const { adversaire, joueur } = formationsDuDefi(p, defi, [['braise', 'avant', 0]]);
    expect(joueur).toHaveLength(1);
    expect(adversaire).toHaveLength(5);
    expect(adversaire.every((a) => !a.fiche.id.includes('-s'))).toBe(true);
    // une équipe évoluée : les adversaires suivent son stade moyen, arrondi
    const evoluee = { ...p, collection: { ...p.collection, braise: { ...p.collection.braise!, stade: 3 as const }, azur: { ...p.collection.azur!, stade: 2 as const } } };
    expect(stadeDuDefi(evoluee, [['braise', 'avant', 0], ['azur', 'avant', 1]])).toBe(3);
    expect(stadeDuDefi(p, [['braise', 'avant', 0], ['azur', 'avant', 1]])).toBe(1);
    expect(formationsDuDefi(evoluee, defi, [['braise', 'avant', 0]]).adversaire.every((a) => a.fiche.id.endsWith('-s3'))).toBe(true);
    expect(flammeDuDefi(p)).toBe(DEFI.flammeMin);
    expect(flammeDuDefi({ ...p, flamme: 44 })).toBe(44);
    const trois = defiDeLaSemaine(CONTRAINTES.findIndex((c) => c.cle === 'trois') + 4 * 700);
    expect(trois.adversaires).toHaveLength(3);
  });
});

describe('les stats affichées avec la breloque', () => {
  it('le Verre fumé et le Ressort comptent dans la puissance et la fiche, comme en combat', async () => {
    const { statsDansLaPartie, ficheDeLaPartie } = await import('../src/creatures');
    const p = nouvellePartie(['braise', 'azur'], 3);
    const d = creatures.find((c) => c.id === 'braise')!;
    const nu = ficheDeLaPartie(p, d).stats;
    const verre = statsDansLaPartie({ ...p, breloques: { verre: 1 }, collection: { ...p.collection, braise: { ...p.collection.braise!, breloque: 'verre' } } }, d);
    expect(verre.def).toBeCloseTo(nu.def * 1.15);
    const ressort = statsDansLaPartie({ ...p, breloques: { ressort: 1 }, collection: { ...p.collection, braise: { ...p.collection.braise!, breloque: 'ressort' } } }, d);
    expect(ressort.vit).toBe(nu.vit + 8);
    // la fiche de combat, elle, reste nue : le moteur ajoute la breloque
    expect(ficheDeLaPartie({ ...p, collection: { ...p.collection, braise: { ...p.collection.braise!, breloque: 'verre' } } }, d).stats.def).toBe(nu.def);
  });
});
