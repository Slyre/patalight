/**
 * L’échelle entière du jeu, calculée en pixels physiques.
 *
 * Le jeu se dessine en 640×360. On l’affiche au plus grand multiple entier qui
 * tient dans la fenêtre, compté en pixels de l’écran et non en pixels CSS :
 * quand le système affiche à 125 ou 150 %, un pixel du jeu couvre ainsi un
 * nombre entier de pixels de l’écran, et rien ne bave.
 *
 * Sous l’échelle 2 (une fenêtre de moins de 1 280×720 pixels physiques), l’échelle
 * entière laisserait le jeu en petit rectangle au milieu de grandes marges, ou le
 * couperait. Là, on préfère remplir : le jeu se dessine à l’échelle 2 (ou 1) et le
 * canevas est réduit en douceur pour tenir dans la fenêtre (échelle « fractionnaire »).
 */
export const LARGEUR_DE_BASE = 640;
export const HAUTEUR_DE_BASE = 360;

export interface Echelle {
  /** Pixels physiques par pixel du jeu : 1, 2, 3… */
  facteur: number;
  /** Zoom à donner au canevas, en pixels CSS par pixel du jeu : facteur / dpr. */
  zoomCss: number;
  /** Taille du canevas à l’écran, en pixels CSS. */
  largeurCss: number;
  hauteurCss: number;
  /** Position du canevas pour le centrer, en pixels CSS, alignée sur les pixels physiques. */
  gaucheCss: number;
  hautCss: number;
  /** Vrai si la fenêtre est plus petite que le jeu à l’échelle 1. */
  deborde: boolean;
  /** Zoom du canevas (pixels CSS par pixel du canevas) : 1 / dpr à l’échelle entière, moins sous l’échelle 2. */
  zoomCanevas: number;
  /** Vrai si l’échelle est fractionnaire (fenêtre sous 1 280×720 pixels physiques). */
  fractionnaire: boolean;
}

export function calculerEchelle(
  largeurFenetreCss: number,
  hauteurFenetreCss: number,
  dpr: number,
  largeurDeBase = LARGEUR_DE_BASE,
  hauteurDeBase = HAUTEUR_DE_BASE,
): Echelle {
  const rapport = dpr > 0 && Number.isFinite(dpr) ? dpr : 1;
  // la fenêtre en pixels physiques ; l’arrondi absorbe les erreurs de virgule (1 536 × 1,25 = 1 920)
  const largeurPhysique = Math.round(largeurFenetreCss * rapport);
  const hauteurPhysique = Math.round(hauteurFenetreCss * rapport);
  const plusGrand = Math.min(Math.floor(largeurPhysique / largeurDeBase), Math.floor(hauteurPhysique / hauteurDeBase));
  const ajuste = Math.min(largeurPhysique / largeurDeBase, hauteurPhysique / hauteurDeBase);
  // sous l’échelle 2 : on remplit la fenêtre (le canevas, dessiné à l’échelle 2 ou 1, est réduit en douceur)
  if (plusGrand < 2 && ajuste > 0 && Math.abs(ajuste - plusGrand) > 0.02) {
    const facteur = ajuste > 1 ? 2 : 1;
    const largeur = largeurDeBase * ajuste;
    const hauteur = hauteurDeBase * ajuste;
    const gauchePhysique = Math.max(0, Math.floor((largeurPhysique - largeur) / 2));
    const hautPhysique = Math.max(0, Math.floor((hauteurPhysique - hauteur) / 2));
    return {
      facteur,
      zoomCss: ajuste / rapport,
      largeurCss: largeur / rapport,
      hauteurCss: hauteur / rapport,
      gaucheCss: gauchePhysique / rapport,
      hautCss: hautPhysique / rapport,
      deborde: false,
      zoomCanevas: ajuste / (facteur * rapport),
      fractionnaire: true,
    };
  }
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
    zoomCanevas: 1 / rapport,
    fractionnaire: false,
  };
}

/**
 * L’affichage en cours. Le monde se compte toujours en 640×360, mais le canevas
 * a la taille réelle de l’écran (640 × facteur) : les décors et les sprites sont
 * agrandis par la caméra, sans lissage, et les textes sont rendus à la
 * résolution de l’écran, donc fins.
 */
export const affichage = { facteur: 1 };

/**
 * Une échelle « nette » : chaque pixel de l'image tombe sur un nombre entier de pixels de l'écran, le même partout
 * (sinon les pixels font tantôt 2, tantôt 3 pixels d'écran — audit visuel D01). `net` arrondit au plus proche,
 * `netDans` ne dépasse pas l'échelle donnée de plus de quelques pour cent (pour tenir dans un cadre). Quand l'échelle
 * nette changerait la taille de plus d'un cinquième (une icône à 0,5 au facteur 3 passerait à 0,33 ou 0,67), on
 * garde l'échelle demandée : la mise en page compte plus ; ces icônes-là demandent un dessin à leur taille.
 */
const ECART_TOLERE = 0.2;
const garder = (s: number, nette: number) => (Math.abs(nette - s) / s > ECART_TOLERE ? s : nette);
export function net(s: number, f = affichage.facteur): number {
  return garder(s, Math.max(1, Math.round(s * f)) / f);
}
export function netDans(s: number, f = affichage.facteur): number {
  return garder(s, Math.max(1, Math.floor(s * f + 0.2)) / f);
}
