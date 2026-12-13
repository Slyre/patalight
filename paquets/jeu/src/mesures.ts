/**
 * Ce que chaque créature en jeu doit avoir, en dehors des données : sa taille
 * visible, ses yeux de robot, l’effet de sa spéciale. Pur (ni Phaser ni
 * navigateur) : un test vérifie, pour chaque créature, ces entrées et ses images.
 */

/** Hauteur visible de chaque sprite au-dessus de sa ligne de sol (y = 112 sur la toile de 128). */
export const HAUTEUR: Record<string, number> = { aigle: 54, azur: 54, braise: 54, flammeche: 47, givre: 53, rempart: 42, maree: 60, prisme: 57, cobra: 49, mante: 56, rubis: 52, loup: 45, paladin: 54, spectre: 50 };
/** Largeur visible de chaque sprite : elle donne la taille de son ombre. */
export const LARGEUR: Record<string, number> = { aigle: 40, azur: 34, braise: 54, flammeche: 27, givre: 47, rempart: 54, maree: 53, prisme: 53, cobra: 43, mante: 50, rubis: 48, loup: 39, paladin: 42, spectre: 35 };

/**
 * Les Méchas ont des yeux de robot (étape 22) : le calque qui porte l'œil
 * existe en deux autres versions, œil fermé (le clignement) et œil plissé
 * (le coup reçu). Les êtres vivants n’ont pas d’yeux.
 */
export const YEUX: Record<string, number> = { aigle: 5, prisme: 5, cobra: 4, loup: 5, paladin: 5 };

/**
 * L’effet animé de chaque capacité spéciale (planches de Gemini) : où il se pose
 * (sur la créature elle-même ou sur ses cibles), son point d’ancrage dans
 * l’image de 160×180, et sa taille dans le monde. Les planches sont dessinées
 * pour une cible de ton camp (à droite) ; « miroir » les retourne sur une cible
 * adverse, pour que le jet arrive du bon côté et que l’éclat de Cristallisation
 * parte vers l’ennemi de derrière.
 */
export const SPECIALES: Record<
  string,
  {
    fx: string;
    /** soi, ses cibles, chaque allié ciblé, ou une fois au milieu d’un camp (les Apogées) */
    ou: 'soi' | 'cibles' | 'allies' | 'camp-allie' | 'camp-ennemi';
    origine: [number, number];
    echelle: number;
    sol: boolean;
    miroir?: boolean;
    /** une Apogée : 12 images de 320 × 240 */
    grande?: boolean;
    /** la planche de cette forme n’est pas arrivée : celle du stade 1 la remplace */
    provisoire?: boolean;
  }
> = {
  flammeche: { fx: 'brasier', ou: 'soi', origine: [0.5, 0.9], echelle: 0.55, sol: true },
  rempart: { fx: 'carapace', ou: 'soi', origine: [0.5, 0.86], echelle: 0.6, sol: true },
  azur: { fx: 'flamme-pansante', ou: 'cibles', origine: [0.5, 0.9], echelle: 0.5, sol: true },
  braise: { fx: 'jet-de-braises', ou: 'cibles', origine: [0.5, 0.55], echelle: 0.6, sol: false },
  givre: { fx: 'blizzard', ou: 'cibles', origine: [0.5, 0.5], echelle: 0.5, sol: false },
  aigle: { fx: 'pique-eclaireur', ou: 'cibles', origine: [0.55, 0.78], echelle: 0.55, sol: false, miroir: true },
  // lot 2 (étape 23)
  prisme: { fx: 'volte', ou: 'cibles', origine: [0.5, 0.57], echelle: 0.5, sol: false, miroir: true },
  cobra: { fx: 'venin', ou: 'cibles', origine: [0.5, 0.84], echelle: 0.55, sol: true, miroir: true },
  maree: { fx: 'ressac', ou: 'cibles', origine: [0.5, 0.9], echelle: 0.45, sol: true, miroir: true },
  mante: { fx: 'prise-de-la-mante', ou: 'cibles', origine: [0.5, 0.54], echelle: 0.5, sol: false },
  rubis: { fx: 'cristallisation', ou: 'cibles', origine: [0.5, 0.87], echelle: 0.5, sol: true, miroir: true },
  // lot 3 (étape 30)
  loup: { fx: 'curee', ou: 'cibles', origine: [0.5, 0.52], echelle: 0.5, sol: false, miroir: true },
  paladin: { fx: 'rempart-dore', ou: 'soi', origine: [0.5, 0.9], echelle: 0.55, sol: true },
  spectre: { fx: 'ballet-des-lames', ou: 'cibles', origine: [0.5, 0.5], echelle: 0.5, sol: false },
  // lot 4 (étape 37) : lecture du manifeste de la conversation F
  orage: { fx: 'surcharge', ou: 'soi', origine: [0.5, 0.9], echelle: 0.6, sol: true },
  lames: { fx: 'double-entaille', ou: 'cibles', origine: [0.5, 0.55], echelle: 0.55, sol: false, miroir: true },
};

