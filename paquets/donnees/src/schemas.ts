import { z } from 'zod';

/**
 * Les schémas des données (sections 9.1 et 9.6) : toute fiche de créature,
 * tout squelette et toute étape de la Route passent par eux. Les références
 * croisées (une étape qui cite une créature inconnue, un squelette sans
 * créature) sont vérifiées par verifierDonnees().
 */

export const ELEMENTS = ['braise', 'onde', 'seve', 'foudre'] as const;
export const FAMILLES = ['follets', 'mechas', 'ombres'] as const;
export const ROLES = ['rempart', 'assaillant', 'guerisseur', 'entraveur', 'soutien'] as const;
export const TEMPERAMENTS = ['vaillant', 'feroce', 'malin', 'sournois', 'bienveillant'] as const;
export const PORTEES = ['contact', 'distance'] as const;
export const RARETES = ['commune', 'rare', 'epique', 'legendaire'] as const;
export const STATUTS = ['brulure', 'etourdissement', 'ralentissement', 'marque', 'provocation', 'regeneration'] as const;
/** Les statuts que pose un effet dédié (riposte, renvoi, sursis), en plus des autres : on peut les tester ou les retirer. */
export const TOUS_LES_STATUTS = [...STATUTS, 'riposte', 'renvoi', 'sursis'] as const;
export const CIBLES = ['temperament', 'soi', 'allie_plus_blesse', 'allie_plus_forte_atq', 'ennemi_plus_forte_atq', 'colonne_arriere_ennemie', 'tous_ennemis', 'tous_allies', 'autres_allies',
  'ennemi_moins_de_pv', 'colonne_avant_ennemie', 'colonne_avant_alliee', 'deux_allies_plus_blesses', 'deux_allies_plus_forte_atq', 'autre_ennemi_plus_forte_atq',
  'arriere_plus_forte_atq_sauf_cible', 'ennemi_ralenti_plus_forte_atq', 'soi_et_allie_derriere'] as const;

const positif = z.number().positive();
const tours = z.number().int().min(1).max(9);
const pourcent = z.number().min(-100).max(100);

export type EffetDeDonnees =
  | { type: 'degats'; coef: number; critiqueSous?: number }
  | { type: 'rebond'; nombre: number; coef: number; parCumul?: number }
  | { type: 'frappes'; nombre: number; coef: number; vise?: 'cible' | 'marque_moins_de_pv' }
  | { type: 'enchainer'; coef: number; max: number }
  | { type: 'retirer_bonus' }
  | { type: 'retirer_statuts'; statuts: (typeof TOUS_LES_STATUTS)[number][] }
  | { type: 'si_statut'; statut: (typeof TOUS_LES_STATUTS)[number]; alors: EffetDeDonnees[]; sinon?: EffetDeDonnees[] }
  | { type: 'riposte'; statut: (typeof STATUTS)[number]; tours: number; duree: number }
  | { type: 'renvoi'; pct: number; duree: number }
  | { type: 'sursis'; pct: number; duree: number }
  | { type: 'soin_pct'; pct: number }
  | { type: 'reduction'; pct: number; tours: number }
  | { type: 'sur'; cible: (typeof CIBLES)[number]; effets: EffetDeDonnees[] }
  | { type: 'soin'; coef: number }
  | { type: 'statut'; statut: (typeof STATUTS)[number]; tours: number }
  | { type: 'bouclier'; pct: number }
  | { type: 'bonus'; stat: 'atq' | 'def' | 'vit'; pct: number; tours: number }
  | { type: 'energie'; montant: number }
  | { type: 'rejouer' }
  | { type: 'autour'; zone: 'voisins' | 'derriere' | 'en_face'; effets: EffetDeDonnees[] };

