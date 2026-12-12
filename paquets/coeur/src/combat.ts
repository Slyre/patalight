/**
 * Le moteur de combat, section 4.6 du plan.
 *
 * Une file d'attente déterministe : à graine égale, un combat se déroule
 * toujours de la même façon. Le moteur ne dessine rien : il rend un journal
 * d'événements que l'écran rejoue, ou que le calcul hors ligne résume.
 */
import { creerAleatoire, type Aleatoire } from './aleatoire';
import type { Stats } from './formules';
import { palierDe } from './synergies';

export type Element = 'braise' | 'onde' | 'seve' | 'foudre';
export type Famille = 'follets' | 'mechas' | 'ombres';
export type Role = 'rempart' | 'assaillant' | 'guerisseur' | 'entraveur' | 'soutien';
export type Temperament = 'vaillant' | 'feroce' | 'malin' | 'sournois' | 'bienveillant';
export type Portee = 'contact' | 'distance';
export type Statut = 'brulure' | 'etourdissement' | 'ralentissement' | 'marque' | 'provocation' | 'regeneration'
  /** Statuts des stades 2 et 3 (étape T0) : Riposte (qui le frappe reçoit un statut), Renvoi (il renvoie une part
   * des dégâts de contact), Sursis (une fois, il reste à 1 PV au lieu de tomber et se soigne). */
  | 'riposte'
  | 'renvoi'
  | 'sursis';
export type Camp = 'joueur' | 'adversaire';
export type Colonne = 'avant' | 'arriere';

export type Effet =
  /** critiqueSous : le coup est critique à coup sûr si la cible a moins de cette part de ses PV (Curée). */
  | { type: 'degats'; coef: number; critiqueSous?: number }
  /** Après la cible, le coup rebondit sur d'autres ennemis, cible exclue (Double entaille) ; parCumul : le coefficient
   * monte avec les cumuls de Danse des lames, comptés au début de la capacité (Lames en cascade). */
  | { type: 'rebond'; nombre: number; coef: number; parCumul?: number }
  /** Plusieurs frappes de suite : sur la cible (Sept éclats), ou chaque fois sur l'ennemi Marqué qui a le moins de PV,
   * à défaut l'ennemi qui a le moins de PV (Ronde des quatre épées). */
  | { type: 'frappes'; nombre: number; coef: number; vise?: 'cible' | 'marque_moins_de_pv' }
  /** Tant que la cible vient de tomber, il bondit sur l'ennemi qui a le moins de PV, au plus max fois (Hallali). */
  | { type: 'enchainer'; coef: number; max: number }
  /** La cible perd tout ce qui l'aide : bonus à durée limitée, statuts favorables, Bouclier (Crochets d'acier). */
  | { type: 'retirer_bonus' }
  /** La cible est délivrée de ces statuts (Flamme gardienne). */
  | { type: 'retirer_statuts'; statuts: Statut[] }
  /** Des effets si la cible porte ce statut au moment où la capacité la touche, d'autres sinon (Crinière ardente). */
  | { type: 'si_statut'; statut: Statut; alors: Effet[]; sinon?: Effet[] }
  /** Riposte pendant duree tours : qui le frappe, même à distance, reçoit ce statut (Forge vivante, Hérisse-rubis). */
  | { type: 'riposte'; statut: Statut; tours: number; duree: number }
  /** Renvoi pendant duree tours : il renvoie pct % des dégâts de contact subis (Dos d'épines). */
  | { type: 'renvoi'; pct: number; duree: number }
  /** Sursis pendant duree tours : une fois, au lieu de tomber, il reste à 1 PV et récupère pct % de ses PV max (Veille éternelle). */
  | { type: 'sursis'; pct: number; duree: number }
  /** Soin d'une part des PV max de la cible (Rempart doré). */
  | { type: 'soin_pct'; pct: number }
  /** Les dégâts subis baissent de pct % pendant quelques tours (bonus « Réduction des dégâts »). */
  | { type: 'reduction'; pct: number; tours: number }
  | { type: 'soin'; coef: number }
  | { type: 'statut'; statut: Statut; tours: number }
  /** Bouclier en pourcentage des PV max de celui qui le reçoit. */
  | { type: 'bouclier'; pct: number }
  | { type: 'bonus'; stat: 'atq' | 'def' | 'vit'; pct: number; tours: number }
  | { type: 'energie'; montant: number }
  /** La cible agit aussitôt après. */
  | { type: 'rejouer' }
  /** D'autres effets sur les créatures autour de la cible : ses voisins de colonne, ou celui qui se tient derrière elle. */
  | { type: 'autour'; zone: 'voisins' | 'derriere' | 'en_face'; effets: Effet[] }
  /** Des effets sur d'autres créatures que la cible de l'action (Surcharge : « aux autres alliés », « à toute l'équipe »). */
  | { type: 'sur'; cible: Cible; effets: Effet[] };

export type Cible =
  | 'temperament'
  | 'soi'
  | 'allie_plus_blesse'
  | 'allie_plus_forte_atq'
  /** L'ennemi atteignable qui a la plus haute ATQ, quel que soit le tempérament. */
  | 'ennemi_plus_forte_atq'
  | 'colonne_arriere_ennemie'
  | 'tous_ennemis'
  | 'tous_allies'
  /** Tous les alliés, le lanceur excepté. */
  | 'autres_allies'
  /** L'ennemi qui a le moins de PV, Garde ignorée (Traque). */
  | 'ennemi_moins_de_pv'
  /** Les ennemis de la colonne avant (à défaut, tous) ; les alliés de la colonne avant (à défaut, tous). */
  | 'colonne_avant_ennemie'
  | 'colonne_avant_alliee'
  /** Les deux alliés les plus blessés ; les deux alliés qui ont la plus haute ATQ, le lanceur excepté s'il en reste. */
  | 'deux_allies_plus_blesses'
  | 'deux_allies_plus_forte_atq'
  /** Dans un « sur » : l'autre ennemi qui a la plus haute ATQ, la cible de l'action exceptée (Double faux) ;
   * le même, pris d'abord dans la colonne arrière (Embuscade). Garde et Provocation ignorées. */
  | 'autre_ennemi_plus_forte_atq'
  | 'arriere_plus_forte_atq_sauf_cible'
  /** L'ennemi déjà ralenti qui a la plus haute ATQ (Hiver souverain) ; aucun s'il n'y en a pas. */
  | 'ennemi_ralenti_plus_forte_atq'
  /** Lui, et l'allié qui se tient derrière lui (Bastion vivant). */
  | 'soi_et_allie_derriere';

export interface Action {
  nom: string;
  cible: Cible;
  effets: Effet[];
  /** D'autres volets, joués une fois chacun après le premier, chacun avec sa cible (une Apogée fait souvent trois choses). */
  suite?: { cible: Cible; effets: Effet[] }[];
}

export interface Capacite extends Action {
  cout: number;
}

/**
 * Le passif d'une créature : un trait toujours actif, sans coût ni tour.
 * Chaque genre est une règle du moteur ; la fiche en donne les chiffres.
 */
