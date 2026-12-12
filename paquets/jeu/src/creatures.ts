import { EFFETS_DES_BRELOQUES, statsAuNiveau, type CreatureAppelable, type EtatDePartie, type FicheDeCombat } from '@patalight/coeur';
import { creatures, equilibrage, formes, type CreatureDeDonnees, type FormeDeDonnees } from '@patalight/donnees';
import type { Apparence } from './variantes';

const ELEMENTS = ['braise', 'onde', 'seve', 'foudre'];
const FAMILLES = ['follets', 'mechas', 'ombres'];
const ROLES = ['rempart', 'assaillant', 'guerisseur', 'entraveur', 'soutien'];
const TEMPERAMENTS = ['vaillant', 'feroce', 'malin', 'sournois', 'bienveillant'];
const PORTEES = ['contact', 'distance'];

function verifier(valeur: string, permis: string[], champ: string, id: string): void {
  if (!permis.includes(valeur)) throw new Error(`${id} : ${champ} inconnu « ${valeur} »`);
}

/** Ce qu'un stade ajoute aux stats (Bestiaire) : PV, ATQ et DEF × 1,35 puis × 1,8 ; VIT + 4 puis + 8. */
export const STADES = { 2: { mult: 1.35, vit: 4 }, 3: { mult: 1.8, vit: 8 } } as const;

/** La forme d'une lignée à un stade (2 ou 3) ; rien au stade 1. */
export function formeDe(lignee: string, stade: number): FormeDeDonnees | undefined {
  return stade > 1 ? formes.find((f) => f.lignee === lignee && f.stade === stade) : undefined;
}

/**
 * Une créature des données, à un niveau de Flamme et d'éveil, devient une fiche
 * de combat : stats du rôle (section 4.1) × rareté × Flamme × éveil. Au stade 2
 * ou 3, elle prend le nom, la spéciale et les stats de sa forme évoluée.
 */
export function ficheDeCombat(d: CreatureDeDonnees, flamme = 1, eveil = 0, stade = 1): FicheDeCombat {
  verifier(d.element, ELEMENTS, 'élément', d.id);
  verifier(d.famille, FAMILLES, 'famille', d.id);
  verifier(d.role, ROLES, 'rôle', d.id);
  verifier(d.temperament, TEMPERAMENTS, 'tempérament', d.id);
  verifier(d.portee, PORTEES, 'portée', d.id);
  const role = equilibrage.roles[d.role];
  if (!role) throw new Error(`${d.id} : pas de stats pour le rôle ${d.role}`);
  const base = { ...role };
  if (d.role === 'assaillant' && d.portee === 'distance') base.pv *= equilibrage.assaillant_a_distance_pv;
  const s = statsAuNiveau(base, d.rarete, flamme, eveil, equilibrage.stats);
  const forme = formeDe(d.id, stade);
  if (stade > 1 && !forme) throw new Error(`${d.id} : pas de forme au stade ${stade}`);
  if (forme) {
    const st = STADES[forme.stade];
    s.pv *= st.mult;
    s.atq *= st.mult;
    s.def *= st.mult;
    s.vit += st.vit;
  }
  const speciale = forme ? forme.speciale : d.speciale;
  return {
    id: forme ? forme.id : d.id,
    nom: forme ? forme.nom : d.nom,
    element: d.element as FicheDeCombat['element'],
    famille: d.famille as FicheDeCombat['famille'],
    role: d.role as FicheDeCombat['role'],
    portee: d.portee as FicheDeCombat['portee'],
    temperament: d.temperament as FicheDeCombat['temperament'],
    stats: { pv: Math.round(s.pv), atq: Math.round(s.atq), def: Math.round(s.def), vit: s.vit },
    base: d.base as unknown as FicheDeCombat['base'],
    speciale: (eveil >= 3 ? renforcerLaSpeciale(speciale) : speciale) as unknown as FicheDeCombat['speciale'],
    ...(d.passif ? { passif: (eveil >= 1 ? renforcerLePassif(d.passif) : d.passif) as unknown as FicheDeCombat['passif'] } : {}),
  };
}

/** L'Éveil d'une créature possédée (0 si on ne l'a pas). */
export function eveilDe(partie: EtatDePartie, id: string): number {
  return partie.collection[id]?.eveil ?? 0;
}

/** Le stade d'une créature de la partie : 1, 2 ou 3. */
export function stadeDeLaPartie(partie: EtatDePartie, id: string): number {
  return partie.collection[id]?.stade ?? 1;
}

/** La clé visuelle d'une créature de la partie : son id au stade 1, celle de sa forme ensuite (« braise-s2 »). */
export function cleVisuelle(partie: EtatDePartie, id: string): string {
  const stade = stadeDeLaPartie(partie, id);
  return stade > 1 ? `${id}-s${stade}` : id;
}

/** Sa fiche de combat dans la partie : Flamme, Éveil et stade. */
export function ficheDeLaPartie(partie: EtatDePartie, d: CreatureDeDonnees): FicheDeCombat {
  return ficheDeCombat(d, partie.flamme, eveilDe(partie, d.id), stadeDeLaPartie(partie, d.id));
}

