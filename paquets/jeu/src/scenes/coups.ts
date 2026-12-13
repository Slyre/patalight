import Phaser from 'phaser';

/**
 * Les coups ordinaires mis en scène : départ, vol, impact.
 *
 * Tout est de la lumière additive faite de pixels du monde (un pixel du monde
 * vaut k pixels d’écran) : étincelles carrées, halo doux, onde de choc. Chaque
 * élément a sa couleur et sa matière : braises qui montent, gouttes qui
 * retombent, spores qui dérivent, éclair qui zèbre.
 *
 * Les planches animées de Gemini (étape 18) donnent la matière : impact de
 * chaque élément, projectile en vol et son éclat de départ, entaille, coup
 * lourd. Le code leur ajoute la trajectoire en courbe, la traînée
 * d’étincelles, l’éclair blanc et l’onde.
 */

export type ElementDeCoup = 'braise' | 'onde' | 'seve' | 'foudre' | 'neutre';

interface Matiere {
  /** Du plus clair au plus sombre. */
  teintes: number[];
  gravite: number;
  vitesse: [number, number];
  vie: [number, number];
  /** Hauteur de la courbe du projectile, en pixels du monde. */
  courbe: number;
}

const MATIERES: Record<ElementDeCoup, Matiere> = {
  braise: { teintes: [0xfdd990, 0xf8962d, 0xdf500c, 0xa51f1e], gravite: -70, vitesse: [30, 95], vie: [260, 480], courbe: 16 },
  onde: { teintes: [0xbaf0f3, 0x46c7df, 0x028cbc, 0x085491], gravite: 260, vitesse: [40, 110], vie: [280, 460], courbe: 22 },
  seve: { teintes: [0xd7f296, 0x85cf4c, 0x2b9c3f, 0x03663b], gravite: 20, vitesse: [20, 70], vie: [360, 620], courbe: 12 },
  foudre: { teintes: [0xf7f7b0, 0xeae142, 0xc9b200, 0x937706], gravite: 0, vitesse: [70, 160], vie: [120, 260], courbe: 0 },
  neutre: { teintes: [0xffffff, 0xf3ebd5, 0xd6c5a7, 0xab9476], gravite: 120, vitesse: [40, 110], vie: [180, 320], courbe: 10 },
};

const PROFONDEUR = 855;

const ELEMENTS = ['braise', 'onde', 'seve', 'foudre'] as const;
/** Les planches de l’étape 18, 8 images de 160×180 sur fond noir. */
export const PLANCHES_DE_COUPS = [...ELEMENTS.map((e) => `impact-${e}`), ...ELEMENTS.map((e) => `projectile-${e}`), 'entaille', 'coup-lourd'];

/** Où se trouve, dans l’image de 160×180, la tête de chaque projectile. */
const TETE: Record<string, [number, number]> = { braise: [0.72, 0.5], onde: [0.74, 0.55], seve: [0.5, 0.53], foudre: [0.78, 0.51], neutre: [0.72, 0.5] };

/** Les planches de l’étape 19 : statuts et soins. */
export const PLANCHES_DE_STATUTS = ['brulure', 'ralentissement', 'etourdissement', 'marque', 'provocation', 'regeneration', 'soin', 'bouclier', 'hausse-et-baisse', 'energie-pleine', 'renvoi', 'riposte', 'sursis', 'reduction'];

export function chargerLesCoups(scene: Phaser.Scene): void {
  for (const k of PLANCHES_DE_COUPS) scene.load.spritesheet(`coup-${k}`, `combat/coups/${k}.png`, { frameWidth: 160, frameHeight: 180 });
  for (const k of PLANCHES_DE_STATUTS) scene.load.spritesheet(`st-${k}`, `combat/statuts/${k}.png`, { frameWidth: 160, frameHeight: 180 });
}

/**
 * Les animations de statut : la clé, la planche, les images, la cadence, et
 * l’ancrage dans l’image (sol : le point d’ancrage se pose sous les pieds ;
 * corps : au milieu de la créature ; tete : au-dessus).
 */