export type Passif = { nom: string } & (
  /** Les ennemis qui le frappent au contact reçoivent un statut (Four vivant, Épines de cristal). */
  | { type: 'riposte_contact'; statut: Statut; tours: number }
  /** Ses coups font plus mal à une cible qui porte ce statut (Souffle sur les braises). */
  | { type: 'bonus_contre_statut'; statut: Statut; pct: number }
  /** Tant qu'il tient debout, les ennemis qui portent ce statut subissent plus de dégâts, de tous (Verglas). */
  | { type: 'aura_degats_subis'; statut: Statut; pct: number }
  /** Ses soins donnent aussi de l'énergie à la cible (Eau vive). */
  | { type: 'soins_donnent_energie'; montant: number }
  /** Des points de critique en plus, et de l'énergie à chaque critique (Réfraction). */
  | { type: 'critique'; points: number; energieParCritique: number }
  /** L'allié qui se tient devant lui gagne de la VIT (Vent arrière). */
  | { type: 'allie_devant_vit'; points: number }
  /** L'allié qui se tient devant lui récupère des PV au début de son tour (Veille bleue). */
  | { type: 'allie_devant_soin'; pct: number }
  /** Au début du combat, Marque l'ennemi qui a la plus haute ATQ (Détection thermique). */
  | { type: 'marque_debut'; tours: number }
  /** Commence le combat avec de l'énergie (Affût). */
  | { type: 'energie_initiale'; montant: number }
  /** Récupère des PV au début de son tour (Sève lente). */
  | { type: 'regen_tour'; pct: number }
  /** Au début du combat, les alliés adjacents gagnent de l'énergie (Haute tension). */
  | { type: 'energie_adjacents_debut'; montant: number }
  /** Une fois par combat, sous un seuil de PV, un Bouclier d'une part de ses PV max (Dernier rempart). */
  | { type: 'bouclier_sous_seuil'; seuil: number; pct: number }
  /** De l'énergie chaque fois qu'un ennemi tombe, quel que soit le coup (Meute). */
  | { type: 'energie_par_ko_ennemi'; montant: number }
  /** De la VIT en plus ; chaque K.O. qu'il inflige lui donne de l'ATQ jusqu'à la fin du combat, un nombre de fois limité (Danse des lames). */
  | { type: 'danse_des_lames'; vit: number; atqParKo: number; max: number }
);

/**
 * Les breloques (section 4.10, étape U) : un objet par créature, effet fixe, échange libre. Huit au prototype.
 */
export type Breloque = 'meche' | 'verre' | 'briquet' | 'grelot' | 'loupe' | 'fiole' | 'ressort' | 'eteignoir';
export const BRELOQUES: Record<Breloque, { nom: string; texte: string }> = {
  meche: { nom: 'Mèche tressée', texte: '+20 d’énergie au début du combat.' },
  verre: { nom: 'Verre fumé', texte: '+15 % de DEF.' },
  briquet: { nom: 'Briquet', texte: 'Sa première attaque inflige Brûlure 2 tours.' },
  grelot: { nom: 'Grelot', texte: 'Provocation pendant 1 tour au début du combat.' },
  loupe: { nom: 'Loupe', texte: '+15 points de critique.' },
  fiole: { nom: 'Fiole de rosée', texte: 'Récupère 3 % de ses PV max au début de son tour.' },
  ressort: { nom: 'Ressort', texte: '+8 de VIT.' },
  eteignoir: { nom: 'Éteignoir', texte: 'Chaque attaque retire 10 d’énergie à la cible.' },
};
export const TOUTES_LES_BRELOQUES = Object.keys(BRELOQUES) as Breloque[];
/** Les chiffres des breloques, réglables. */
export const EFFETS_DES_BRELOQUES = { meche: 20, verre: 0.15, briquetTours: 2, grelotTours: 1, loupe: 15, fiole: 3, ressort: 8, eteignoir: 10 };

export interface FicheDeCombat {
  id: string;
  nom: string;
  element: Element;
  famille: Famille;
  role: Role;
  portee: Portee;
  temperament: Temperament;
  /** Stats déjà calculées : rôle, rareté, Flamme et éveil compris. */
  stats: Stats;
  base: Action;
  speciale: Capacite;
  passif?: Passif;
  /** La breloque qu'elle porte (étape U). */
  breloque?: Breloque;
}

/**
 * Les mécaniques propres des trois Gardiens (section 4.7, étape K) : chacune
 * demande une autre réponse de l'équipe.
 * - veille_des_pierres : tant qu'un de ses gardes tient debout, le Gardien ne
 *   subit que la moitié des dégâts (on abat l'escorte d'abord) ;
 * - maree_montante : à chacun de ses trois tours, avant d'agir, une vague
 *   frappe toute l'équipe adverse et lui retire de l'énergie (on encaisse, ou
 *   on prend l'élément qui résiste à l'Onde) ;
 * - sporee : à deux tiers puis à un tiers de ses PV, il libère des spores qui
 *   soignent son camp et le rendent plus fort (on frappe fort et vite).
 */
export type MecaniqueDeGardien = 'veille_des_pierres' | 'maree_montante' | 'sporee';

export const MECANIQUES: Record<MecaniqueDeGardien, { nom: string; texte: string }> = {
  veille_des_pierres: { nom: 'Veille des pierres', texte: 'Tant qu\'un de ses gardes tient debout, le Gardien ne subit que la moitié des dégâts.' },
  maree_montante: { nom: 'Marée montante', texte: 'Tous les trois tours du Gardien, une vague frappe toute ton équipe et lui retire 25 d\'énergie.' },
  sporee: { nom: 'Sporée', texte: 'À deux tiers puis à un tiers de ses PV, le Gardien soigne son camp de 20 % et gagne 20 % d\'ATQ.' },
};

/** Le Gardien : PV ×3 et ATQ ×1,3 (section 4.7), plus sa mécanique. */
export const GARDIEN = { pv: 3, atq: 1.3, veille: 0.5, vague: { tous: 3, coef: 0.45, energie: 25 }, spores: { seuils: [2 / 3, 1 / 3], soin: 0.2, atq: 0.2 } };

export interface Placement {
  fiche: FicheDeCombat;
  colonne: Colonne;
  /** 0 en haut, 2 en bas. */
  rangee: 0 | 1 | 2;
  /** Cette créature est le Gardien de l'étape. */
  gardien?: MecaniqueDeGardien;
}

export type Evenement =
  | { type: 'debut'; unites: { id: string; camp: Camp; colonne: Colonne; rangee: number; fiche: string; pv: number; pvMax: number; energie: number; bouclier: number; gardien?: MecaniqueDeGardien }[] }
  /** La mécanique d'un Gardien se déclenche : la scène la met en scène sur ces cibles. */
  | { type: 'mecanique'; porteur: string; mecanique: MecaniqueDeGardien; nom: string; cibles: string[] }
  /** Une mécanique qui durait s'éteint (la Veille des pierres, quand le dernier garde tombe). */
  | { type: 'mecanique_fin'; porteur: string; mecanique: MecaniqueDeGardien }
  | { type: 'tour'; acteur: string; numero: number }
  | { type: 'action'; acteur: string; nom: string; speciale: boolean; portee: Portee; cibles: string[] }
  /** Un autre volet de la même capacité (Action.suite) : ses cibles, pour que l'écran sache où le jouer. */
  | { type: 'volet'; acteur: string; nom: string; numero: number; cibles: string[] }
  | { type: 'degats'; source: string; cible: string; montant: number; critique: boolean; avantage: number; absorbe: number; pv: number; bouclier: number }
  | { type: 'brulure'; cible: string; montant: number; pv: number }
  | { type: 'soin'; source: string; cible: string; montant: number; pv: number }
  | { type: 'bouclier'; cible: string; bouclier: number }
  | { type: 'statut'; cible: string; statut: Statut; tours: number }
  | { type: 'statut_fin'; cible: string; statut: Statut }
  /** Un passif se déclenche de façon visible : la scène affiche son nom. */
  | { type: 'passif'; porteur: string; nom: string }
  | { type: 'bonus'; cible: string; stat: 'atq' | 'def' | 'vit' | 'reduction'; pct: number; tours: number }
  | { type: 'energie'; cible: string; energie: number }
  | { type: 'passe'; acteur: string }
  | { type: 'ko'; cible: string }
  | { type: 'nuit'; multiplicateur: number }
  | { type: 'fin'; vainqueur: Camp; actions: number };

