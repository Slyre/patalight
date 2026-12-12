/**
 * Nettoyage d'un sprite sorti de Nano Banana 3.
 *
 * L'image arrive en 1 024 ou 2 048 pixels, avec du bruit d'alpha et de
 * couleur. Elle repart à sa taille logique (96×96 par défaut) : une case, un
 * pixel, la couleur majoritaire de la case, un alpha binaire, les couleurs
 * ramenées à la palette et limitées en nombre. Chaque étape est mesurée : ce
 * sont ces mesures qui tranchent les essais du jalon 0.
 */
import {
  ecartCanal,
  plusProche,
  versHex,
  type CouleurDePalette,
  type PaletteIndexee,
  type Rgb,
} from './couleur';
import { detecterAxe, interieursDesCases, profilDesAretes, type AxeDeGrille, type Grille } from './grille';
import { copier, creerImage, type Image } from './image';

export interface OptionsDeNettoyage {
  /**
   * Grille attendue, en cases. Absente, on lit la grille que le modèle a
   * réellement dessinée : Nano Banana 3 choisit la sienne (128 cases sur une
   * image, 80 sur une autre), quoi que dise le prompt.
   */
  colonnes?: number;
  rangees?: number;
  /**
   * Côté de la toile de sortie, en pixels. Le dessin y est posé centré, le bas
   * sur la dernière ligne de la zone : tous les sprites partagent ainsi la même
   * ligne de sol. Absente, l'image sort à la taille de la grille.
   */
  toile?: number;
  /** Palette imposée ; null laisse les couleurs telles quelles. */
  palette: PaletteIndexee | null;
  /** Couleurs de la palette auxquelles on se limite, par exemple les rampes d'une créature. */
  couleursPermises?: readonly CouleurDePalette[];
  /** Côté de la zone centrale où le dessin doit tenir : 96 dans une toile de 128. */
  zone?: number;
  /** Efface le magenta du gabarit que le modèle aurait laissé dans l'image. */
  effacerLeGabarit?: boolean;
  /** Nombre de couleurs au plus dans l'image finale ; 0 = pas de limite. */
  couleursMax?: number;
  /** En dessous de cette valeur, un pixel est transparent. */
  seuilAlpha?: number;
  /** Écart par canal sous lequel deux pixels ont « la même couleur ». */
  toleranceCouleur?: number;
  /** Part des pixels d'une case qui doivent s'accorder pour qu'elle soit nette. */
  seuilPurete?: number;
  /** Netteté de grille exigée pour accepter l'image. */
  seuilNettete?: number;
}

export interface Mesures {
  source: { largeur: number; hauteur: number };
  grille: {
    x: AxeDeGrille;
    y: AxeDeGrille;
    /** Ce que trouve une recherche sans a priori sur le nombre de cases. */
    libre: { pasX: number; casesX: number; pasY: number; casesY: number };
    /** La grille demandée ; null quand on prend celle du modèle. */
    attendu: { colonnes: number; rangees: number } | null;
    /** La grille retenue, en cases. */
    retenue: { colonnes: number; rangees: number };
  };
  cases: {
    /** Cases où quelque chose est dessiné. */
    contenu: number;
    /** Cases de contenu d'une seule couleur. */
    nettes: number;
    /** nettes / contenu, de 0 à 1 : la netteté de grille. */
    nettete: number;
    /** Cases de contenu qui touchent une autre couleur : là où une trame mal posée se voit. */
    frontieres: number;
    /** Part des cases de frontière d'une seule couleur, de 0 à 1. */
    netteteDesFrontieres: number;
  };
  alpha: {
    /** Pixels presque transparents (bruit d'alpha), remis à zéro. */
    bruit: number;
    /** Part des pixels visibles qui sont semi-transparents. */
    partSemiTransparente: number;
  };
  palette: {
    nom: string;
    /** Part des cases de contenu déjà dans la palette, à la tolérance près. */
    conformes: number;
    /** Écart OKLab moyen entre la couleur d'origine et celle de la palette (× 100). */
    ecartMoyen: number;
    /** Les couleurs d'origine les plus éloignées de la palette. */
    ecarts: Array<{ couleur: string; cases: number; vers: string; ecart: number }>;
  } | null;
  couleurs: {
    avant: number;
    apres: number;
    fusions: Array<{ de: string; vers: string; cases: number }>;
  };
  contour: {
    /** Pixels opaques au bord de la silhouette. */
    bord: number;
    /** Part de ces pixels qui ont la couleur du contour. */
    partSombre: number;
  } | null;
  /** Pixels opaques sans aucun voisin opaque. */
  orphelins: number;
  cadrage: {
    /** Boîte du dessin dans l'image finale : gauche, haut, droite, bas (inclus). */
    boite: [number, number, number, number] | null;
    /** Taille du dessin, en pixels logiques : la taille de la créature dans le jeu. */
    taille: [number, number] | null;
    /** Côté de la toile de sortie, s'il y en a une. */
    toile: number | null;
    /** Vrai si la grille détectée n'a pas la taille attendue et qu'il a fallu replacer le dessin. */
    replace: boolean;
    /** Vrai si le dessin ne tient pas dans la taille attendue. */
    rogne: boolean;
    /** La zone centrale demandée, et si le dessin y tient. */
    zone: { cote: number; respectee: boolean } | null;
  };
  /** Pixels magenta du gabarit effacés avant tout le reste. */
  gabarit: number;
  verdict: { accepte: boolean; raisons: string[] };
}

