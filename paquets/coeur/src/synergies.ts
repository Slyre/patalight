/**
 * Les sept synergies (section 4.5), lues sans combattre : pour l’écran
 * d’Équipe, le panneau de la Route et le conseil de défaite. Le moteur
 * applique les mêmes paliers dans preparerSynergies.
 */

export type CleDeSynergie = 'braise' | 'onde' | 'seve' | 'foudre' | 'follets' | 'mechas' | 'ombres';

export interface DefinitionDeSynergie {
  cle: CleDeSynergie;
  nom: string;
  axe: 'element' | 'famille';
  /** Ce que donnent les paliers 2 et 4, en une ligne chacun. */
  palier2: string;
  palier4: string;
  /** Le palier 4 en une ligne courte, pour les listes. */
  bref4: string;
}

export const SYNERGIES: readonly DefinitionDeSynergie[] = [
  { cle: 'braise', nom: 'Braise', axe: 'element', palier2: '+10 % d’ATQ pour tes créatures de Braise', palier4: '+18 % d’ATQ pour tes créatures de Braise et leurs attaques brûlent', bref4: '+18 % d’ATQ et attaques qui brûlent' },
  { cle: 'onde', nom: 'Onde', axe: 'element', palier2: '+15 % de PV pour tes créatures d’Onde', palier4: '+30 % de PV pour tes créatures d’Onde et +25 % de soins reçus', bref4: '+30 % de PV et +25 % de soins reçus' },
  { cle: 'seve', nom: 'Sève', axe: 'element', palier2: 'Croissance de +4 % d’ATQ et de DEF par action', palier4: 'Croissance de +6 % par action pour elles et de +3 % pour les autres', bref4: 'Croissance de +6 %, +3 % pour les autres' },
  { cle: 'foudre', nom: 'Foudre', axe: 'element', palier2: '+12 % de VIT pour tes créatures de Foudre', palier4: '+15 % de VIT pour tes créatures de Foudre, et toute l’équipe commence avec au moins 25 d’énergie', bref4: '+15 % de VIT, au moins 25 d’énergie pour tous' },
  { cle: 'follets', nom: 'Follets', axe: 'famille', palier2: '+15 d’énergie au départ pour toute l’équipe', palier4: '+30 d’énergie au départ et les spéciales des Follets soignent l’équipe', bref4: '+30 d’énergie et spéciales qui soignent' },
  { cle: 'mechas', nom: 'Méchas', axe: 'famille', palier2: '+10 % de DEF pour toute l’équipe', palier4: '+20 % de DEF et un Bouclier de 10 % des PV max au départ', bref4: '+20 % de DEF et Bouclier au départ' },
  { cle: 'ombres', nom: 'Ombres', axe: 'famille', palier2: '+10 points de critique pour toute l’équipe', palier4: '+20 points de critique et +25 % de dégâts critiques', bref4: '+20 de critique et +25 % de dégâts critiques' },
];

export interface MembreDeSynergie {
  id: string;
  element: string;
  famille: string;
}

export interface SynergieLue extends DefinitionDeSynergie {
  /** Les créatures différentes qui comptent, dans l’ordre de l’équipe. */
  membres: string[];
  /** 0, 1 (palier 2) ou 2 (palier 4). */
  palier: 0 | 1 | 2;
  /** Combien de créatures manquent pour le palier suivant ; 0 au palier 4. */
  manque: number;
}

export const palierDe = (n: number): 0 | 1 | 2 => (n >= 4 ? 2 : n >= 2 ? 1 : 0);

/** Les sept synergies d’une équipe : membres, palier atteint, et ce qui manque pour le suivant. */
export function lireSynergies(equipe: readonly MembreDeSynergie[]): SynergieLue[] {
  return SYNERGIES.map((d) => {
    const membres = [...new Set(equipe.filter((m) => (d.axe === 'element' ? m.element : m.famille) === d.cle).map((m) => m.id))];
    const n = membres.length;
    const palier = palierDe(n);
    return { ...d, membres, palier, manque: palier === 2 ? 0 : (palier === 1 ? 4 : 2) - n };
  });
}

export interface MembreAvecStats extends MembreDeSynergie {
  stats: { pv: number; atq: number; def: number; vit: number };
}

/**
 * La puissance d’une équipe, synergies comprises : une estimation pour
 * l’écran d’Équipe, pas une prédiction de combat. Chaque palier est ramené à
 * un gain de stats moyen sur un combat (la Croissance de la Sève vaut environ
 * +20 % au palier 2, l’énergie de départ et le critique quelques pour cent
 * d’ATQ). Même formule que puissance() : (PV/4 + ATQ + DEF/2) × VIT/100.
 */
export function puissanceDEquipe(equipe: readonly MembreAvecStats[]): number {
  const p = Object.fromEntries(lireSynergies(equipe).map((s) => [s.cle, s.palier])) as Record<CleDeSynergie, 0 | 1 | 2>;
  const k = (palier: number, a: number, b: number) => (palier === 2 ? b : palier === 1 ? a : 1);
  let total = 0;
  for (const m of equipe) {
    let { pv, atq, def, vit } = m.stats;
    if (m.element === 'braise') atq *= k(p.braise, 1.1, 1.18);
    if (m.element === 'onde') pv *= k(p.onde, 1.15, 1.3);
    if (m.element === 'seve') {
      atq *= k(p.seve, 1.2, 1.3);
      def *= k(p.seve, 1.2, 1.3);
    } else if (p.seve === 2) {
      atq *= 1.15;
      def *= 1.15;
    }
    if (m.element === 'foudre') vit *= k(p.foudre, 1.12, 1.15);
    if (p.foudre === 2) atq *= 1.05;
    atq *= k(p.follets, 1.04, 1.08);
    def *= k(p.mechas, 1.1, 1.2);
    if (p.mechas === 2) pv *= 1.05;
    atq *= k(p.ombres, 1.05, 1.12);
    total += (pv / 4 + atq + def / 2) * (vit / 100);
  }
  return total;
}
