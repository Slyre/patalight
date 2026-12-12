import { squelettes } from '@patalight/donnees';
import Phaser from 'phaser';
import { cycleDuPrisme, suffixe, tableAutreLueur, tableDuPrisme, teindre, type Apparence } from '../variantes';
import { MOUVEMENT_REDUIT } from '../accessibilite';
import { composerAvec, composerRepos, IMAGES_DE_REPOS, YEUX } from './repos';

/**
 * Les variantes à l'écran (section 4.9). Rien n'est dessiné à l'avance : au
 * premier besoin, le sprite, la pose, les calques et les yeux d'une créature
 * sont repeints (une fois pour l'Autre-lueur, six fois pour le Prisme), puis la
 * boucle de repos est recomposée depuis les calques repeints : la pulsation de
 * la lueur reste juste. Le Prisme joue ensuite ses teintes en cycle (les six
 * rampes, moins celle de sa lueur), avec des étincelles.
 */

/**
 * Le pas du cycle du Prisme : quatre images de repos (440 ms) par teinte, un
 * peu plus de deux changements par seconde. En mouvement réduit, le Prisme garde une
 * teinte fixe (sa première), sans étincelles.
 */
const IMAGES_PAR_TEINTE = 4;
const PAS_DU_PRISME = 110 * IMAGES_PAR_TEINTE;
const REGARDS = ['ferme', 'touche'] as const;

/** Une copie repeinte d'une texture, cadres compris (une planche de repos garde ses 12 ou 36 images). */
function copierTeinte(scene: Phaser.Scene, source: string, cible: string, table: ReadonlyMap<number, number>): void {
  if (scene.textures.exists(cible) || !scene.textures.exists(source)) return;
  const t = scene.textures.get(source);
  const img = t.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const toile = scene.textures.createCanvas(cible, img.width, img.height)!;
  const ctx = toile.context;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height);
  teindre(data.data, table);
  ctx.putImageData(data, 0, 0);
  for (const nom of t.getFrameNames()) {
    const f = t.get(nom);
    toile.add(nom, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
  }
  toile.refresh();
}

/** Repeint tout ce qu'il faut à une créature pour une teinte, sous un suffixe. */
function repeindre(scene: Phaser.Scene, id: string, suf: string, table: ReadonlyMap<number, number>): void {
  copierTeinte(scene, `creature-${id}`, `creature-${id}${suf}`, table);
  copierTeinte(scene, `pose-${id}`, `pose-${id}${suf}`, table);
  const sq = squelettes[id];
  if (!sq) return;
  for (let k = 1; k <= sq.calques; k++) copierTeinte(scene, `calque-${id}-${k}`, `calque-${id}-${k}${suf}`, table);
  const oeil = YEUX[id];
  if (oeil) for (const r of REGARDS) copierTeinte(scene, `calque-${id}-${oeil}-${r}`, `calque-${id}-${oeil}-${r}${suf}`, table);
  if (!scene.textures.exists(`repos-${id}${suf}`)) composerAvec(scene, id, sq, `repos-${id}${suf}`, suf);
}

/** Prépare les textures et animations d'une apparence (sans effet pour l'ordinaire). */
export function preparer(scene: Phaser.Scene, id: string, apparence: Apparence): void {
  if (apparence === 'ordinaire') return;
  composerRepos(scene);
  if (apparence === 'autre-lueur') {
    repeindre(scene, id, '~a', tableAutreLueur(id));
    return;
  }
  const cycle = cycleDuPrisme(id);
  cycle.forEach((_, k) => repeindre(scene, id, `~p${k}`, tableDuPrisme(id, k)));
  // les images fixes changent de teinte toutes les 440 ms
  const animer = (cle: string): void => {
    if (scene.anims.exists(`${cle}~prisme`) || !scene.textures.exists(`${cle}~p0`)) return;
    scene.anims.create({ key: `${cle}~prisme`, frames: cycle.map((_, k) => ({ key: `${cle}~p${k}` })), frameRate: 1000 / PAS_DU_PRISME, repeat: -1 });
  };
  // la boucle de repos garde son rythme (110 ms) et change de teinte toutes les quatre images ;
  // l'animation dure le plus petit commun multiple des deux cycles, pour boucler sans saut
  if (scene.textures.exists(`repos-${id}~p0`) && !scene.anims.exists(`repos-${id}~prisme`)) {
    const n = ppcm(IMAGES_DE_REPOS, IMAGES_PAR_TEINTE * cycle.length);
    const frames = Array.from({ length: n }, (_, i) => ({ key: `repos-${id}~p${Math.floor(i / IMAGES_PAR_TEINTE) % cycle.length}`, frame: i % IMAGES_DE_REPOS }));
    scene.anims.create({ key: `repos-${id}~prisme`, frames, frameRate: 1000 / 110, repeat: -1 });
  }
  animer(`creature-${id}`);
  animer(`pose-${id}`);
}