/**
 * Les stats d'une créature de la partie, avec sa breloque de stat (Verre fumé, Ressort) comme le combat les
 * applique : pour la puissance affichée et la fiche, jamais pour la fiche de combat (le moteur les ajoute).
 */
export function statsDansLaPartie(partie: EtatDePartie, d: CreatureDeDonnees): FicheDeCombat['stats'] {
  const st = ficheDeLaPartie(partie, d).stats;
  const b = partie.collection[d.id]?.breloque;
  return { ...st, def: b === 'verre' ? st.def * (1 + EFFETS_DES_BRELOQUES.verre) : st.def, vit: b === 'ressort' ? st.vit + EFFETS_DES_BRELOQUES.ressort : st.vit };
}

/** Le nom d'une créature de la partie : celui de sa forme. */
export function nomDansLaPartie(partie: EtatDePartie, d: CreatureDeDonnees): string {
  return formeDe(d.id, stadeDeLaPartie(partie, d.id))?.nom ?? d.nom;
}

/** L'apparence choisie pour une créature de la partie (section 4.9) ; l'ordinaire par défaut. */
export function apparenceDe(partie: EtatDePartie, id: string): Apparence {
  return partie.collection[id]?.apparence ?? 'ordinaire';
}

/** Les créatures qui peuvent répondre à l'Appel : toutes celles en jeu, avec leur rareté. */
export function poolDeLAppel(): CreatureAppelable[] {
  return creatures.map((c) => ({ id: c.id, rarete: c.rarete }));
}

/** L'Éveil renforce de 15 % (section 4.10). */
export const RENFORT_D_EVEIL = 1.15;
const coef = (v: number) => Math.round(v * RENFORT_D_EVEIL * 100) / 100;
/** Les pourcentages de la spéciale : arrondis au plus proche. */
const pct = (v: number) => Math.round(v * RENFORT_D_EVEIL);
/** L'énergie de la spéciale : arrondie à 5 (section 4.10). */
const energie = (v: number) => Math.min(100, Math.round((v * RENFORT_D_EVEIL) / 5) * 5);

/**
 * ★3 : la spéciale renforcée (section 4.10). +15 % sur les coefficients, les
 * pourcentages et les montants d'énergie, arrondis à 5 pour l'énergie ; le
 * coût, les durées et les nombres de frappes ou de bonds ne changent pas.
 */
export function renforcerLaSpeciale<T extends { effets: Record<string, unknown>[]; suite?: { cible: string; effets: Record<string, unknown>[] }[] }>(speciale: T): T {
  const renforcer = (e: Record<string, unknown>): Record<string, unknown> => {
    const r: Record<string, unknown> = { ...e };
    if (typeof e.coef === 'number') r.coef = coef(e.coef);
    if (typeof e.pct === 'number') r.pct = pct(e.pct);
    if (typeof e.montant === 'number' && e.type === 'energie') r.montant = energie(e.montant);
    for (const k of ['effets', 'alors', 'sinon'] as const) if (Array.isArray(e[k])) r[k] = (e[k] as Record<string, unknown>[]).map(renforcer);
    return r;
  };
  return { ...speciale, effets: speciale.effets.map(renforcer), ...(speciale.suite ? { suite: speciale.suite.map((v) => ({ ...v, effets: v.effets.map(renforcer) })) } : {}) };
}

/**
 * ★1 : le passif renforcé. Le plan ne chiffre pas ce renfort ; règle retenue,
 * pour que chaque passif change vraiment : +15 % arrondi au-dessus sur les
 * pourcentages et les points (3 % devient 4 %), +15 % et au moins +5 sur
 * l'énergie (arrondie à 5) ; un passif qui n'a qu'une durée gagne un tour.
 * Les seuils et les plafonds ne changent pas.
 */
export function renforcerLePassif<T extends Record<string, unknown>>(passif: T): T {
  const r: Record<string, unknown> = { ...passif };
  let chiffre = false;
  for (const k of ['pct', 'points', 'atqParKo', 'vit'] as const)
    if (typeof passif[k] === 'number' && (passif[k] as number) > 0) {
      r[k] = Math.ceil((passif[k] as number) * RENFORT_D_EVEIL);
      chiffre = true;
    }
  for (const k of ['montant', 'energieParCritique'] as const)
    if (typeof passif[k] === 'number' && (passif[k] as number) > 0) {
      const v = passif[k] as number;
      r[k] = Math.min(100, Math.max(v + 5, Math.round((v * RENFORT_D_EVEIL) / 5) * 5));
      chiffre = true;
    }
  if (!chiffre && typeof passif.tours === 'number') r.tours = (passif.tours as number) + 1;
  return r as T;
}

const virgule = (v: number) => String(v).replace('.', ',');