export const ANIMS_DE_STATUT: Record<string, { planche: string; debut: number; fin: number; ips: number; boucle?: boolean; origine: [number, number]; lieu: 'sol' | 'corps' | 'tete'; taille?: number }> = {
  brulure: { planche: 'brulure', debut: 0, fin: 7, ips: 16, origine: [0.5, 0.9], lieu: 'sol' },
  ralentissement: { planche: 'ralentissement', debut: 0, fin: 7, ips: 14, origine: [0.5, 0.9], lieu: 'sol', taille: 0.85 },
  'etourdi-coup': { planche: 'etourdissement', debut: 0, fin: 3, ips: 16, origine: [0.5, 0.5], lieu: 'tete' },
  'etourdi-boucle': { planche: 'etourdissement', debut: 4, fin: 7, ips: 10, boucle: true, origine: [0.5, 0.44], lieu: 'tete' },
  marque: { planche: 'marque', debut: 0, fin: 7, ips: 14, origine: [0.5, 0.55], lieu: 'corps' },
  provocation: { planche: 'provocation', debut: 0, fin: 7, ips: 16, origine: [0.5, 0.52], lieu: 'corps', taille: 0.9 },
  regeneration: { planche: 'regeneration', debut: 0, fin: 7, ips: 14, origine: [0.5, 0.9], lieu: 'sol' },
  soin: { planche: 'soin', debut: 0, fin: 7, ips: 16, origine: [0.5, 0.86], lieu: 'sol' },
  'bouclier-forme': { planche: 'bouclier', debut: 0, fin: 3, ips: 14, origine: [0.5, 0.55], lieu: 'corps' },
  'bouclier-coup': { planche: 'bouclier', debut: 4, fin: 7, ips: 16, origine: [0.5, 0.45], lieu: 'corps' },
  hausse: { planche: 'hausse-et-baisse', debut: 0, fin: 3, ips: 12, origine: [0.5, 0.6], lieu: 'corps' },
  baisse: { planche: 'hausse-et-baisse', debut: 4, fin: 7, ips: 12, origine: [0.5, 0.55], lieu: 'corps' },
  'energie-pleine': { planche: 'energie-pleine', debut: 0, fin: 7, ips: 20, origine: [0.5, 0.86], lieu: 'sol', taille: 0.7 },
  // les statuts des stades 2 et 3 (étape 37 bis), posés sur le corps
  renvoi: { planche: 'renvoi', debut: 0, fin: 7, ips: 14, origine: [0.5, 0.55], lieu: 'corps' },
  riposte: { planche: 'riposte', debut: 0, fin: 7, ips: 16, origine: [0.5, 0.55], lieu: 'corps' },
  sursis: { planche: 'sursis', debut: 0, fin: 7, ips: 12, origine: [0.5, 0.55], lieu: 'corps' },
  reduction: { planche: 'reduction', debut: 0, fin: 7, ips: 14, origine: [0.5, 0.55], lieu: 'corps' },
};

