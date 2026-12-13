import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formes, lot4, rampe, veille48 } from '@patalight/donnees';
import { PNG } from 'pngjs';
import { LUEUR, SPECIALES } from '../../jeu/src/mesures';

/**
 * Les mesures des formes évoluées (étape T) : écrit paquets/jeu/src/mesures-formes.ts
 * d’après leurs sprites et leurs calques (outils/calques/stades.py), comme mesures.ts
 * pour les formes du stade 1 :
 * - hauteur au-dessus du sol (y = 112) et largeur visibles ;
 * - le calque des yeux d’un Mécha (le 5, la tête) ;
 * - la lueur : les rampes de la lignée, plus toute rampe d’élément qui pèse au moins
 *   8 % du sprite, pour que chaque variante se voie ;
 * - l’effet de la spéciale : la planche de la forme si elle existe, sinon celle
 *   du stade 1 de sa lignée (en attendant les rendus de Gemini).
 */

const PUB = join('paquets', 'jeu', 'public', 'combat');
const ELEMENTS = ['braise', 'onde', 'seve', 'foudre', 'lune', 'aube'];
const ROBOTS = new Set(['aigle', 'cobra', 'loup', 'paladin', 'prisme']);
const slug = (nom: string) => nom.replace(/œ/g, 'oe').replace(/Œ/g, 'Oe').replace(/æ/g, 'ae').normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function lire(chemin: string) {
  return PNG.sync.read(readFileSync(chemin));
}

export function mesurerLesFormes(): string {
  const hauteur: Record<string, number> = {};
  const largeur: Record<string, number> = {};
  const yeux: Record<string, number> = {};
  const lueur: Record<string, [string, string][]> = {};
  const speciales: Record<string, unknown> = {};
  const rampeDe = new Map<number, string>();
  for (const r of veille48.rampes) r.couleurs.forEach((c, i) => i > 0 && rampeDe.set(parseInt(c.slice(1), 16), r.id));
  const cles = [...lot4.map((c) => c.id), ...formes.map((f) => f.id)];
  for (const cle of cles) {
    const lignee = cle.replace(/-s[23]$/, '');
    const { data, width } = lire(join(PUB, 'creatures', `${cle}.png`));
    let x0 = 999, x1 = -1, y0 = 999;
    const parRampe = new Map<string, number>();
    let visibles = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      visibles++;
      const x = (i / 4) % width, y = Math.floor(i / 4 / width);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y);
      const r = rampeDe.get((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
      if (r) parRampe.set(r, (parRampe.get(r) ?? 0) + 1);
    }
    hauteur[cle] = 112 - y0;
    largeur[cle] = x1 - x0 + 1;
    if (ROBOTS.has(lignee) && cle !== lignee) yeux[cle] = 5;
    // la lueur : celle de la lignée, plus les rampes d’élément qui pèsent assez dans la forme
    const paires: [string, string][] = (LUEUR[lignee] ?? []).map(([a, b]) => [a, b]);
    const vers = paires[0]?.[1] ?? 'onde';
    let couvert = paires.reduce((t, [a]) => t + (parRampe.get(a) ?? 0), 0);
    for (const [r, n] of [...parRampe].sort((a, b) => b[1] - a[1])) {
      if (couvert >= 0.08 * visibles) break;
      if (!ELEMENTS.includes(r) || paires.some(([a]) => a === r) || r === vers) continue;
      paires.push([r, vers]);
      couvert += n;
    }
    lueur[cle] = paires;
    // l’effet : la planche de la forme si elle est arrivée, sinon celle du stade 1 de la lignée
    const forme = formes.find((f) => f.id === cle);
    const fx = forme ? slug(forme.speciale.nom) : null;
    const s1 = SPECIALES[lignee];
    if (fx && existsSync(join(PUB, 'effets-animes', `${fx}.png`))) {
      const apogee = forme!.stade === 3;
      const cible = ['soi', 'tous_allies', 'autres_allies', 'deux_allies_plus_blesses', 'deux_allies_plus_forte_atq', 'allie_plus_blesse', 'soi_et_allie_derriere'].includes(forme!.speciale.cible);
      speciales[cle] = apogee
        ? { fx, ou: cible ? 'camp-allie' : 'camp-ennemi', origine: [0.5, 0.6], echelle: 0.6, sol: false, grande: true }
        : cible ? { fx, ou: forme!.speciale.cible === 'soi' ? 'soi' : 'cibles', origine: [0.5, 0.9], echelle: 0.55, sol: true }
        : { fx, ou: 'cibles', origine: [0.5, 0.55], echelle: 0.55, sol: false, miroir: true };
    } else if (s1) speciales[cle] = { ...s1, provisoire: true };
  }
  const json = (o: unknown) => JSON.stringify(o);
  const texte = `/**
 * Les mesures des formes évoluées et du lot 4 (étape T) : écrit par « npm run outil -- formes »
 * (paquets/outils/src/formes.ts), d’après leurs sprites. Ne pas modifier à la main.
 * provisoire : la planche de la forme n’est pas encore arrivée, celle du stade 1 la remplace.
 */
import type { SPECIALES } from './mesures';

export const HAUTEUR_DES_FORMES: Record<string, number> = ${json(hauteur)};
export const LARGEUR_DES_FORMES: Record<string, number> = ${json(largeur)};
export const YEUX_DES_FORMES: Record<string, number> = ${json(yeux)};
export const LUEUR_DES_FORMES: Record<string, readonly (readonly [string, string])[]> = ${json(lueur)};
export const SPECIALES_DES_FORMES: Record<string, (typeof SPECIALES)[string]> = ${json(speciales)} as never;
`;
  writeFileSync(join('paquets', 'jeu', 'src', 'mesures-formes.ts'), texte);
  void rampe;
  return `${cles.length} formes mesurées ; effets propres : ${Object.values(speciales).filter((s) => !(s as { provisoire?: boolean }).provisoire).length}, provisoires : ${Object.values(speciales).filter((s) => (s as { provisoire?: boolean }).provisoire).length}`;
}
