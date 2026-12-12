/**
 * L'échelle entière du jeu, calculée en pixels physiques.
 *
 * Le jeu se dessine en 640×360. On l'affiche au plus grand multiple entier qui
 * tient dans la fenêtre, compté en pixels de l'écran et non en pixels CSS :
 * quand le système affiche à 125 ou 150 %, un pixel du jeu couvre ainsi un
 * nombre entier de pixels de l'écran, et rien ne bave.
 */
export const LARGEUR_DE_BASE = 640;
export const HAUTEUR_DE_BASE = 360;

export interface Echelle {
  /** Pixels physiques par pixel du jeu : 1, 2, 3… */
  facteur: number;
  /** Zoom à donner au canevas, en pixels CSS par pixel du jeu : facteur / dpr. */
  zoomCss: number;
  /** Taille du canevas à l'écran, en pixels CSS. */
  largeurCss: number;
  hauteurCss: number;
  /** Position du canevas pour le centrer, en pixels CSS, alignée sur les pixels physiques. */
  gaucheCss: number;
  hautCss: number;
  /** Vrai si la fenêtre est plus petite que le jeu à l'échelle 1. */
  deborde: boolean;
}

export function calculerEchelle(
  largeurFenetreCss: number,
  hauteurFenetreCss: number,
  dpr: number,
  largeurDeBase = LARGEUR_DE_BASE,
  hauteurDeBase = HAUTEUR_DE_BASE,
): Echelle {
  const rapport = dpr > 0 && Number.isFinite(dpr) ? dpr : 1;
  // la fenêtre en pixels physiques ; l'arrondi absorbe les erreurs de virgule (1 536 × 1,25 = 1 920)
  const largeurPhysique = Math.round(largeurFenetreCss * rapport);
  const hauteurPhysique = Math.round(hauteurFenetreCss * rapport);
  const plusGrand = Math.min(Math.floor(largeurPhysique / largeurDeBase), Math.floor(hauteurPhysique / hauteurDeBase));
  const facteur = Math.max(1, plusGrand);
  const gauchePhysique = Math.max(0, Math.floor((largeurPhysique - largeurDeBase * facteur) / 2));
  const hautPhysique = Math.max(0, Math.floor((hauteurPhysique - hauteurDeBase * facteur) / 2));
  return {
    facteur,
    zoomCss: facteur / rapport,
    largeurCss: (largeurDeBase * facteur) / rapport,
    hauteurCss: (hauteurDeBase * facteur) / rapport,
    gaucheCss: gauchePhysique / rapport,
    hautCss: hautPhysique / rapport,
    deborde: plusGrand < 1,
  };
}

/**
 * L'affichage en cours. Le monde se compte toujours en 640×360, mais le canevas
 * a la taille réelle de l'écran (640 × facteur) : les décors et les sprites sont
 * agrandis par la caméra, sans lissage, et les textes sont rendus à la
 * résolution de l'écran, donc fins.
 */
export const affichage = { facteur: 1 };
