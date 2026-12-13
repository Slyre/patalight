import { simulerCombat } from '@patalight/coeur';
import { creatures, type CreatureDeDonnees } from '@patalight/donnees';
import { former } from './simuler';

/**
 * Le tournoi : toutes les équipes de cinq possibles se rencontrent, une fois
 * de chaque côté (le départage du Plan 4.6 s’annule). Un joueur choisit ses
 * équipes : ce tournoi montre ce qui domine vraiment, là où la commande
 * simuler ne regarde que des équipes tirées au hasard.
 */
export interface ResultatDeTournoi {
  equipes: { noms: string[]; taux: number }[];
  /** Pour chaque créature : sa part des équipes du premier dixième. */
  presenceTop: Map<string, number>;
}

function combinaisons<T>(liste: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (liste.length < k) return [];
  const [tete, ...reste] = liste;
  return [...combinaisons(reste, k - 1).map((c) => [tete!, ...c]), ...combinaisons(reste, k)];
}

export function tournoi(flamme: number, liste: readonly CreatureDeDonnees[] = creatures): ResultatDeTournoi {
  const equipes = combinaisons(liste, 5);
  const tirerFixe = () => 1;
  const formations = equipes.map((e) => former(e, flamme, tirerFixe));
  const victoires = new Array<number>(equipes.length).fill(0);
  const matchs = new Array<number>(equipes.length).fill(0);
  let graine = 1;
  for (let i = 0; i < equipes.length; i++)
    for (let j = i + 1; j < equipes.length; j++)
      for (const [a, b] of [[i, j], [j, i]] as const) {
        const r = simulerCombat(formations[a]!, formations[b]!, graine++);
        matchs[a]!++;
        matchs[b]!++;
        if (r.vainqueur === 'joueur') victoires[a]!++;
        else victoires[b]!++;
      }
  const classees = equipes.map((e, i) => ({ noms: e.map((c) => c.nom), taux: victoires[i]! / matchs[i]! })).sort((x, y) => y.taux - x.taux);
  const top = classees.slice(0, Math.round(classees.length / 10));
  const presenceTop = new Map(liste.map((c) => [c.nom, top.filter((t) => t.noms.includes(c.nom)).length / top.length]));
  return { equipes: classees, presenceTop };
}
