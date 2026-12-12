/**
 * L'état d'une partie : Lueur, Flamme, progression sur la Route, Réserve,
 * collection et Appels. La sauvegarde (paquet jeu) l'écrit et le relit.
 */
import { APPEL, appeler, appelsVierges, eveiller, paliersAtteints, possessionNeuve, type CreatureAppelable, type EtatDesAppels, type Possession, type Revelation, type Variante } from './appel';
import { coutDeLaFlamme, lueurParMinute, type ReglesEconomie } from './formules';
import type { Breloque } from './combat';

export interface EtatDePartie {
  lueur: number;
  flamme: number;
  /** Nombre d'étapes franchies : l'étape suivante est la seule nouvelle débloquée. */
  franchies: number;
  combats: number;
  /** La Cire, qui paie les Appels : primes d'étape, Réserve, découvertes. */
  cire: number;
  /** La Réserve (section 4.7) : ce qui s'est amassé depuis la dernière relève. */
  reserve: Reserve;
  /** Les créatures possédées (section 4.8) : Éveil, Éclats, variantes. */
  collection: Record<string, Possession>;
  /** Les compteurs de l'Appel : total, garanties, paliers du Registre payés. */
  appels: EtatDesAppels;
  /** La graine de la partie, d'où chaque Appel tire la sienne. */
  graine: number;
  /** Les Cœurs de lueur (Bestiaire, étape T) : gagnés à la première victoire d'une étape, ils paient l'évolution. */
  coeurs: number;
  /** Les breloques du compte (étape U), par sorte : chacune se porte par une seule créature à la fois. */
  breloques?: Partial<Record<Breloque, number>>;
  /** La dernière semaine dont le défi est relevé (étape U), en semaines depuis le lundi 5 janvier 1970. */
  defiReleve?: number;
}

/**
 * Les breloques (section 4.10) : les Gardiens en donnent une à leur première défaite, une par Gardien ;
 * le défi de la semaine en donne une autre, la sorte tournant de semaine en semaine.
 */
export const BRELOQUES_DES_GARDIENS: readonly Breloque[] = ['meche', 'verre', 'grelot'];

/** Combien d'exemplaires d'une breloque sont encore libres (ni portés ni absents). */
export function breloquesLibres(etat: EtatDePartie, b: Breloque): number {
  const portees = Object.values(etat.collection).filter((p) => p.breloque === b).length;
  return (etat.breloques?.[b] ?? 0) - portees;
}

/** Donne une breloque à une créature possédée (ou la lui retire avec null) ; sans exemplaire libre, rien ne change. */
export function porterBreloque(etat: EtatDePartie, id: string, b: Breloque | null): EtatDePartie {
  const p = etat.collection[id];
  if (!p) return etat;
  if (b === null) {
    if (!p.breloque) return etat;
    const { breloque: _, ...reste } = p;
    return { ...etat, collection: { ...etat.collection, [id]: reste } };
  }
  if (p.breloque === b) return etat;
  if (breloquesLibres(etat, b) <= 0) return etat;
  return { ...etat, collection: { ...etat.collection, [id]: { ...p, breloque: b } } };
}

/** Ajoute un exemplaire d'une breloque à l'inventaire. */
export function gagnerBreloque(etat: EtatDePartie, b: Breloque): EtatDePartie {
  return { ...etat, breloques: { ...etat.breloques, [b]: (etat.breloques?.[b] ?? 0) + 1 } };
}

/**
 * L'évolution (Bestiaire) : le stade 2 à la Flamme 20 contre 5 Cœurs de lueur,
 * le stade 3 à la Flamme 40 contre 15. Elle se gagne en jouant, jamais par la chance.
 */
export const EVOLUTION: Record<2 | 3, { flamme: number; coeurs: number }> = { 2: { flamme: 20, coeurs: 5 }, 3: { flamme: 40, coeurs: 15 } };
/** Les Cœurs de la première victoire d'une étape : 1, et 5 pour un Gardien. */
export const COEURS_DE_PRIME = { etape: 1, gardien: 5 };

/** Le stade d'une créature possédée (1 si elle n'a pas évolué, 0 si on ne l'a pas). */
export function stadeDe(etat: EtatDePartie, id: string): number {
  const p = etat.collection[id];
  return p ? (p.stade ?? 1) : 0;
}