export interface Nettoyage {
  /** L'image à sa taille logique, prête pour le jeu. */
  image: Image;
  mesures: Mesures;
  /** L'image d'origine avec la trame détectée et les cases impures surlignées. */
  diagnostic: Image;
}

/** Un nombre à la française, pour les messages. */
const fr = (v: number, decimales = 1): string =>
  v.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

interface CaseLue {
  transparente: boolean;
  rgb: Rgb;
  purete: number;
  contenu: boolean;
}

/** Lit la couleur majoritaire de chaque case de la grille. */
function lireLesCases(source: Image, grille: Grille, seuilAlpha: number, tolerance: number): CaseLue[] {
  const colonnes = interieursDesCases(grille.x, source.largeur);
  const rangees = interieursDesCases(grille.y, source.hauteur);
  const d = source.rgba;
  const cases: CaseLue[] = [];
  const paquets = new Map<number, number>();

  for (const [y0, y1] of rangees) {
    for (const [x0, x1] of colonnes) {
      // 1. vote par paquets de couleurs voisines (5 bits par canal)
      paquets.clear();
      let total = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * source.largeur + x) * 4;
          const cle = d[i + 3]! < seuilAlpha ? 0 : (((d[i]! >> 3) << 10) | ((d[i + 1]! >> 3) << 5) | (d[i + 2]! >> 3)) + 1;
          paquets.set(cle, (paquets.get(cle) ?? 0) + 1);
          total += 1;
        }
      }
      let gagnant = 0;
      let voix = -1;
      for (const [cle, n] of paquets) {
        if (n > voix) {
          voix = n;
          gagnant = cle;
        }
      }
      const opaques = total - (paquets.get(0) ?? 0);

      if (gagnant === 0) {
        cases.push({ transparente: true, rgb: [0, 0, 0], purete: voix / total, contenu: opaques > 0 });
        continue;
      }

      // 2. couleur du paquet gagnant, puis recomptage à la tolérance près, en
      //    deux passes : la première recentre sur la vraie teinte (le milieu du
      //    paquet peut en être à quatre niveaux), la seconde compte les accords.
      let centre: Rgb = [
        (((gagnant - 1) >> 10) & 31) * 8 + 4,
        (((gagnant - 1) >> 5) & 31) * 8 + 4,
        ((gagnant - 1) & 31) * 8 + 4,
      ];
      let r = 0;
      let g = 0;
      let b = 0;
      let accord = 0;
      for (let passe = 0; passe < 2; passe++) {
        r = 0;
        g = 0;
        b = 0;
        accord = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (y * source.largeur + x) * 4;
            if (d[i + 3]! < seuilAlpha) continue;
            if (ecartCanal([d[i]!, d[i + 1]!, d[i + 2]!], centre) <= tolerance) {
              r += d[i]!;
              g += d[i + 1]!;
              b += d[i + 2]!;
              accord += 1;
            }
          }
        }
        centre = [r / accord, g / accord, b / accord];
      }
      cases.push({
        transparente: false,
        rgb: centre,
        purete: accord / total,
        contenu: true,
      });
    }
  }
  return cases;
}

