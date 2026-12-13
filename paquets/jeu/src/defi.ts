/**
 * Le défi de la semaine (sections 4.7 et 4.10, étape U) : chaque semaine, une même équipe adverse et une
 * contrainte sur la tienne, tirées de la semaine seule (tout le monde a le même défi). La première victoire
 * de la semaine rapporte 500 Cire et une breloque, dont la sorte tourne de semaine en semaine.
 * Le plan l’ouvrait à l’étape 4-10 ; le prototype s’arrêtant au chapitre 3, il s’ouvre au dernier Gardien (3-10).
 */
import { creerAleatoire, TOUTES_LES_BRELOQUES, type Breloque, type EtatDePartie, type Placement } from '@patalight/coeur';
import { creatures, type CaseDeFormation, type CreatureDeDonnees } from '@patalight/donnees';
import { ficheDeCombat } from './creatures';
import { formations } from './route';

/**
 * L’équipe adverse joue à ta Flamme (au moins 36, celle du dernier Gardien) et au stade moyen de ton équipe,
 * arrondi : le défi tient à la contrainte, pas à une marche de puissance, et il le reste après l’évolution.
 * Avec la contrainte « Trois créatures », elle n’en aligne que trois.
 */
export const DEFI = { cire: 500, flammeMin: 36, ouvreApres: 30 };
export const flammeDuDefi = (etat: EtatDePartie): number => Math.max(DEFI.flammeMin, etat.flamme);
export const stadeDuDefi = (etat: EtatDePartie, equipe: readonly CaseDeFormation[]): 1 | 2 | 3 => {
  if (equipe.length === 0) return 1;
  const moyen = equipe.reduce((t, [id]) => t + (etat.collection[id]?.stade ?? 1), 0) / equipe.length;
  return Math.min(3, Math.max(1, Math.round(moyen))) as 1 | 2 | 3;
};

/** La semaine d’une date, comptée depuis le lundi 5 janvier 1970 (une semaine commence le lundi, en temps universel). */
export const semaineDe = (ms: number): number => Math.floor((ms - 4 * 86_400_000) / 604_800_000);

export interface Contrainte {
  cle: 'sans_guerisseur' | 'une_famille' | 'trois' | 'communes_rares';
  titre: string;
  detail: string;
  respectee: (equipe: readonly CreatureDeDonnees[]) => boolean;
}

export const CONTRAINTES: readonly Contrainte[] = [
  { cle: 'sans_guerisseur', titre: 'Sans Guérisseur', detail: 'Aucun Guérisseur dans ton équipe.', respectee: (e) => e.every((d) => d.role !== 'guerisseur') },
  { cle: 'une_famille', titre: 'Une seule famille', detail: 'Toute ton équipe est de la même famille.', respectee: (e) => new Set(e.map((d) => d.famille)).size <= 1 },
  { cle: 'trois', titre: 'Trois créatures', detail: 'Trois créatures au plus dans ton équipe.', respectee: (e) => e.length <= 3 },
  { cle: 'communes_rares', titre: 'Communes et Rares', detail: 'Ni Épique ni Légendaire dans ton équipe.', respectee: (e) => e.every((d) => d.rarete === 'commune' || d.rarete === 'rare') },
];

export interface DefiDeLaSemaine {
  semaine: number;
  contrainte: Contrainte;
  /** L’équipe adverse : trois à l’avant, deux à l’arrière (deux et un pour « Trois créatures »). */
  adversaires: CaseDeFormation[];
  breloque: Breloque;
}

/** Le défi d’une semaine : tout se déduit du numéro de la semaine. */
export function defiDeLaSemaine(semaine: number): DefiDeLaSemaine {
  const alea = creerAleatoire((semaine * 2_654_435_761) >>> 0);
  const contrainte = CONTRAINTES[semaine % CONTRAINTES.length]!;
  const ids = creatures.map((c) => c.id);
  const choisis: string[] = [];
  while (choisis.length < 5) {
    const id = ids[alea.entier(ids.length)]!;
    if (!choisis.includes(id)) choisis.push(id);
  }
  // les Remparts et les créatures au contact devant, les autres derrière
  const avant = (id: string) => {
    const d = creatures.find((c) => c.id === id)!;
    return d.role === 'rempart' ? 2 : d.portee === 'contact' ? 1 : 0;
  };
  choisis.sort((a, b) => avant(b) - avant(a));
  const cases: [CaseDeFormation[1], number][] = [['avant', 0], ['avant', 1], ['avant', 2], ['arriere', 0], ['arriere', 1]];
  // à trois contre trois quand la contrainte le veut : deux devant, un derrière
  const trois: [CaseDeFormation[1], number][] = [['avant', 0], ['avant', 1], ['arriere', 0]];
  const places = contrainte.cle === 'trois' ? trois : cases;
  const adversaires = choisis.slice(0, places.length).map((id, i) => [id, places[i]![0], places[i]![1]] as CaseDeFormation);
  // la breloque tourne à un autre pas que la contrainte : chaque contrainte croise toutes les breloques
  return { semaine, contrainte, adversaires, breloque: TOUTES_LES_BRELOQUES[(semaine * 3) % TOUTES_LES_BRELOQUES.length]! };
}

/** Ce qui empêche de lancer le défi avec cette équipe, ou null. */
export function empechement(defi: DefiDeLaSemaine, equipe: readonly CaseDeFormation[]): string | null {
  const ds = equipe.map(([id]) => creatures.find((c) => c.id === id)!).filter(Boolean);
  return defi.contrainte.respectee(ds) ? null : `Ton équipe ne respecte pas la contrainte « ${defi.contrainte.titre} ».`;
}

/** Les deux formations du défi : la tienne telle quelle, l’adverse à ta Flamme (36 au moins) et à ton stade moyen. */
export function formationsDuDefi(etat: EtatDePartie, defi: DefiDeLaSemaine, equipe: readonly CaseDeFormation[]): { joueur: Placement[]; adversaire: Placement[] } {
  const { joueur } = formations(etat, 0, equipe);
  const adversaire = defi.adversaires.map(([id, colonne, rangee]) => ({ fiche: ficheDeCombat(creatures.find((c) => c.id === id)!, flammeDuDefi(etat), 0, stadeDuDefi(etat, equipe)), colonne, rangee }));
  return { joueur, adversaire };
}

/** Le défi est-il ouvert, et déjà relevé cette semaine ? */
export const defiOuvert = (etat: EtatDePartie): boolean => etat.franchies >= DEFI.ouvreApres;
export const defiReleve = (etat: EtatDePartie, semaine: number): boolean => etat.defiReleve === semaine;

/** La victoire du défi : la prime, une fois par semaine. */
export function releverLeDefi(etat: EtatDePartie, defi: DefiDeLaSemaine): EtatDePartie {
  if (defiReleve(etat, defi.semaine)) return etat;
  return { ...etat, cire: etat.cire + DEFI.cire, breloques: { ...etat.breloques, [defi.breloque]: (etat.breloques?.[defi.breloque] ?? 0) + 1 }, defiReleve: defi.semaine };
}
