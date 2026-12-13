import type { Breloque } from './combat';
import { creerAleatoire } from './aleatoire';
import type { Rarete } from './formules';

/**
 * L’Appel (section 4.8) : on allume le Fanal, une créature répond. Rien de
 * payant : la Cire se gagne en jouant, et c’est la seule chose qu’un Appel
 * dépense. Les taux et les deux compteurs de garantie sont publics.
 *
 * Tout est déterministe : chaque Appel tire sa graine de l’état (compteur
 * d’Appels et graine de la partie), si bien qu’un Appel rejoué donne la même
 * créature, et qu’un million de tirages se vérifient en test.
 */

export const RARETES: readonly Rarete[] = ['commune', 'rare', 'epique', 'legendaire'];

export const APPEL = {
  prix: 100,
  prixDix: 1000,
  taux: { commune: 0.6, rare: 0.3, epique: 0.085, legendaire: 0.015 } as Record<Rarete, number>,
  /** Les taux réels, garanties comprises, quand toutes les raretés sont en jeu (vérifiés sur un million de tirages). */
  tauxReels: { commune: 0.562, rare: 0.281, epique: 0.127, legendaire: 0.03 } as Record<Rarete, number>,
  /** Le dixième Appel sans Épique ni Légendaire est au moins Épique. */
  garantieEpique: 10,
  /** Sous la garantie Épique : 85 % Épique, 15 % Légendaire. */
  legendaireSousGarantieEpique: 0.15,
  /** Le soixantième Appel sans Légendaire en donne un. */
  garantieLegendaire: 60,
  variantes: { autreLueur: 0.02, prisme: 0.002, garantie: 100 },
  /** Le prix de chaque étoile d’Éveil, en Éclats : 15 pour aller à ★5. */
  coutEveil: [1, 2, 3, 4, 5],
  /** Un exemplaire qui ne sert plus à rien (★5 payé d’avance) se change en Cire. */
  cireDuSurplus: { commune: 10, rare: 25, epique: 75, legendaire: 300 } as Record<Rarete, number>,
  /** Une créature nouvelle au Registre rapporte de la Cire, puis chaque palier. */
  cireDeDecouverte: 50,
  paliersDuRegistre: [
    // un quart, la moitié, trois quarts, puis tout le Registre (16 créatures en jeu ; il en comptait 24 sur le papier)
    { entrees: 4, cire: 100 },
    { entrees: 8, cire: 200 },
    { entrees: 12, cire: 300 },
    { entrees: 16, cire: 500 },
  ],
} as const;

export type Variante = 'autre-lueur' | 'prisme';

/** Ce que le joueur possède d’une créature. */
export interface Possession {
  /** Étoiles d’Éveil, de 0 à 5. */
  eveil: number;
  /** Éclats en attente d’être dépensés en Éveil. */
  eclats: number;
  /** Les variantes trouvées (section 4.9) : elles changent l’apparence, jamais la puissance. */
  variantes: Variante[];
  /** L’apparence choisie sur la fiche (section 4.9) : une variante trouvée ; absente, l’apparence ordinaire. */
  apparence?: Variante;
  /** Le stade atteint par l’évolution (Bestiaire) : 2 ou 3 ; absent, le stade 1. */
  stade?: 2 | 3;
  /** La breloque qu’elle porte (section 4.10, étape U), prise dans l’inventaire du compte. */
  breloque?: Breloque;
}

export interface EtatDesAppels {
  total: number;
  /** Appels depuis le dernier Épique ou Légendaire. */
  sansEpique: number;
  /** Appels depuis le dernier Légendaire. */
  sansLegendaire: number;
  /** Appels depuis la dernière variante. */
  sansVariante: number;
  /** Paliers du Registre déjà payés. */
  paliers: number;
}

export const appelsVierges = (): EtatDesAppels => ({ total: 0, sansEpique: 0, sansLegendaire: 0, sansVariante: 0, paliers: 0 });
export const possessionNeuve = (): Possession => ({ eveil: 0, eclats: 0, variantes: [] });

/** Les créatures qu’un Appel peut faire venir, avec leur rareté. */
export interface CreatureAppelable {
  id: string;
  rarete: Rarete;
}