function dessinerDiagnostic(source: Image, grille: Grille, cases: CaseLue[], seuilPurete: number): Image {
  const image = copier(source);
  const d = image.rgba;
  // fond damier pour voir la transparence
  for (let y = 0; y < image.hauteur; y++) {
    for (let x = 0; x < image.largeur; x++) {
      const i = (y * image.largeur + x) * 4;
      const a = d[i + 3]! / 255;
      const fond = ((x >> 4) + (y >> 4)) % 2 === 0 ? 150 : 110;
      d[i] = d[i]! * a + fond * (1 - a);
      d[i + 1] = d[i + 1]! * a + fond * (1 - a);
      d[i + 2] = d[i + 2]! * a + fond * (1 - a);
      d[i + 3] = 255;
    }
  }
  const teinter = (x: number, y: number, r: number, g: number, b: number, force: number): void => {
    if (x < 0 || y < 0 || x >= image.largeur || y >= image.hauteur) return;
    const i = (y * image.largeur + x) * 4;
    d[i] = d[i]! * (1 - force) + r * force;
    d[i + 1] = d[i + 1]! * (1 - force) + g * force;
    d[i + 2] = d[i + 2]! * (1 - force) + b * force;
  };
  // cases impures en rouge
  for (let cy = 0; cy < grille.y.cases; cy++) {
    for (let cx = 0; cx < grille.x.cases; cx++) {
      const c = cases[cy * grille.x.cases + cx]!;
      if (!c.contenu || c.purete >= seuilPurete) continue;
      const x0 = Math.round(grille.x.origine + cx * grille.x.pas);
      const x1 = Math.round(grille.x.origine + (cx + 1) * grille.x.pas);
      const y0 = Math.round(grille.y.origine + cy * grille.y.pas);
      const y1 = Math.round(grille.y.origine + (cy + 1) * grille.y.pas);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) teinter(x, y, 255, 0, 0, 0.55);
    }
  }
  // trame en magenta
  for (let c = 0; c <= grille.x.cases; c++) {
    const x = Math.round(grille.x.origine + c * grille.x.pas);
    for (let y = 0; y < image.hauteur; y++) teinter(x, y, 255, 0, 255, 0.45);
  }
  for (let c = 0; c <= grille.y.cases; c++) {
    const y = Math.round(grille.y.origine + c * grille.y.pas);
    for (let x = 0; x < image.largeur; x++) teinter(x, y, 255, 0, 255, 0.45);
  }
  return image;
}

/** Le magenta des gabarits et des grilles d'alignement : il n'est dans aucune rampe du jeu. */
function estMagenta(r: number, g: number, b: number): boolean {
  return r >= 200 && b >= 200 && g <= 90 && Math.abs(r - b) <= 60;
}