/** Ce qui manque pour la prochaine évolution, ou null si elle est possible ; « fini » au stade 3. */
export function manquePourEvoluer(etat: EtatDePartie, id: string, stadesExistants: (stade: 2 | 3) => boolean = () => true): 'fini' | 'inconnue' | { flamme?: number; coeurs?: number } | null {
  const stade = stadeDe(etat, id);
  if (stade === 0) return 'inconnue';
  if (stade >= 3) return 'fini';
  const suivant = (stade + 1) as 2 | 3;
  if (!stadesExistants(suivant)) return 'fini';
  const r = EVOLUTION[suivant];
  const manque: { flamme?: number; coeurs?: number } = {};
  if (etat.flamme < r.flamme) manque.flamme = r.flamme;
  if ((etat.coeurs ?? 0) < r.coeurs) manque.coeurs = r.coeurs - (etat.coeurs ?? 0);
  return Object.keys(manque).length > 0 ? manque : null;
}

/**
 * Fait évoluer une créature possédée d'un stade, si la Flamme et les Cœurs le permettent et que la forme suivante
 * existe (le cœur ne connaît pas les formes : le jeu lui dit lesquelles sont dessinées).
 */
export function evoluer(etat: EtatDePartie, id: string, stadesExistants: (stade: 2 | 3) => boolean = () => true): EtatDePartie {
  if (manquePourEvoluer(etat, id, stadesExistants) !== null) return etat;
  const suivant = (stadeDe(etat, id) + 1) as 2 | 3;
  const p = etat.collection[id]!;
  return { ...etat, coeurs: (etat.coeurs ?? 0) - EVOLUTION[suivant].coeurs, collection: { ...etat.collection, [id]: { ...p, stade: suivant } } };
}

/**
 * La Réserve se remplit au même rythme en ligne et hors ligne : la Lueur au
 * rythme de l'étape atteinte, 15 Cire par heure, jusqu'à son plafond en heures.
 * Les gains des combats livrés pendant l'absence y tombent aussi. On la relève
 * d'un geste, et tout passe dans les compteurs.
 */
export interface Reserve {
  lueur: number;
  cire: number;
  /** Le temps de remplissage déjà compté depuis la dernière relève, en secondes. */
  secondes: number;
  /** Les Cœurs de lueur qu'elle mûrit (décidé le 12 décembre), en fraction tant qu'on ne relève pas. */
  coeurs?: number;
}

export const RESERVE = { cireParHeure: 15, coeursParHeure: 0.5, heures: { depart: 8, apresChapitre2: 10, apresChapitre4: 12 } };

export const reserveVide = (): Reserve => ({ lueur: 0, cire: 0, secondes: 0 });

/** Le cadeau de départ (section 4.7) : de quoi faire dix Appels. */
export const CADEAU_DE_DEPART = 1000;

/** Une partie neuve : les créatures de départ, le cadeau de Cire, une graine pour les Appels. */
export function nouvellePartie(depart: readonly string[] = [], graine = 1): EtatDePartie {
  return {
    lueur: 0,
    flamme: 1,
    franchies: 0,
    combats: 0,
    cire: CADEAU_DE_DEPART,
    reserve: reserveVide(),
    collection: Object.fromEntries(depart.map((id) => [id, possessionNeuve()])),
    // les paliers déjà atteints par les créatures de départ ne se paient pas : ils comptent comme acquis
    appels: { ...appelsVierges(), paliers: paliersAtteints(new Set(depart).size) },
    graine: graine >>> 0,
    coeurs: 0,
  };
}

/** Le prix d'un Appel simple ou d'un Appel ×10. */
export const prixDeLAppel = (nombre: 1 | 10): number => (nombre === 10 ? APPEL.prixDix : APPEL.prix * nombre);

export function peutAppeler(etat: EtatDePartie, nombre: 1 | 10): boolean {
  return (etat.cire ?? 0) >= prixDeLAppel(nombre);
}

/**
 * L'Appel payé en Cire : une ou dix révélations à la suite. La Cire rendue par
 * les découvertes, les paliers et les surplus s'ajoute après coup.
 */
