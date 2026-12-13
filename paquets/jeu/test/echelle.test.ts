import { describe, expect, it } from 'vitest';
import { calculerEchelle, net, netDans } from '../src/echelle';

describe('échelle entière en pixels physiques', () => {
  it('suit les échelles du guide de style', () => {
    expect(calculerEchelle(1280, 720, 1).facteur).toBe(2);
    expect(calculerEchelle(1920, 1080, 1).facteur).toBe(3);
    expect(calculerEchelle(2560, 1440, 1).facteur).toBe(4);
    expect(calculerEchelle(3840, 2160, 1).facteur).toBe(6);
  });

  it('compte en pixels de l’écran quand le système affiche à 125 %', () => {
    // un écran de 1 920×1 080 réglé à 125 % annonce 1 536×864 pixels CSS
    const e = calculerEchelle(1536, 864, 1.25);
    expect(e.facteur).toBe(3);
    expect(e.largeurCss).toBe(1536);
    expect(e.hauteurCss).toBe(864);
    expect(e.zoomCss).toBeCloseTo(2.4, 10);
  });

  it('compte en pixels de l’écran quand le système affiche à 150 %', () => {
    const e = calculerEchelle(1280, 720, 1.5);
    expect(e.facteur).toBe(3);
    expect(e.largeurCss).toBe(1280);
    expect(e.zoomCss).toBe(2);
  });

  it('pose le canevas sur un pixel physique entier, au centre', () => {
    const e = calculerEchelle(1000, 700, 1.5); // 1 500×1 050 physiques : échelle 2, soit 1 280×720
    expect(e.facteur).toBe(2);
    expect(e.gaucheCss * 1.5).toBeCloseTo(110, 9);
    expect(e.hautCss * 1.5).toBeCloseTo(165, 9);
    expect(e.deborde).toBe(false);
  });

  it('réduit le jeu en douceur dans une fenêtre trop petite, sans le couper', () => {
    const e = calculerEchelle(500, 300, 1);
    expect(e.facteur).toBe(1);
    expect(e.fractionnaire).toBe(true);
    expect(e.deborde).toBe(false);
    expect(e.largeurCss).toBeCloseTo(500, 9);
    expect(e.hauteurCss).toBeCloseTo(281.25, 9);
    expect(e.hautCss).toBe(9);
  });

  it('remplit une petite fenêtre (audit : 800×600 et 1 024×768 restaient en 640×360)', () => {
    const a = calculerEchelle(800, 600, 1);
    expect(a.fractionnaire).toBe(true);
    expect(a.facteur).toBe(2); // dessiné à l’échelle 2, puis réduit : les textes restent fins
    expect(a.largeurCss).toBeCloseTo(800, 9);
    expect(a.zoomCanevas).toBeCloseTo(0.625, 9);
    const b = calculerEchelle(1024, 768, 1);
    expect(b.largeurCss).toBeCloseTo(1024, 9);
    expect(b.hauteurCss).toBeCloseTo(576, 9);
    expect(b.hautCss).toBe(96);
    // un téléphone à l’horizontale (812×375, rapport 3) : 2 436×1 125 pixels physiques, l’échelle entière 3 suffit
    const t = calculerEchelle(812, 375, 3);
    expect(t.fractionnaire).toBe(false);
    expect(t.hauteurCss).toBe(360);
  });

  it('garde l’échelle entière dès qu’elle vaut 2 ou plus, ou qu’elle tombe juste', () => {
    expect(calculerEchelle(1300, 740, 1).fractionnaire).toBe(false);
    expect(calculerEchelle(640, 360, 1).fractionnaire).toBe(false);
    expect(calculerEchelle(640, 360, 1).zoomCanevas).toBe(1);
  });

  it('choisit l’échelle sur la dimension la plus serrée', () => {
    expect(calculerEchelle(3000, 800, 1).facteur).toBe(2);
    expect(calculerEchelle(700, 3000, 1).facteur).toBe(2);
    expect(calculerEchelle(700, 3000, 1).largeurCss).toBeCloseTo(700, 9);
  });

  it('tient un rapport de pixels invalide pour 1', () => {
    expect(calculerEchelle(1920, 1080, 0).facteur).toBe(3);
    expect(calculerEchelle(1920, 1080, Number.NaN).facteur).toBe(3);
  });
});

describe('les échelles nettes', () => {
  it('tombent sur un nombre entier de pixels d’écran, sans changer la taille de plus d’un cinquième', () => {
    expect(net(0.6, 3)).toBeCloseTo(2 / 3, 9);
    expect(net(0.75, 3)).toBeCloseTo(2 / 3, 9);
    expect(net(0.5, 2)).toBe(0.5);
    // à 0,5 au facteur 3, 0,33 ou 0,67 changeraient trop la taille : on garde 0,5
    expect(net(0.5, 3)).toBe(0.5);
    expect(netDans(0.8, 3)).toBeCloseTo(2 / 3, 9);
    expect(netDans(1.6667, 3)).toBeCloseTo(5 / 3, 9);
  });
});
