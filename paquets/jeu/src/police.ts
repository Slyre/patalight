/**
 * Une police pixel maison de 5 pixels de haut, en attendant la vraie police du
 * jeu (ressources/polices est encore vide). Chaque texte devient une petite
 * texture, contourée d’un pixel pour se lire sur le décor, et mise en cache.
 *
 * Les accents se posent au-dessus (deux rangées), la cédille en dessous : une
 * ligne fait donc 8 pixels, la lettre occupant les rangées 2 à 6.
 */

const GLYPHES: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  Œ: ['.####', '#.#..', '#.##.', '#.#..', '.####'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '##.'],
  ' ': ['..', '..', '..', '..', '..'],
  '.': ['.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '#', '#'],
  '!': ['#', '#', '#', '.', '#'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  ':': ['.', '#', '.', '#', '.'],
  '·': ['.', '.', '#', '.', '.'],
  "'": ['#', '#', '.', '.', '.'],
  '’': ['#', '#', '.', '.', '.'],
  '-': ['...', '...', '###', '...', '...'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
  '×': ['...', '#.#', '.#.', '#.#', '...'],
  '(': ['.#', '#.', '#.', '#.', '.#'],
  ')': ['#.', '.#', '.#', '.#', '#.'],
  '«': ['....', '.#.#', '#.#.', '.#.#', '....'],
  '»': ['....', '#.#.', '.#.#', '#.#.', '....'],
};

const ACCENTS: Record<string, [string, 'aigu' | 'grave' | 'circonflexe' | 'trema' | 'cedille']> = {
  É: ['E', 'aigu'],
  È: ['E', 'grave'],
  Ê: ['E', 'circonflexe'],
  Ë: ['E', 'trema'],
  À: ['A', 'grave'],
  Â: ['A', 'circonflexe'],
  Î: ['I', 'circonflexe'],
  Ï: ['I', 'trema'],
  Ô: ['O', 'circonflexe'],
  Ù: ['U', 'grave'],
  Û: ['U', 'circonflexe'],
  Ü: ['U', 'trema'],
  Ç: ['C', 'cedille'],
};

export const HAUTEUR_DE_LIGNE = 8;

/** Les pixels allumés d’un texte, sur une grille de largeur × 8. */
export function grilleDuTexte(texte: string): { largeur: number; pixels: boolean[][] } {
  const colonnes: boolean[][] = []; // colonnes de 8 pixels
  const lettres = [...texte.toUpperCase()];
  lettres.forEach((brute, n) => {
    const [base, accent] = ACCENTS[brute] ?? [brute, undefined];
    const glyphe = GLYPHES[base] ?? GLYPHES['?']!;
    const largeur = glyphe[0]!.length;
    const debut = colonnes.length;
    for (let i = 0; i < largeur; i++) {
      const col = new Array<boolean>(HAUTEUR_DE_LIGNE).fill(false);
      for (let j = 0; j < 5; j++) col[j + 2] = glyphe[j]![i] === '#';
      colonnes.push(col);
    }
    const milieu = debut + Math.floor(largeur / 2);
    const allumer = (i: number, j: number) => {
      if (colonnes[i]) colonnes[i]![j] = true;
    };
    if (accent === 'aigu') { allumer(milieu, 1); allumer(milieu + 1, 0); }
    if (accent === 'grave') { allumer(milieu, 1); allumer(milieu - 1, 0); }
    if (accent === 'circonflexe') { allumer(milieu - 1, 1); allumer(milieu, 0); allumer(milieu + 1, 1); }
    if (accent === 'trema') { allumer(debut, 1); allumer(debut + largeur - 1, 1); }
    if (accent === 'cedille') allumer(milieu, 7);
    if (n < lettres.length - 1) colonnes.push(new Array<boolean>(HAUTEUR_DE_LIGNE).fill(false));
  });
  const largeur = colonnes.length;
  const pixels = Array.from({ length: HAUTEUR_DE_LIGNE }, (_, j) => Array.from({ length: largeur }, (_, i) => colonnes[i]![j]!));
  return { largeur, pixels };
}

export interface StyleDeTexte {
  couleur: string;
  contour?: string;
  /** Taille d’un pixel de police, en pixels de l’écran : 1 ou 2. */
  echelle?: number;
}

/**
 * Dessine le texte sur un canevas, contour compris : 1 pixel de marge de chaque
 * côté, à l’échelle de la police.
 */
export function canevasDuTexte(texte: string, style: StyleDeTexte): HTMLCanvasElement {
  const e = style.echelle ?? 1;
  const { largeur, pixels } = grilleDuTexte(texte);
  const W = largeur + 2;
  const H = HAUTEUR_DE_LIGNE + 2;
  const canevas = document.createElement('canvas');
  canevas.width = Math.max(1, W * e);
  canevas.height = H * e;
  const ctx = canevas.getContext('2d')!;
  const allume = (i: number, j: number) => pixels[j]?.[i] === true;
  if (style.contour) {
    ctx.fillStyle = style.contour;
    for (let j = -1; j <= HAUTEUR_DE_LIGNE; j++) {
      for (let i = -1; i <= largeur; i++) {
        if (allume(i, j)) continue;
        if (allume(i - 1, j) || allume(i + 1, j) || allume(i, j - 1) || allume(i, j + 1) ||
            allume(i - 1, j - 1) || allume(i + 1, j - 1) || allume(i - 1, j + 1) || allume(i + 1, j + 1)) {
          ctx.fillRect((i + 1) * e, (j + 1) * e, e, e);
        }
      }
    }
  }
  ctx.fillStyle = style.couleur;
  for (let j = 0; j < HAUTEUR_DE_LIGNE; j++) for (let i = 0; i < largeur; i++) if (allume(i, j)) ctx.fillRect((i + 1) * e, (j + 1) * e, e, e);
  return canevas;
}
