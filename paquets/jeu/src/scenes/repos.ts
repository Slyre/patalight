import { squelettes, type PieceDeSquelette } from '@patalight/donnees';
import Phaser from 'phaser';

/**
 * La boucle de repos par calques (section 9.5) : chaque créature est faite de
 * cinq calques au plus. Au chargement, on compose une fois ses 12 images en
 * déplaçant des calques entiers, par pas d’un pixel, dans la toile de 128×128 ;
 * en jeu, une créature n’est plus qu’un sprite animé.
 */

export const IMAGES_DE_REPOS = 12;
/** 110 ms par image (section 6.5). */
const IPS_REPOS = 1000 / 110;
const T = 128;

export function chargerCalques(scene: Phaser.Scene): void {
  for (const [id, s] of Object.entries(squelettes)) for (let k = 1; k <= s.calques; k++) scene.load.image(`calque-${id}-${k}`, `combat/calques/${id}-${k}.png`);
  for (const [id, k] of Object.entries(YEUX)) for (const r of REGARDS) scene.load.image(`calque-${id}-${k}-${r}`, `combat/calques/${id}-${k}-${r}.png`);
}

export { YEUX } from '../mesures';
import { YEUX } from '../mesures';
const REGARDS = ['ferme', 'touche'] as const;
export type Regard = 'ouvert' | (typeof REGARDS)[number];
const RANG_DU_REGARD: Record<Regard, number> = { ouvert: 0, ferme: 1, touche: 2 };

/** Une suite fixe de petits sauts, pour le tremblement : régulière d’une boucle à l’autre. */
const TREMBLE: [number, number][] = [[0, 0], [1, 0], [0, -1], [-1, 0], [0, 0], [1, -1], [0, 0], [-1, 0], [0, 1], [1, 0], [0, 0], [-1, -1]];

interface Decalage {
  dx: number;
  dy: number;
  /** Décalage des rangées du haut seulement (cisaillement). */
  haut: number;
  /** De 0 à 1 : la lueur poussée vers le blanc (pulsation, trois niveaux). */
  lueur: number;
}

/** Ce que les préréglages font subir à un calque, à l’image f. */
export function decalage(pieces: readonly PieceDeSquelette[], calque: number, f: number): Decalage {
  const d: Decalage = { dx: 0, dy: 0, haut: 0, lueur: 0 };
  for (const p of pieces) {
    if (!p.calque.includes(calque)) continue;
    const a = (2 * Math.PI * f) / IMAGES_DE_REPOS + (p.phase ?? 0);
    const amp = p.amplitude ?? 1;
    switch (p.preset) {
      case 'respiration':
      case 'flottement':
        d.dy -= Math.round((amp * (1 - Math.cos(a))) / 2);
        break;
      case 'balancement':
        d.dx += Math.round(amp * Math.sin(a));
        break;
      case 'cisaillement':
        d.haut += Math.round(amp * Math.sin(a));
        break;
      case 'pulsation':
        // trois niveaux : éteint, moyen, vif
        d.lueur = Math.max(d.lueur, Math.round(((1 - Math.cos(a)) / 2) * 2) / 2);
        break;
      case 'orbite':
        d.dx += Math.round(amp * Math.cos(a));
        d.dy += Math.round(amp * Math.sin(a));
        break;
      case 'tremblement': {
        const [tx, ty] = TREMBLE[(f + Math.round(p.phase ?? 0)) % IMAGES_DE_REPOS]!;
        d.dx += tx * amp;
        d.dy += ty * amp;
        break;
      }
    }
  }
  return d;
}

/** La hauteur du milieu d’un calque, pour le cisaillement : au-dessus, les rangées glissent. */
function milieu(img: HTMLImageElement | HTMLCanvasElement): number {
  const c = document.createElement('canvas');
  c.width = T;
  c.height = T;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, T, T).data;
  let y0 = T;
  let y1 = 0;
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) if (px[(j * T + i) * 4 + 3]! > 0) { y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  return y1 >= y0 ? Math.round((y0 + y1) / 2) : T / 2;
}

/** Compose les 12 images de repos de chaque créature qui a un squelette, et l’animation qui les joue. */
export function composerRepos(scene: Phaser.Scene): void {
  for (const [id, sq] of Object.entries(squelettes)) {
    if (!scene.textures.exists(`repos-${id}`)) composerAvec(scene, id, sq, `repos-${id}`);
  }
}

/**
 * Compose la boucle d’une créature avec un squelette donné, sous la clé voulue
 * (l’Atelier recompose à chaque réglage sous sa propre clé ; une variante lit
 * ses calques repeints, au suffixe donné). Rend faux si un
 * calque manque.
 */