/**
 * Les taux effectifs, selon les créatures qui existent : tant qu’aucune
 * Légendaire n’est en jeu, sa part revient à la rareté du dessous la plus haute
 * qui en a (ou, à défaut, à la plus proche au-dessus). Ce sont ces taux-là qu’affiche l’écran d’Appel.
 */
export function tauxEffectifs(pool: readonly CreatureAppelable[]): Record<Rarete, number> {
  const t: Record<Rarete, number> = { commune: 0, rare: 0, epique: 0, legendaire: 0 };
  const presentes = new Set(pool.map((c) => c.rarete));
  for (let i = RARETES.length - 1; i >= 0; i--) {
    const r = RARETES[i]!;
    let j = i;
    while (j > 0 && !presentes.has(RARETES[j]!)) j--;
    // rien en dessous (un Phare sans Commune) : la part monte vers la plus proche au-dessus
    while (j < RARETES.length - 1 && !presentes.has(RARETES[j]!)) j++;
    t[RARETES[j]!] += APPEL.taux[r];
  }
  return t;
}

/** Les garanties ont-elles une créature à donner ? */
export function garantiesActives(pool: readonly CreatureAppelable[]): { epique: boolean; legendaire: boolean } {
  return { epique: pool.some((c) => c.rarete === 'epique' || c.rarete === 'legendaire'), legendaire: pool.some((c) => c.rarete === 'legendaire') };
}

/**
 * Les taux réels d’un pool, garanties comprises : la loi stationnaire de la
 * chaîne des deux compteurs (Appels sans Épique, sans Légendaire), calculée
 * exactement par itération. C’est ce qu’affiche l’écran des taux pour aujourd’hui.
 */
const CACHE_DES_TAUX = new Map<string, Record<Rarete, number>>();

export function tauxAvecGaranties(pool: readonly CreatureAppelable[]): Record<Rarete, number> {
  // le résultat ne dépend que des raretés présentes : quinze cas au plus, calculés une fois chacun
  const cle = RARETES.filter((r) => pool.some((c) => c.rarete === r)).join(',');
  const connu = CACHE_DES_TAUX.get(cle);
  if (connu) return { ...connu };
  const taux = tauxEffectifs(pool);
  const actives = garantiesActives(pool);
  const E = APPEL.garantieEpique;
  const L = APPEL.garantieLegendaire;
  const presentes = new Set(pool.map((c) => c.rarete));
  const idx = (se: number, sl: number) => se * L + sl;
  // deux tableaux en alternance ; on s’arrête quand la loi ne bouge plus (la chaîne est périodique au plus sur 60 Appels : on moyenne sur 60 tours)
  let p = new Float64Array(E * L);
  let q = new Float64Array(E * L);
  p[0] = 1;
  const issue: Record<Rarete, number> = { commune: 0, rare: 0, epique: 0, legendaire: 0 };
  let moyenne = 0;
  for (let tour = 0; tour < 4000; tour++) {
    q.fill(0);
    const compte: Record<Rarete, number> = { commune: 0, rare: 0, epique: 0, legendaire: 0 };
    for (let se = 0; se < E; se++)
      for (let sl = 0; sl < L; sl++) {
        const m = p[idx(se, sl)]!;
        if (m === 0) continue;
        // la loi de la rareté dans cet état, comme dans appeler()
        let loi: Partial<Record<Rarete, number>>;
        if (actives.legendaire && sl + 1 >= L) loi = { legendaire: 1 };
        else if (actives.epique && se + 1 >= E) {
          const leg = actives.legendaire ? APPEL.legendaireSousGarantieEpique : 0;
          loi = presentes.has('epique') ? { epique: 1 - leg, legendaire: leg } : { legendaire: 1 };
        } else loi = taux;
        for (const r of RARETES) {
          const pr = loi[r] ?? 0;
          if (pr === 0) continue;
          compte[r] += m * pr;
          const haute = r === 'epique' || r === 'legendaire';
          const se2 = haute || !actives.epique ? 0 : se + 1;
          const sl2 = r === 'legendaire' || !actives.legendaire ? 0 : sl + 1;
          q[idx(Math.min(se2, E - 1), Math.min(sl2, L - 1))]! += m * pr;
        }
      }
    let ecart = 0;
    for (let i = 0; i < p.length; i++) ecart += Math.abs(q[i]! - p[i]!);
    [p, q] = [q, p];
    if (tour >= 1000 || ecart < 1e-13) {
      for (const r of RARETES) issue[r] += compte[r];
      moyenne++;
      if (moyenne >= L && ecart < 1e-12) break;
      if (moyenne >= 1000) break;
    }
  }
  for (const r of RARETES) issue[r] /= moyenne;
  CACHE_DES_TAUX.set(cle, issue);
  return { ...issue };
}

