import type { CaseDeFormation } from '@patalight/donnees';

/** Cinq créatures au plus sur les six cases (section 4.6) ; moins au début de la Route (deblocages.ts). */
export const MAX_EQUIPE = 5;

export type Colonne = 'avant' | 'arriere';

/** Où l'on a saisi la créature : dans la réserve, ou sur une case de la formation. */
export type Origine = { de: 'reserve'; id: string } | { de: 'case'; id: string; colonne: Colonne; rangee: number };

/** Où on la pose : une case, ou la réserve (pour la retirer). */
export type Cible = 'reserve' | { colonne: Colonne; rangee: 0 | 1 | 2 };

/**
 * La règle du geste de l'écran d'Équipe, sans affichage. Depuis la réserve, une
 * créature remplace l'occupant de la case, ou y entre si l'équipe a de la
 * place. Depuis une case, elle s'échange avec l'occupant ou va sur la case
 * libre. Reposée dans la réserve, elle quitte l'équipe, qui garde toujours au
 * moins une créature. Rend undefined quand le geste ne change rien ou n'est
 * pas permis.
 */
export function equipeApresGeste(equipe: readonly CaseDeFormation[], origine: Origine, cible: Cible, places = MAX_EQUIPE): CaseDeFormation[] | undefined {
  const e = equipe.map((c) => [...c] as CaseDeFormation);
  if (cible === 'reserve') {
    if (origine.de !== 'case' || e.length <= 1) return undefined;
    return e.filter(([id]) => id !== origine.id);
  }
  const occupant = e.findIndex(([, col, r]) => col === cible.colonne && r === cible.rangee);
  if (origine.de === 'case') {
    if (origine.colonne === cible.colonne && origine.rangee === cible.rangee) return undefined;
    const moi = e.findIndex(([id]) => id === origine.id);
    if (moi < 0) return undefined;
    if (occupant >= 0) e[occupant] = [e[occupant]![0], origine.colonne, origine.rangee as 0 | 1 | 2];
    e[moi] = [origine.id, cible.colonne, cible.rangee];
    return e;
  }
  if (e.some(([id]) => id === origine.id)) return undefined;
  if (occupant >= 0) e[occupant] = [origine.id, cible.colonne, cible.rangee];
  else if (e.length < places) e.push([origine.id, cible.colonne, cible.rangee]);
  else return undefined;
  return e;
}

/** Les créatures de l'arrière sans personne devant elles : elles n'ont pas d'Abri. */
export function exposees(equipe: readonly CaseDeFormation[]): string[] {
  return equipe.filter(([, col, r]) => col === 'arriere' && !equipe.some(([, c2, r2]) => c2 === 'avant' && r2 === r)).map(([id]) => id);
}