export function composerAvec(scene: Phaser.Scene, id: string, s: { calques: number; pieces: readonly PieceDeSquelette[] }, cle: string, suffixe = ''): boolean {
    const calques: (HTMLImageElement | undefined)[] = [];
    for (let k = 1; k <= s.calques; k++) {
      const t = scene.textures.exists(`calque-${id}-${k}${suffixe}`) ? scene.textures.get(`calque-${id}-${k}${suffixe}`) : undefined;
      calques.push(t ? (t.getSourceImage() as HTMLImageElement) : undefined);
    }
    if (calques.some((c) => !c)) return false;
    if (scene.textures.exists(cle)) scene.textures.remove(cle);
    if (scene.anims.exists(cle)) scene.anims.remove(cle);
    const milieux = calques.map((c) => milieu(c!));
    // une rangée par regard : ouvert, puis fermé et touché pour les Méchas (3 × 12 images de 128, sous 4096 px de large)
    const oeil = YEUX[id];
    const variantes = oeil ? REGARDS.map((r) => (scene.textures.exists(`calque-${id}-${oeil}-${r}${suffixe}`) ? (scene.textures.get(`calque-${id}-${oeil}-${r}${suffixe}`).getSourceImage() as HTMLImageElement) : undefined)) : [];
    const rangees = variantes.length > 0 && variantes.every(Boolean) ? 1 + variantes.length : 1;
    const toile = scene.textures.createCanvas(cle, T * IMAGES_DE_REPOS, T * rangees)!;
    const ctx = toile.context;
    ctx.imageSmoothingEnabled = false;
    for (let n = 0; n < IMAGES_DE_REPOS * rangees; n++) {
      const f = n % IMAGES_DE_REPOS;
      const rang = Math.floor(n / IMAGES_DE_REPOS);
      const ox = f * T;
      const oy = rang * T;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, T, T);
      ctx.clip();
      ctx.translate(0, oy);
      calques.forEach((calque, i) => {
        const img = rang > 0 && i + 1 === oeil ? variantes[rang - 1] : calque;
        const d = decalage(s.pieces, i + 1, f);
        const m = milieux[i]!;
        // les rangées du haut glissent de d.haut, celles du bas restent
        ctx.drawImage(img!, 0, 0, T, m, ox + d.dx + d.haut, d.dy, T, m);
        ctx.drawImage(img!, 0, m, T, T - m, ox + d.dx, m + d.dy, T, T - m);
        if (d.lueur > 0) {
          // la lueur vive : le calque repassé en mode additif, par-dessus lui-même
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.28 * d.lueur;
          ctx.drawImage(img!, ox + d.dx, d.dy);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      });
      ctx.restore();
      toile.add(n, 0, ox, oy, T, T);
    }
    toile.refresh();
    scene.anims.create({ key: cle, frames: scene.anims.generateFrameNumbers(cle, { start: 0, end: IMAGES_DE_REPOS - 1 }), frameRate: IPS_REPOS, repeat: -1 });
    return true;
}

/** La créature a-t-elle sa boucle de repos par calques ? */
export const aSonRepos = (scene: Phaser.Scene, id: string): boolean => scene.anims.exists(`repos-${id}`);

/** La créature a-t-elle des yeux qui bougent (un Mécha dont les trois rangées sont composées) ? */
export const aDesYeux = (scene: Phaser.Scene, id: string): boolean => scene.textures.exists(`repos-${id}`) && scene.textures.get(`repos-${id}`).has(String(IMAGES_DE_REPOS * 2));

/**
 * Change le regard d’un Mécha le temps donné, sans casser sa boucle de repos :
 * l’animation se met en pause sur la même image, prise dans la rangée du
 * regard, puis repart d’où elle était.
 */
export function regarder(sprite: Phaser.GameObjects.Sprite, id: string, regard: Regard, duree: number): void {
  // la boucle composée du jeu, ou celle de l’Atelier : il suffit qu’elle ait ses rangées de regards
  const cle = sprite.texture.key;
  if (!sprite.active || !YEUX[id] || !sprite.texture.has(String(IMAGES_DE_REPOS * 2)) || !sprite.anims.currentFrame) return;
  const f = (sprite.anims.currentFrame.index - 1) % IMAGES_DE_REPOS;
  // un coup reçu passe avant un clignement en cours
  const enCours = sprite.getData('regard') as Regard | undefined;
  if (enCours === 'touche' && regard === 'ferme') return;
  sprite.anims.pause();
  sprite.setFrame(String(f + IMAGES_DE_REPOS * RANG_DU_REGARD[regard]));
  sprite.setData('regard', regard);
  const jeton = ((sprite.getData('jeton') as number | undefined) ?? 0) + 1;
  sprite.setData('jeton', jeton);
  sprite.scene.time.delayedCall(duree, () => {
    if (!sprite.active || sprite.getData('jeton') !== jeton) return;
    sprite.setData('regard', undefined);
    // la pose de combat a pu remplacer la texture entre-temps : on ne touche alors à rien
    if (sprite.texture.key !== cle) return;
    sprite.setFrame(String(f));
    sprite.anims.resume();
  });
}

/** Un Mécha cligne des yeux de temps en temps, chacun à son rythme, tant que le sprite existe. */
export function faireCligner(sprite: Phaser.GameObjects.Sprite, id: string, graine: number): void {
  if (!aDesYeux(sprite.scene, id)) return;
  const alea = new Phaser.Math.RandomDataGenerator([`${id}-${graine}`]);
  const suivant = (): void => {
    sprite.scene?.time.delayedCall(alea.between(2600, 6200), () => {
      if (!sprite.active) return;
      regarder(sprite, id, 'ferme', 130);
      // une fois sur cinq, un double clignement
      if (alea.frac() < 0.2) sprite.scene.time.delayedCall(260, () => regarder(sprite, id, 'ferme', 110));
      suivant();
    });
  };
  suivant();
}