/** Dans combien d’Appels tombe chaque garantie (1 = le prochain). */
export function prochainesGaranties(a: EtatDesAppels): { epique: number; legendaire: number; variante: number } {
  return {
    epique: Math.max(1, APPEL.garantieEpique - a.sansEpique),
    legendaire: Math.max(1, APPEL.garantieLegendaire - a.sansLegendaire),
    variante: Math.max(1, APPEL.variantes.garantie - a.sansVariante),
  };
}

/** Le nombre de paliers du Registre qu’atteint une collection de n entrées. */
export function paliersAtteints(entrees: number): number {
  return APPEL.paliersDuRegistre.filter((p) => entrees >= p.entrees).length;
}

export interface Revelation {
  id: string;
  rarete: Rarete;
  variante: Variante | null;
  /** Ce que l’Appel a donné : une nouvelle créature, un Éclat, ou de la Cire quand ★5 est déjà payé. */
  gain: { type: 'nouvelle' } | { type: 'eclat' } | { type: 'cire'; cire: number };
  /** La garantie qui a joué, s’il y en a une. */
  garantie: 'epique' | 'legendaire' | 'variante' | null;
  /** La Cire d’un palier du Registre atteint par cet Appel (0 sinon). */
  palier: number;
}

/** Ce qu’il reste à payer en Éclats pour aller à ★5. */
export function eclatsJusquACinq(p: Possession): number {
  let n = 0;
  for (let e = p.eveil; e < APPEL.coutEveil.length; e++) n += APPEL.coutEveil[e]!;
  return n;
}

function tirerRarete(u: number, taux: Record<Rarete, number>): Rarete {
  // u est ramené à la somme des taux (1 à l’arrondi près) : aucun tirage ne tombe hors d’une rareté présente
  const somme = RARETES.reduce((s, r) => s + taux[r], 0);
  let cumul = 0;
  let derniere: Rarete = 'commune';
  for (const r of RARETES) {
    if (taux[r] <= 0) continue;
    derniere = r;
    cumul += taux[r];
    if (u * somme < cumul) return r;
  }
  return derniere;
}

/**
 * Un Appel, sans le prix : la rareté (garanties d’abord), la créature dans la
 * rareté (toutes ont la même chance), la variante, puis ce que l’exemplaire
 * rapporte. Rend les nouveaux compteurs et la collection mise à jour.
 */
