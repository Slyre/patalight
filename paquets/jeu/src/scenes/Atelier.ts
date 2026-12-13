import { creatures, squelettes, type PieceDeSquelette } from '@patalight/donnees';
import Phaser from 'phaser';
import { Bouton, C, cadrer, chargerLesImages, HAUTEUR, hex, panneau, plaque, poserDecor, texte, type Texte } from './commun';
import { eteindre, entrerEnScene, vaciller } from './gestes';
import { composerAvec, regarder, YEUX } from './repos';

/**
 * L’Atelier des créatures (section 9.5), en développement seulement :
 * ?scene=atelier. On choisit une créature, on règle les pièces de son
 * squelette (calques, préréglage, phase, amplitude), la boucle se recompose
 * aussitôt, et l’on rejoue repos, attaque, touché, K.O. et entrée sur le décor
 * de combat. L’empilement est comparé à l’original, et le bloc « squelette »
 * se copie pour la fiche (paquets/donnees/squelettes).
 */

const PRESETS: PieceDeSquelette['preset'][] = ['respiration', 'balancement', 'cisaillement', 'pulsation', 'flottement', 'orbite', 'tremblement'];
const T = 128;

interface Etat {
  id: string;
  calques: number;
  pieces: PieceDeSquelette[];
}

export class Atelier extends Phaser.Scene {
  private n = 0;
  private reglage!: Etat;
  private sprite!: Phaser.GameObjects.Sprite;
  private petit!: Phaser.GameObjects.Sprite;
  private dy = 0;
  private dx = 0;
  private interface: { detruire: () => void }[] = [];
  private objets: Phaser.GameObjects.GameObject[] = [];
  private comparaison?: Phaser.GameObjects.Image;
  private message?: Texte;

  constructor() {
    super('atelier');
  }

  preload(): void {
    chargerLesImages(this);
  }