export const Effet: z.ZodType<EffetDeDonnees> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('degats'), coef: positif.max(5), critiqueSous: z.number().gt(0).lt(1).optional() }).strict(),
    z.object({ type: z.literal('rebond'), nombre: z.number().int().min(1).max(5), coef: positif.max(5), parCumul: positif.max(1).optional() }).strict(),
    z.object({ type: z.literal('frappes'), nombre: z.number().int().min(2).max(9), coef: positif.max(5), vise: z.enum(['cible', 'marque_moins_de_pv']).optional() }).strict(),
    z.object({ type: z.literal('enchainer'), coef: positif.max(5), max: z.number().int().min(1).max(5) }).strict(),
    z.object({ type: z.literal('retirer_bonus') }).strict(),
    z.object({ type: z.literal('retirer_statuts'), statuts: z.array(z.enum(TOUS_LES_STATUTS)).min(1) }).strict(),
    z.object({ type: z.literal('si_statut'), statut: z.enum(TOUS_LES_STATUTS), alors: z.array(Effet).min(1), sinon: z.array(Effet).min(1).optional() }).strict(),
    z.object({ type: z.literal('riposte'), statut: z.enum(STATUTS), tours, duree: tours }).strict(),
    z.object({ type: z.literal('renvoi'), pct: positif.max(100), duree: tours }).strict(),
    z.object({ type: z.literal('sursis'), pct: positif.max(100), duree: tours }).strict(),
    z.object({ type: z.literal('soin_pct'), pct: positif.max(100) }).strict(),
    z.object({ type: z.literal('reduction'), pct: positif.max(90), tours }).strict(),
    z.object({ type: z.literal('sur'), cible: z.enum(CIBLES), effets: z.array(Effet).min(1) }).strict(),
    z.object({ type: z.literal('soin'), coef: positif.max(5) }).strict(),
    z.object({ type: z.literal('statut'), statut: z.enum(STATUTS), tours }).strict(),
    z.object({ type: z.literal('bouclier'), pct: positif.max(100) }).strict(),
    z.object({ type: z.literal('bonus'), stat: z.enum(['atq', 'def', 'vit']), pct: pourcent, tours }).strict(),
    // négative : l’énergie retirée à l’ennemi (Grand circuit, Crochets d’acier)
    z.object({ type: z.literal('energie'), montant: z.number().int().min(-100).max(100).refine((n) => n !== 0, 'montant nul') }).strict(),
    z.object({ type: z.literal('rejouer') }).strict(),
    z.object({ type: z.literal('autour'), zone: z.enum(['voisins', 'derriere', 'en_face']), effets: z.array(Effet).min(1) }).strict(),
  ]),
);

const Action = z
  .object({
    nom: z.string().min(1),
    texte: z.string().min(1),
    cible: z.enum(CIBLES),
    effets: z.array(Effet).min(1),
    /** Les autres volets d’une capacité, joués une fois chacun, chacun avec sa cible. */
    suite: z.array(z.object({ cible: z.enum(CIBLES), effets: z.array(Effet).min(1) }).strict()).min(1).optional(),
  })
  .strict();

const nomme = { nom: z.string().min(1), texte: z.string().min(1) };
export const Passif = z.discriminatedUnion('type', [
  z.object({ ...nomme, type: z.literal('riposte_contact'), statut: z.enum(STATUTS), tours }).strict(),
  z.object({ ...nomme, type: z.literal('bonus_contre_statut'), statut: z.enum(STATUTS), pct: positif.max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('aura_degats_subis'), statut: z.enum(STATUTS), pct: positif.max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('soins_donnent_energie'), montant: z.number().int().min(1).max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('critique'), points: positif.max(100), energieParCritique: z.number().int().min(0).max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('allie_devant_vit'), points: positif.max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('allie_devant_soin'), pct: positif.max(50) }).strict(),
  z.object({ ...nomme, type: z.literal('marque_debut'), tours }).strict(),
  z.object({ ...nomme, type: z.literal('energie_initiale'), montant: z.number().int().min(1).max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('regen_tour'), pct: positif.max(50) }).strict(),
  z.object({ ...nomme, type: z.literal('energie_adjacents_debut'), montant: z.number().int().min(1).max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('bouclier_sous_seuil'), seuil: positif.max(100), pct: positif.max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('energie_par_ko_ennemi'), montant: z.number().int().min(1).max(100) }).strict(),
  z.object({ ...nomme, type: z.literal('danse_des_lames'), vit: z.number().int().min(0).max(50), atqParKo: positif.max(100), max: z.number().int().min(1).max(10) }).strict(),
]);

