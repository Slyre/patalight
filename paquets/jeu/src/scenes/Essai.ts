import { couleursDe, rampe, veille48 } from '@patalight/donnees';
import Phaser from 'phaser';
import { cadrer } from './commun';

/**
 * Scène d’essai du jalon 0. Elle ne fait pas partie du jeu : elle vérifie le
 * socle d’affichage avant qu’on pose quoi que ce soit dessus.
 *
 *  - la palette Veille 48 ;
 *  - une mire de netteté : damier, traits et escalier d’un pixel ;
 *  - trois sprites du bestiaire sur leur toile de 128 et sa zone de 96 : en combat
 *    à l’échelle 1 des deux côtés (l’adversaire retourné), et en vedette à l’échelle 2 ;
 *  - une boucle de repos par calques, 12 images à 110 ms, sans rien redessiner.
 */

const CONTOUR = veille48.contour;
const DUREE_IMAGE_MS = 110;
const IMAGES_PAR_BOUCLE = 12;

const nombre = (hex: string): number => parseInt(hex.slice(1), 16);

type Poser = (x: number, y: number, hex: string) => void;

export class Essai extends Phaser.Scene {
  constructor() {
    super('essai');
  }

  preload(): void {
    // trois sprites du bestiaire, pixelisés par l’outil depuis la planche propre de Gemini
    for (const n of ['n02', 'n16', 'n04']) this.load.image(n, `essai/${n}.png`);
  }

  create(): void {
    cadrer(this);
    this.dessinerPalette(16, 16);
    this.dessinerMire(104, 16);
    this.animerLaVeilleuse(128, 92);

    // le sol du combat : la ligne de sol des sprites (y = 112 sur leur toile de 128) s’y pose
    const SOL = 268;
    const sol = this.add.graphics();
    sol.fillStyle(nombre(rampe(veille48, 'nuit').couleurs[2]!), 1);
    sol.fillRect(0, SOL, 640, 360 - SOL);
    sol.fillStyle(nombre(rampe(veille48, 'nuit').couleurs[3]!), 1);
    sol.fillRect(0, SOL, 640, 1);

    // en combat, à l’échelle 1 : l’adversaire à gauche, ton équipe à droite ; en vedette, à l’échelle 2
    this.dessinerToile(8, SOL - 112, 1);
    this.dessinerToile(152, SOL - 112, 1);
    this.dessinerToile(352, SOL - 224, 2);
    // l’adversaire, à gauche, regarde vers la droite : il est retourné ; ton équipe regarde vers la gauche
    this.add.image(8, SOL - 112, 'n02').setOrigin(0, 0).setFlipX(true);
    this.add.image(152, SOL - 112, 'n16').setOrigin(0, 0);
    this.add.image(352, SOL - 224, 'n04').setOrigin(0, 0).setScale(2);
  }

  /** La toile de 128 et la zone de 96 où se pose la créature, en attendant son sprite. */
  private dessinerToile(x: number, y: number, echelle: number): void {
    const g = this.add.graphics();
    g.lineStyle(1, nombre(rampe(veille48, 'nuit').couleurs[3]!), 1);
    g.strokeRect(x + 0.5, y + 0.5, 128 * echelle - 1, 128 * echelle - 1);
    g.lineStyle(1, nombre(rampe(veille48, 'nuit').couleurs[4]!), 1);
    g.strokeRect(x + 16 * echelle + 0.5, y + 16 * echelle + 0.5, 96 * echelle - 1, 96 * echelle - 1);
  }

  /** Les 48 couleurs, une rampe par ligne. */
  private dessinerPalette(x: number, y: number): void {
    const g = this.add.graphics();
    veille48.rampes.forEach((r, ligne) => {
      r.couleurs.forEach((hex, colonne) => {
        g.fillStyle(nombre(hex), 1);
        g.fillRect(x + colonne * 12, y + ligne * 12, 10, 10);
      });
    });
    if (couleursDe(veille48).length !== 48) throw new Error('La palette doit compter 48 couleurs.');
  }