  create(): void {
    cadrer(this);
    poserDecor(this, 3);
    this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.35).setOrigin(0, 0).setDepth(20);
    this.choisir(0);
  }

  override update(): void {
    if (this.sprite?.active) this.sprite.setPosition(170 + this.dx * 2, 262 + this.dy * 2);
    if (this.petit?.active) this.petit.setPosition(282 - this.dx, 262 + this.dy);
  }

  private choisir(n: number): void {
    const ids = creatures.filter((c) => squelettes[c.id]).map((c) => c.id);
    this.n = (n + ids.length) % ids.length;
    const id = ids[this.n]!;
    const s = squelettes[id]!;
    this.reglage = { id, calques: s.calques, pieces: s.pieces.map((p) => ({ ...p, calque: [...p.calque] })) };
    this.redessiner();
  }

  /** La boucle recomposée avec le réglage courant, puis tout l’écran. */
  private redessiner(): void {
    const { id } = this.reglage;
    const cle = `atelier-${id}`;
    composerAvec(this, id, this.reglage, cle);
    this.objets.forEach((o) => o.destroy());
    this.interface.forEach((b) => b.detruire());
    this.objets = [];
    this.interface = [];
    this.comparaison = undefined;
    this.dx = 0;
    this.dy = 0;
    const fiche = creatures.find((c) => c.id === id)!;

    // la créature à l’échelle 2, et à l’échelle 1 telle qu’en combat (côté adversaire, retournée)
    this.sprite = this.add.sprite(170, 262, cle, 0).setOrigin(0.5, 112 / T).setScale(2).setDepth(300);
    this.sprite.play(cle);
    this.petit = this.add.sprite(282, 262, cle, 0).setOrigin(0.5, 112 / T).setDepth(300).setFlipX(true);
    this.petit.play(cle);
    this.objets.push(this.sprite, this.petit);

    // en haut : le nom, et les flèches entre créatures
    const titre = plaque(this, 320, 6, `Atelier · ${fiche.nom} (${id})`);
    this.objets.push(titre.fond, titre.texte);
    this.bouton(250, 28, 22, 18, '<', () => this.choisir(this.n - 1));
    this.bouton(368, 28, 22, 18, '>', () => this.choisir(this.n + 1));

    // à droite : les pièces du squelette
    this.objets.push(panneau(this, 330, 52, 300, 196));
    this.objets.push(texte(this, 340, 60, `${this.reglage.calques} calques · ${this.reglage.pieces.length} pièces`, { couleur: C.parchemin[1]!, police: 'etiquette' }).setDepth(1002));
    this.reglage.pieces.forEach((p, i) => this.lignePiece(p, i, 76 + i * 20));
    if (this.reglage.pieces.length < 8) this.bouton(340, 76 + this.reglage.pieces.length * 20, 70, 16, '+ pièce', () => this.modifier(() => this.reglage.pieces.push({ calque: [1], preset: 'respiration' })));

    // en bas : les gestes à rejouer
    const gestes: [string, () => void][] = [
      ['Attaque', () => this.attaque()],
      ['Touché', () => this.touche()],
      ['K.O.', () => void this.ko()],
      ['Entrée', () => void entrerEnScene(this, this.sprite, undefined, fiche.element, HAUTEUR[id]! * 2)],
    ];
    if (YEUX[id]) gestes.push(['Cligner', () => regarder(this.sprite, id, 'ferme', 130)]);
    gestes.forEach(([nom, f], i) => this.bouton(16 + i * 62, 300, 58, 20, nom, f));
    this.bouton(16, 326, 120, 20, 'Comparer', () => this.comparer());
    this.bouton(142, 326, 120, 20, 'Copier le squelette', () => void this.copier());
    this.bouton(268, 326, 80, 20, 'Rétablir', () => this.choisir(this.n));

    // la liste de contrôle (6.6) : ce qui se vérifie ici
    const ecart = this.ecartALOriginal();
    const controles = [
      `${this.reglage.calques <= 5 ? 'oui' : 'NON'} · cinq calques au plus`,
      `${ecart === 0 ? 'oui' : `NON (${ecart} px)`} · empilement identique à l’original`,
      `${YEUX[id] ? 'oui · yeux fermé et touché' : fiche.famille === 'mechas' ? 'NON · yeux manquants' : 'oui · aucun œil (vivant)'}`,
    ];
    this.objets.push(panneau(this, 360, 256, 270, 64));
    controles.forEach((c, i) => this.objets.push(texte(this, 370, 266 + i * 14, c, { couleur: c.startsWith('NON') ? C.aube[3]! : C.parchemin[2]!, police: 'etiquette' }).setDepth(1002)));
    this.message = texte(this, 370, 340, '', { couleur: C.braise[4]!, police: 'etiquette' }).setDepth(1002);
    this.objets.push(this.message);
  }

  private bouton(x: number, y: number, l: number, h: number, contenu: string, agir: () => void): Bouton {
    const b = new Bouton(this, x, y, l, h, contenu, agir, 'sombre', 'etiquette');
    this.interface.push(b);
    return b;
  }

  private modifier(f: () => void): void {
    f();
    this.redessiner();
  }

  /** Une pièce : ses calques (cases à cocher), son préréglage, sa phase, son amplitude. */
  private lignePiece(p: PieceDeSquelette, i: number, y: number): void {
    for (let k = 1; k <= this.reglage.calques; k++) {
      const pris = p.calque.includes(k);
      this.bouton(340 + (k - 1) * 15, y, 14, 16, pris ? String(k) : '·', () =>
        this.modifier(() => {
          p.calque = pris ? p.calque.filter((c) => c !== k) : [...p.calque, k].sort();
          if (p.calque.length === 0) p.calque = [k];
        }),
      );
    }
    const x = 340 + 5 * 15 + 4;
    this.bouton(x, y, 78, 16, p.preset, () => this.modifier(() => (p.preset = PRESETS[(PRESETS.indexOf(p.preset) + 1) % PRESETS.length]!)));
    this.bouton(x + 82, y, 14, 16, '-', () => this.modifier(() => (p.phase = Math.round(((p.phase ?? 0) - 0.4) * 10) / 10)));
    this.objets.push(texte(this, x + 112, y + 8, `ph ${(p.phase ?? 0).toFixed(1)}`, { couleur: C.parchemin[2]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002));
    this.bouton(x + 128, y, 14, 16, '+', () => this.modifier(() => (p.phase = Math.round(((p.phase ?? 0) + 0.4) * 10) / 10)));
    this.bouton(x + 146, y, 30, 16, `a${p.amplitude ?? 1}`, () => this.modifier(() => (p.amplitude = ((p.amplitude ?? 1) % 3) + 1)));
    this.bouton(x + 180, y, 14, 16, 'x', () => this.modifier(() => this.reglage.pieces.splice(i, 1)));
  }

  /** Combien de pixels de la première image diffèrent du sprite d’origine (alpha et couleur). */
  private ecartALOriginal(): number {
    const { id } = this.reglage;
    const lire = (cle: string, frame?: string): Uint8ClampedArray | undefined => {
      if (!this.textures.exists(cle)) return undefined;
      const f = this.textures.getFrame(cle, frame);
      const c = document.createElement('canvas');
      c.width = T;
      c.height = T;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, T, T, 0, 0, T, T);
      return ctx.getImageData(0, 0, T, T).data;
    };
    // sans décalage : on compose une image où aucun préréglage ne bouge
    composerAvec(this, id, { calques: this.reglage.calques, pieces: [] }, `atelier-fixe-${id}`);
    const a = lire(`atelier-fixe-${id}`, '0');
    const b = lire(`creature-${id}`);
    if (!a || !b) return -1;
    let n = 0;
    for (let i = 0; i < a.length; i += 4) {
      const va = a[i + 3]! > 0;
      const vb = b[i + 3]! > 0;
      if (va !== vb || (va && (Math.abs(a[i]! - b[i]!) > 8 || Math.abs(a[i + 1]! - b[i + 1]!) > 8 || Math.abs(a[i + 2]! - b[i + 2]!) > 8))) n++;
    }
    return n;
  }

  /** Le sprite d’origine en rouge par-dessus : ce qui dépasse se voit. */
  private comparer(): void {
    if (this.comparaison) {
      this.comparaison.destroy();
      this.comparaison = undefined;
      return;
    }
    this.comparaison = this.add.image(170, 262, `creature-${this.reglage.id}`).setOrigin(0.5, 112 / T).setScale(2).setDepth(301).setTint(0xe1627c).setTintMode(Phaser.TintModes.FILL).setAlpha(0.45);
    this.objets.push(this.comparaison);
  }

  private async copier(): Promise<void> {
    const { calques, pieces } = this.reglage;
    const json = `"${this.reglage.id}": ${JSON.stringify({ calques, pieces })}`;
    try {
      await navigator.clipboard.writeText(json);
      this.message?.setText('Squelette copié : à coller dans squelettes/lots-1-2.json');
    } catch {
      console.info(json);
      this.message?.setText('Presse-papiers refusé : le squelette est dans la console');
    }
  }

  // ————————————————————————— les gestes de la section 6.5

  private attaque(): void {
    const id = this.reglage.id;
    const cle = `atelier-${id}`;
    // recul de 2 px, élan de 12 px dans la pose de combat, arrêt sur image, retour (400 ms)
    this.tweens.chain({
      targets: this,
      tweens: [
        { dx: 2, duration: 60 },
        {
          dx: -12,
          duration: 120,
          ease: 'Quad.easeIn',
          onStart: () => {
            if (this.textures.exists(`pose-${id}`)) {
              this.sprite.anims.stop();
              this.sprite.setTexture(`pose-${id}`);
            }
          },
        },
        { dx: -12, duration: 60 },
        { dx: 0, duration: 160, ease: 'Quad.easeOut', onComplete: () => this.sprite.play(cle) },
      ],
    });
  }

  private touche(): void {
    const id = this.reglage.id;
    const fiche = creatures.find((c) => c.id === id)!;
    this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(70, () => this.sprite.clearTint());
    this.tweens.add({ targets: this, dx: 2, duration: 50, yoyo: true });
    if (fiche.famille === 'mechas') regarder(this.sprite, id, 'touche', 300);
    else vaciller(this, this.sprite);
  }

  private async ko(): Promise<void> {
    await eteindre(this, this.sprite, undefined, (dy, duree) => this.tweens.add({ targets: this, dy, duration: duree }));
    this.time.delayedCall(500, () => {
      this.dy = 0;
      this.sprite.setAlpha(1).clearTint();
    });
  }
}
