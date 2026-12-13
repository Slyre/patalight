import { describe, expect, it } from 'vitest';
import { cadreCentral } from '../src/alignement';
import { detecterAxe, profilDesAretes } from '../src/grille';
import { copier, identiques, type Image } from '../src/image';
import { nettoyer } from '../src/nettoyer';
import { rapport } from '../src/rapport';
import { agrandirVers, palette, spriteDeSynthese } from './fabrique';

const sprite = spriteDeSynthese(96, 1);
const options = { colonnes: 96, rangees: 96, palette };

/** Gauche, haut, droite, bas des pixels opaques. */
function boiteDe(image: Image): [number, number, number, number] {
  let g = image.largeur, h = image.hauteur, d = -1, b = -1;
  for (let y = 0; y < image.hauteur; y++) {
    for (let x = 0; x < image.largeur; x++) {
      if (image.rgba[(y * image.largeur + x) * 4 + 3] !== 255) continue;
      g = Math.min(g, x); h = Math.min(h, y); d = Math.max(d, x); b = Math.max(b, y);
    }
  }
  return [g, h, d, b];
}

function couleursDe(image: Image): Set<string> {
  const vues = new Set<string>();
  for (let i = 0; i < image.rgba.length; i += 4) {
    if (image.rgba[i + 3] === 255) vues.add(`${image.rgba[i]},${image.rgba[i + 1]},${image.rgba[i + 2]}`);
  }
  return vues;
}

describe('détection de la grille', () => {
  it('trouve le pas de 10,67 pixels d’un sprite de 96 cases en 1 024 pixels', () => {
    const image = agrandirVers(sprite, 1024, 1024);
    for (const axe of ['x', 'y'] as const) {
      const trame = detecterAxe(profilDesAretes(image, axe), { casesAttendues: 96 });
      expect(trame.pas).toBeCloseTo(1024 / 96, 2);
      expect(Math.abs(trame.origine)).toBeLessThan(0.3);
      expect(trame.cases).toBe(96);
      expect(trame.ecartMoyen).toBeLessThan(0.3);
    }
  });

  it('retrouve le même pas sans connaître le nombre de cases', () => {
    const image = agrandirVers(sprite, 1024, 1024);
    const trame = detecterAxe(profilDesAretes(image, 'x'));
    expect(1024 / trame.pas).toBeCloseTo(96, 0);
  });

  it('suit une trame décalée de quelques pixels', () => {
    const image = agrandirVers(sprite, 1024, 1024, { decalage: 4 });
    const trame = detecterAxe(profilDesAretes(image, 'x'), { casesAttendues: 96 });
    expect(trame.pas).toBeCloseTo(1024 / 96, 2);
    expect(trame.origine).toBeCloseTo(4, 0);
  });

  it('refuse une image sans aucune arête', () => {
    const vide = agrandirVers(sprite, 64, 64);
    vide.rgba.fill(0);
    expect(() => detecterAxe(profilDesAretes(vide, 'x'))).toThrow(/aucune arête/);
  });
});