export const Creature = z
  .object({
    id: z.string().regex(/^[a-z]+$/),
    nom: z.string().min(1),
    famille: z.enum(FAMILLES),
    lignee: z.string().regex(/^[a-z]+$/),
    element: z.enum(ELEMENTS),
    role: z.enum(ROLES),
    portee: z.enum(PORTEES),
    temperament: z.enum(TEMPERAMENTS),
    rarete: z.enum(RARETES),
    base: Action,
    speciale: Action.extend({ cout: z.number().int().min(20).max(200) }).strict(),
    passif: Passif,
  })
  .strict();

/**
 * Une forme évoluée (stades 2 et 3, Bestiaire) : elle garde tout de sa lignée (élément, famille, rôle, attaque de
 * base, passif) et n’apporte que son nom et sa capacité spéciale ; au stade 3, c’est l’Apogée.
 */
export const Forme = z
  .object({
    id: z.string().regex(/^[a-z]+-s[23]$/),
    lignee: z.string().regex(/^[a-z]+$/),
    stade: z.union([z.literal(2), z.literal(3)]),
    nom: z.string().min(1),
    speciale: Action.extend({ cout: z.number().int().min(20).max(200) }).strict(),
  })
  .strict();

const CaseDeFormation = z.tuple([z.string(), z.enum(['avant', 'arriere']), z.union([z.literal(0), z.literal(1), z.literal(2)])]);

const Element = z.enum(['braise', 'onde', 'seve', 'foudre']);