/**
 * La lueur de chaque créature, pour les variantes (section 4.9) : les rampes de
 * Veille 48 qui font sa pièce lumineuse et ses reflets, et celle que prend
 * l’Autre-lueur. Choisies à l'œil sur chaque sprite : la flamme, le noyau, les
 * yeux et gemmes d’un Mécha, le liseré d’une Ombre. Le Prisme fait parcourir à
 * ces mêmes rampes tout le cycle.
 */
export const LUEUR: Record<string, readonly (readonly [string, string])[]> = {
  aigle: [['terre', 'onde']],
  azur: [['onde', 'braise']],
  braise: [['braise', 'onde']],
  // Serpinet : ses yeux et ses traits (aube) et les ombres mauves de ses écailles (lune)
  cobra: [['aube', 'onde'], ['lune', 'seve']],
  flammeche: [['braise', 'onde']],
  givre: [['onde', 'seve']],
  loup: [['onde', 'braise']],
  mante: [['braise', 'onde'], ['foudre', 'onde'], ['terre', 'onde']],
  maree: [['onde', 'aube']],
  // Écuyor : ses yeux et ses gemmes (onde), et son bouclier doré (foudre)
  paladin: [['onde', 'braise'], ['foudre', 'lune']],
  prisme: [['onde', 'braise']],
  rempart: [['seve', 'braise']],
  rubis: [['aube', 'onde']],
  spectre: [['onde', 'braise']],
};

// les formes évoluées et le lot 4 (étape T) : leurs mesures, écrites par « npm run outil -- formes », rejoignent les tables
import { HAUTEUR_DES_FORMES, LARGEUR_DES_FORMES, LUEUR_DES_FORMES, SPECIALES_DES_FORMES, YEUX_DES_FORMES } from './mesures-formes';
Object.assign(HAUTEUR, HAUTEUR_DES_FORMES);
Object.assign(LARGEUR, LARGEUR_DES_FORMES);
Object.assign(YEUX, YEUX_DES_FORMES);
Object.assign(LUEUR, LUEUR_DES_FORMES);
// retouches de l'audit visuel (D34, D36) : là où la lueur couvrait moins d'un dixième du sprite, la variante se
// voyait à peine ; on y ajoute la rampe dominante du corps (l'armure dorée d'Écuyor, le plumage d'Aiglot, l'écharpe
// de Grésil, le pelage de Ferlou), mesurée par paquets/jeu/scripts/mesurer-lueurs.ts
Object.assign(LUEUR, {
  aigle: [['terre', 'onde'], ['parchemin', 'lune']],
  givre: [['onde', 'seve'], ['aube', 'seve']],
  'givre-s2': [['onde', 'seve'], ['aube', 'seve']],
  loup: [['onde', 'braise'], ['lune', 'braise']],
  paladin: [['onde', 'braise'], ['foudre', 'lune'], ['terre', 'onde']],
  'paladin-s2': [['onde', 'braise'], ['foudre', 'lune'], ['aube', 'braise'], ['terre', 'onde']],
  'paladin-s3': [['onde', 'braise'], ['foudre', 'lune'], ['terre', 'onde']],
  'rubis-s2': [['aube', 'onde'], ['braise', 'onde']],
} satisfies Record<string, readonly (readonly [string, string])[]>);
Object.assign(SPECIALES, SPECIALES_DES_FORMES);
