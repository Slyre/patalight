import Phaser from 'phaser';
import { C, hex } from './commun';

/**
 * Les animations communes de la section 6.5 qui ne dépendent pas du combat :
 * l'entrée en scène, le touché d'un Follet ou d'une Ombre, et l'extinction du
 * K.O. Le combat et l'Atelier des créatures s'en servent tous les deux.
 */

const LUEUR: Record<string, string> = { braise: C.braise[4]!, onde: C.onde[4]!, seve: C.seve[4]!, foudre: C.foudre[4]! };

/** Le halo d'entrée : un disque tramé, posé en lumière, de la couleur de l'élément. */
function halo(scene: Phaser.Scene): string {
  const cle = 'geste-halo';
  if (scene.textures.exists(cle)) return cle;
  const c = scene.textures.createCanvas(cle, 32, 32)!;
  const ctx = c.context;
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 32; i++) {
      const d = Math.hypot(i - 15.5, j - 15.5) / 16;
      if (d >= 1) continue;
      // trois anneaux tramés, du plein au clairsemé
      const plein = d < 0.4 || (d < 0.7 && (i + j) % 2 === 0) || (d < 1 && i % 2 === 0 && j % 2 === 0);
      if (plein) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(i, j, 1, 1);
      }
    }
  c.refresh();
  return cle;
}

/**
 * L'entrée (400 ms) : la lueur apparaît seule, au cœur de la créature, puis le
 * corps se dessine par-dessus, d'abord tout blanc, et la lueur se retire.
 */
export function entrerEnScene(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite, socle: Phaser.GameObjects.Image | undefined, element: string, hauteur: number, delai = 0): Promise<void> {
  const alphaSocle = socle?.alpha ?? 0;
  sprite.setAlpha(0);
  socle?.setAlpha(0);
  const h = scene.add
    .image(sprite.x, sprite.y - hauteur / 2, halo(scene))
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(hex(LUEUR[element] ?? C.parchemin[2]!))
    .setScale(0.1)
    .setAlpha(0)
    .setDepth(sprite.depth + 1);
  return new Promise((fin) => {
    scene.tweens.chain({
      targets: h,
      tweens: [
        { scale: 1.1, alpha: 0.9, duration: 160, delay: delai, ease: 'Quad.easeOut' },
        { scale: 1.4, alpha: 0, duration: 240, ease: 'Quad.easeIn' },
      ],
      onComplete: () => h.destroy(),
    });
    scene.time.delayedCall(delai + 160, () => {
      if (!sprite.active) return fin();
      sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      scene.tweens.add({ targets: sprite, alpha: 1, duration: 120 });
      if (socle) scene.tweens.add({ targets: socle, alpha: alphaSocle, duration: 240 });
      scene.time.delayedCall(120, () => sprite.active && sprite.setTintMode(Phaser.TintModes.MULTIPLY).setTint(0xd8d0e0));
      scene.time.delayedCall(200, () => {
        if (sprite.active) sprite.clearTint();
        fin();
      });
    });
  });
}

/** Le touché d'un Follet ou d'une Ombre (200 ms) : son noyau de lueur vacille deux fois. */
export function vaciller(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite): void {
  const etapes = [0.45, 1, 0.7, 1];
  etapes.forEach((a, i) => scene.time.delayedCall(70 + i * 35, () => sprite.active && sprite.setAlpha(a)));
}

/**
 * Le K.O. (500 ms) : la lueur s'éteint en trois paliers pendant que le corps
 * s'assombrit, puis il s'affaisse de 4 px et disparaît. La fonction rend les
 * tweens à suivre ; l'affaissement est confié à qui déplace la créature.
 */
export function eteindre(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite, socle: Phaser.GameObjects.Image | undefined, affaisser: (dy: number, duree: number) => void): Promise<void> {
  const paliers = [0xc8b8d0, 0x8a7898, 0x4a3e5a];
  sprite.setTintMode(Phaser.TintModes.MULTIPLY);
  paliers.forEach((t, i) => scene.time.delayedCall(i * 90, () => sprite.active && sprite.setTint(t)));
  return new Promise((fin) => {
    scene.time.delayedCall(270, () => {
      affaisser(4, 230);
      scene.tweens.add({ targets: socle ? [sprite, socle] : [sprite], alpha: 0, duration: 230, ease: 'Quad.easeIn', onComplete: () => fin() });
    });
  });
}