  /** Damier, traits verticaux, traits horizontaux et escalier : tout doit rester net. */
  private dessinerMire(x: number, y: number): void {
    const clair = rampe(veille48, 'parchemin').couleurs[2]!;
    this.creerCalque('mire', 216, 48, (poser) => {
      for (let j = 0; j < 48; j++) {
        for (let i = 0; i < 48; i++) {
          if ((i + j) % 2 === 0) poser(i, j, clair); // damier d’un pixel
          if (i % 2 === 0) poser(56 + i, j, clair); // traits verticaux
          if (j % 2 === 0) poser(112 + i, j, clair); // traits horizontaux
          if (i === j || i === j + 1) poser(168 + i, j, clair); // escalier
        }
      }
    }, false);
    this.add.image(x, y, 'mire').setOrigin(0, 0);
  }

  /**
   * Une petite créature d’essai en cinq calques, animée comme le seront les
   * vraies : respiration d’un pixel, balancement de la lanterne, pulsation de
   * la lueur sur trois niveaux. C’est un être vivant : pas d’yeux, son visage
   * est une lueur sous une capuche, qui pulse avec celle de la lanterne.
   */
  private animerLaVeilleuse(x: number, y: number): void {
    const terre = rampe(veille48, 'terre').couleurs;
    const braise = rampe(veille48, 'braise').couleurs;
    const pierre = rampe(veille48, 'pierre').couleurs;

    const ellipse = (poser: Poser, cx: number, cy: number, rx: number, ry: number, couleur: (i: number, j: number) => string | undefined): void => {
      for (let j = Math.floor(cy - ry); j <= cy + ry; j++) {
        for (let i = Math.floor(cx - rx); i <= cx + rx; i++) {
          if (((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2 <= 1) {
            const c = couleur(i, j);
            if (c) poser(i, j, c);
          }
        }
      }
    };

    this.creerCalque('veilleuse-ombre', 40, 8, (poser) => {
      ellipse(poser, 20, 4, 17, 3, () => veille48.rampes[0]!.couleurs[0]!);
    }, false);
    this.creerCalque('veilleuse-corps', 40, 36, (poser) => {
      ellipse(poser, 19.5, 20.5, 15.4, 13.4, (i, j) => terre[i + j < 30 ? 4 : i + j < 46 ? 3 : 2]!);
    });
    this.creerCalque('veilleuse-lanterne', 14, 18, (poser) => {
      for (let j = 0; j < 4; j++) poser(6, j, pierre[1]!); // anse
      for (let j = 4; j < 16; j++) for (let i = 2; i < 12; i++) poser(i, j, i === 2 || i === 11 || j === 4 || j === 15 ? pierre[0]! : pierre[2]!);
    });
    [braise[2]!, braise[3]!, braise[4]!].forEach((couleur, niveau) => {
      this.creerCalque(`veilleuse-lueur-${niveau}`, 6, 8, (poser) => {
        for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) poser(i, j, couleur);
        if (niveau === 2) for (let j = 2; j < 6; j++) for (let i = 2; i < 4; i++) poser(i, j, '#ffffff');
      }, false);
    });
    // la capuche couvre le haut du corps ; dessous, le visage n’est qu’une lueur, sans aucun trait
    this.creerCalque('veilleuse-capuche', 40, 22, (poser) => {
      ellipse(poser, 19.5, 17, 16.4, 16, (i, j) => (j > 15 ? undefined : pierre[i + j < 18 ? 2 : 1]!));
    });
    [braise[2]!, braise[3]!, braise[4]!].forEach((couleur, niveau) => {
      this.creerCalque(`veilleuse-visage-${niveau}`, 14, 6, (poser) => {
        ellipse(poser, 6.5, 2.5, 6.4, 2.6, () => couleur);
      }, false);
    });
    // halo additif à trois anneaux, généré par code
    this.creerCalque('veilleuse-halo', 48, 48, (poser) => {
      ellipse(poser, 24, 24, 23, 23, () => braise[0]!);
      ellipse(poser, 24, 24, 16, 16, () => braise[1]!);
      ellipse(poser, 24, 24, 9, 9, () => braise[2]!);
    }, false);

    this.add.image(x, y + 32, 'veilleuse-ombre').setOrigin(0, 0).setAlpha(0.5);
    const halo = this.add.image(x - 26, y - 6, 'veilleuse-halo').setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD);
    const corps = this.add.image(x, y, 'veilleuse-corps').setOrigin(0, 0);
    const visage = this.add.image(x + 13, y + 15, 'veilleuse-visage-0').setOrigin(0, 0);
    const capuche = this.add.image(x, y - 1, 'veilleuse-capuche').setOrigin(0, 0);
    const lanterne = this.add.image(x - 9, y + 8, 'veilleuse-lanterne').setOrigin(0, 0);
    const lueur = this.add.image(x - 5, y + 14, 'veilleuse-lueur-0').setOrigin(0, 0);

    //                          image : 0  1  2  3  4  5  6  7  8  9 10 11
    const respiration = /*  corps y */ [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0];
    const balancement = /* lant. x */ [0, 0, 1, 1, 1, 0, 0, 0, -1, -1, -1, 0];
    const pulsation = /*   niveau */ [0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0];
    let image = 0;

    this.time.addEvent({
      delay: DUREE_IMAGE_MS,
      loop: true,
      callback: () => {
        const f = image % IMAGES_PAR_BOUCLE;
        const dy = respiration[f]!;
        // la lanterne suit le corps avec une image de retard
        const dyLanterne = respiration[(f + IMAGES_PAR_BOUCLE - 1) % IMAGES_PAR_BOUCLE]!;
        const dx = balancement[f]!;
        const niveau = pulsation[f]!;
        corps.setY(y + dy);
        visage.setY(y + 15 + dy).setTexture(`veilleuse-visage-${niveau}`);
        capuche.setY(y - 1 + dy);
        lanterne.setPosition(x - 9 + dx, y + 8 + dyLanterne);
        lueur.setPosition(x - 5 + dx, y + 14 + dyLanterne).setTexture(`veilleuse-lueur-${niveau}`);
        halo.setPosition(x - 26 + dx, y - 6 + dyLanterne).setAlpha(0.25 + 0.15 * niveau);
        image += 1;
      },
    });
  }