export interface ResultatDeCombat {
  vainqueur: Camp;
  actions: number;
  journal: Evenement[];
}

/** Les statuts qui aident celui qui les porte : Crochets d'acier les lui retire. */
export const STATUTS_FAVORABLES: readonly Statut[] = ['regeneration', 'provocation', 'riposte', 'renvoi', 'sursis'];

/** Les constantes de la section 4.6, réglables. */
export const REGLES_DE_COMBAT = {
  /** Multiplicateur global des dégâts : 2 donne des combats de 30 à 40 actions. */
  degats: 2,
  energieMax: 100,
  energieParAttaque: 30,
  energieParCoupRecu: 10,
  chanceDeCritique: 5,
  multiplicateurCritique: 1.5,
  avantage: 1.25,
  desavantage: 0.8,
  abri: 0.75,
  marque: 1.2,
  ralentissement: -0.25,
  brulure: 0.2,
  plafondBouclier: 0.5,
  debutDeLaNuit: 80,
  pasDeLaNuit: 10,
  hausseParPas: 0.1,
  actionsMax: 300,
  /** Usure : part des PV max perdue par chaque créature au début de son tour (0 : pas d'usure). Réglage d'expérience. */
  usure: 0,
};

const FORT_CONTRE: Record<Element, Element> = { onde: 'braise', braise: 'seve', seve: 'foudre', foudre: 'onde' };

export function avantageElementaire(attaquant: Element, defenseur: Element): number {
  if (FORT_CONTRE[attaquant] === defenseur) return REGLES_DE_COMBAT.avantage;
  if (FORT_CONTRE[defenseur] === attaquant) return REGLES_DE_COMBAT.desavantage;
  return 1;
}

/** Dégâts avant multiplicateurs : avec une DEF égale à l'ATQ, on encaisse la moitié. */
export function degatsDeBase(atq: number, def: number, coef: number): number {
  return (coef * atq * atq) / (atq + def);
}

interface Modificateur {
  stat: 'atq' | 'def' | 'vit' | 'reduction';
  pct: number;
  tours: number;
  /** Posé pendant le tour de son porteur : ce tour-là ne compte pas. */
  neuf?: boolean;
}

interface Unite {
  id: string;
  camp: Camp;
  colonne: Colonne;
  rangee: number;
  fiche: FicheDeCombat;
  pvMax: number;
  pv: number;
  energie: number;
  bouclier: number;
  echeance: number;
  statuts: Map<Statut, { tours: number; valeur: number; neuf?: boolean }>;
  immuniteEtourdissement: number;
  modificateurs: Modificateur[];
  /** Bonus permanents de préparation (synergies), en fraction. */
  base: { atq: number; def: number; vit: number; critique: number; degatsCritiques: number };
  croissance: { pas: number; nombre: number };
  debout: boolean;
  gardien?: MecaniqueDeGardien;
  /** Les tours joués par ce Gardien, et les seuils de PV déjà passés (Sporée). */
  toursDeGardien: number;
  seuilsPasses: number;
  /** Dernier rempart déjà servi ; cumuls de Danse des lames (et leur nombre au lancement de la capacité en cours). */
  rempartServi: boolean;
  /** Le Briquet a servi (sa première attaque). */
  briquetServi?: boolean;
  cumulsDeDanse: number;
  cumulsAuLancement: number;
  /** Le statut que reçoit qui le frappe, tant que dure sa Riposte. */
  riposte?: { statut: Statut; tours: number };
}

interface Synergies {
  brulureALAttaque: boolean;
  soinsRecus: number;
  soinApresSpecialeFollet: boolean;
}

