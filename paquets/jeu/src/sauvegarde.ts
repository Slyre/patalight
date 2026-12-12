import { APPEL, TOUTES_LES_BRELOQUES, type Breloque, appelsVierges, CADEAU_DE_DEPART, paliersAtteints, nouvellePartie, reserveVide, type EtatDePartie, type EtatDesAppels, type Possession, type Variante } from '@patalight/coeur';
import { creatures, formes, type CaseDeFormation } from '@patalight/donnees';

/**
 * La sauvegarde (section 9.4) : seulement ce que le joueur a fait. Les stats,
 * la puissance et les synergies se recalculent au chargement. Un numéro de
 * version et une migration par version : une vieille sauvegarde se lit
 * toujours. Ce fichier ne touche pas au navigateur ; le branchement est dans
 * persistance.ts.
 */

export const VERSION_DE_SAUVEGARDE = 2;

export interface Sauvegarde {
  version: number;
  cree_le: string;
  /** La dernière écriture : au lancement, l'écart avec maintenant nourrit le calcul hors ligne. */
  vu_le: string;
  route: { etapes_franchies: number; echecs_de_suite: number; combats: number; etape_choisie: number };
  flamme: number;
  /** coeurs : depuis l'étape T, absent dans une sauvegarde plus ancienne (0). */
  monnaies: { lueur: number; cire: number; coeurs?: number };
  reserve: { lueur: number; cire: number; secondes: number; coeurs?: number };
  equipe: CaseDeFormation[];
  reglages: { vitesse: number; son: boolean; enchainer: boolean };
  /** Depuis la version 2 : les créatures possédées, leurs Éveils, Éclats et variantes. */
  collection: Record<string, { eveil: number; eclats: number; variantes: Variante[]; apparence?: Variante; stade?: 2 | 3; breloque?: Breloque }>;
  /** Depuis l'étape U : l'inventaire des breloques, et la dernière semaine dont le défi est relevé. */
  breloques?: Partial<Record<Breloque, number>>;
  defi_releve?: number;
  /** Depuis la version 2 : les compteurs de l'Appel et la graine de la partie. */
  appels: EtatDesAppels & { graine: number };
}

/** Ce que le jeu garde en mémoire et que la sauvegarde décrit. */
export interface EtatSauvegarde {
  partie: EtatDePartie;
  etape: number;
  reculs: number;
  equipe: CaseDeFormation[];
  vitesse: number;
  son: boolean;
  enchainer: boolean;
}

export function versSauvegarde(e: EtatSauvegarde, maintenant: Date, creeLe?: string): Sauvegarde {
  const p = e.partie;
  return {
    version: VERSION_DE_SAUVEGARDE,
    cree_le: creeLe ?? maintenant.toISOString(),
    vu_le: maintenant.toISOString(),
    route: { etapes_franchies: p.franchies, echecs_de_suite: e.reculs, combats: p.combats, etape_choisie: e.etape },
    flamme: p.flamme,
    monnaies: { lueur: p.lueur, cire: p.cire, ...(p.coeurs ? { coeurs: p.coeurs } : {}) },
    reserve: { ...(p.reserve ?? reserveVide()) },
    equipe: e.equipe.map((c) => [...c] as CaseDeFormation),
    reglages: { vitesse: e.vitesse, son: e.son, enchainer: e.enchainer },
    collection: Object.fromEntries(Object.entries(p.collection).map(([id, c]) => [id, { eveil: c.eveil, eclats: c.eclats, variantes: [...c.variantes], ...(c.apparence ? { apparence: c.apparence } : {}), ...(c.stade ? { stade: c.stade } : {}), ...(c.breloque ? { breloque: c.breloque } : {}) }])),
    appels: { ...p.appels, graine: p.graine },
    ...(p.breloques && Object.keys(p.breloques).length > 0 ? { breloques: { ...p.breloques } } : {}),
    ...(p.defiReleve !== undefined ? { defi_releve: p.defiReleve } : {}),
  };
}

/** Les onze créatures en jeu avant l'Appel : une sauvegarde de la version 1 les avait toutes. */
const AVANT_L_APPEL = ['flammeche', 'braise', 'givre', 'azur', 'rempart', 'aigle', 'maree', 'prisme', 'cobra', 'mante', 'rubis'];

