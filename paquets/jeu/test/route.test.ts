import { describe, expect, it } from 'vitest';
import { parcourir, rapportDeParcours } from '../../outils/src/parcours';
import { attendLeJoueur, etapeAutomatique, ROUTE } from '../src/route';
import { nouvellePartie } from '@patalight/coeur';

/**
 * La Route de 30 étapes jouée de bout en bout par un joueur simulé (outils,
 * commande parcours) : c’est le garde-fou du réglage des étapes. Les repères
 * sont ceux de la section 4.7, en temps de jeu actif à vitesse ×2.
 */
describe('la Route', () => {
  const passages = parcourir({ heuresMax: 12 });
  const rapport = rapportDeParcours(passages);
  const quand = (numero: string) => passages.find((p) => p.numero === numero)?.minutes ?? Infinity;

  it('a trois chapitres de dix étapes, chacun fermé par un Gardien', () => {
    expect(ROUTE).toHaveLength(30);
    expect(ROUTE.filter((e) => e.gardien).map((e) => e.numero)).toEqual(['1-10', '2-10', '3-10']);
  });

  it('se finit, au rythme de la section 4.7', () => {
    expect(passages, rapport).toHaveLength(30);
    // premier Gardien vers 13 minutes, deuxième vers 1,3 h, troisième vers 5 h
    expect(quand('1-10'), rapport).toBeGreaterThan(8);
    expect(quand('1-10'), rapport).toBeLessThan(25);
    expect(quand('2-10') / 60, rapport).toBeGreaterThan(0.8);
    expect(quand('2-10') / 60, rapport).toBeLessThan(2.5);
    expect(quand('3-10') / 60, rapport).toBeGreaterThan(3);
    expect(quand('3-10') / 60, rapport).toBeLessThan(8);
  });

  it('la première victoire vient au premier combat, et chaque Gardien est un mur', () => {
    expect(passages[0]!.essais, rapport).toBe(1);
    for (const p of passages.filter((p) => ROUTE[p.etape]!.gardien)) expect(p.essais, rapport).toBeGreaterThan(5);
  });

  it('l’enchaînement s’arrête devant un Gardien jamais vaincu', () => {
    const etat = { ...nouvellePartie(), franchies: 9 };
    expect(etapeAutomatique(etat)).toBe(9);
    expect(attendLeJoueur(etat, 9)).toBe(true);
    expect(attendLeJoueur({ ...etat, franchies: 10 }, 9)).toBe(false);
    expect(attendLeJoueur(etat, 8)).toBe(false);
  });
});