/** Résout un combat entier. L'adversaire est à gauche, le joueur à droite. */
export function simulerCombat(joueur: readonly Placement[], adversaire: readonly Placement[], graine: number): ResultatDeCombat {
  const R = REGLES_DE_COMBAT;
  const alea: Aleatoire = creerAleatoire(graine);
  const journal: Evenement[] = [];
  const unites: Unite[] = [];

  const creer = (p: Placement, camp: Camp): Unite => {
    // le Gardien : une fiche à part, PV et ATQ relevés
    const fiche = p.gardien ? { ...p.fiche, stats: { ...p.fiche.stats, pv: Math.round(p.fiche.stats.pv * GARDIEN.pv), atq: Math.round(p.fiche.stats.atq * GARDIEN.atq) } } : p.fiche;
    return {
    id: `${camp}-${p.colonne}-${p.rangee}`,
    camp,
    colonne: p.colonne,
    rangee: p.rangee,
    fiche,
    pvMax: fiche.stats.pv,
    pv: fiche.stats.pv,
    energie: (p.fiche.passif?.type === 'energie_initiale' ? p.fiche.passif.montant : 0) + (p.fiche.breloque === 'meche' ? EFFETS_DES_BRELOQUES.meche : 0),
    bouclier: 0,
    echeance: 0,
    statuts: new Map(),
    immuniteEtourdissement: 0,
    modificateurs: [],
    base: { atq: 0, def: 0, vit: 0, critique: 0, degatsCritiques: 0 },
    croissance: { pas: 0, nombre: 0 },
    debout: true,
    ...(p.gardien ? { gardien: p.gardien } : {}),
    toursDeGardien: 0,
    seuilsPasses: 0,
    rempartServi: false,
    cumulsDeDanse: 0,
    cumulsAuLancement: 0,
    };
  };
  for (const p of joueur) unites.push(creer(p, 'joueur'));
  for (const p of adversaire) unites.push(creer(p, 'adversaire'));
  const ids = new Set<string>();
  for (const u of unites) {
    if (ids.has(u.id)) throw new Error(`Deux créatures sur la même case : ${u.id}`);
    ids.add(u.id);
  }

  const synergies: Record<Camp, Synergies> = {
    joueur: preparerSynergies(unites.filter((u) => u.camp === 'joueur')),
    adversaire: preparerSynergies(unites.filter((u) => u.camp === 'adversaire')),
  };

  const stat = (u: Unite, s: 'atq' | 'def' | 'vit'): number => {
    let pct = u.base[s];
    for (const m of u.modificateurs) if (m.stat === s) pct += m.pct;
    if (s === 'vit' && u.statuts.has('ralentissement')) pct += R.ralentissement;
    if (s !== 'vit') pct += u.croissance.pas * u.croissance.nombre;
    let fixe = 0;
    if (s === 'vit') for (const d of derriere(u)) if (d.fiche.passif?.type === 'allie_devant_vit') fixe += d.fiche.passif.points;
    if (s === 'vit' && u.fiche.passif?.type === 'danse_des_lames') fixe += u.fiche.passif.vit;
    if (s === 'atq' && u.fiche.passif?.type === 'danse_des_lames') pct += (u.cumulsDeDanse * u.fiche.passif.atqParKo) / 100;
    // les breloques de stat : Verre fumé, Ressort
    if (s === 'def' && u.fiche.breloque === 'verre') pct += EFFETS_DES_BRELOQUES.verre;
    if (s === 'vit' && u.fiche.breloque === 'ressort') fixe += EFFETS_DES_BRELOQUES.ressort;
    return Math.max(1, u.fiche.stats[s] * (1 + pct) + fixe);
  };
  /** Les alliés debout qui se tiennent derrière u, dans sa rangée (u à l'avant). */
  const derriere = (u: Unite): Unite[] =>
    u.colonne !== 'avant' ? [] : unites.filter((v) => v.camp === u.camp && v.debout && v.colonne === 'arriere' && v.rangee === u.rangee);
  const allies = (u: Unite) => unites.filter((v) => v.camp === u.camp && v.debout);
  const ennemis = (u: Unite) => unites.filter((v) => v.camp !== u.camp && v.debout);

  // préparation
  for (const u of unites) {
    u.pv = u.pvMax;
    u.echeance = 1000 / stat(u, 'vit');
    if (u.bouclier > 0) u.bouclier = Math.min(u.bouclier, u.pvMax * R.plafondBouclier);
  }
  journal.push({
    type: 'debut',
    unites: unites.map((u) => ({ id: u.id, camp: u.camp, colonne: u.colonne, rangee: u.rangee, fiche: u.fiche.id, pv: u.pv, pvMax: u.pvMax, energie: u.energie, bouclier: u.bouclier, ...(u.gardien ? { gardien: u.gardien } : {}) })),
  });
  // la Veille des pierres s'annonce dès le début : on sait qu'il faut abattre l'escorte
  for (const u of unites) if (u.gardien === 'veille_des_pierres' && allies(u).length > 1) journal.push({ type: 'mecanique', porteur: u.id, mecanique: u.gardien, nom: MECANIQUES[u.gardien].nom, cibles: [u.id] });

  // les passifs du début : Marque sur l'ennemi le plus fort, énergie d'avance
  for (const u of unites) {
    const p = u.fiche.passif;
    if (p?.type === 'marque_debut') {
      const cible = ennemis(u).sort((x, y) => stat(y, 'atq') - stat(x, 'atq'))[0];
      if (!cible) continue;
      journal.push({ type: 'passif', porteur: u.id, nom: p.nom });
      const actuel = cible.statuts.get('marque');
      cible.statuts.set('marque', { tours: Math.max(p.tours, actuel?.tours ?? 0), valeur: 0 });
      journal.push({ type: 'statut', cible: cible.id, statut: 'marque', tours: p.tours });
    }
    if (p?.type === 'energie_initiale') journal.push({ type: 'passif', porteur: u.id, nom: p.nom });
    // les breloques du début : la Mèche tressée (son énergie est déjà là), le Grelot
    if (u.fiche.breloque === 'meche') journal.push({ type: 'passif', porteur: u.id, nom: BRELOQUES.meche.nom });
    if (u.fiche.breloque === 'grelot') {
      journal.push({ type: 'passif', porteur: u.id, nom: BRELOQUES.grelot.nom });
      u.statuts.set('provocation', { tours: EFFETS_DES_BRELOQUES.grelotTours, valeur: 0 });
      journal.push({ type: 'statut', cible: u.id, statut: 'provocation', tours: EFFETS_DES_BRELOQUES.grelotTours });
    }
    if (p?.type === 'energie_adjacents_debut') {
      // les adjacents : les voisins de colonne, plus la case devant ou derrière (section 4.6)
      const adj = unites.filter((v) => v.camp === u.camp && v !== u && ((v.colonne === u.colonne && Math.abs(v.rangee - u.rangee) === 1) || (v.colonne !== u.colonne && v.rangee === u.rangee)));
      if (adj.length > 0) {
        journal.push({ type: 'passif', porteur: u.id, nom: p.nom });
        for (const v of adj) {
          v.energie = Math.min(R.energieMax, v.energie + p.montant);
          journal.push({ type: 'energie', cible: v.id, energie: v.energie });
        }
      }
    }
  }

  // l'ordre du Vaillant : colonne avant, même rangée, rangée voisine, puis de haut en bas
  const ordreVaillant = (_acteur: Unite, ref: Unite) => (b: Unite, c: Unite) =>
    (b.colonne === 'avant' ? 0 : 1) - (c.colonne === 'avant' ? 0 : 1) ||
    Math.abs(b.rangee - ref.rangee) - Math.abs(c.rangee - ref.rangee) ||
    b.rangee - c.rangee;

  const atteignables = (u: Unite): Unite[] => {
    let liste = ennemis(u);
    // la Garde : tant qu'un allié tient debout devant, l'arrière ne peut pas être visé au contact
    if (u.fiche.portee === 'contact' && liste.some((e) => e.colonne === 'avant')) liste = liste.filter((e) => e.colonne === 'avant');
    const provocateurs = liste.filter((e) => e.statuts.has('provocation'));
    return provocateurs.length > 0 ? provocateurs : liste;
  };

  const choisirCible = (u: Unite): Unite | undefined => {
    const liste = atteignables(u).sort(ordreVaillant(u, u));
    if (liste.length === 0) return undefined;
    const pct = (v: Unite) => v.pv / v.pvMax;
    switch (u.fiche.temperament) {
      case 'feroce':
        return [...liste].sort((a, b) => pct(a) - pct(b))[0];
      case 'malin':
        return [...liste].sort((a, b) => stat(b, 'atq') - stat(a, 'atq'))[0];
      case 'sournois': {
        const arriere = liste.filter((v) => v.colonne === 'arriere');
        return [...(arriere.length > 0 ? arriere : liste)].sort((a, b) => a.pv - b.pv)[0];
      }
      default:
        return liste[0];
    }
  };

  /** L'ennemi qui a le moins de PV, Garde ignorée, Provocation respectée. */
  const ennemiMoinsDePv = (u: Unite, exclus: readonly Unite[] = []): Unite | undefined => {
    let liste = ennemis(u).filter((v) => !exclus.includes(v));
    const provocateurs = liste.filter((e) => e.statuts.has('provocation'));
    if (provocateurs.length > 0) liste = provocateurs;
    return liste.sort((a, b) => a.pv - b.pv || ordreVaillant(u, u)(a, b))[0];
  };
  const parAtq = (a: Unite, b: Unite) => stat(b, 'atq') - stat(a, 'atq');

  /** ref : la cible de l'action en cours, pour les volets « sur » qui en dépendent. */
  const cibles = (u: Unite, action: Pick<Action, 'cible'>, ref?: Unite): Unite[] => {
    switch (action.cible) {
      case 'soi':
        return [u];
      case 'allie_plus_blesse':
        return [allies(u).sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax || ordreVaillant(u, u)(a, b))[0]!];
      case 'deux_allies_plus_blesses':
        return allies(u).sort((a, b) => a.pv / a.pvMax - b.pv / b.pvMax || ordreVaillant(u, u)(a, b)).slice(0, 2);
      case 'allie_plus_forte_atq': {
        const autres = allies(u).filter((v) => v !== u);
        return [(autres.length > 0 ? autres : [u]).sort((a, b) => stat(b, 'atq') - stat(a, 'atq'))[0]!];
      }
      case 'deux_allies_plus_forte_atq': {
        const autres = allies(u).filter((v) => v !== u).sort(parAtq);
        return (autres.length >= 2 ? autres : allies(u).sort(parAtq)).slice(0, 2);
      }
      case 'tous_allies':
        return allies(u);
      case 'autres_allies':
        return allies(u).filter((v) => v !== u);
      case 'soi_et_allie_derriere':
        return [u, ...derriere(u)];
      case 'colonne_avant_alliee': {
        const liste = allies(u);
        const avant = liste.filter((v) => v.colonne === 'avant');
        return avant.length > 0 ? avant : liste;
      }
      case 'ennemi_plus_forte_atq': {
        // la prise vise l'ennemi le plus fort où qu'il soit : ni la Garde ni la Provocation ne l'en détournent
        const liste = ennemis(u).sort(ordreVaillant(u, u));
        const c = [...liste].sort((a, b) => stat(b, 'atq') - stat(a, 'atq'))[0];
        return c ? [c] : [];
      }
      case 'autre_ennemi_plus_forte_atq': {
        const c = ennemis(u).sort(ordreVaillant(u, u)).filter((v) => v !== ref).sort(parAtq)[0];
        return c ? [c] : [];
      }
      case 'arriere_plus_forte_atq_sauf_cible': {
        const autres = ennemis(u).sort(ordreVaillant(u, u)).filter((v) => v !== ref);
        const arriere = autres.filter((v) => v.colonne === 'arriere');
        const c = (arriere.length > 0 ? arriere : autres).sort(parAtq)[0];
        return c ? [c] : [];
      }
      case 'ennemi_ralenti_plus_forte_atq': {
        const c = ennemis(u).filter((v) => v.statuts.has('ralentissement')).sort(ordreVaillant(u, u)).sort(parAtq)[0];
        return c ? [c] : [];
      }
      case 'ennemi_moins_de_pv': {
        const c = ennemiMoinsDePv(u);
        return c ? [c] : [];
      }
      case 'tous_ennemis':
        return ennemis(u);
      case 'colonne_arriere_ennemie': {
        const liste = ennemis(u);
        const arriere = liste.filter((v) => v.colonne === 'arriere');
        return arriere.length > 0 ? arriere : liste;
      }
      case 'colonne_avant_ennemie': {
        const liste = ennemis(u);
        const avant = liste.filter((v) => v.colonne === 'avant');
        return avant.length > 0 ? avant : liste;
      }
      default: {
        const c = choisirCible(u);
        return c ? [c] : [];
      }
    }
  };

  let actions = 0;
  /** Celui dont c'est le tour : ce qu'il se pose à lui-même ne perd pas ce tour (section 4.6). */
  let acteurCourant: Unite | undefined;
  /** Les cibles déjà éteintes par l'action en cours (l'Éteignoir, une fois par attaque). */
  const eteintes = new Set<Unite>();
  const multiplicateurDeNuit = (): number =>
    actions < R.debutDeLaNuit ? 1 : 1 + R.hausseParPas * (1 + Math.floor((actions - R.debutDeLaNuit) / R.pasDeLaNuit));

  const donnerEnergie = (u: Unite, montant: number): void => {
    if (!u.debout) return;
    // un montant négatif retire de l'énergie (Grand circuit, Crochets d'acier), jamais sous zéro
    u.energie = Math.max(0, Math.min(R.energieMax, u.energie + montant));
    journal.push({ type: 'energie', cible: u.id, energie: u.energie });
  };

  const mettreKo = (u: Unite, par?: Unite): void => {
    u.debout = false;
    u.pv = 0;
    journal.push({ type: 'ko', cible: u.id });
    // Meute : chaque ennemi qui tombe donne de l'énergie, quel que soit le coup
    for (const m of unites) {
      const pm = m.fiche.passif;
      if (m.debout && m.camp !== u.camp && pm?.type === 'energie_par_ko_ennemi') {
        journal.push({ type: 'passif', porteur: m.id, nom: pm.nom });
        donnerEnergie(m, pm.montant);
      }
    }
    // Danse des lames : le K.O. qu'il inflige lui-même l'aiguise, jusqu'à la fin du combat
    const pp = par?.fiche.passif;
    if (par?.debout && par.camp !== u.camp && pp?.type === 'danse_des_lames' && par.cumulsDeDanse < pp.max) {
      par.cumulsDeDanse += 1;
      journal.push({ type: 'passif', porteur: par.id, nom: pp.nom });
      journal.push({ type: 'bonus', cible: par.id, stat: 'atq', pct: pp.atqParKo, tours: 0 });
    }
    // le dernier garde tombe : la Veille des pierres s'éteint
    for (const g of unites)
      if (g.debout && g.gardien === 'veille_des_pierres' && g.camp === u.camp && allies(g).length === 1) journal.push({ type: 'mecanique_fin', porteur: g.id, mecanique: g.gardien });
  };

  /** Sporée : à chaque seuil de PV franchi, le camp du Gardien se soigne et le Gardien gagne de l'ATQ. */
  const sporee = (g: Unite): void => {
    const seuils = GARDIEN.spores.seuils;
    while (g.seuilsPasses < seuils.length && g.pv / g.pvMax <= seuils[g.seuilsPasses]!) {
      g.seuilsPasses += 1;
      const camp = allies(g);
      journal.push({ type: 'mecanique', porteur: g.id, mecanique: 'sporee', nom: MECANIQUES.sporee.nom, cibles: camp.map((v) => v.id) });
      for (const v of camp) soigner(g, v, v.pvMax * GARDIEN.spores.soin, false);
      g.base.atq += GARDIEN.spores.atq;
      journal.push({ type: 'bonus', cible: g.id, stat: 'atq', pct: GARDIEN.spores.atq * 100, tours: 0 });
    }
  };

  /** Marée montante : tous les trois tours du Gardien, une vague sur toute l'équipe adverse. */
  const maree = (g: Unite): void => {
    g.toursDeGardien += 1;
    if (g.toursDeGardien % GARDIEN.vague.tous !== 0) return;
    const cibles = ennemis(g);
    journal.push({ type: 'mecanique', porteur: g.id, mecanique: 'maree_montante', nom: MECANIQUES.maree_montante.nom, cibles: cibles.map((v) => v.id) });
    for (const c of cibles) {
      if (!c.debout) continue;
      frapper(g, c, GARDIEN.vague.coef);
      if (c.debout) {
        c.energie = Math.max(0, c.energie - GARDIEN.vague.energie);
        journal.push({ type: 'energie', cible: c.id, energie: c.energie });
      }
    }
  };

  /** Les PV sont tombés à zéro : le Sursis le retient une fois (1 PV, puis un soin), sinon il est K.O. */
  const tomber = (u: Unite, par?: Unite): void => {
    const sursis = u.statuts.get('sursis');
    if (sursis) {
      u.statuts.delete('sursis');
      journal.push({ type: 'statut_fin', cible: u.id, statut: 'sursis' });
      journal.push({ type: 'passif', porteur: u.id, nom: 'Sursis' });
      u.pv = 1;
      soigner(u, u, (u.pvMax * sursis.valeur) / 100, false);
      return;
    }
    mettreKo(u, par);
  };

  /** Des dégâts tels quels, sans critique ni multiplicateur (le Renvoi) : le Bouclier les absorbe d'abord. */
  const blesserTelQuel = (source: Unite, cible: Unite, brut: number): void => {
    let montant = Math.max(1, Math.round(brut));
    const absorbe = Math.min(cible.bouclier, montant);
    cible.bouclier -= absorbe;
    montant -= absorbe;
    cible.pv = Math.max(0, cible.pv - montant);
    journal.push({ type: 'degats', source: source.id, cible: cible.id, montant: montant + absorbe, critique: false, avantage: 1, absorbe, pv: cible.pv, bouclier: cible.bouclier });
    if (cible.pv <= 0) tomber(cible, source);
  };

  const frapper = (source: Unite, cible: Unite, coef: number, critiqueForce = false): void => {
    const avantage = avantageElementaire(source.fiche.element, cible.fiche.element);
    const ps = source.fiche.passif;
    // le tirage a toujours lieu : un critique forcé ne décale pas le hasard des coups suivants
    const tire = alea.chance(R.chanceDeCritique + source.base.critique + (ps?.type === 'critique' ? ps.points : 0) + (source.fiche.breloque === 'loupe' ? EFFETS_DES_BRELOQUES.loupe : 0));
    const critique = critiqueForce || tire;
    let a = multiplicateurDeNuit();
    if (ps?.type === 'bonus_contre_statut' && cible.statuts.has(ps.statut)) a *= 1 + ps.pct / 100;
    for (const g of unites) {
      const pg = g.fiche.passif;
      if (pg?.type === 'aura_degats_subis' && g.debout && g.camp !== cible.camp && cible.statuts.has(pg.statut)) a *= 1 + pg.pct / 100;
    }
    if (cible.statuts.has('marque')) a *= R.marque;
    // la Réduction des dégâts subis : les bonus se cumulent, sans jamais tout effacer
    const reduction = cible.modificateurs.filter((m) => m.stat === 'reduction').reduce((t, m) => t + m.pct, 0);
    if (reduction > 0) a *= Math.max(0.1, 1 - reduction);
    if (cible.gardien === 'veille_des_pierres' && allies(cible).some((v) => v !== cible)) a *= GARDIEN.veille;
    const devant = unites.find((v) => v.camp === cible.camp && v.debout && v.colonne === 'avant' && v.rangee === cible.rangee);
    if (cible.colonne === 'arriere' && devant) a *= R.abri;
    const k = critique ? R.multiplicateurCritique + source.base.degatsCritiques : 1;
    let montant = Math.max(1, Math.round(degatsDeBase(stat(source, 'atq'), stat(cible, 'def'), coef) * R.degats * avantage * k * a));
    const absorbe = Math.min(cible.bouclier, montant);
    cible.bouclier -= absorbe;
    montant -= absorbe;
    cible.pv = Math.max(0, cible.pv - montant);
    journal.push({ type: 'degats', source: source.id, cible: cible.id, montant: montant + absorbe, critique, avantage, absorbe, pv: cible.pv, bouclier: cible.bouclier });
    if (cible.pv <= 0) tomber(cible, source);
    if (cible.debout) donnerEnergie(cible, R.energieParCoupRecu);
    // les breloques d'attaque : le Briquet allume la première, l'Éteignoir souffle l'énergie de la cible
    if (cible.debout && source.fiche.breloque === 'briquet' && !source.briquetServi) {
      source.briquetServi = true;
      journal.push({ type: 'passif', porteur: source.id, nom: BRELOQUES.briquet.nom });
      poser(source, cible, 'brulure', EFFETS_DES_BRELOQUES.briquetTours);
    }
    // l'Éteignoir agit une fois par attaque et par cible, même quand l'attaque frappe plusieurs fois (Sept éclats)
    if (cible.debout && source.fiche.breloque === 'eteignoir' && cible.energie > 0 && !eteintes.has(cible)) {
      eteintes.add(cible);
      cible.energie = Math.max(0, cible.energie - EFFETS_DES_BRELOQUES.eteignoir);
      journal.push({ type: 'energie', cible: cible.id, energie: cible.energie });
    }
    // Dernier rempart : une fois par combat, passé sous le seuil, un Bouclier
    const pr = cible.fiche.passif;
    if (cible.debout && pr?.type === 'bouclier_sous_seuil' && !cible.rempartServi && cible.pv / cible.pvMax < pr.seuil / 100) {
      cible.rempartServi = true;
      journal.push({ type: 'passif', porteur: cible.id, nom: pr.nom });
      cible.bouclier = Math.min(cible.pvMax * R.plafondBouclier, cible.bouclier + (cible.pvMax * pr.pct) / 100);
      journal.push({ type: 'bouclier', cible: cible.id, bouclier: cible.bouclier });
    }
    if (cible.debout && cible.gardien === 'sporee') sporee(cible);
    if (critique && ps?.type === 'critique') donnerEnergie(source, ps.energieParCritique);
    // la Riposte (statut des stades 2 et 3) : qui le frappe, même à distance, repart avec un statut
    if (cible.debout && source.debout && source.camp !== cible.camp && cible.riposte && cible.statuts.has('riposte')) {
      journal.push({ type: 'passif', porteur: cible.id, nom: 'Riposte' });
      poser(cible, source, cible.riposte.statut, cible.riposte.tours);
    }
    // le Renvoi : une part des dégâts de contact revient à l'attaquant, telle quelle (comme la Riposte, seulement
    // si le défenseur tient encore debout)
    const renvoi = cible.statuts.get('renvoi');
    if (renvoi && cible.debout && source.debout && source.camp !== cible.camp && source.fiche.portee === 'contact' && montant + absorbe > 0) {
      journal.push({ type: 'passif', porteur: cible.id, nom: 'Renvoi' });
      blesserTelQuel(cible, source, ((montant + absorbe) * renvoi.valeur) / 100);
    }
    // la riposte au contact : celui qui frappe repart avec un statut
    const pc = cible.fiche.passif;
    if (pc?.type === 'riposte_contact' && cible.debout && source.debout && source.fiche.portee === 'contact') {
      journal.push({ type: 'passif', porteur: cible.id, nom: pc.nom });
      poser(cible, source, pc.statut, pc.tours);
    }
  };

  /** declencheur : faux pour les soins qui ne doivent pas lancer les passifs du soigneur (synergie des Follets). */
  const soigner = (source: Unite, cible: Unite, montantBrut: number, declencheur = true): void => {
    if (!cible.debout) return;
    const montant = Math.round(montantBrut * synergies[cible.camp].soinsRecus);
    const avant = cible.pv;
    cible.pv = Math.min(cible.pvMax, cible.pv + montant);
    journal.push({ type: 'soin', source: source.id, cible: cible.id, montant: cible.pv - avant, pv: cible.pv });
    const p = source.fiche.passif;
    if (declencheur && p?.type === 'soins_donnent_energie') donnerEnergie(cible, p.montant);
  };

  const autour = (cible: Unite, zone: 'voisins' | 'derriere' | 'en_face'): Unite[] =>
    unites.filter(
      (v) =>
        v.camp === cible.camp &&
        v.debout &&
        v !== cible &&
        (zone === 'voisins'
          ? v.colonne === cible.colonne && Math.abs(v.rangee - cible.rangee) === 1
          : zone === 'derriere'
            ? cible.colonne === 'avant' && v.colonne === 'arriere' && v.rangee === cible.rangee
            : v.colonne !== cible.colonne && v.rangee === cible.rangee),
    );

  /** valeurFixe : le pourcentage d'un Renvoi ou d'un Sursis. */
  const poser = (source: Unite, cible: Unite, statut: Statut, tours: number, valeurFixe = 0): void => {
    if (statut === 'etourdissement' && cible.immuniteEtourdissement > 0) return;
    const valeur = statut === 'brulure' ? stat(source, 'atq') * R.brulure * R.degats : statut === 'regeneration' ? stat(source, 'atq') * 0.3 : valeurFixe;
    const actuel = cible.statuts.get(statut);
    cible.statuts.set(statut, { tours: Math.max(tours, actuel?.tours ?? 0), valeur: Math.max(valeur, actuel?.valeur ?? 0), neuf: cible === acteurCourant });
    journal.push({ type: 'statut', cible: cible.id, statut, tours });
  };

  /** Les statuts de chaque cible au moment où la capacité la touche (si_statut). */
  const statutsAuLancement = new Map<Unite, Set<Statut>>();
  /** Ce qui s'applique encore quand la cible vient de tomber : ce qui touche les autres. */
  const APRES_K_O = new Set<Effet['type']>(['autour', 'rebond', 'sur', 'enchainer', 'si_statut']);

  /** ref : la cible principale de l'action, quand l'effet touche quelqu'un d'autre. */
  const appliquerEffet = (source: Unite, cible: Unite, e: Effet, ref?: Unite): void => {
    switch (e.type) {
      case 'degats':
        frapper(source, cible, e.coef, e.critiqueSous !== undefined && cible.pv / cible.pvMax < e.critiqueSous);
        break;
      case 'rebond': {
        // les autres ennemis, cible exclue, dans l'ordre du Vaillant vu depuis la cible
        const autres = ennemis(source).filter((v) => v !== cible).sort(ordreVaillant(source, cible)).slice(0, e.nombre);
        const coef = e.coef + (e.parCumul ?? 0) * source.cumulsAuLancement;
        for (const v of autres) if (v.debout) frapper(source, v, coef);
        break;
      }
      case 'frappes':
        for (let i = 0; i < e.nombre; i++) {
          let v: Unite | undefined = cible;
          if (e.vise === 'marque_moins_de_pv') {
            const marques = ennemis(source).filter((x) => x.statuts.has('marque'));
            v = (marques.length > 0 ? marques : ennemis(source)).sort((a, b) => a.pv - b.pv || ordreVaillant(source, source)(a, b))[0];
          }
          if (!v?.debout) break;
          frapper(source, v, e.coef);
        }
        break;
      case 'enchainer': {
        // tant que le dernier frappé tombe, il bondit sur l'ennemi qui a le moins de PV
        let dernier = cible;
        for (let i = 0; i < e.max && !dernier.debout; i++) {
          const suivant = ennemiMoinsDePv(source);
          if (!suivant) break;
          frapper(source, suivant, e.coef);
          dernier = suivant;
        }
        break;
      }
      case 'retirer_bonus':
        // la cible perd tout ce qui l'aide (décidé le 12 décembre) : bonus d'ATQ, de DEF, de VIT, Réduction des dégâts,
        // statuts favorables et Bouclier ; seuls ses malus restent
        cible.modificateurs = cible.modificateurs.filter((m) => m.stat !== 'reduction' && m.pct < 0);
        for (const st of STATUTS_FAVORABLES)
          if (cible.statuts.delete(st)) journal.push({ type: 'statut_fin', cible: cible.id, statut: st });
        if (cible.bouclier > 0) {
          cible.bouclier = 0;
          journal.push({ type: 'bouclier', cible: cible.id, bouclier: 0 });
        }
        break;
      case 'retirer_statuts':
        for (const st of e.statuts)
          if (cible.statuts.delete(st)) journal.push({ type: 'statut_fin', cible: cible.id, statut: st });
        break;
      case 'si_statut': {
        const avait = (statutsAuLancement.get(cible) ?? new Set(cible.statuts.keys())).has(e.statut);
        for (const f of avait ? e.alors : (e.sinon ?? [])) if (cible.debout || APRES_K_O.has(f.type)) appliquerEffet(source, cible, f, ref);
        break;
      }
      case 'riposte':
        cible.riposte = { statut: e.statut, tours: e.tours };
        poser(source, cible, 'riposte', e.duree);
        break;
      case 'renvoi':
        poser(source, cible, 'renvoi', e.duree, e.pct);
        break;
      case 'sursis':
        poser(source, cible, 'sursis', e.duree, e.pct);
        break;
      case 'soin_pct':
        soigner(source, cible, (cible.pvMax * e.pct) / 100);
        break;
      case 'reduction':
        cible.modificateurs.push({ stat: 'reduction', pct: e.pct / 100, tours: e.tours, neuf: cible === acteurCourant });
        journal.push({ type: 'bonus', cible: cible.id, stat: 'reduction', pct: e.pct, tours: e.tours });
        break;
      case 'sur':
        for (const v of cibles(source, { cible: e.cible }, cible)) for (const f of e.effets) if (v.debout) appliquerEffet(source, v, f, cible);
        break;
      case 'soin':
        soigner(source, cible, stat(source, 'atq') * e.coef);
        break;
      case 'statut':
        poser(source, cible, e.statut, e.tours);
        break;
      case 'bouclier':
        cible.bouclier = Math.min(cible.pvMax * R.plafondBouclier, cible.bouclier + (cible.pvMax * e.pct) / 100);
        journal.push({ type: 'bouclier', cible: cible.id, bouclier: cible.bouclier });
        break;
      case 'bonus':
        cible.modificateurs.push({ stat: e.stat, pct: e.pct / 100, tours: e.tours, neuf: cible === acteurCourant });
        journal.push({ type: 'bonus', cible: cible.id, stat: e.stat, pct: e.pct, tours: e.tours });
        break;
      case 'energie':
        donnerEnergie(cible, e.montant);
        break;
      case 'rejouer':
        cible.echeance = source.echeance - 0.001;
        break;
      case 'autour':
        for (const v of autour(cible, e.zone)) for (const f of e.effets) if (v.debout) appliquerEffet(source, v, f, ref);
        break;
    }
  };

  const appliquer = (source: Unite, action: Action, speciale: boolean): void => {
    const liste = cibles(source, action);
    source.cumulsAuLancement = source.cumulsDeDanse;
    statutsAuLancement.clear();
    journal.push({ type: 'action', acteur: source.id, nom: action.nom, speciale, portee: source.fiche.portee, cibles: liste.map((c) => c.id) });
    for (const cible of liste) {
      // les conditions (« si la cible brûlait déjà ») se lisent au moment où la capacité la touche, avant ses dégâts
      statutsAuLancement.set(cible, new Set(cible.statuts.keys()));
      for (const e of action.effets) {
        // une cible mise K.O. ne reçoit plus rien, mais ce qui touche ses voisins s'applique quand même
        if (!cible.debout && !APRES_K_O.has(e.type)) continue;
        appliquerEffet(source, cible, e);
      }
    }
    // les autres volets, une fois chacun, chacun avec sa cible
    (action.suite ?? []).forEach((volet, n) => {
      const cv = cibles(source, volet, liste[0]);
      journal.push({ type: 'volet', acteur: source.id, nom: action.nom, numero: n + 1, cibles: cv.map((c) => c.id) });
      for (const cible of cv) for (const e of volet.effets) if (cible.debout) appliquerEffet(source, cible, e, liste[0]);
    });
    if (!speciale && synergies[source.camp].brulureALAttaque && source.fiche.element === 'braise') {
      for (const c of liste) {
        if (c.debout && c.camp !== source.camp) poser(source, c, 'brulure', 1);
      }
    }
    if (speciale && synergies[source.camp].soinApresSpecialeFollet && source.fiche.famille === 'follets') {
      for (const v of allies(source)) soigner(source, v, v.pvMax * 0.03, false);
    }
  };

  const ordreDuTour = (a: Unite, b: Unite) =>
    a.echeance - b.echeance ||
    stat(b, 'vit') - stat(a, 'vit') ||
    (a.camp === 'joueur' ? 0 : 1) - (b.camp === 'joueur' ? 0 : 1) ||
    (a.colonne === 'avant' ? 0 : 1) - (b.colonne === 'avant' ? 0 : 1) ||
    a.rangee - b.rangee;

  const vainqueurSiFini = (): Camp | undefined => {
    if (!unites.some((u) => u.camp === 'adversaire' && u.debout)) return 'joueur';
    if (!unites.some((u) => u.camp === 'joueur' && u.debout)) return 'adversaire';
    return undefined;
  };

  let vainqueur = vainqueurSiFini();
  let nuitAnnoncee = 1;
  while (!vainqueur) {
    if (actions >= R.actionsMax) {
      vainqueur = 'adversaire';
      break;
    }
    const acteur = unites.filter((u) => u.debout).sort(ordreDuTour)[0]!;
    acteurCourant = acteur;
    eteintes.clear();
    actions += 1;
    const nuit = multiplicateurDeNuit();
    if (nuit !== nuitAnnoncee) {
      nuitAnnoncee = nuit;
      journal.push({ type: 'nuit', multiplicateur: nuit });
    }
    journal.push({ type: 'tour', acteur: acteur.id, numero: actions });

    // début de tour : Brûlure puis Régénération
    const brulure = acteur.statuts.get('brulure');
    if (brulure) {
      const montant = Math.max(1, Math.round(brulure.valeur * nuit));
      acteur.pv = Math.max(0, acteur.pv - montant);
      journal.push({ type: 'brulure', cible: acteur.id, montant, pv: acteur.pv });
      if (acteur.pv <= 0) tomber(acteur);
    }
    if (acteur.debout && R.usure > 0) {
      const montant = Math.max(1, Math.round(acteur.pvMax * R.usure));
      acteur.pv = Math.max(0, acteur.pv - montant);
      journal.push({ type: 'brulure', cible: acteur.id, montant, pv: acteur.pv });
      if (acteur.pv <= 0) tomber(acteur);
    }
    const regen = acteur.statuts.get('regeneration');
    if (acteur.debout && regen) soigner(acteur, acteur, regen.valeur);
    // les passifs de début de tour : Sève lente, Veille bleue de l'allié derrière
    const pa = acteur.fiche.passif;
    if (acteur.debout && pa?.type === 'regen_tour' && acteur.pv < acteur.pvMax) soigner(acteur, acteur, (acteur.pvMax * pa.pct) / 100);
    // la Fiole de rosée
    if (acteur.debout && acteur.fiche.breloque === 'fiole' && acteur.pv < acteur.pvMax) soigner(acteur, acteur, (acteur.pvMax * EFFETS_DES_BRELOQUES.fiole) / 100, false);
    if (acteur.debout)
      for (const d of derriere(acteur)) {
        const pd = d.fiche.passif;
        if (pd?.type === 'allie_devant_soin' && acteur.pv < acteur.pvMax) soigner(d, acteur, (acteur.pvMax * pd.pct) / 100);
      }

    // la Marée montante monte avant que le Gardien agisse, même étourdi : c'est le marais, pas lui
    if (acteur.debout && acteur.gardien === 'maree_montante') maree(acteur);
    if (acteur.debout && !vainqueurSiFini()) {
      if (acteur.statuts.has('etourdissement')) {
        journal.push({ type: 'passe', acteur: acteur.id });
        acteur.statuts.delete('etourdissement');
        acteur.immuniteEtourdissement = 2;
        journal.push({ type: 'statut_fin', cible: acteur.id, statut: 'etourdissement' });
      } else if (acteur.energie >= acteur.fiche.speciale.cout) {
        acteur.energie = 0;
        journal.push({ type: 'energie', cible: acteur.id, energie: 0 });
        appliquer(acteur, acteur.fiche.speciale, true);
      } else {
        appliquer(acteur, acteur.fiche.base, false);
        donnerEnergie(acteur, R.energieParAttaque);
      }
    }

    // fin de tour
    if (acteur.debout) {
      if (acteur.croissance.pas > 0 && acteur.croissance.nombre < 10) acteur.croissance.nombre += 1;
      // la prochaine échéance se calcule avant que les durées baissent : un Ralentissement d'un tour retarde bien le tour suivant
      acteur.echeance += 1000 / stat(acteur, 'vit');
      for (const [s, v] of [...acteur.statuts]) {
        if (v.neuf) {
          v.neuf = false;
          continue;
        }
        v.tours -= 1;
        if (v.tours <= 0) {
          acteur.statuts.delete(s);
          journal.push({ type: 'statut_fin', cible: acteur.id, statut: s });
        }
      }
      acteur.modificateurs = acteur.modificateurs.filter((m) => {
        if (m.neuf) {
          m.neuf = false;
          return true;
        }
        return (m.tours -= 1) > 0;
      });
      if (acteur.immuniteEtourdissement > 0) acteur.immuniteEtourdissement -= 1;
    }
    vainqueur = vainqueurSiFini();
  }

  journal.push({ type: 'fin', vainqueur, actions });
  return { vainqueur, actions, journal };
}