export function lancerLAppel(etat: EtatDePartie, pool: readonly CreatureAppelable[], nombre: 1 | 10, prefere?: ReadonlySet<string>): { etat: EtatDePartie; revelations: Revelation[]; cireGagnee: number } {
  const prix = prixDeLAppel(nombre);
  if ((etat.cire ?? 0) < prix) throw new Error(`Il faut ${prix} Cire pour cet Appel, il n'y en a que ${Math.floor(etat.cire ?? 0)}`);
  let appels = etat.appels;
  let collection = etat.collection;
  let cireGagnee = 0;
  const revelations: Revelation[] = [];
  for (let i = 0; i < nombre; i++) {
    const r = appeler(appels, collection, pool, etat.graine, prefere);
    appels = r.appels;
    collection = r.collection;
    cireGagnee += r.cire;
    revelations.push(r.revelation);
  }
  return { etat: { ...etat, cire: etat.cire - prix + cireGagnee, appels, collection }, revelations, cireGagnee };
}

/** Éveiller une créature possédée, si ses Éclats suffisent. */
export function eveillerDansLaPartie(etat: EtatDePartie, id: string): EtatDePartie {
  return { ...etat, collection: eveiller(etat.collection, id) };
}

/**
 * Choisit l'apparence d'une créature possédée (section 4.9) : l'ordinaire, ou
 * une variante déjà trouvée. Une variante absente laisse la partie inchangée.
 */
export function choisirLApparence(etat: EtatDePartie, id: string, apparence: Variante | 'ordinaire'): EtatDePartie {
  const p = etat.collection[id];
  if (!p) return etat;
  if (apparence !== 'ordinaire' && !p.variantes.includes(apparence)) return etat;
  const { apparence: _avant, ...reste } = p;
  const suivante: Possession = apparence === 'ordinaire' ? reste : { ...reste, apparence };
  return { ...etat, collection: { ...etat.collection, [id]: suivante } };
}

/** Les paliers du Registre (section 4.10) : +5 % de Lueur chacun, sur la Réserve et les primes. */
export const BONUS_PAR_PALIER = 0.05;

/** La Lueur par minute de la partie : le rythme de l'étape atteinte, paliers du Registre compris. */
export function lueurParMinuteDeLaPartie(etat: EtatDePartie, regles: ReglesEconomie): number {
  return lueurParMinute(etat.franchies, regles) * (1 + BONUS_PAR_PALIER * (etat.appels?.paliers ?? 0));
}

/** Le plafond de la Réserve, en secondes : 8 h, puis 10 h une fois le chapitre 2 fini, 12 h après le chapitre 4. */
export function plafondDeLaReserve(franchies: number): number {
  const h = franchies >= 40 ? RESERVE.heures.apresChapitre4 : franchies >= 20 ? RESERVE.heures.apresChapitre2 : RESERVE.heures.depart;
  return h * 3600;
}

/** La Réserve se remplit de ms millisecondes, sans dépasser son plafond. */
export function remplirLaReserve(etat: EtatDePartie, ms: number, regles: ReglesEconomie): EtatDePartie {
  const r = etat.reserve ?? reserveVide();
  const s = Math.max(0, Math.min(ms / 1000, plafondDeLaReserve(etat.franchies) - r.secondes));
  if (s <= 0) return etat;
  return {
    ...etat,
    reserve: {
      lueur: r.lueur + (lueurParMinuteDeLaPartie(etat, regles) * s) / 60,
      cire: r.cire + (RESERVE.cireParHeure * s) / 3600,
      secondes: r.secondes + s,
      // un Cœur toutes les deux heures : la Réserve en mûrit 5 quand elle est pleine à 10 h
      coeurs: (r.coeurs ?? 0) + (RESERVE.coeursParHeure * s) / 3600,
    },
  };
}

/** La relève : tout ce que contient la Réserve passe dans les compteurs (arrondi vers le bas, le reste attend). */
export function releverLaReserve(etat: EtatDePartie): { etat: EtatDePartie; lueur: number; cire: number; coeurs: number } {
  const r = etat.reserve ?? reserveVide();
  const lueur = Math.floor(r.lueur);
  const cire = Math.floor(r.cire);
  // une petite marge contre les arrondis : 5 h de remplissage font bien 2 Cœurs et demi, pas 2,4999
  const coeurs = Math.floor((r.coeurs ?? 0) + 1e-9);
  return {
    etat: { ...etat, lueur: etat.lueur + lueur, cire: (etat.cire ?? 0) + cire, coeurs: (etat.coeurs ?? 0) + coeurs, reserve: { lueur: r.lueur - lueur, cire: r.cire - cire, secondes: 0, coeurs: Math.max(0, (r.coeurs ?? 0) - coeurs) } },
    lueur,
    cire,
    coeurs,
  };
}

