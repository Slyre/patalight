import { describe, expect, it } from 'vitest';
import { calculerEchelle } from '../src/echelle';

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

  it('garde l’échelle 1 dans une fenêtre trop petite, et le signale', () => {
    const e = calculerEchelle(500, 300, 1);
    expect(e.facteur).toBe(1);
    expect(e.gaucheCss).toBe(0);
    expect(e.deborde).toBe(true);
  });

  it('choisit l’échelle sur la dimension la plus serrée', () => {
    expect(calculerEchelle(3000, 800, 1).facteur).toBe(2);
    expect(calculerEchelle(700, 3000, 1).facteur).toBe(1);
  });

  it('tient un rapport de pixels invalide pour 1', () => {
    expect(calculerEchelle(1920, 1080, 0).facteur).toBe(3);
    expect(calculerEchelle(1920, 1080, Number.NaN).facteur).toBe(3);
  });
});