/** Synergies de la section 4.5 : un palier compte des créatures différentes. */
function preparerSynergies(equipe: Unite[]): Synergies {
  const compter = (cle: (u: Unite) => string) => {
    const m = new Map<string, Set<string>>();
    for (const u of equipe) {
      const k = cle(u);
      if (!m.has(k)) m.set(k, new Set());
      m.get(k)!.add(u.fiche.id);
    }
    return (k: string) => m.get(k)?.size ?? 0;
  };
  const element = compter((u) => u.fiche.element);
  const famille = compter((u) => u.fiche.famille);
  const s: Synergies = { brulureALAttaque: false, soinsRecus: 1, soinApresSpecialeFollet: false };
  // les mêmes paliers que ceux que l'interface annonce
  const palier = palierDe;

  const braise = palier(element('braise'));
  if (braise) for (const u of equipe) if (u.fiche.element === 'braise') u.base.atq += braise === 2 ? 0.18 : 0.1;
  if (braise === 2) s.brulureALAttaque = true;

  const onde = palier(element('onde'));
  if (onde) for (const u of equipe) if (u.fiche.element === 'onde') u.pvMax *= onde === 2 ? 1.3 : 1.15;
  if (onde === 2) s.soinsRecus = 1.25;

  const seve = palier(element('seve'));
  if (seve) for (const u of equipe) u.croissance.pas = u.fiche.element === 'seve' ? (seve === 2 ? 0.06 : 0.04) : seve === 2 ? 0.03 : 0;

  const foudre = palier(element('foudre'));
  if (foudre) for (const u of equipe) if (u.fiche.element === 'foudre') u.base.vit += foudre === 2 ? 0.15 : 0.12;
  if (foudre === 2) for (const u of equipe) u.energie = Math.max(u.energie, 25);

  const follets = palier(famille('follets'));
  if (follets) for (const u of equipe) u.energie += follets === 2 ? 30 : 15;
  if (follets === 2) s.soinApresSpecialeFollet = true;

  const mechas = palier(famille('mechas'));
  if (mechas) for (const u of equipe) u.base.def += mechas === 2 ? 0.2 : 0.1;
  if (mechas === 2) for (const u of equipe) u.bouclier += u.pvMax * 0.1;

  const ombres = palier(famille('ombres'));
  if (ombres) for (const u of equipe) u.base.critique += ombres === 2 ? 20 : 10;
  if (ombres === 2) for (const u of equipe) u.base.degatsCritiques += 0.25;

  for (const u of equipe) u.energie = Math.min(100, u.energie);
  return s;
}