export function nettoyer(origine: Image, options: OptionsDeNettoyage): Nettoyage {
  let source = origine;
  let gabarit = 0;
  if (options.effacerLeGabarit) {
    source = copier(origine);
    const d = source.rgba;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3]! > 0 && estMagenta(d[i]!, d[i + 1]!, d[i + 2]!)) {
        d[i + 3] = 0;
        gabarit += 1;
      }
    }
  }
  const seuilAlpha = options.seuilAlpha ?? 16;
  const tolerance = options.toleranceCouleur ?? 16;
  const seuilPurete = options.seuilPurete ?? 0.9;
  const seuilNettete = options.seuilNettete ?? 0.95;
  const couleursMax = options.couleursMax ?? 16;
  const raisons: string[] = [];

  // --- 1. la grille ---
  const profilX = profilDesAretes(source, 'x', seuilAlpha);
  const profilY = profilDesAretes(source, 'y', seuilAlpha);
  // la recherche sans a priori dit sur quelle grille le modèle a dessiné
  const libreX = detecterAxe(profilX);
  const libreY = detecterAxe(profilY);
  const grille: Grille = {
    x: options.colonnes ? detecterAxe(profilX, { casesAttendues: options.colonnes }) : libreX,
    y: options.rangees ? detecterAxe(profilY, { casesAttendues: options.rangees }) : libreY,
  };

  // --- 2. l'alpha de la source ---
  let bruit = 0;
  let visibles = 0;
  let semi = 0;
  for (let i = 3; i < source.rgba.length; i += 4) {
    const a = source.rgba[i]!;
    if (a === 0) continue;
    if (a < seuilAlpha) bruit += 1;
    else {
      visibles += 1;
      if (a < 250) semi += 1;
    }
  }

  // --- 3. une case, une couleur ---
  const cases = lireLesCases(source, grille, seuilAlpha, tolerance);
  let contenu = 0;
  let nettes = 0;
  for (const c of cases) {
    if (!c.contenu) continue;
    contenu += 1;
    if (c.purete >= seuilPurete) nettes += 1;
  }
  const nettete = contenu > 0 ? nettes / contenu : 0;

  // Les aplats sont nets même sous une trame mal posée : on regarde à part les
  // cases qui touchent une autre couleur.
  const differentes = (a: CaseLue, b: CaseLue | undefined): boolean => {
    if (!b) return false;
    if (a.transparente !== b.transparente) return true;
    return !a.transparente && ecartCanal(a.rgb, b.rgb) > tolerance;
  };
  let frontieres = 0;
  let frontieresNettes = 0;
  for (let cy = 0; cy < grille.y.cases; cy++) {
    for (let cx = 0; cx < grille.x.cases; cx++) {
      const c = cases[cy * grille.x.cases + cx]!;
      if (!c.contenu) continue;
      const voisine = (dx: number, dy: number): CaseLue | undefined => {
        const x = cx + dx;
        const y = cy + dy;
        return x < 0 || y < 0 || x >= grille.x.cases || y >= grille.y.cases ? undefined : cases[y * grille.x.cases + x];
      };
      if (
        c.purete < seuilPurete ||
        differentes(c, voisine(-1, 0)) ||
        differentes(c, voisine(1, 0)) ||
        differentes(c, voisine(0, -1)) ||
        differentes(c, voisine(0, 1))
      ) {
        frontieres += 1;
        if (c.purete >= seuilPurete) frontieresNettes += 1;
      }
    }
  }
  const netteteDesFrontieres = frontieres > 0 ? frontieresNettes / frontieres : 0;

  // --- 4. la palette ---
  const lues = grille.x.cases;
  const hautes = grille.y.cases;
  const couleurFinale: Array<CouleurDePalette | Rgb | null> = new Array(cases.length).fill(null);
  let mesuresPalette: Mesures['palette'] = null;
  const permises = options.couleursPermises ?? options.palette?.couleurs ?? [];
  if (options.palette) {
    let conformes = 0;
    let opaques = 0;
    let sommeEcarts = 0;
    const lointaines = new Map<string, { cases: number; vers: string; ecart: number }>();
    cases.forEach((c, i) => {
      if (c.transparente) return;
      opaques += 1;
      const { couleur, distance } = plusProche(options.palette!, c.rgb, permises);
      couleurFinale[i] = couleur;
      sommeEcarts += distance;
      if (ecartCanal(c.rgb, couleur.rgb) <= tolerance) conformes += 1;
      else {
        // regroupée par teinte arrondie, pour nommer les couleurs que le modèle a inventées
        const arrondie = versHex([c.rgb[0] & ~7, c.rgb[1] & ~7, c.rgb[2] & ~7]);
        const e = lointaines.get(arrondie) ?? { cases: 0, vers: couleur.hex, ecart: distance };
        e.cases += 1;
        lointaines.set(arrondie, e);
      }
    });
    mesuresPalette = {
      nom: options.palette.nom,
      conformes: opaques > 0 ? conformes / opaques : 1,
      ecartMoyen: opaques > 0 ? sommeEcarts / opaques : 0,
      ecarts: [...lointaines.entries()]
        .map(([couleur, e]) => ({ couleur, ...e }))
        .sort((a, b) => b.cases - a.cases)
        .slice(0, 8),
    };
  } else {
    cases.forEach((c, i) => {
      if (!c.transparente) couleurFinale[i] = [Math.round(c.rgb[0]), Math.round(c.rgb[1]), Math.round(c.rgb[2])];
    });
  }

  // --- 5. seize couleurs au plus ---
  const rgbDe = (c: CouleurDePalette | Rgb): Rgb => ('hex' in c ? c.rgb : c);
  const hexDe = (c: CouleurDePalette | Rgb): string => ('hex' in c ? c.hex : versHex(c));
  const compte = new Map<string, number>();
  for (const c of couleurFinale) if (c) compte.set(hexDe(c), (compte.get(hexDe(c)) ?? 0) + 1);
  const avant = compte.size;
  const fusions: Mesures['couleurs']['fusions'] = [];
  if (options.palette && couleursMax > 0) {
    const parHex = new Map(options.palette.couleurs.map((c) => [c.hex, c]));
    // le contour et le blanc des reflets sont rares mais essentiels : on ne les fusionne jamais
    const protegees = new Set([
      options.palette.contour.hex,
      ...options.palette.couleurs.filter((c) => c.rampe === 'blanc').map((c) => c.hex),
    ]);
    while (compte.size > couleursMax) {
      // la couleur la moins utilisée rejoint sa plus proche voisine encore présente
      const candidates = [...compte.entries()].filter(([h]) => !protegees.has(h)).sort((a, b) => a[1] - b[1]);
      if (candidates.length === 0) break;
      const [rare, n] = candidates[0]!;
      const autres = [...compte.keys()].filter((h) => h !== rare);
      const libres = autres.filter((h) => !protegees.has(h));
      const restantes = (libres.length > 0 ? libres : autres).map((h) => parHex.get(h)!);
      const { couleur: voisine } = plusProche(options.palette, parHex.get(rare)!.rgb, restantes);
      for (let i = 0; i < couleurFinale.length; i++) {
        const c = couleurFinale[i];
        if (c && hexDe(c) === rare) couleurFinale[i] = voisine;
      }
      compte.set(voisine.hex, compte.get(voisine.hex)! + n);
      compte.delete(rare);
      fusions.push({ de: rare, vers: voisine.hex, cases: n });
    }
  }

  // --- 6. le cadrage ---
  let gauche = lues;
  let haut = hautes;
  let droite = -1;
  let bas = -1;
  for (let cy = 0; cy < hautes; cy++) {
    for (let cx = 0; cx < lues; cx++) {
      if (!couleurFinale[cy * lues + cx]) continue;
      if (cx < gauche) gauche = cx;
      if (cx > droite) droite = cx;
      if (cy < haut) haut = cy;
      if (cy > bas) bas = cy;
    }
  }
  const vide = droite < 0;
  const largeurDessin = vide ? 0 : droite - gauche + 1;
  const hauteurDessin = vide ? 0 : bas - haut + 1;
  let sortieL = lues;
  let sortieH = hautes;
  let dx = 0;
  let dy = 0;
  let replace = false;
  let rogne = false;
  if (options.toile) {
    // posé centré, le bas du dessin sur la dernière ligne de la zone
    const zone = options.zone ?? options.toile;
    const sol = Math.floor((options.toile + zone) / 2);
    sortieL = options.toile;
    sortieH = options.toile;
    rogne = largeurDessin > options.toile || hauteurDessin > options.toile;
    if (!vide) {
      dx = Math.floor((options.toile - largeurDessin) / 2) - gauche;
      dy = sol - 1 - bas;
      if (haut + dy < 0) dy = -haut; // trop haut pour la ligne de sol : collé en haut de la toile
    }
  } else if (options.colonnes && options.rangees) {
    sortieL = options.colonnes;
    sortieH = options.rangees;
    replace = lues !== options.colonnes || hautes !== options.rangees;
    dx = Math.round((options.colonnes - lues) / 2);
    dy = Math.round((options.rangees - hautes) / 2);
    if (!vide && replace) {
      // on garde le dessin entier dans le cadre si c'est possible
      if (largeurDessin > options.colonnes || hauteurDessin > options.rangees) rogne = true;
      dx = Math.max(-gauche, Math.min(options.colonnes - 1 - droite, dx));
      dy = Math.max(-haut, Math.min(options.rangees - 1 - bas, dy));
    }
  }
  const image = creerImage(sortieL, sortieH);
  for (let cy = 0; cy < hautes; cy++) {
    for (let cx = 0; cx < lues; cx++) {
      const c = couleurFinale[cy * lues + cx];
      const x = cx + dx;
      const y = cy + dy;
      if (!c || x < 0 || y < 0 || x >= sortieL || y >= sortieH) continue;
      const rgb = rgbDe(c);
      const i = (y * sortieL + x) * 4;
      image.rgba[i] = rgb[0];
      image.rgba[i + 1] = rgb[1];
      image.rgba[i + 2] = rgb[2];
      image.rgba[i + 3] = 255;
    }
  }

  // --- 7. le contour et les pixels isolés, sur l'image finale ---
  const opaque = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < image.largeur && y < image.hauteur && image.rgba[(y * image.largeur + x) * 4 + 3] === 255;
  let bord = 0;
  let sombres = 0;
  let orphelins = 0;
  for (let y = 0; y < image.hauteur; y++) {
    for (let x = 0; x < image.largeur; x++) {
      if (!opaque(x, y)) continue;
      if (!opaque(x - 1, y) || !opaque(x + 1, y) || !opaque(x, y - 1) || !opaque(x, y + 1)) {
        bord += 1;
        if (options.palette) {
          const i = (y * image.largeur + x) * 4;
          const k = options.palette.contour.rgb;
          if (image.rgba[i] === k[0] && image.rgba[i + 1] === k[1] && image.rgba[i + 2] === k[2]) sombres += 1;
        }
      }
      let voisins = 0;
      for (let vy = -1; vy <= 1; vy++) for (let vx = -1; vx <= 1; vx++) if ((vx || vy) && opaque(x + vx, y + vy)) voisins += 1;
      if (voisins === 0) orphelins += 1;
    }
  }

  // --- 8. le verdict ---
  if (vide) raisons.push("l'image est vide après nettoyage");
  if (nettete < seuilNettete) {
    raisons.push(`netteté de grille de ${fr(100 * nettete)} %, sous le seuil de ${fr(100 * seuilNettete, 0)} %`);
  }
  // un simple décalage de la trame est sans gravité ; un autre pas veut dire une autre résolution
  const largeurEnCases = source.largeur / grille.x.pas;
  const hauteurEnCases = source.hauteur / grille.y.pas;
  if (
    (options.colonnes && Math.abs(largeurEnCases - options.colonnes) > 0.5) ||
    (options.rangees && Math.abs(hauteurEnCases - options.rangees) > 0.5)
  ) {
    raisons.push(
      `la grille compte ${fr(largeurEnCases)} × ${fr(hauteurEnCases)} cases au lieu de ${options.colonnes ?? '?'} × ${options.rangees ?? '?'}`,
    );
  }
  if (rogne) raisons.push(`le dessin ne tient pas dans ${sortieL} × ${sortieH} pixels`);

  const boite: Mesures['cadrage']['boite'] = vide ? null : [gauche + dx, haut + dy, droite + dx, bas + dy];
  let zone: Mesures['cadrage']['zone'] = null;
  if (options.zone) {
    const x0 = Math.floor((sortieL - options.zone) / 2);
    const y0 = Math.floor((sortieH - options.zone) / 2);
    const respectee =
      boite !== null && boite[0] >= x0 && boite[1] >= y0 && boite[2] < x0 + options.zone && boite[3] < y0 + options.zone;
    zone = { cote: options.zone, respectee };
    if (boite && !respectee) {
      raisons.push(
        `la créature mesure ${largeurDessin} × ${hauteurDessin} pixels et sort de la zone centrale de ${options.zone} × ${options.zone}`,
      );
    }
  }
  return {
    image,
    diagnostic: dessinerDiagnostic(source, grille, cases, seuilPurete),
    mesures: {
      source: { largeur: source.largeur, hauteur: source.hauteur },
      grille: {
        x: grille.x,
        y: grille.y,
        libre: { pasX: libreX.pas, casesX: source.largeur / libreX.pas, pasY: libreY.pas, casesY: source.hauteur / libreY.pas },
        attendu: options.colonnes && options.rangees ? { colonnes: options.colonnes, rangees: options.rangees } : null,
        retenue: { colonnes: lues, rangees: hautes },
      },
      cases: { contenu, nettes, nettete, frontieres, netteteDesFrontieres },
      alpha: { bruit, partSemiTransparente: visibles > 0 ? semi / visibles : 0 },
      palette: mesuresPalette,
      couleurs: { avant, apres: compte.size, fusions },
      contour: options.palette ? { bord, partSombre: bord > 0 ? sombres / bord : 0 } : null,
      orphelins,
      cadrage: {
        boite,
        taille: vide ? null : [largeurDessin, hauteurDessin],
        toile: options.toile ?? null,
        replace,
        rogne,
        zone,
      },
      gabarit,
      verdict: { accepte: raisons.length === 0, raisons },
    },
  };
}