/** Une graine stable tirée d'un texte (la date de création) : la migration donne toujours la même. */
function graineDuTexte(t: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** Une migration par version : elle reçoit la version n et rend la version n + 1. */
const MIGRATIONS: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {
  // version 2 (l'Appel) : on garde les onze créatures qu'on avait, et on reçoit le cadeau de départ
  // les paliers du Registre que les onze atteignent déjà sont payés tout de suite, avec le cadeau
  1: (s) => {
    const monnaies = (s.monnaies ?? {}) as { lueur?: number; cire?: number };
    const paliers = paliersAtteints(AVANT_L_APPEL.length);
    const cireDesPaliers = APPEL.paliersDuRegistre.slice(0, paliers).reduce((t, p) => t + p.cire, 0);
    return {
      ...s,
      version: 2,
      monnaies: { ...monnaies, cire: (typeof monnaies.cire === 'number' ? monnaies.cire : 0) + CADEAU_DE_DEPART + cireDesPaliers },
      collection: Object.fromEntries(AVANT_L_APPEL.map((id) => [id, { eveil: 0, eclats: 0, variantes: [] }])),
      appels: { ...appelsVierges(), paliers, graine: graineDuTexte(String(s.cree_le ?? '')) },
    };
  },
};

export class SauvegardeIllisible extends Error {}

const nombre = (v: unknown, min: number, max: number, nom: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new SauvegardeIllisible(`${nom} : valeur inattendue`);
  return v;
};
/** Un compteur : un nombre entier dans ses bornes. */
const entier = (v: unknown, min: number, max: number, nom: string): number => {
  if (!Number.isInteger(nombre(v, min, max, nom))) throw new SauvegardeIllisible(`${nom} : valeur inattendue`);
  return v as number;
};

/** Lit une sauvegarde (texte JSON), la migre jusqu'à la version courante et la vérifie. */
export function lireSauvegarde(texte: string): Sauvegarde {
  let brut: Record<string, unknown>;
  try {
    brut = JSON.parse(texte) as Record<string, unknown>;
  } catch {
    throw new SauvegardeIllisible('ce fichier n’est pas une sauvegarde de Patalight');
  }
  if (typeof brut !== 'object' || brut === null || typeof brut.version !== 'number') throw new SauvegardeIllisible('ce fichier n’est pas une sauvegarde de Patalight');
  if (brut.version > VERSION_DE_SAUVEGARDE) throw new SauvegardeIllisible('cette sauvegarde vient d’une version plus récente du jeu');
  while ((brut.version as number) < VERSION_DE_SAUVEGARDE) {
    const migrer = MIGRATIONS[brut.version as number];
    if (!migrer) throw new SauvegardeIllisible(`pas de migration depuis la version ${String(brut.version)}`);
    brut = migrer(brut);
  }
  const s = brut as unknown as Sauvegarde;
  const ids = new Set(creatures.map((c) => c.id));
  nombre(s.route?.etapes_franchies, 0, 10_000, 'étapes franchies');
  nombre(s.route?.echecs_de_suite, 0, 10_000, 'échecs de suite');
  nombre(s.route?.combats, 0, 1e9, 'combats');
  nombre(s.route?.etape_choisie, 0, 10_000, 'étape choisie');
  nombre(s.flamme, 1, 100_000, 'Flamme');
  nombre(s.monnaies?.lueur, 0, 1e15, 'Lueur');
  nombre(s.monnaies?.cire, 0, 1e15, 'Cire');
  if (s.monnaies?.coeurs !== undefined) entier(s.monnaies.coeurs, 0, 1e6, 'Cœurs de lueur');
  nombre(s.reserve?.lueur, 0, 1e15, 'Réserve');
  nombre(s.reserve?.cire, 0, 1e15, 'Réserve');
  nombre(s.reserve?.secondes, 0, 1e7, 'Réserve');
  if (s.reserve?.coeurs !== undefined) nombre(s.reserve.coeurs, 0, 1e6, 'Réserve');
  if (typeof s.collection !== 'object' || s.collection === null) throw new SauvegardeIllisible('collection illisible');
  for (const [id, c] of Object.entries(s.collection)) {
    if (!ids.has(id)) throw new SauvegardeIllisible(`collection : créature inconnue « ${id} »`);
    entier(c?.eveil, 0, 5, 'Éveil');
    entier(c?.eclats, 0, 1e6, 'Éclats');
    if (!Array.isArray(c.variantes) || c.variantes.some((v) => v !== 'autre-lueur' && v !== 'prisme')) throw new SauvegardeIllisible('variantes illisibles');
    // l'apparence choisie doit être une variante trouvée
    if (c.apparence !== undefined && !c.variantes.includes(c.apparence)) throw new SauvegardeIllisible('apparence illisible');
    if (c.stade !== undefined && c.stade !== 2 && c.stade !== 3) throw new SauvegardeIllisible('stade illisible');
    // un stade sans forme dessinée planterait le premier combat : la sauvegarde est mise de côté avant
    if (c.stade !== undefined && !formes.some((f) => f.lignee === id && f.stade === c.stade)) throw new SauvegardeIllisible(`stade ${c.stade} sans forme pour « ${id} »`);
    if (c.breloque !== undefined && !(TOUTES_LES_BRELOQUES as readonly string[]).includes(c.breloque)) throw new SauvegardeIllisible('breloque illisible');
  }
  // les breloques : des sortes connues, en nombre entier, et pas plus de porteurs que d'exemplaires
  if (s.breloques !== undefined) {
    if (typeof s.breloques !== 'object' || s.breloques === null) throw new SauvegardeIllisible('breloques illisibles');
    for (const [b, n] of Object.entries(s.breloques)) {
      if (!(TOUTES_LES_BRELOQUES as readonly string[]).includes(b)) throw new SauvegardeIllisible(`breloque inconnue « ${b} »`);
      entier(n, 0, 1e6, 'breloques');
    }
  }
  for (const b of TOUTES_LES_BRELOQUES) {
    const portees = Object.values(s.collection).filter((c) => c.breloque === b).length;
    if (portees > (s.breloques?.[b] ?? 0)) throw new SauvegardeIllisible(`breloque « ${b} » portée plus de fois qu'on n'en a`);
  }
  if (s.defi_releve !== undefined) entier(s.defi_releve, 0, 1e7, 'défi');
  for (const k of ['total', 'sansEpique', 'sansLegendaire', 'sansVariante'] as const) entier(s.appels?.[k], 0, 1e9, 'Appels');
  entier(s.appels?.paliers, 0, APPEL.paliersDuRegistre.length, 'paliers du Registre');
  entier(s.appels?.graine, 0, 2 ** 32 - 1, 'graine');
  if (!Array.isArray(s.equipe) || s.equipe.length < 1 || s.equipe.length > 5) throw new SauvegardeIllisible('équipe : il faut de une à cinq créatures');
  const cases = new Set<string>();
  for (const c of s.equipe) {
    if (!Array.isArray(c) || !ids.has(c[0]) || !s.collection[c[0]] || !['avant', 'arriere'].includes(c[1]) || ![0, 1, 2].includes(c[2])) throw new SauvegardeIllisible('équipe : une case est illisible');
    if (cases.has(`${c[1]}-${c[2]}`)) throw new SauvegardeIllisible('équipe : deux créatures sur la même case');
    cases.add(`${c[1]}-${c[2]}`);
  }
  if (Number.isNaN(Date.parse(s.vu_le)) || Number.isNaN(Date.parse(s.cree_le))) throw new SauvegardeIllisible('dates illisibles');
  return s;
}

/** La sauvegarde redevient l'état du jeu. */
export function depuisSauvegarde(s: Sauvegarde): EtatSauvegarde {
  // les paliers du Registre ont été rapprochés (4, 8, 12, 16 au lieu de 6 à 24) : ceux qu'une ancienne partie
  // atteint déjà sont payés au chargement, avec leur Cire
  const atteints = Math.max(s.appels.paliers, paliersAtteints(Object.keys(s.collection).length));
  const rattrapage = APPEL.paliersDuRegistre.slice(s.appels.paliers, atteints).reduce((t, p) => t + p.cire, 0);
  return {
    partie: {
      ...nouvellePartie(),
      lueur: s.monnaies.lueur,
      cire: s.monnaies.cire + rattrapage,
      coeurs: s.monnaies.coeurs ?? 0,
      flamme: s.flamme,
      franchies: s.route.etapes_franchies,
      combats: s.route.combats,
      reserve: { ...s.reserve },
      collection: Object.fromEntries(Object.entries(s.collection).map(([id, c]): [string, Possession] => [id, { eveil: c.eveil, eclats: c.eclats, variantes: [...c.variantes], ...(c.apparence ? { apparence: c.apparence } : {}), ...(c.stade ? { stade: c.stade } : {}), ...(c.breloque ? { breloque: c.breloque } : {}) }])),
      ...(s.breloques ? { breloques: { ...s.breloques } } : {}),
      ...(s.defi_releve !== undefined ? { defiReleve: s.defi_releve } : {}),
      appels: { total: s.appels.total, sansEpique: s.appels.sansEpique, sansLegendaire: s.appels.sansLegendaire, sansVariante: s.appels.sansVariante, paliers: atteints },
      graine: s.appels.graine >>> 0,
    },
    etape: Math.min(s.route.etape_choisie, s.route.etapes_franchies),
    reculs: s.route.echecs_de_suite,
    equipe: s.equipe.map((c) => [...c] as CaseDeFormation),
    vitesse: [1, 2, 4].includes(s.reglages?.vitesse) ? s.reglages.vitesse : 1,
    son: s.reglages?.son !== false,
    enchainer: s.reglages?.enchainer !== false,
  };
}

/** L'absence depuis la dernière écriture, en millisecondes ; une horloge qui recule compte pour zéro. */
export function absenceDepuis(s: Sauvegarde, maintenant: Date): number {
  return Math.max(0, maintenant.getTime() - Date.parse(s.vu_le));
}