  /**
   * Crée une texture dessinée pixel par pixel. Avec `contour`, tout pixel
   * opaque qui touche le vide prend la couleur du contour.
   */
  private creerCalque(cle: string, largeur: number, hauteur: number, dessin: (poser: Poser) => void, contour = true): void {
    const texture = this.textures.createCanvas(cle, largeur, hauteur);
    if (!texture) throw new Error(`Impossible de créer la texture ${cle}`);
    const pixels = new Map<number, string>();
    dessin((px, py, hex) => {
      const i = Math.round(px);
      const j = Math.round(py);
      if (i >= 0 && j >= 0 && i < largeur && j < hauteur) pixels.set(j * largeur + i, hex);
    });
    if (contour) {
      const plein = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < largeur && j < hauteur && pixels.has(j * largeur + i);
      const bord: number[] = [];
      for (const cle2 of pixels.keys()) {
        const i = cle2 % largeur;
        const j = Math.floor(cle2 / largeur);
        if (!plein(i - 1, j) || !plein(i + 1, j) || !plein(i, j - 1) || !plein(i, j + 1)) bord.push(cle2);
      }
      for (const cle2 of bord) pixels.set(cle2, CONTOUR);
    }
    const contexte = texture.getContext();
    for (const [cle2, hex] of pixels) {
      contexte.fillStyle = hex;
      contexte.fillRect(cle2 % largeur, Math.floor(cle2 / largeur), 1, 1);
    }
    texture.refresh();
  }
}
