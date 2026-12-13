/**
 * Données du jeu : tout ce qui se règle sans toucher au code.
 * Ce paquet ne dépend de rien, ni du navigateur ni de Node.
 */
import equilibrageJson from '../equilibrage.json' with { type: 'json' };
import veille48Json from '../palette/veille-48.json' with { type: 'json' };
import lot1Json from '../creatures/lot1.json' with { type: 'json' };
import lot2Json from '../creatures/lot2.json' with { type: 'json' };
import lot3Json from '../creatures/lot3.json' with { type: 'json' };
import lot4Json from '../creatures/lot4.json' with { type: 'json' };
import formesJson from '../creatures/formes.json' with { type: 'json' };
import squelettesJson from '../squelettes/lots-1-2.json' with { type: 'json' };
import squelettesLot3Json from '../squelettes/lot-3.json' with { type: 'json' };
import squelettesFormesJson from '../squelettes/formes.json' with { type: 'json' };
import chapitre1Json from '../route/chapitre1.json' with { type: 'json' };
import chapitre2Json from '../route/chapitre2.json' with { type: 'json' };
import chapitre3Json from '../route/chapitre3.json' with { type: 'json' };

export interface Rampe {
  /** Identifiant sans accent, utilisé dans les données : « braise », « seve »… */
  id: string;
  nom: string;
  /** Codes hexadécimaux, du plus sombre au plus clair. */
  couleurs: string[];
}

export interface Palette {
  nom: string;
  /** Couleur du contour d’un pixel des créatures. */
  contour: string;
  rampes: Rampe[];
}

export interface Equilibrage {
  stats: {
    croissance_par_niveau: number;
    bonus_par_etoile: number;
    rarete: Record<'commune' | 'rare' | 'epique' | 'legendaire', number>;
  };
  /** Stats de base par rôle, niveau 1, commune : section 4.1. */
  roles: Record<string, { pv: number; atq: number; def: number; vit: number }>;
  /** Un Assaillant à distance a 10 % de PV en moins. */
  assaillant_a_distance_pv: number;
  economie: {
    lueur_par_minute_base: number;
    lueur_croissance_par_etape: number;
    flamme_cout_base: number;
    flamme_croissance_du_cout: number;
    cire_par_appel: number;
  };
}

/** La palette maîtresse : toutes les images du jeu n’utilisent que ces 48 couleurs. */
export const veille48: Palette = veille48Json;

/** Les constantes d’équilibrage du plan, sections 4.1 et 4.7. */
export const equilibrage: Equilibrage = equilibrageJson;

/**
 * Une créature telle que la décrivent les données : chaînes simples, que le
 * jeu valide et convertit en fiche de combat du cœur.
 */
export interface CreatureDeDonnees {
  id: string;
  nom: string;
  famille: string;
  lignee: string;
  element: string;
  role: string;
  portee: string;
  temperament: string;
  rarete: 'commune' | 'rare' | 'epique' | 'legendaire';
  base: { nom: string; texte?: string; cible: string; effets: Record<string, unknown>[] };
  speciale: { nom: string; texte?: string; cout: number; cible: string; effets: Record<string, unknown>[]; suite?: { cible: string; effets: Record<string, unknown>[] }[] };
  passif?: { nom: string; texte?: string; type: string } & Record<string, unknown>;
}

/** Le lot 1 du jalon 1 : le premier stade de six lignées. */
export const lot1: CreatureDeDonnees[] = lot1Json as CreatureDeDonnees[];

/** Le lot 2 du jalon 3 : Cobra, Prisme, Marée, Mante, Rubis, au premier stade. */
export const lot2: CreatureDeDonnees[] = lot2Json as unknown as CreatureDeDonnees[];

/** Le lot 3 du jalon 5 : Loup, Paladin, Spectre, au premier stade (étapes 28 à 30). */
export const lot3: CreatureDeDonnees[] = lot3Json as unknown as CreatureDeDonnees[];

/** Le lot 4 : Orage et Lames, au premier stade ; il entre en jeu le 12 décembre, avec ses signatures (étape 37). */
export const lot4: CreatureDeDonnees[] = lot4Json as unknown as CreatureDeDonnees[];

/** Toutes les créatures en jeu, par lot. */
export const creatures: CreatureDeDonnees[] = [...lot1, ...lot2, ...lot3, ...lot4];


/** Une forme évoluée : son nom et sa spéciale (l’Apogée au stade 3) ; le reste vient de sa lignée. */
export interface FormeDeDonnees {
  id: string;
  lignee: string;
  stade: 2 | 3;
  nom: string;
  speciale: CreatureDeDonnees['speciale'];
}

/** Les 32 formes des stades 2 et 3 (Bestiaire), validées le 11 décembre. */
export const formes: FormeDeDonnees[] = formesJson as unknown as FormeDeDonnees[];

/** Un préréglage d’animation par calques (section 9.5), appliqué à un ou plusieurs calques. */
export interface PieceDeSquelette {
  calque: number[];
  preset: 'respiration' | 'balancement' | 'cisaillement' | 'pulsation' | 'flottement' | 'orbite' | 'tremblement';
  phase?: number;
  amplitude?: number;
}
export interface Squelette {
  calques: number;
  pieces: PieceDeSquelette[];
}
/** La boucle de repos de chaque créature : ses calques et ce qui bouge. */
export const squelettes: Record<string, Squelette> = {
  ...(squelettesJson as Record<string, Squelette>),
  ...(squelettesLot3Json as Record<string, Squelette>),
  // le lot 4 et les formes évoluées (étape T) : un squelette par famille, calques de outils/calques/stades.py
  ...(squelettesFormesJson as Record<string, Squelette>),
};

/** Une case de formation : créature, colonne, rangée. */
export type CaseDeFormation = [string, 'avant' | 'arriere', 0 | 1 | 2];

export interface EtapeDeRoute {
  nom: string;
  /** Flamme des adversaires. */
  flamme: number;
  /** Lueur gagnée à chaque victoire. */
  lueur: number;
  /** Le Gardien de l’étape : quel adversaire (compté de 0), et sa mécanique. */
  gardien?: { case: number; mecanique: 'veille_des_pierres' | 'maree_montante' | 'sporee' };
  adversaires: CaseDeFormation[];
}

export interface Chapitre {
  nom: string;
  element_dominant: 'braise' | 'onde' | 'seve' | 'foudre';
  decor: string;
  equipe_joueur?: CaseDeFormation[];
  etapes: EtapeDeRoute[];
}

/** La Route du jalon 4 : trois chapitres de dix étapes, chacun fermé par un Gardien (réglés au simulateur, voir /outils). */
export const chapitres: Chapitre[] = [chapitre1Json, chapitre2Json, chapitre3Json] as Chapitre[];
export const chapitre1: Chapitre = chapitres[0]!;
/** L’équipe de départ, celle du premier chapitre. */
export const equipeDeDepart: CaseDeFormation[] = chapitre1.equipe_joueur!;

/** Les couleurs d’une palette, à plat, dans l’ordre des rampes. */
export function couleursDe(palette: Palette): string[] {
  return palette.rampes.flatMap((rampe) => rampe.couleurs);
}

/** Une rampe par son identifiant ; lève une erreur si elle n’existe pas. */
export function rampe(palette: Palette, id: string): Rampe {
  const trouvee = palette.rampes.find((r) => r.id === id);
  if (!trouvee) throw new Error(`Rampe inconnue dans ${palette.nom} : ${id}`);
  return trouvee;
}

export { Chapitre as SchemaDeChapitre, Creature as SchemaDeCreature, Forme as SchemaDeForme, verifierDonnees } from './schemas';