export function appeler(
  appels: EtatDesAppels,
  collection: Readonly<Record<string, Possession>>,
  pool: readonly CreatureAppelable[],
  graine: number,
  prefere?: ReadonlySet<string>,
): { appels: EtatDesAppels; collection: Record<string, Possession>; revelation: Revelation; cire: number } {
  if (pool.length === 0) throw new Error("Aucune créature ne peut répondre à l’Appel");
  const alea = creerAleatoire((graine ^ Math.imul(appels.total + 1, 0x9e3779b1)) >>> 0);
  const actives = garantiesActives(pool);
  const taux = tauxEffectifs(pool);

  let rarete: Rarete;
  let garantie: Revelation['garantie'] = null;
  const u = alea.suivant();
  if (actives.legendaire && appels.sansLegendaire + 1 >= APPEL.garantieLegendaire) {
    rarete = 'legendaire';
    garantie = 'legendaire';
  } else if (actives.epique && appels.sansEpique + 1 >= APPEL.garantieEpique) {
    rarete = actives.legendaire && u < APPEL.legendaireSousGarantieEpique ? 'legendaire' : 'epique';
    if (!pool.some((c) => c.rarete === rarete)) rarete = rarete === 'epique' ? 'legendaire' : 'epique';
    garantie = 'epique';
  } else {
    rarete = tirerRarete(u, taux);
  }

  // un Phare d’élément (section 4.8) : mêmes taux et mêmes garanties, la rareté se tire sur tout le Registre ;
  // dans la rareté, la créature vient de l’élément du Phare, ou de tout le Registre si l’élément n’en a pas
  const toutes = pool.filter((c) => c.rarete === rarete);
  const delElement = prefere ? toutes.filter((c) => prefere.has(c.id)) : [];
  const candidates = delElement.length > 0 ? delElement : toutes;
  const choisie = candidates[Math.floor(alea.suivant() * candidates.length)]!;

  const v = alea.suivant();
  let variante: Variante | null = v < APPEL.variantes.prisme ? 'prisme' : v < APPEL.variantes.prisme + APPEL.variantes.autreLueur ? 'autre-lueur' : null;
  if (!variante && appels.sansVariante + 1 >= APPEL.variantes.garantie) {
    variante = 'autre-lueur';
    garantie ??= 'variante';
  }

  const haute = rarete === 'epique' || rarete === 'legendaire';
  const suivants: EtatDesAppels = {
    ...appels,
    total: appels.total + 1,
    // une garantie en sommeil (rien à donner) ne compte pas : elle repart de zéro quand la rareté arrive en jeu
    sansEpique: haute || !actives.epique ? 0 : appels.sansEpique + 1,
    sansLegendaire: rarete === 'legendaire' || !actives.legendaire ? 0 : appels.sansLegendaire + 1,
    sansVariante: variante ? 0 : appels.sansVariante + 1,
  };

  const coll: Record<string, Possession> = { ...collection };
  const avant = coll[choisie.id];
  let gain: Revelation['gain'];
  let cire = 0;
  if (!avant) {
    // une variante trouvée se montre tout de suite ; la fiche permet de revenir à l’apparence ordinaire
    coll[choisie.id] = { ...possessionNeuve(), variantes: variante ? [variante] : [], ...(variante ? { apparence: variante } : {}) };
    gain = { type: 'nouvelle' };
    cire += APPEL.cireDeDecouverte;
  } else {
    const p: Possession = { ...avant, variantes: [...avant.variantes] };
    if (variante && !p.variantes.includes(variante)) {
      p.variantes.push(variante);
      // elle se montre si la créature était ordinaire, ou si c’est le Prisme : un choix du joueur ne cède qu’à plus rare
      if (!p.apparence || variante === 'prisme') p.apparence = variante;
    }
    if (p.eclats >= eclatsJusquACinq(p)) {
      gain = { type: 'cire', cire: APPEL.cireDuSurplus[rarete] };
      cire += APPEL.cireDuSurplus[rarete];
    } else {
      p.eclats += 1;
      gain = { type: 'eclat' };
    }
    coll[choisie.id] = p;
  }

  // les paliers du Registre : chaque seuil franchi paie une fois
  let paliers = suivants.paliers;
  let palier = 0;
  const entrees = Object.keys(coll).length;
  while (paliers < APPEL.paliersDuRegistre.length && entrees >= APPEL.paliersDuRegistre[paliers]!.entrees) {
    palier += APPEL.paliersDuRegistre[paliers]!.cire;
    paliers++;
  }
  cire += palier;
  suivants.paliers = paliers;

  return { appels: suivants, collection: coll, revelation: { id: choisie.id, rarete, variante, gain, garantie, palier }, cire };
}

/** L’Éveil : dépense des Éclats pour une étoile de plus (+6 % de stats, section 4.10). */
export function peutEveiller(p: Possession | undefined): boolean {
  return !!p && p.eveil < APPEL.coutEveil.length && p.eclats >= APPEL.coutEveil[p.eveil]!;
}

export function eveiller(collection: Readonly<Record<string, Possession>>, id: string): Record<string, Possession> {
  const p = collection[id];
  if (!p) throw new Error(`${id} n’est pas dans la collection`);
  if (!peutEveiller(p)) throw new Error(`${id} : il faut ${APPEL.coutEveil[p.eveil] ?? '—'} Éclats pour l’étoile suivante`);
  return { ...collection, [id]: { ...p, eveil: p.eveil + 1, eclats: p.eclats - APPEL.coutEveil[p.eveil]! } };
}
