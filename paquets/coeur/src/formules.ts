/**
 * Les formules du plan, sections 4.1 et 4.7.
 * Les constantes ne vivent pas ici : elles arrivent en paramètre, depuis le
 * fichier d’équilibrage, pour que le cœur ne dépende d’aucune donnée.
 */

export type Rarete = 'commune' | 'rare' | 'epique' | 'legendaire';

export interface Stats {
  pv: number;
  atq: number;
  def: number;
  /** La vitesse ne monte ni avec le niveau ni avec l’éveil. */
  vit: number;
}

export interface ReglesDeStats {
  /** Multiplicateur par niveau de Flamme : 1,05 dans le plan. */
  croissance_par_niveau: number;
  /** Bonus par étoile d’éveil : 0,06 dans le plan. */
  bonus_par_etoile: number;
  rarete: Record<Rarete, number>;
}

export interface ReglesEconomie {
  lueur_par_minute_base: number;
  lueur_croissance_par_etape: number;
  flamme_cout_base: number;
  flamme_croissance_du_cout: number;
}

/**
 * Stats d’une créature : base × rareté × croissance^(Flamme − 1) × (1 + bonus × éveil).
 * Les valeurs ne sont pas arrondies ; l’affichage arrondit à l’entier.
 */
export function statsAuNiveau(
  base: Stats,
  rarete: Rarete,
  flamme: number,
  eveil: number,
  regles: ReglesDeStats,
): Stats {
  if (!Number.isInteger(flamme) || flamme < 1) {
    throw new RangeError(`La Flamme est un entier d’au moins 1, reçu ${flamme}`);
  }
  if (!Number.isInteger(eveil) || eveil < 0 || eveil > 5) {
    throw new RangeError(`L’éveil va de 0 à 5 étoiles, reçu ${eveil}`);
  }
  const facteur =
    regles.rarete[rarete] *
    regles.croissance_par_niveau ** (flamme - 1) *
    (1 + regles.bonus_par_etoile * eveil);
  return {
    pv: base.pv * facteur,
    atq: base.atq * facteur,
    def: base.def * facteur,
    vit: base.vit,
  };
}

/** Puissance indicative d’une équipe : somme de (PV/4 + ATQ + DEF/2) × VIT/100. */
export function puissance(equipe: readonly Stats[]): number {
  let total = 0;
  for (const s of equipe) total += (s.pv / 4 + s.atq + s.def / 2) * (s.vit / 100);
  return total;
}

/** Lueur gagnée par minute après n étapes franchies. */
export function lueurParMinute(etapesFranchies: number, regles: ReglesEconomie): number {
  return regles.lueur_par_minute_base * regles.lueur_croissance_par_etape ** etapesFranchies;
}

/** Lueur à payer pour passer de la Flamme F à F + 1. */
export function coutDeLaFlamme(flamme: number, regles: ReglesEconomie): number {
  return regles.flamme_cout_base * regles.flamme_croissance_du_cout ** (flamme - 1);
}