describe('nettoyage', () => {
  it('rend le sprite d’origine, au pixel près, à partir d’une sortie parfaite', () => {
    const { image, mesures } = nettoyer(agrandirVers(sprite, 1024, 1024), options);
    expect(identiques(image, sprite)).toBe(true);
    expect(mesures.cases.nettete).toBe(1);
    expect(mesures.palette?.conformes).toBe(1);
    expect(mesures.verdict.accepte).toBe(true);
  });

  it('résiste au bruit de couleur, au bruit d’alpha et au flou des arêtes', () => {
    const source = agrandirVers(sprite, 1024, 1024, { bruit: 6, bruitAlpha: 5, flou: true });
    const { image, mesures } = nettoyer(source, options);
    expect(identiques(image, sprite)).toBe(true);
    expect(mesures.cases.nettete).toBeGreaterThan(0.98);
    expect(mesures.alpha.bruit).toBeGreaterThan(1000);
    expect(mesures.verdict.accepte).toBe(true);
  });

  it('ne confond pas un bruit de couleur plus fort avec une trame mal posée', () => {
    const { image, mesures } = nettoyer(agrandirVers(sprite, 1024, 1024, { bruit: 10, flou: true }), options);
    expect(identiques(image, sprite)).toBe(true);
    expect(mesures.cases.nettete).toBeGreaterThan(0.99);
    expect(mesures.cases.netteteDesFrontieres).toBeGreaterThan(0.99);
  });

  it('rend le même sprite quand la trame est décalée', () => {
    const { image, mesures } = nettoyer(agrandirVers(sprite, 1024, 1024, { decalage: 4, bruit: 4 }), options);
    expect(identiques(image, sprite)).toBe(true);
    expect(mesures.verdict.accepte).toBe(true);
  });

  it('traite une sortie en 2 048 pixels', () => {
    const { image, mesures } = nettoyer(agrandirVers(sprite, 2048, 2048, { bruit: 4 }), options);
    expect(identiques(image, sprite)).toBe(true);
    expect(mesures.grille.x.pas).toBeCloseTo(2048 / 96, 2);
  });

  it('traite la grille de repli de 128 cases, au pas entier de 8 pixels', () => {
    const grand = spriteDeSynthese(128, 3);
    const { image, mesures } = nettoyer(agrandirVers(grand, 1024, 1024, { bruit: 4 }), {
      colonnes: 128,
      rangees: 128,
      palette,
    });
    expect(identiques(image, grand)).toBe(true);
    expect(mesures.grille.x.pas).toBeCloseTo(8, 2);
  });

  it('refuse une image dont la grille n’est pas celle attendue, et dit laquelle elle voit', () => {
    const grand = spriteDeSynthese(128, 3);
    const { mesures } = nettoyer(agrandirVers(grand, 1024, 1024), options);
    expect(mesures.verdict.accepte).toBe(false);
    expect(mesures.grille.libre.casesX).toBeCloseTo(128, 0);
  });

  it('refuse le faux pixel art, dont les cases n’ont pas toutes la même largeur', () => {
    const { mesures } = nettoyer(agrandirVers(sprite, 1024, 1024, { irregularite: 0.4 }), options);
    expect(mesures.cases.nettete).toBeLessThan(0.9);
    // les frontières de couleur trahissent la trame bien avant les aplats
    expect(mesures.cases.netteteDesFrontieres).toBeLessThan(mesures.cases.nettete - 0.1);
    expect(mesures.verdict.accepte).toBe(false);
    expect(mesures.verdict.raisons.join(' ')).toMatch(/netteté/);
  });

  it('ramène à la palette des couleurs qui s’en écartent, et le mesure', () => {
    const source = agrandirVers(sprite, 1024, 1024);
    for (let i = 0; i < source.rgba.length; i += 4) {
      if (source.rgba[i + 3] === 255 && source.rgba[i]! > 100) source.rgba[i + 1] = source.rgba[i + 1]! + 22;
    }
    const { image, mesures } = nettoyer(source, options);
    const dansLaPalette = new Set(palette.couleurs.map((c) => c.rgb.join(',')));
    for (const couleur of couleursDe(image)) expect(dansLaPalette.has(couleur)).toBe(true);
    expect(mesures.palette!.conformes).toBeLessThan(0.9);
    expect(mesures.palette!.ecarts.length).toBeGreaterThan(0);
    expect(mesures.palette!.ecartMoyen).toBeGreaterThan(1);
    expect(mesures.verdict.accepte).toBe(true); // la palette se corrige : elle ne fait pas refuser l’image
  });

  it('garde les couleurs d’origine sans palette', () => {
    const source = agrandirVers(sprite, 1024, 1024);
    const { image, mesures } = nettoyer(source, { colonnes: 96, rangees: 96, palette: null });
    expect(identiques(image, sprite)).toBe(true);
    expect(mesures.palette).toBeNull();
    expect(mesures.contour).toBeNull();
  });

  it('limite l’image à seize couleurs en fusionnant les moins utilisées', () => {
    const bariole = spriteDeSynthese(96, 1, 12);
    expect(couleursDe(bariole).size).toBeGreaterThan(16);
    const { image, mesures } = nettoyer(agrandirVers(bariole, 1024, 1024), options);
    expect(mesures.couleurs.avant).toBe(couleursDe(bariole).size);
    expect(mesures.couleurs.apres).toBe(16);
    expect(couleursDe(image).size).toBe(16);
    expect(mesures.couleurs.fusions).toHaveLength(mesures.couleurs.avant - 16);
    // le reflet blanc de l'œil et le contour survivent, même rares
    expect(couleursDe(image).has('255,255,255')).toBe(true);
    expect(couleursDe(image).has('14,13,28')).toBe(true);
    for (const f of mesures.couleurs.fusions) expect(['#ffffff', '#0e0d1c']).not.toContain(f.de);
  });

  it('mesure le contour et compte les pixels isolés', () => {
    const avecOrphelin = copier(sprite);
    const i = (5 * 96 + 5) * 4;
    avecOrphelin.rgba.set([223, 80, 12, 255], i); // un pixel de braise, seul dans un coin
    const { mesures } = nettoyer(agrandirVers(avecOrphelin, 1024, 1024), options);
    expect(mesures.orphelins).toBe(1);
    expect(mesures.contour!.partSombre).toBeGreaterThan(0.99 * (mesures.contour!.bord - 1) / mesures.contour!.bord);
    expect(mesures.contour!.partSombre).toBeLessThan(1);
  });

  it('donne la boîte du dessin dans l’image finale', () => {
    const { mesures } = nettoyer(agrandirVers(sprite, 1024, 1024), options);
    const [gauche, haut, droite, bas] = mesures.cadrage.boite!;
    expect(gauche).toBeGreaterThan(10);
    expect(haut).toBeGreaterThan(20);
    expect(droite).toBeLessThan(85);
    expect(bas).toBeLessThan(85);
    expect(mesures.cadrage.replace).toBe(false);
  });

  it('lit la grille que le modèle a choisie, et pose la créature sur la toile de 128', () => {
    // un dessin de 80 cases en 2 048 pixels : le pas de 25,6 pixels du deuxième essai
    const petit = spriteDeSynthese(80, 4);
    const { image, mesures } = nettoyer(agrandirVers(petit, 2048, 2048, { bruit: 4 }), { palette, toile: 128, zone: 96 });
    expect(mesures.grille.attendu).toBeNull();
    expect(mesures.grille.retenue).toEqual({ colonnes: 80, rangees: 80 });
    expect(mesures.grille.x.pas).toBeCloseTo(25.6, 2);
    expect([image.largeur, image.hauteur]).toEqual([128, 128]);
    const [largeur, hauteur] = mesures.cadrage.taille!;
    const [gauche, , droite, bas] = mesures.cadrage.boite!;
    expect(bas).toBe(111); // la ligne de sol : dernière ligne de la zone de 96
    expect(Math.abs(gauche - (127 - droite))).toBeLessThanOrEqual(1); // centrée
    expect(droite - gauche + 1).toBe(largeur);
    expect(hauteur).toBeLessThanOrEqual(96);
    expect(mesures.cadrage.zone).toEqual({ cote: 96, respectee: true });
    expect(mesures.verdict.accepte).toBe(true);
    // la créature posée est exactement le dessin d’origine, déplacé
    const [g0, h0] = boiteDe(petit);
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const i = ((h0 + y) * petit.largeur + g0 + x) * 4;
        const o = ((bas - hauteur + 1 + y) * 128 + gauche + x) * 4;
        expect([...image.rgba.subarray(o, o + 4)]).toEqual([...petit.rgba.subarray(i, i + 4)]);
      }
    }
  });

  it('refuse une créature trop grande pour la zone de 96, même nette', () => {
    const grand = spriteDeSynthese(160, 5); // une créature d’environ 100 pixels de large
    const { mesures } = nettoyer(agrandirVers(grand, 1280, 1280), { palette, toile: 128, zone: 96 });
    expect(mesures.cases.nettete).toBe(1);
    expect(mesures.cadrage.taille![0]).toBeGreaterThan(96);
    expect(mesures.verdict.accepte).toBe(false);
    expect(mesures.verdict.raisons.join(' ')).toMatch(/zone centrale de 96 × 96/);
  });

  it('vérifie que le dessin tient dans la zone centrale de la toile', () => {
    const grand = spriteDeSynthese(128, 3);
    const source = agrandirVers(grand, 512, 512);
    const dedans = nettoyer(source, { colonnes: 128, rangees: 128, palette, zone: 96 });
    expect(dedans.mesures.cadrage.zone).toEqual({ cote: 96, respectee: true });
    expect(dedans.mesures.verdict.accepte).toBe(true);
    const dehors = nettoyer(source, { colonnes: 128, rangees: 128, palette, zone: 64 });
    expect(dehors.mesures.cadrage.zone).toEqual({ cote: 64, respectee: false });
    expect(dehors.mesures.verdict.accepte).toBe(false);
    expect(dehors.mesures.verdict.raisons.join(' ')).toMatch(/zone centrale de 64 × 64/);
  });

  it('efface le cadre du gabarit que le modèle aurait laissé', () => {
    const grand = spriteDeSynthese(128, 3);
    const source = agrandirVers(grand, 512, 512);
    const cadre = cadreCentral({ cases: 128, zone: 96, cote: 4 });
    for (let i = 0; i < cadre.rgba.length; i += 4) {
      if (cadre.rgba[i + 3] === 255) source.rgba.set(cadre.rgba.subarray(i, i + 4), i);
    }
    const avec = nettoyer(source, { colonnes: 128, rangees: 128, palette, zone: 96, effacerLeGabarit: true });
    expect(identiques(avec.image, grand)).toBe(true);
    expect(avec.mesures.gabarit).toBe(4 * 4 * (98 * 4 - 4));
    expect(avec.mesures.verdict.accepte).toBe(true);
    // sans effacement, le cadre reste dans l’image et sort de la zone
    const sans = nettoyer(source, { colonnes: 128, rangees: 128, palette, zone: 96 });
    expect(sans.mesures.verdict.accepte).toBe(false);
  });

  it('limite la palette aux rampes d’une créature', () => {
    const permises = palette.couleurs.filter((c) => c.rampe === 'terre' || c.rampe === 'braise' || c === palette.contour);
    const bariole = spriteDeSynthese(96, 1, 12);
    const { image } = nettoyer(agrandirVers(bariole, 1024, 1024), { ...options, couleursPermises: permises, couleursMax: 0 });
    const autorisees = new Set(permises.map((c) => c.rgb.join(',')));
    for (const couleur of couleursDe(image)) expect(autorisees.has(couleur)).toBe(true);
  });

  it('rédige un rapport lisible', () => {
    const { mesures } = nettoyer(agrandirVers(sprite, 1024, 1024), options);
    const texte = rapport('n03.png', mesures);
    expect(texte).toContain('soit 96,0 × 96,0 cases');
    expect(texte).toContain('100,0 % des');
    expect(texte).toContain('ACCEPTÉE');
  });
});