function creerAnimationsDeCoups(scene: Phaser.Scene): void {
  const a = scene.anims;
  const creer = (cle: string, tex: string, debut: number, fin: number, ips: number, boucle = false) => {
    if (!a.exists(cle)) a.create({ key: cle, frames: a.generateFrameNumbers(tex, { start: debut, end: fin }), frameRate: ips, repeat: boucle ? -1 : 0 });
  };
  for (const e of ELEMENTS) {
    creer(`impact-${e}`, `coup-impact-${e}`, 0, 7, 20);
    creer(`vol-${e}`, `coup-projectile-${e}`, 0, 3, 16, true);
    creer(`depart-${e}`, `coup-projectile-${e}`, 4, 7, 22);
  }
  creer('entaille', 'coup-entaille', 0, 7, 24);
  creer('coup-lourd', 'coup-coup-lourd', 0, 7, 18);
  for (const [cle, a2] of Object.entries(ANIMS_DE_STATUT)) creer(`st-${cle}`, `st-${a2.planche}`, a2.debut, a2.fin, a2.ips, a2.boucle);
  for (const k of PLANCHES_DE_COUPS) scene.textures.get(`coup-${k}`).setFilter(Phaser.Textures.FilterMode.LINEAR);
  for (const k of PLANCHES_DE_STATUTS) scene.textures.get(`st-${k}`).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

/** Joue une animation de coup une fois, en lumière, puis l’efface. */
function jouerCoup(scene: Phaser.Scene, cle: string, tex: string, x: number, y: number, origine: [number, number], echelle: number, retourne = false, teinte?: number): Phaser.GameObjects.Sprite {
  const s = scene.add.sprite(Math.round(x), Math.round(y), tex, 0).setOrigin(...origine).setScale(echelle).setDepth(PROFONDEUR).setBlendMode(Phaser.BlendModes.ADD).setFlipX(retourne);
  if (teinte !== undefined) s.setTint(teinte);
  s.anims.timeScale = scene.time.timeScale;
  s.once('animationcomplete', () => s.destroy());
  s.play(cle);
  return s;
}

const elementDePlanche = (el: ElementDeCoup) => (el === 'neutre' ? 'braise' : el);

/** Les textures de base, dessinées une fois : un pixel, une croix, un halo doux. */
export function creerTexturesDeCoups(scene: Phaser.Scene): void {
  creerAnimationsDeCoups(scene);
  const t = scene.textures;
  if (!t.exists('px-point')) {
    const c = t.createCanvas('px-point', 2, 2)!;
    c.context.fillStyle = '#fff';
    c.context.fillRect(0, 0, 2, 2);
    c.refresh();
  }
  if (!t.exists('px-croix')) {
    const c = t.createCanvas('px-croix', 5, 5)!;
    const g = c.context;
    g.fillStyle = '#fff';
    g.fillRect(2, 0, 1, 5);
    g.fillRect(0, 2, 5, 1);
    c.refresh();
  }
  if (!t.exists('px-halo')) {
    const n = 32;
    const c = t.createCanvas('px-halo', n, n)!;
    const g = c.context;
    const d = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    d.addColorStop(0, 'rgba(255,255,255,1)');
    d.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    d.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, n, n);
    c.refresh();
    t.get('px-halo').setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}

const echelleDuTemps = (scene: Phaser.Scene) => scene.tweens.timeScale;

/** Une gerbe d’étincelles qui s’éteint seule. */
function gerbe(scene: Phaser.Scene, x: number, y: number, el: ElementDeCoup, n: number, opts: { angle?: [number, number]; force?: number; texture?: string } = {}): void {
  const m = MATIERES[el];
  const f = opts.force ?? 1;
  const e = scene.add.particles(0, 0, opts.texture ?? 'px-point', {
    speed: { min: m.vitesse[0] * f, max: m.vitesse[1] * f },
    angle: { min: opts.angle?.[0] ?? 0, max: opts.angle?.[1] ?? 360 },
    lifespan: { min: m.vie[0], max: m.vie[1] },
    gravityY: m.gravite,
    scale: { start: 1.8, end: 0.3 },
    alpha: { start: 1, end: 0 },
    tint: m.teintes.slice(0, 3),
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  });
  e.setDepth(PROFONDEUR + 1);
  e.timeScale = echelleDuTemps(scene);
  e.explode(n, x, y);
  scene.time.delayedCall(m.vie[1] + 60, () => e.destroy());
}

/** Un halo qui gonfle puis s’efface. */
function eclat(scene: Phaser.Scene, x: number, y: number, teinte: number, taille: number, duree = 180): void {
  const h = scene.add.image(x, y, 'px-halo').setBlendMode(Phaser.BlendModes.ADD).setTint(teinte).setDepth(PROFONDEUR).setScale(taille * 0.9);
  scene.tweens.add({ targets: h, scale: taille * 2.6, alpha: { from: 1, to: 0 }, duration: duree, ease: 'Cubic.easeOut', onComplete: () => h.destroy() });
}

/** Une onde de choc : un anneau de pixels qui s’élargit en s’aplatissant. */
function onde(scene: Phaser.Scene, x: number, y: number, teinte: number, rayon: number, duree = 220): void {
  const g = scene.add.graphics().setDepth(PROFONDEUR).setBlendMode(Phaser.BlendModes.ADD);
  const etat = { t: 0 };
  scene.tweens.add({
    targets: etat,
    t: 1,
    duration: duree,
    ease: 'Cubic.easeOut',
    onUpdate: () => {
      const r = 3 + rayon * etat.t;
      g.clear();
      g.lineStyle(Math.max(1, 4 * (1 - etat.t)), teinte, 1 - etat.t);
      g.strokeEllipse(x, y, r * 2, r * 1.3);
    },
    onComplete: () => g.destroy(),
  });
}

/** L’éclat de départ : la créature lâche son coup. */
export function departDeCoup(scene: Phaser.Scene, x: number, y: number, el: ElementDeCoup, sens: number): void {
  const m = MATIERES[el];
  const e = elementDePlanche(el);
  jouerCoup(scene, `depart-${e}`, `coup-projectile-${e}`, x, y, [sens > 0 ? 0.25 : 0.75, 0.5], 0.3, sens < 0);
  eclat(scene, x, y, m.teintes[1]!, 0.5, 120);
  gerbe(scene, x, y, el, 4, { angle: sens > 0 ? [-35, 35] : [145, 215], force: 0.8 });
}

/**
 * Le vol d’un projectile, d’un point à un autre, sur une courbe. La promesse se
 * résout à l’arrivée. La foudre ne vole pas : elle zèbre l’écran d’un coup.
 */
export function volDeCoup(scene: Phaser.Scene, de: { x: number; y: number }, vers: { x: number; y: number }, el: ElementDeCoup, duree: number, delai = 0): Promise<void> {
  const m = MATIERES[el];
  const e = elementDePlanche(el);
  return new Promise((fini) => {
    scene.time.delayedCall(delai, () => {
      // un halo doux sous le projectile dessiné, qui éclaire le sol au passage
      const halo = scene.add.image(de.x, de.y, 'px-halo').setBlendMode(Phaser.BlendModes.ADD).setTint(m.teintes[2]!).setScale(1.1, 0.8).setAlpha(0.7).setDepth(PROFONDEUR + 1);
      const projectile = scene.add.sprite(de.x, de.y, `coup-projectile-${e}`, 0).setOrigin(...TETE[el]!).setScale(0.36).setBlendMode(Phaser.BlendModes.ADD).setDepth(PROFONDEUR + 2);
      projectile.anims.timeScale = scene.time.timeScale;
      projectile.play(`vol-${e}`);
      const tourne = el !== 'seve';
      const traine = scene.add.particles(0, 0, el === 'seve' ? 'px-croix' : 'px-point', {
        speed: { min: 2, max: el === 'seve' ? 18 : 10 },
        lifespan: { min: 60, max: el === 'seve' ? 240 : 140 },
        gravityY: m.gravite * 0.4,
        scale: { start: el === 'seve' ? 1.2 : 1.6, end: 0.2 },
        alpha: { start: 0.9, end: 0 },
        tint: m.teintes.slice(0, 3),
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      });
      traine.setDepth(PROFONDEUR + 1);
      traine.timeScale = echelleDuTemps(scene);

      const haut = Math.min(de.y, vers.y) - m.courbe;
      const ctrl = { x: (de.x + vers.x) / 2, y: haut };
      const etat = { t: 0 };
      let avant = { x: de.x, y: de.y };
      // à gauche, la planche (tournée vers la droite) se retourne au lieu de pivoter d’un demi-tour
      const versLaGauche = vers.x < de.x;
      projectile.setFlipX(versLaGauche).setOrigin(versLaGauche ? 1 - TETE[el]![0] : TETE[el]![0], TETE[el]![1]);
      scene.tweens.add({
        targets: etat,
        t: 1,
        duration: duree,
        ease: 'Sine.easeIn',
        onUpdate: () => {
          const t = etat.t;
          const u = 1 - t;
          const x = u * u * de.x + 2 * u * t * ctrl.x + t * t * vers.x;
          const y = u * u * de.y + 2 * u * t * ctrl.y + t * t * vers.y;
          projectile.setPosition(x, y);
          halo.setPosition(x, y);
          if (tourne) {
            const a = Math.atan2(y - avant.y, x - avant.x);
            projectile.setRotation(versLaGauche ? a - Math.PI : a);
          }
          // des étincelles semées entre deux images, derrière la tête
          const d = Math.hypot(x - avant.x, y - avant.y);
          for (let k = 0; k < d; k += 7) traine.emitParticleAt(avant.x + ((x - avant.x) * k) / d + Phaser.Math.Between(-2, 2), avant.y + ((y - avant.y) * k) / d + Phaser.Math.Between(-3, 3), 1);
          avant = { x, y };
        },
        onComplete: () => {
          projectile.destroy();
          halo.destroy();
          scene.time.delayedCall(320, () => traine.destroy());
          fini();
        },
      });
    });
  });
}

/** L’éclair : un trait brisé tiré d’un bloc, qui clignote deux fois. */
function eclair(scene: Phaser.Scene, de: { x: number; y: number }, vers: { x: number; y: number }, delai: number): Promise<void> {
  const m = MATIERES.foudre;
  return new Promise((fini) => {
    scene.time.delayedCall(delai + 40, () => {
      const g = scene.add.graphics().setDepth(PROFONDEUR + 2).setBlendMode(Phaser.BlendModes.ADD);
      const tracer = () => {
        g.clear();
        const n = 7;
        const pts: { x: number; y: number }[] = [de];
        for (let i = 1; i < n; i++) {
          const t = i / n;
          pts.push({ x: de.x + (vers.x - de.x) * t + Phaser.Math.Between(-3, 3), y: de.y + (vers.y - de.y) * t + Phaser.Math.Between(-7, 7) });
        }
        pts.push(vers);
        for (const [l, c, a] of [[6, m.teintes[2]!, 0.5], [3, m.teintes[1]!, 0.9], [1.5, 0xffffff, 1]] as const) {
          g.lineStyle(l, c, a);
          g.beginPath();
          g.moveTo(pts[0]!.x, pts[0]!.y);
          for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
          g.strokePath();
        }
      };
      tracer();
      scene.time.delayedCall(45, () => g.clear());
      scene.time.delayedCall(70, tracer);
      scene.time.delayedCall(140, () => {
        g.destroy();
        fini();
      });
    });
  });
}

/** L’impact d’un coup : la planche de l’élément, un éclair blanc, quelques étincelles. */
export function impactDeCoup(scene: Phaser.Scene, x: number, y: number, el: ElementDeCoup, fort = false): void {
  const m = MATIERES[el];
  const e = elementDePlanche(el);
  const k = fort ? 1.3 : 1;
  jouerCoup(scene, `impact-${e}`, `coup-impact-${e}`, x, y, [0.5, 0.56], 0.38 * k);
  eclat(scene, x, y, 0xffffff, 0.45 * k, 100);
  gerbe(scene, x, y, el, fort ? 12 : 7, { force: k });
  if (fort) onde(scene, x, y + 2, m.teintes[0]!, 28);
  if (el === 'foudre' && fort) {
    for (let i = 0; i < 3; i++) {
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      void eclair(scene, { x, y }, { x: x + Math.cos(a) * 18, y: y + Math.sin(a) * 12 }, i * 30);
    }
  }
}

/**
 * Le coup au contact : un arc de lame qui balaie la cible, ou un coup lourd
 * qui l’écrase (Remparts et Entraveurs).
 */
export function coupAuContact(scene: Phaser.Scene, x: number, y: number, sol: number, el: ElementDeCoup, sens: number, genre: 'lame' | 'lourd', fort = false): void {
  const m = MATIERES[el];
  const k = fort ? 1.3 : 1;
  if (genre === 'lourd') {
    jouerCoup(scene, 'coup-lourd', 'coup-coup-lourd', x, sol + 4, [0.5, 0.8], 0.42 * k);
    eclat(scene, x, y, 0xffffff, 0.6 * k, 110);
    gerbe(scene, x, sol, el, fort ? 12 : 7, { angle: [200, 340], force: 1.1 });
    return;
  }
  // la lame : la planche, teintée de la couleur claire de l’élément, retournée quand on frappe vers la gauche
  jouerCoup(scene, 'entaille', 'coup-entaille', x, y, [sens > 0 ? 0.45 : 0.55, 0.58], 0.42 * k, sens < 0, m.teintes[0]);
  scene.time.delayedCall(60, () => {
    eclat(scene, x, y, m.teintes[0]!, 0.5 * k, 140);
    gerbe(scene, x, y, el, fort ? 12 : 7, { angle: sens > 0 ? [-60, 60] : [120, 240], force: 1.2 });
  });
}

/**
 * Un effet de statut sur une créature : x au milieu, pieds en y, hauteur
 * visible h. Rend le sprite (une boucle reste en place jusqu’à ce qu’on la détruise).
 */
export function effetDeStatut(scene: Phaser.Scene, cle: string, x: number, pieds: number, h: number, retourne = false, teinte?: number): Phaser.GameObjects.Sprite {
  const a = ANIMS_DE_STATUT[cle]!;
  const y = a.lieu === 'sol' ? pieds + 2 : a.lieu === 'corps' ? pieds - h / 2 : pieds - h + 4;
  const echelle = Math.max(0.45, Math.min(0.75, (0.62 * h) / 54)) * (a.taille ?? 1);
  const s = scene.add.sprite(Math.round(x), Math.round(y), `st-${a.planche}`, a.debut).setOrigin(...a.origine).setScale(echelle).setDepth(PROFONDEUR - 2).setBlendMode(Phaser.BlendModes.ADD).setFlipX(retourne);
  if (teinte !== undefined) s.setTint(teinte);
  s.anims.timeScale = scene.time.timeScale;
  if (!a.boucle) s.once('animationcomplete', () => s.destroy());
  s.play(`st-${cle}`);
  return s;
}

/** Un impact seul, à une taille donnée (la Brûlure qui ronge, par exemple). */
export function jouerCoupSur(scene: Phaser.Scene, planche: string, x: number, y: number, echelle: number): void {
  jouerCoup(scene, planche, `coup-${planche}`, x, y, [0.5, 0.56], echelle);
}
