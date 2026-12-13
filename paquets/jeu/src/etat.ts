import { nouvellePartie, TOUTES_LES_BRELOQUES, type EtatDePartie } from '@patalight/coeur';
import { creatures, equipeDeDepart, type CaseDeFormation } from '@patalight/donnees';
import type { ResumeDAbsence } from './absence';

/**
 * Ce qui survit d’une scène à l’autre. La sauvegarde (persistance.ts) l’écrit
 * dans le navigateur et le relit au lancement.
 */
export interface EtatDuJeu {
  partie: EtatDePartie;
  /** L’étape choisie sur la Route, comptée de 0. */
  etape: number;
  /** Enchaîner les combats tout seul : le principe de l’idle. */
  enchainer: boolean;
  /** ?demo : monte aussi la Flamme toute seule, pour filmer le chapitre. */
  demo: boolean;
  vitesse: number;
  son: boolean;
  /** Défaites d’affilée : l’enchaînement recule d’autant d’étapes. */
  reculs: number;
  /** Ta formation : jusqu’à cinq créatures sur les six cases, composée à l’écran d’Équipe. */
  equipe: CaseDeFormation[];
  /** Le dernier résultat, montré au retour sur la Route. */
  dernierResultat?: { etape: number; victoire: boolean; lueur: number; debloque: boolean; deblocages?: string[]; arret?: boolean };
  /** Le joueur a touché le jeu depuis le lancement (clic ou touche) : l’enchaînement attend ce premier geste. */
  geste: boolean;
  /** Les défaites de suite à la première étape pas encore franchie : à trois, l’enchaînement s’arrête. */
  echecsALaFrontiere: number;
  /** Ce qui s’est passé pendant l’absence, raconté une fois sur la Route. */
  absence?: ResumeDAbsence;
  /** Un message à montrer une fois (sauvegarde illisible…). */
  alerte?: string;
}

const params = new URLSearchParams(window.location.search);
const vitesse = Number(params.get('vitesse'));

// ?etape=N&flamme=F : ouvre la partie sur une étape avancée (essais, captures)
const etapeDemandee = Math.max(0, Math.min(29, Number(params.get('etape') ?? 1) - 1));
const flammeDemandee = Math.max(1, Number(params.get('flamme') ?? 1));
// ?equipe=a,b,c,d,e : une autre formation de départ (captures) ; avant 0-1-2 puis arrière 0-1-2
const CASES: CaseDeFormation[] = [['', 'avant', 0], ['', 'avant', 1], ['', 'avant', 2], ['', 'arriere', 0], ['', 'arriere', 1], ['', 'arriere', 2]];
const equipeDemandee = params.get('equipe')?.split(',').filter(Boolean).slice(0, 5).map((id, i) => [id, CASES[i]![1], CASES[i]![2]] as CaseDeFormation);

// une partie d’essai (captures, démo) possède toutes les créatures en jeu ; une vraie partie, les trois de départ
// (?sauvegarde en fait une vraie partie, comme pour la persistance)
const essai = !params.has('sauvegarde') && ['capture', 'etape', 'flamme', 'equipe', 'demo', 'vitrine'].some((k) => params.has(k));
const depart = essai ? creatures.map((c) => c.id) : equipeDeDepart.map(([id]) => id);
const graine = essai ? 1 : (globalThis.crypto?.getRandomValues(new Uint32Array(1))[0] ?? Date.now()) >>> 0;

/** ?equipe, ou l’équipe de départ ; hors partie d’essai, seulement des créatures possédées (sinon la sauvegarde serait refusée). */
function equipeInitiale(): CaseDeFormation[] {
  const demandee = essai ? equipeDemandee : equipeDemandee?.filter(([id]) => depart.includes(id));
  return demandee && demandee.length > 0 ? demandee : equipeDeDepart.map((c) => [...c] as CaseDeFormation);
}

/**
 * ?vitrine : une partie d’essai où tout se voit (audits visuels) — la Route finie, Flamme 60, toutes les créatures
 * avec leurs deux variantes et de quoi s’éveiller, 999 Cœurs pour faire évoluer, deux exemplaires de chaque breloque,
 * de la Cire pour des centaines d’Appels. Rien n’est sauvegardé.
 */
function partieDeVitrine(): EtatDePartie {
  const p = nouvellePartie(depart, graine);
  return {
    ...p,
    flamme: Math.max(60, flammeDemandee),
    franchies: 30,
    lueur: 500_000,
    cire: 100_000,
    coeurs: 999,
    breloques: Object.fromEntries(TOUTES_LES_BRELOQUES.map((b) => [b, 2])) as EtatDePartie['breloques'],
    // ?vitrine=3 : toutes au stade 3 d'office (captures)
    collection: Object.fromEntries(Object.entries(p.collection).map(([id, c]) => [id, { ...c, eclats: 15, variantes: ['autre-lueur', 'prisme'], ...(params.get('vitrine') === '3' ? { stade: 3 as const } : {}) }])),
  };
}

export const etat: EtatDuJeu = {
  partie: params.has('vitrine') ? partieDeVitrine() : { ...nouvellePartie(depart, graine), flamme: flammeDemandee, franchies: etapeDemandee },
  etape: 0,
  // une partie neuve n’enchaîne pas : on lance soi-même les premiers combats (la Route le propose après 1-3) ;
  // ?demo enchaîne d’office (elle filme le chapitre seule)
  enchainer: params.has('demo'),
  geste: false,
  echecsALaFrontiere: 0,
  demo: params.has('demo'),
  vitesse: [1, 2, 4].includes(vitesse) ? vitesse : 1,
  son: !params.has('muet'),
  reculs: 0,
  equipe: equipeInitiale(),
};

// le premier geste du joueur (clic, doigt, touche) : avant lui, rien ne part tout seul
if (typeof window !== 'undefined') {
  const geste = () => (etat.geste = true);
  window.addEventListener('pointerdown', geste, { once: true, capture: true });
  window.addEventListener('keydown', geste, { once: true, capture: true });
}
