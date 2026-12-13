import { rampe, veille48 } from '@patalight/donnees';
import { LUEUR } from './mesures';

/**
 * Les variantes rares (section 4.9), sans aucune image générée : l’Autre-lueur
 * remplace, couleur pour couleur, les rampes de la pièce lumineuse par celles
 * d’un autre élément ; le Prisme fait parcourir à ces rampes tout le cycle des
 * six éléments. Le plus sombre de chaque rampe ne change pas : il sert souvent
 * de contour, et le contour reste celui de la créature.
 */

export type Apparence = 'ordinaire' | 'autre-lueur' | 'prisme';

/** Les six rampes de couleur du Prisme, dans l’ordre de l’arc-en-ciel du jeu (lune et aube comprises). */
export const CYCLE_DU_PRISME = ['braise', 'foudre', 'seve', 'onde', 'lune', 'aube'] as const;

const rvb = (h: string): number => parseInt(h.slice(1), 16);

/** Une table couleur → couleur (en 0xRRGGBB) pour des paires de rampes. */
export function tableDeTeinte(paires: readonly (readonly [string, string])[]): Map<number, number> {
  const t = new Map<number, number>();
  for (const [de, vers] of paires) {
    if (de === vers) continue;
    const a = rampe(veille48, de).couleurs;
    const b = rampe(veille48, vers).couleurs;
    // même nombre de teintes, sauf la plus sombre ; la rampe la plus courte décide
    for (let i = 1; i < Math.min(a.length, b.length); i++) t.set(rvb(a[i]!), rvb(b[i]!));
  }
  return t;
}

/** La table de l’Autre-lueur d’une créature. */
export const tableAutreLueur = (id: string): Map<number, number> => tableDeTeinte(LUEUR[id] ?? []);

/**
 * Le cycle du Prisme d’une créature : les six rampes, moins celles de sa lueur
 * (une telle étape ne changerait rien, ou presque, à l’apparence ordinaire).
 */
export const cycleDuPrisme = (id: string): readonly string[] => {
  const cycle = CYCLE_DU_PRISME.filter((r) => !(LUEUR[id] ?? []).some(([de]) => de === r));
  // la première teinte est celle des images fixes (Registre, rang des dix, tuiles) : jamais celle de l'Autre-lueur,
  // sinon les deux variantes y sont la même image (audit D35)
  const autre = LUEUR[id]?.[0]?.[1];
  return cycle[0] === autre && cycle.length > 1 ? [...cycle.slice(1), cycle[0]!] : cycle;
};

/** La table de l’étape k du Prisme : chaque rampe de la lueur prend la k-ième rampe de son cycle. */
export function tableDuPrisme(id: string, k: number): Map<number, number> {
  const cycle = cycleDuPrisme(id);
  return tableDeTeinte((LUEUR[id] ?? []).map(([de]) => [de, cycle[k % cycle.length]!] as const));
}

/** Repeint des pixels RGBA sur place ; rend le nombre de pixels changés. */
export function teindre(px: Uint8ClampedArray, table: ReadonlyMap<number, number>): number {
  let n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const c = table.get((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!);
    if (c === undefined) continue;
    px[i] = c >> 16;
    px[i + 1] = (c >> 8) & 0xff;
    px[i + 2] = c & 0xff;
    n++;
  }
  return n;
}

/** Le suffixe des textures d’une apparence (étape du Prisme comprise). */
export const suffixe = (apparence: Apparence, etape = 0): string => (apparence === 'ordinaire' ? '' : apparence === 'autre-lueur' ? '~a' : `~p${etape}`);

export const NOM_D_APPARENCE: Record<Apparence, string> = { ordinaire: 'Ordinaire', 'autre-lueur': 'Autre-lueur', prisme: 'Prisme' };