/**
 * La prime de première victoire (section 4.7) : des minutes de revenu au rythme
 * du moment, et de la Cire ; trois fois plus de minutes et 300 Cire pour un Gardien.
 */
export function primeDeLEtape(etat: EtatDePartie, gardien: boolean, regles: ReglesEconomie): { lueur: number; cire: number; coeurs: number; breloque?: Breloque } {
  const minutes = gardien ? 15 : 5;
  // le Gardien du chapitre n (étapes 10n à 10n + 9) donne la n-ième breloque
  const breloque = gardien ? BRELOQUES_DES_GARDIENS[Math.min(BRELOQUES_DES_GARDIENS.length - 1, Math.floor(etat.franchies / 10))] : undefined;
  return { lueur: Math.round(lueurParMinuteDeLaPartie(etat, regles) * minutes), cire: gardien ? 300 : 20, coeurs: gardien ? COEURS_DE_PRIME.gardien : COEURS_DE_PRIME.etape, ...(breloque ? { breloque } : {}) };
}

/** Une étape (comptée de 0) est jouable si toutes les précédentes sont franchies. */
export function etapeJouable(etat: EtatDePartie, etape: number): boolean {
  return etape >= 0 && etape <= etat.franchies;
}

/** Le prix du prochain niveau de Flamme, arrondi au-dessus comme à l'affichage. */
export function prixDeLaFlamme(etat: EtatDePartie, regles: ReglesEconomie): number {
  return Math.ceil(coutDeLaFlamme(etat.flamme, regles));
}

export function peutMonterLaFlamme(etat: EtatDePartie, regles: ReglesEconomie): boolean {
  return etat.lueur >= prixDeLaFlamme(etat, regles);
}

export function monterLaFlamme(etat: EtatDePartie, regles: ReglesEconomie): EtatDePartie {
  const prix = prixDeLaFlamme(etat, regles);
  if (etat.lueur < prix) throw new Error(`Il faut ${prix} Lueur, il n'y en a que ${Math.floor(etat.lueur)}`);
  return { ...etat, lueur: etat.lueur - prix, flamme: etat.flamme + 1 };
}

/**
 * Le résultat d'un combat : une victoire rapporte la Lueur de l'étape, et la
 * première victoire débloque l'étape suivante. Une défaite ne coûte rien.
 */
export function finirCombat(
  etat: EtatDePartie,
  etape: number,
  victoire: boolean,
  lueurDeLEtape: number,
  nombreDEtapes: number,
  prime: { lueur: number; cire: number; coeurs?: number; breloque?: Breloque } = { lueur: 0, cire: 0 },
): EtatDePartie {
  if (!etapeJouable(etat, etape)) throw new Error(`L'étape ${etape + 1} n'est pas encore débloquée`);
  const suivant = { ...etat, combats: etat.combats + 1 };
  if (!victoire) return suivant;
  // la prime ne vient qu'une fois : à la première victoire de l'étape
  const premiere = etape === etat.franchies;
  return {
    ...suivant,
    ...(premiere && prime.breloque ? { breloques: { ...etat.breloques, [prime.breloque]: (etat.breloques?.[prime.breloque] ?? 0) + 1 } } : {}),
    lueur: etat.lueur + lueurDeLEtape + (premiere ? prime.lueur : 0),
    cire: (etat.cire ?? 0) + (premiere ? prime.cire : 0),
    coeurs: (etat.coeurs ?? 0) + (premiere ? (prime.coeurs ?? 0) : 0),
    franchies: Math.min(nombreDEtapes, Math.max(etat.franchies, etape + 1)),
  };
}

/** La Lueur qui s'écoule toute seule, même sans combattre : le cœur de l'idle. */
export function lueurEcoulee(etat: EtatDePartie, ms: number, regles: ReglesEconomie): EtatDePartie {
  return { ...etat, lueur: etat.lueur + (lueurParMinuteDeLaPartie(etat, regles) * ms) / 60000 };
}