/** Réécrit les chiffres d'un texte de talent : ce que la fiche affiche correspond à ce que fait la créature. */
function reecrire(texte: string, avant: Record<string, unknown>, apres: Record<string, unknown>): string {
  let t = texte;
  const remplacer = (motif: RegExp, par: string) => {
    t = t.replace(motif, par);
  };
  if (avant.pct !== apres.pct && typeof avant.pct === 'number') {
    // un pourcentage négatif s'écrit avec le vrai signe moins (−20 %)
    const a = Math.abs(avant.pct);
    const b = Math.abs(apres.pct as number);
    remplacer(new RegExp(`(^|[^\\d,])${a} %`), `$1${b} %`);
  }
  if (avant.points !== apres.points) remplacer(new RegExp(`\\+${avant.points}\\b`), `+${apres.points}`);
  if (avant.vit !== apres.vit) remplacer(new RegExp(`\\+${avant.vit} de VIT`), `+${apres.vit} de VIT`);
  if (avant.atqParKo !== apres.atqParKo) remplacer(new RegExp(`\\+${avant.atqParKo} %`), `+${apres.atqParKo} %`);
  for (const k of ['montant', 'energieParCritique'] as const)
    if (avant[k] !== apres[k] && typeof avant[k] === 'number')
      remplacer(new RegExp(`(^|[^\\d])${Math.abs(avant[k] as number)} d'énergie`), `$1${Math.abs(apres[k] as number)} d'énergie`);
  if (avant.tours !== apres.tours) remplacer(new RegExp(`${avant.tours} tours?`), `${apres.tours} tours`);
  if (avant.coef !== apres.coef && typeof avant.coef === 'number') {
    // « 1,0 × » comme « 1 × » : les deux écritures se rencontrent dans les textes
    const a = avant.coef;
    remplacer(new RegExp(`(^|[^\\d,])(${virgule(a)}|${a.toFixed(1).replace('.', ',')}) ×`), `$1${virgule(apres.coef as number)} ×`);
  }
  return t;
}

/** Le texte du passif à cet Éveil. */
export function texteDuPassif(d: CreatureDeDonnees, eveil: number): string {
  if (!d.passif) return '';
  if (eveil < 1) return d.passif.texte ?? '';
  return reecrire(d.passif.texte ?? '', d.passif, renforcerLePassif(d.passif));
}

/** Le texte de la spéciale à cet Éveil (les effets d'abord, puis leurs effets imbriqués). */
/** Le coût de la spéciale, dit seulement quand il s'écarte des 100 d'énergie habituels (Brumet : 80). */
export function coutDeLaSpeciale(d: CreatureDeDonnees, stade = 1): string {
  const cout = (formeDe(d.id, stade)?.speciale ?? d.speciale).cout;
  return cout === 100 ? '' : `${cout} d’énergie`;
}

/** Le nom de la spéciale d'une créature à un stade (au stade 3, son Apogée). */
export function nomDeLaSpeciale(d: CreatureDeDonnees, stade = 1): string {
  return (formeDe(d.id, stade)?.speciale ?? d.speciale).nom;
}

export function texteDeLaSpeciale(d: CreatureDeDonnees, eveil: number, stade = 1): string {
  const sp = formeDe(d.id, stade)?.speciale ?? d.speciale;
  let t = sp.texte ?? '';
  if (eveil < 3) return t;
  const r = renforcerLaSpeciale(sp);
  // tous les effets, dans l'ordre du texte : les effets, leurs effets imbriqués (autour, sur, alors, sinon), puis les volets
  const aplatir = (liste: Record<string, unknown>[]): Record<string, unknown>[] =>
    liste.flatMap((e) => [e, ...(['effets', 'alors', 'sinon'] as const).flatMap((k) => (Array.isArray(e[k]) ? aplatir(e[k] as Record<string, unknown>[]) : []))]);
  const avant = aplatir([...sp.effets, ...(sp.suite ?? []).flatMap((v) => v.effets)]);
  const apres = aplatir([...r.effets, ...(r.suite ?? []).flatMap((v) => v.effets)]);
  avant.forEach((e, i) => (t = reecrire(t, e, apres[i]!)));
  return t;
}

/**
 * Le statut que pose la Riposte d'une capacité (Forge vivante : Brûlure ; Hérisse-rubis : Ralentissement), cherché
 * dans tous ses effets, volets et branches compris ; undefined si elle n'en pose pas. La planche de la Riposte est
 * blanche : le combat la teinte de ce statut, pour qu'on lise ce que le coup rendra.
 */
export function statutDeLaRiposte(action: { effets: readonly unknown[]; suite?: readonly { effets: readonly unknown[] }[] }): string | undefined {
  const chercher = (effets: readonly unknown[]): string | undefined => {
    for (const e of effets as Record<string, unknown>[]) {
      if (e.type === 'riposte') return e.statut as string;
      for (const k of ['effets', 'alors', 'sinon'] as const) {
        const sous = e[k];
        if (Array.isArray(sous)) {
          const r = chercher(sous);
          if (r) return r;
        }
      }
    }
    return undefined;
  };
  return chercher(action.effets) ?? action.suite?.map((v) => chercher(v.effets)).find(Boolean);
}