export const Chapitre = z
  .object({
    nom: z.string().min(1),
    /** L’élément le plus présent chez les adversaires du chapitre (section 4.2). */
    element_dominant: Element,
    /** Le décor du combat : lande, marais, champignons. */
    decor: z.string().min(1),
    /** L’équipe de départ : seulement dans le premier chapitre. */
    equipe_joueur: z.array(CaseDeFormation).min(1).max(5).optional(),
    etapes: z
      .array(
        z
          .object({
            nom: z.string().min(1),
            flamme: z.number().int().min(1),
            lueur: z.number().int().min(1),
            /** Le Gardien : l’adversaire n° case (compté de 0) porte la mécanique. */
            gardien: z.object({ case: z.number().int().min(0).max(4), mecanique: z.enum(['veille_des_pierres', 'maree_montante', 'sporee']) }).strict().optional(),
            adversaires: z.array(CaseDeFormation).min(1).max(5),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export const PieceDeSquelette = z
  .object({
    calque: z.array(z.number().int().min(1).max(5)).min(1),
    preset: z.enum(['respiration', 'balancement', 'cisaillement', 'pulsation', 'flottement', 'orbite', 'tremblement']),
    phase: z.number().optional(),
    amplitude: z.number().int().min(1).max(3).optional(),
  })
  .strict();

export const Squelette = z.object({ calques: z.number().int().min(1).max(5), pieces: z.array(PieceDeSquelette).min(1) }).strict();

/** Ce que verifierDonnees() relève : une ligne par problème, lisible telle quelle. */
export function verifierDonnees(entree: { creatures: unknown[]; chapitres: unknown[]; squelettes: Record<string, unknown>; formes?: unknown[] }): string[] {
  const erreurs: string[] = [];
  const ids = new Set<string>();
  const elements = new Map<string, string>();
  entree.creatures.forEach((c, i) => {
    const r = Creature.safeParse(c);
    const nom = (c as { id?: string }).id ?? `créature n° ${i + 1}`;
    if (!r.success) for (const e of r.error.issues) erreurs.push(`${nom} · ${e.path.join('.')} : ${e.message}`);
    else {
      if (ids.has(r.data.id)) erreurs.push(`${r.data.id} : identifiant en double`);
      ids.add(r.data.id);
      elements.set(r.data.id, r.data.element);
    }
  });
  entree.chapitres.forEach((ch, i) => {
    const r = Chapitre.safeParse(ch);
    if (!r.success) {
      for (const e of r.error.issues) erreurs.push(`chapitre ${i + 1} · ${e.path.join('.')} : ${e.message}`);
      return;
    }
    const cases = (liste: [string, string, number][], ou: string) => {
      const vues = new Set<string>();
      for (const [id, col, rg] of liste) {
        if (!ids.has(id)) erreurs.push(`${ou} : créature inconnue « ${id} »`);
        const k = `${col}-${rg}`;
        if (vues.has(k)) erreurs.push(`${ou} : deux créatures sur la case ${k}`);
        vues.add(k);
      }
    };
    if (r.data.equipe_joueur) cases(r.data.equipe_joueur, `${r.data.nom} · équipe du joueur`);
    r.data.etapes.forEach((e) => {
      cases(e.adversaires, `${r.data.nom} · ${e.nom}`);
      if (e.gardien && e.gardien.case >= e.adversaires.length) erreurs.push(`${r.data.nom} · ${e.nom} : le Gardien est hors de la liste des adversaires`);
    });
    const dominants = r.data.etapes.flatMap((e) => e.adversaires).filter(([id]) => elements.get(id) === r.data.element_dominant).length;
    const total = r.data.etapes.flatMap((e) => e.adversaires).length;
    if (dominants * 3 < total) erreurs.push(`${r.data.nom} : l’élément dominant (${r.data.element_dominant}) n’est porté que par ${dominants} adversaires sur ${total}`);
  });
  // les formes évoluées : chacune appartient à une lignée connue, et chaque lignée connue a ses stades 2 et 3
  if (entree.formes) {
    const vues = new Set<string>();
    entree.formes.forEach((f, i) => {
      const r = Forme.safeParse(f);
      const nom = (f as { id?: string }).id ?? `forme n° ${i + 1}`;
      if (!r.success) for (const e of r.error.issues) erreurs.push(`${nom} · ${e.path.join('.')} : ${e.message}`);
      else {
        if (!ids.has(r.data.lignee)) erreurs.push(`${nom} : lignée inconnue « ${r.data.lignee} »`);
        if (r.data.id !== `${r.data.lignee}-s${r.data.stade}`) erreurs.push(`${nom} : l’identifiant doit être ${r.data.lignee}-s${r.data.stade}`);
        if (vues.has(r.data.id)) erreurs.push(`${nom} : identifiant en double`);
        vues.add(r.data.id);
      }
    });
    for (const id of ids) for (const k of [2, 3]) if (!vues.has(`${id}-s${k}`)) erreurs.push(`${id} : il manque son stade ${k}`);
  }
  const formesConnues = new Set((entree.formes ?? []).map((f) => (f as { id?: string }).id));
  for (const [id, s] of Object.entries(entree.squelettes)) {
    if (!ids.has(id) && !formesConnues.has(id)) erreurs.push(`squelette « ${id} » : aucune créature de ce nom`);
    const r = Squelette.safeParse(s);
    if (!r.success) for (const e of r.error.issues) erreurs.push(`squelette ${id} · ${e.path.join('.')} : ${e.message}`);
    else for (const p of r.data.pieces) for (const c of p.calque) if (c > r.data.calques) erreurs.push(`squelette ${id} : calque ${c} au-delà des ${r.data.calques} calques`);
  }
  return erreurs;
}