const pgcd = (a: number, b: number): number => (b === 0 ? a : pgcd(b, a % b));
const ppcm = (a: number, b: number): number => (a / pgcd(a, b)) * b;

/** La texture fixe d'une apparence : pour une image ou un portrait (le Prisme y montre sa première teinte). */
export function texteFixe(scene: Phaser.Scene, id: string, apparence: Apparence): string {
  preparer(scene, id, apparence);
  const cle = `creature-${id}${suffixe(apparence)}`;
  return scene.textures.exists(cle) ? cle : `creature-${id}`;
}

/**
 * Habille un sprite d'une apparence : sa boucle de repos si elle existe (et si
 * on la veut), sinon son image ; le Prisme chatoie dans les deux cas. Rend
 * vrai si le sprite joue une boucle de repos.
 */
export function habiller(sprite: Phaser.GameObjects.Sprite, id: string, apparence: Apparence, repos = true, depart = 0): boolean {
  const scene = sprite.scene;
  preparer(scene, id, apparence);
  // en mouvement réduit, le Prisme respire dans sa première teinte, sans changer de couleur
  const suf = apparence === 'ordinaire' ? '' : apparence === 'autre-lueur' ? '~a' : MOUVEMENT_REDUIT ? '~p0' : '~prisme';
  const boucle = `repos-${id}${suf}`;
  if (repos && scene.anims.exists(boucle)) {
    sprite.play({ key: boucle, startFrame: depart % IMAGES_DE_REPOS });
  } else if (apparence === 'prisme' && !MOUVEMENT_REDUIT && scene.anims.exists(`creature-${id}~prisme`)) {
    sprite.play(`creature-${id}~prisme`);
  } else {
    sprite.anims.stop();
    sprite.setTexture(texteFixe(scene, id, apparence));
  }
  if (apparence === 'prisme') etinceler(sprite);
  return repos && scene.anims.exists(boucle);
}

/** La pose de combat dans l'apparence : le Prisme garde son cycle. */
export function poser(sprite: Phaser.GameObjects.Sprite, id: string, apparence: Apparence): void {
  const scene = sprite.scene;
  preparer(scene, id, apparence);
  if (apparence === 'prisme' && !MOUVEMENT_REDUIT && scene.anims.exists(`pose-${id}~prisme`)) {
    sprite.play(`pose-${id}~prisme`);
    return;
  }
  sprite.anims.stop();
  const cle = `pose-${id}${suffixe(apparence)}`;
  sprite.setTexture(scene.textures.exists(cle) ? cle : `pose-${id}`);
}

/**
 * Les étincelles du Prisme : de petits points de lumière qui naissent sur la
 * silhouette et s'éteignent, tant que le sprite vit. Rien quand le système
 * demande moins de mouvement.
 */
export function etinceler(sprite: Phaser.GameObjects.Sprite): void {
  if (MOUVEMENT_REDUIT || sprite.getData('etincelles')) return;
  sprite.setData('etincelles', true);
  const scene = sprite.scene;
  const couleurs = [0xfdd990, 0xf7f7b0, 0xd7f296, 0xbaf0f3, 0xe3e1ff, 0xffdccd, 0xffffff];
  const minuterie = scene.time.addEvent({
    delay: 170,
    loop: true,
    callback: () => {
      if (!sprite.active) {
        minuterie.remove();
        return;
      }
      if (!sprite.visible || sprite.alpha < 0.5) return;
      const b = sprite.getBounds();
      // un point au hasard dans le tiers central de la toile, où se tient la créature
      const x = Math.round(b.centerX + (Math.random() - 0.5) * b.width * 0.42);
      const y = Math.round(b.y + b.height * (0.45 + Math.random() * 0.4));
      const taille = Math.max(1, Math.round(sprite.scaleX)) * (Math.random() < 0.3 ? 2 : 1);
      const p = scene.add.rectangle(x, y, taille, taille, couleurs[Math.floor(Math.random() * couleurs.length)]!).setDepth(sprite.depth + 0.5).setBlendMode(Phaser.BlendModes.ADD);
      scene.tweens.add({ targets: p, alpha: 0, y: y - 3 * sprite.scaleY, duration: 520, ease: 'Sine.easeOut', onComplete: () => p.destroy() });
    },
  });
  sprite.once(Phaser.GameObjects.Events.DESTROY, () => minuterie.remove());
}
