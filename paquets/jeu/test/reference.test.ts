import { nouvellePartie, simulerCombat, type Placement, type ResultatDeCombat } from '@patalight/coeur';
import { creatures } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { ficheDeCombat } from '../src/creatures';
import { formations, ROUTE } from '../src/route';

/**
 * Les combats de référence (section 9.6) : des combats réels, rejoués à graine
 * fixe, dont on garde l’empreinte. Un changement du moteur, d’un talent ou des
 * stats en change l’issue ou le déroulé : le test le signale, et on regarde si
 * c’était voulu avant de mettre à jour l’instantané (vitest -u).
 */

/** Une empreinte courte du journal : FNV-1a sur 32 bits, en hexadécimal. */
function empreinte(r: ResultatDeCombat): string {
  let h = 0x811c9dc5;
  const texte = JSON.stringify(r.journal);
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function resume(r: ResultatDeCombat): string {
  const compte = new Map<string, number>();
  for (const e of r.journal) compte.set(e.type, (compte.get(e.type) ?? 0) + 1);
  const types = [...compte].sort(([a], [b]) => a.localeCompare(b)).map(([t, n]) => `${t} ${n}`).join(', ');
  return `${r.vainqueur} en ${r.actions} actions · ${types} · ${empreinte(r)}`;
}

const poser = (ids: string[], flamme: number): Placement[] => {
  const cases: [Placement['colonne'], 0 | 1 | 2][] = [['avant', 0], ['avant', 2], ['arriere', 0], ['arriere', 1], ['arriere', 2]];
  return ids.map((id, i) => ({ fiche: ficheDeCombat(creatures.find((c) => c.id === id)!, flamme), colonne: cases[i]![0], rangee: cases[i]![1] }));
};

describe('les combats de référence', () => {
  it('une étape sur trois de la Route et les trois Gardiens, équipe de départ deux niveaux au-dessus', () => {
    const lignes = ROUTE.flatMap((e, i) => {
      if (i % 3 !== 0 && !e.gardien) return [];
      const { joueur, adversaire } = formations({ ...nouvellePartie(), flamme: e.flamme + 2 }, i);
      return [`${e.numero} ${e.nom} : ${resume(simulerCombat(joueur, adversaire, 1000 + i))}`];
    });
    expect(lignes).toMatchSnapshot();
  });

  it('quatre duels à cinq contre cinq entre les onze créatures', () => {
    const duels: [string[], string[], number][] = [
      [['rempart', 'flammeche', 'braise', 'givre', 'azur'], ['prisme', 'mante', 'cobra', 'rubis', 'maree'], 6],
      [['mante', 'rubis', 'aigle', 'cobra', 'maree'], ['rempart', 'braise', 'prisme', 'givre', 'azur'], 12],
      [['rempart', 'prisme', 'aigle', 'givre', 'maree'], ['flammeche', 'rubis', 'braise', 'cobra', 'azur'], 20],
      [['mante', 'flammeche', 'aigle', 'rubis', 'azur'], ['rempart', 'cobra', 'prisme', 'braise', 'givre'], 9],
    ];
    const lignes = duels.map(([a, b, flamme], i) => `${a.join('+')} contre ${b.join('+')} : ${resume(simulerCombat(poser(a, flamme), poser(b, flamme), 7 + i))}`);
    expect(lignes).toMatchSnapshot();
  });

  it('deux duels qui passent par le lot 3 et par Jet de braises sur une colonne arrière pleine', () => {
    const duels: [string[], string[], number, number][] = [
      // face à des équipes qui soignent et encaissent : le combat dure assez pour que Jet de braises parte
      // sur une colonne arrière encore debout
      [['paladin', 'loup', 'braise', 'spectre', 'azur'], ['rempart', 'paladin', 'azur', 'maree', 'givre'], 12, 1],
      [['rempart', 'loup', 'spectre', 'braise', 'maree'], ['paladin', 'cobra', 'azur', 'maree', 'rubis'], 12, 3],
    ];
    const resultats = duels.map(([a, b, flamme, graine]) => simulerCombat(poser(a, flamme), poser(b, flamme), graine));
    const lignes = duels.map(([a, b], i) => `${a.join('+')} contre ${b.join('+')} : ${resume(resultats[i]!)}`);
    expect(lignes).toMatchSnapshot();
    // ce que ces duels doivent couvrir, quelle que soit l’empreinte : la spéciale de Brumet part,
    // et Jet de braises embrase au moins un voisin de sa cible (décisions du 11 décembre)
    const journal = resultats.flatMap((r) => r.journal);
    expect(journal.some((e) => e.type === 'action' && e.nom === 'Ballet des lames')).toBe(true);
    const voisinBrule = resultats.some((r) =>
      r.journal.some((e, i) => {
        if (e.type !== 'action' || e.nom !== 'Jet de braises') return false;
        const fin = r.journal.findIndex((f, k) => k > i && f.type === 'action');
        const suite = r.journal.slice(i + 1, fin < 0 ? undefined : fin);
        return suite.some((f) => f.type === 'statut' && f.statut === 'brulure' && !e.cibles.includes(f.cible));
      }),
    );
    expect(voisinBrule).toBe(true);
  });
});
