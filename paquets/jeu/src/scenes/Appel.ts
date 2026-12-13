import Phaser from 'phaser';
import { habiller, texteFixe } from './apparence';
import type { Apparence } from '../variantes';
import { groupe, partsArrondies } from '../textes';
import { APPEL, BONUS_PAR_PALIER, RARETES, tauxAvecGaranties, garantiesActives, lancerLAppel, peutAppeler, prochainesGaranties, remplirLaReserve, type Rarete, type Revelation } from '@patalight/coeur';
import { creatures, equilibrage } from '@patalight/donnees';
import { poolDeLAppel } from '../creatures';
import { etat } from '../etat';
import { pharesOuverts } from '../deblocages';
import { sauver } from '../persistance';
import { jouer } from '../sons';
import { affichage, net } from '../echelle';
import { Bouton, C, creerAnimations, fenetreOuverte, MOUVEMENT_REDUIT, portrait, cadrer, chargerLesImages, direAuLecteur, entrerParVolet, faireArriver, hex, panneau, plaque, poserDecor, poserOnglets, quitterVers, texte, type Texte } from './commun';

/**
 * L’Appel (sections 4.8 et 7.3). Aucun code de casino : ni roue, ni rouleaux,
 * ni cartes qu’on retourne. On allume le Fanal du ponton, une lueur approche
 * sur l’eau, sa couleur dit la rareté, puis la créature se dessine : sa lueur
 * d’abord, son corps ensuite. Les taux et les garanties restent affichés.
 *
 * Le Fanal est la lanterne du décor du marais, redessinée en huit images qui
 * s’allument (étape 31) ; les lueurs et la colonne d’apparition viennent aussi
 * de l’étape 31. Les lueurs sont lissées : une exception au pixel net, comme
 * les autres lumières posées en mode additif.
 */

/** Les couleurs des quatre raretés : fer, azur, améthyste, or (comme les cadres du kit). */
export const COULEUR_DE_RARETE: Record<Rarete, string> = { commune: '#d8dce2', rare: '#46c7df', epique: '#a98cf0', legendaire: '#f8b83a' };
export const NOM_DE_RARETE: Record<Rarete, string> = { commune: 'Commune', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire' };
const RANG: Record<Rarete, number> = { commune: 0, rare: 1, epique: 2, legendaire: 3 };
const ABREGE: Record<Rarete, string> = { commune: 'Commune', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire' };

/** Le Fanal : la lanterne pendue au poteau du ponton, dans le décor du marais (son verre, puis le coin de son image). */
const FANAL = { x: 572, y: 158 };
const FANAL_IMG = { x: 554, y: 126 };
/** D’où vient la lueur (le fond du marais) et où se pose la créature (le ponton). */
const LOIN = { x: 300, y: 204 };
const PONTON = { x: 320, y: 292 };
const BAS = { y: 298, h: 54 };
const ELEMENTS = ['braise', 'onde', 'seve', 'foudre'] as const;
type Element = (typeof ELEMENTS)[number];
/** Tous les éléments, puis chacun des quatre Phares, dans l’ordre de la touche P. */
const PHARES: (Element | null)[] = [null, ...ELEMENTS];
const NOM_DE_L_ELEMENT: Record<Element, string> = { braise: 'la Braise', onde: 'l’Onde', seve: 'la Sève', foudre: 'la Foudre' };
const LES_RARETES: Record<Rarete, string> = { commune: 'les Communes', rare: 'les Rares', epique: 'les Épiques', legendaire: 'les Légendaires' };

export class Appel extends Phaser.Scene {
  private parti = false;
  private animerDecor: (t: number) => void = () => undefined;
  private cireTexte!: Texte;
  private garantieTexte!: Texte;
  private varianteTexte!: Texte;
  private aideTexte!: Texte;
  private b1!: Bouton;
  private b10!: Bouton;
  /** Le Phare d’élément visé (étape U) : il dure le temps de la partie ouverte, comme un réglage de l’écran. */
  private static phare: Element | null = null;
  private phares: Phaser.GameObjects.GameObject[] = [];
  private halo!: Phaser.GameObjects.Graphics;
  private fanal!: Phaser.GameObjects.Sprite;
  /** Une révélation en cours : les boutons attendent, un appui accélère. */
  private enCours = false;
  private presse = false;
  /** « Tout révéler » : chaque venue qui reste passe aussitôt. */
  private toutReveler = false;
  private boutonTout?: Bouton;
  /** Ce que montrent les compteurs pendant la révélation : la partie d’avant, prix payé. */
  private affichee?: typeof etat.partie;
  private scene10: Phaser.GameObjects.GameObject[] = [];
  private fenetre: Phaser.GameObjects.GameObject[] = [];
  private boutonsFenetre: Bouton[] = [];

  constructor() {
    super('appel');
  }

  init(): void {
    this.parti = false;
    this.enCours = false;
    this.presse = false;
    this.toutReveler = false;
    this.affichee = undefined;
    this.boutonTout = undefined;
    this.scene10 = [];
    this.fenetre = [];
    this.boutonsFenetre = [];
  }

  preload(): void {
    chargerLesImages(this);
    for (const r of ['commune', 'rare', 'epique', 'legendaire']) this.load.image(`kit-cadre-${r}`, `combat/kit/cadre-${r}.png`);
    // étape 31 : la lanterne du ponton qui s’allume, et les lueurs sur l’eau (une rangée par rareté)
    this.load.spritesheet('fx-fanal', 'combat/lanterne/fanal.png', { frameWidth: 34, frameHeight: 58 });
    this.load.spritesheet('fx-lueurs', 'combat/effets-animes/lueurs.png', { frameWidth: 80, frameHeight: 90 });
  }

  create(): void {
    this.input.enabled = true;
    cadrer(this);
    const decor = poserDecor(this, 11, 'marais');
    this.animerDecor = decor.animer;
    this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.3).setOrigin(0, 0).setDepth(500);
    // le Fanal : la lanterne du décor, redessinée par-dessus pour s’allumer (étape 31), et sa lueur
    this.halo = this.add.graphics().setDepth(902).setBlendMode(Phaser.BlendModes.ADD);
    creerAnimations(this);
    if (!this.anims.exists('fanal-allume')) {
      this.anims.create({ key: 'fanal-allume', frames: this.anims.generateFrameNumbers('fx-fanal', { start: 0, end: 7 }), frameRate: 14 });
      this.anims.create({ key: 'fanal-eteint', frames: this.anims.generateFrameNumbers('fx-fanal', { frames: [7, 6, 5, 4, 3, 2, 1, 0] }), frameRate: 10 });
      RARETES.forEach((r, i) => {
        this.anims.create({ key: `lueur-${r}`, frames: this.anims.generateFrameNumbers('fx-lueurs', { start: i * 8, end: i * 8 + 7 }), frameRate: 10, repeat: -1 });
      });
      this.textures.get('fx-lueurs').setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    // le décor est décalé de sa marge (8 px) : la lanterne du ponton est en (562, 126) sur le calque
    this.fanal = this.add.sprite(FANAL_IMG.x, FANAL_IMG.y, 'fx-fanal', 0).setOrigin(0, 0).setDepth(901);

    poserOnglets(this, 'appel', (cle) => this.aller(cle));

    panneau(this, 8, 8, 128, 22);
    // la Cire : le nombre, puis sa bougie (comme la Lueur et sa goutte sur la Route)
    texte(this, 18, 19, 'Cire', { couleur: C.parchemin[1]!, police: 'nom' }, [0, 0.5]).setDepth(1002);
    this.cireTexte = texte(this, 114, 19, '', { couleur: C.parchemin[2]!, police: 'gros' }, [1, 0.5]).setDepth(1002);
    this.add.image(123, 19, 'monnaie-cire').setScale(net(0.7)).setDepth(1002);
    new Bouton(this, 142, 8, 54, 22, 'Taux', () => this.ouvrirLesTaux(), 'sombre', 'nom');
    // les Phares d’élément (section 4.8), après le dernier Gardien : quatre lanternes, la visée allumée
    if (pharesOuverts(etat.partie.franchies)) this.poserLesPhares();
    else Appel.phare = null;

    panneau(this, 8, BAS.y, 624, BAS.h, 'panneau-grand');
    this.garantieTexte = texte(this, 22, BAS.y + 17, '', { couleur: C.parchemin[2]!, police: 'nom' }, [0, 0.5]).setDepth(1002);
    this.varianteTexte = texte(this, 22, BAS.y + 36, '', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002);
    this.aideTexte = texte(this, 356, BAS.y + 36, '', { couleur: C.parchemin[1]!, police: 'etiquette' }, [1, 0.5]).setDepth(1002);
    this.b1 = new Bouton(this, 368, BAS.y + 11, 124, 32, '', () => this.appeler(1));
    this.b10 = new Bouton(this, 498, BAS.y + 11, 124, 32, '', () => this.appeler(10));
    this.majCompteurs();
    // les taux du jour se calculent une fois ici (mis en cache) : la fenêtre des taux s’ouvre sans attendre
    tauxAvecGaranties(poolDeLAppel());

    // un appui n’importe où pendant une révélation la presse
    this.input.on('pointerdown', () => {
      if (this.enCours) this.presse = true;
    });
    // au clavier : A appelle une fois, D dix fois, T ouvre les taux ; Espace ou Entrée pressent une révélation
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      // derrière les Réglages, Échap ne fait que les fermer (ils ont leur propre écoute)
      if (fenetreOuverte(this) && this.fenetre.length === 0) return;
      if (this.enCours && (e.key === ' ' || e.key === 'Enter')) this.presse = true;
      else if (e.key === 'Escape') this.enCours ? this.revelerTout() : this.fermerLaFenetre();
      // une touche maintenue ne relance pas d’Appel, et rien ne part derrière les Réglages
      else if (e.repeat || (fenetreOuverte(this) && this.fenetre.length === 0)) return;
      else if (k === 'a' && !this.enCours && this.fenetre.length === 0) this.b1.declencher();
      else if (k === 'd' && !this.enCours && this.fenetre.length === 0) this.b10.declencher();
      else if (k === 't') this.fenetre.length > 0 ? this.fermerLaFenetre() : this.ouvrirLesTaux();
      else if (k === 'p' && !this.enCours && this.fenetre.length === 0 && pharesOuverts(etat.partie.franchies)) this.choisirLePhare(PHARES[(PHARES.indexOf(Appel.phare) + 1) % PHARES.length]!);
    });

    entrerParVolet(this);
    faireArriver(this);
    direAuLecteur(`Appel. ${Math.floor(etat.partie.cire)} Cire. ${this.garantieTexte.text}`);
  }

  override update(temps: number, delta: number): void {
    this.animerDecor(temps);
    // la Réserve se remplit ici aussi : en ligne, partout pareil
    etat.partie = remplirLaReserve(etat.partie, delta, equilibrage.economie);
    if (!this.enCours) this.dessinerHalo(MOUVEMENT_REDUIT ? 0.35 : 0.35 + 0.1 * Math.sin(temps / 420), C.parchemin[2]!);
  }

  private dessinerHalo(force: number, couleur: string): void {
    const g = this.halo.clear();
    // des disques très pâles empilés : un halo doux, sans bord net
    for (let i = 0; i < 7; i++) {
      g.fillStyle(hex(couleur), 0.045 * force);
      g.fillCircle(FANAL.x, FANAL.y, (6 + i * 4) * (0.8 + force * 0.3));
    }
  }

  /**
   * Les compteurs. Pendant une révélation, ils montrent la partie d’avant l’Appel, prix payé (`this.affichee`) :
   * la Cire gagnée et les garanties remises à zéro ne se voient qu’une fois tout révélé (sinon, elles éventent le résultat).
   */
  private majCompteurs(): void {
    const p = this.affichee ?? etat.partie;
    this.cireTexte.setText(groupe(p.cire));
    const pool = poolDeLAppel();
    const actives = garantiesActives(pool);
    const g = prochainesGaranties(p.appels);
    const morceaux: string[] = [];
    if (actives.epique) morceaux.push(g.epique <= 1 ? 'Épique garanti au prochain Appel' : `Épique garanti dans ${g.epique} Appels`);
    if (actives.legendaire) morceaux.push(g.legendaire <= 1 ? 'Légendaire garanti au prochain Appel' : `Légendaire garanti dans ${g.legendaire} Appels`);
    if (morceaux.length === 0) morceaux.push('Les garanties s’éveilleront avec les premières Épiques');
    this.garantieTexte.setText(morceaux.join('    '));
    // sans de quoi appeler, on dit où trouver la Cire
    this.aideTexte?.setText(this.enCours ? (this.boutonTout ? 'Espace : plus vite · Échap : tout révéler' : 'Espace ou appui : plus vite') : peutAppeler(p, 1) ? 'Clavier : A ×1 · D ×10 · T taux · 1 à 4 onglets · R Réglages' : 'Cire : primes d’étape, Réserve (15 par heure), découvertes');
    this.aideTexte?.setY(BAS.y + 36);
    this.varianteTexte.setText(`Variante garantie dans ${g.variante} Appel${g.variante > 1 ? 's' : ''} · ${p.appels.total} Appel${p.appels.total > 1 ? 's' : ''} au total`);
    const pret = !this.enCours;
    this.b1.activer(pret && peutAppeler(p, 1), `Appeler ×1|${APPEL.prix} Cire`);
    this.b10.activer(pret && peutAppeler(p, 10), `Appeler ×10|${groupe(APPEL.prixDix)} Cire`);
  }

  private aller(cle: string): void {
    if (this.parti || this.enCours) return;
    this.parti = true;
    jouer('onglet');
    quitterVers(this, cle);
  }

  // ————————————————————————— l’Appel

  /** Les quatre Phares, en haut : une lanterne par élément (étape 47), allumée si c’est elle qu’on vise. */
  private poserLesPhares(): void {
    this.phares.forEach((o) => o.destroy());
    this.phares = [];
    const x0 = 204;
    this.phares.push(panneau(this, x0, 8, 158, 40).setDepth(1001));
    this.phares.push(texte(this, x0 + 8, 19, 'Phare (P)', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002));
    const nom = Appel.phare ? `de ${NOM_DE_L_ELEMENT[Appel.phare]}` : 'tous les éléments';
    this.phares.push(texte(this, x0 + 8, 33, nom, { couleur: Appel.phare ? C.braise[4]! : C.parchemin[2]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002));
    ELEMENTS.forEach((el, k) => {
      const allume = Appel.phare === el;
      const img = this.add.sprite(x0 + 88 + k * 18, 27, 'lk-phares', k + (allume ? 4 : 0)).setScale(net(0.5)).setDepth(1002).setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => this.choisirLePhare(allume ? null : el));
      this.phares.push(img);
    });
  }

  private choisirLePhare(el: Element | null): void {
    if (this.enCours) return;
    Appel.phare = el;
    jouer('clic');
    this.poserLesPhares();
    if (!el) return direAuLecteur('Phare : tous les éléments.');
    const manque = RARETES.filter((r) => !creatures.some((c) => c.element === el && c.rarete === r)).map((r) => LES_RARETES[r]);
    direAuLecteur(`Phare de ${NOM_DE_L_ELEMENT[el]} : mêmes taux ; la créature vient de cet élément${manque.length ? `, sauf pour ${manque.join(' et ')}, qui viennent de tout le Registre` : ''}. P pour changer.`);
  }

  private appeler(nombre: 1 | 10): void {
    if (this.enCours || !peutAppeler(etat.partie, nombre)) return;
    this.fermerLaFenetre();
    this.viderLeResume();
    // un Phare d’élément : mêmes taux, la créature vient de son élément quand sa rareté y en a une
    const prefere = Appel.phare ? new Set(creatures.filter((c) => c.element === Appel.phare).map((c) => c.id)) : undefined;
    const avant = etat.partie;
    const r = lancerLAppel(etat.partie, poolDeLAppel(), nombre, prefere);
    etat.partie = r.etat;
    // l’Appel est écrit tout de suite : fermer l’onglet pendant la révélation ne perd rien
    sauver();
    this.enCours = true;
    this.toutReveler = false;
    this.affichee = { ...avant, cire: avant.cire - (nombre === 10 ? APPEL.prixDix : APPEL.prix) };
    // un ×10 se passe d’un geste : « Tout révéler » (ou Échap), et le rang des dix arrive aussitôt
    if (nombre === 10) this.boutonTout = new Bouton(this, 560, 48, 70, 18, 'Tout révéler', () => this.revelerTout(), 'petit', 'etiquette');
    this.majCompteurs();
    void this.reveler(r.revelations, r.cireGagnee).then(() => {
      this.enCours = false;
      this.affichee = undefined;
      this.boutonTout?.detruire();
      this.boutonTout = undefined;
      this.majCompteurs();
    });
  }

  /** Tout révéler : les venues qui restent passent d’un coup, le rang des dix paraît. */
  private revelerTout(): void {
    if (!this.enCours) return;
    this.toutReveler = true;
    this.presse = true;
    this.boutonTout?.activer(false, 'Tout révéler');
  }

  private async reveler(revelations: Revelation[], cireGagnee: number): Promise<void> {
    jouer('fanal');
    // on allume le Fanal : la mèche prend, le verre se remplit d’or
    if (MOUVEMENT_REDUIT) this.fanal.setFrame(7);
    else this.fanal.play('fanal-allume');
    await this.animer(MOUVEMENT_REDUIT ? 120 : 560, (k) => this.dessinerHalo(0.45 + k * 0.9, C.braise[4]!));
    for (let i = 0; i < revelations.length; i++) {
      this.presse = this.toutReveler;
      await this.uneRevelation(revelations[i]!, i, revelations.length);
    }
    if (revelations.length > 1) {
      // la dixième reste à l’écran le temps d’être vue (c’est souvent elle que la garantie amène), puis le rang des dix
      this.presse = this.toutReveler;
      await this.attendre(900, true);
      this.montrerLeResume(revelations, cireGagnee);
    }
    direAuLecteur(this.bilan(revelations, cireGagnee));
    // le Fanal se rendort doucement
    if (MOUVEMENT_REDUIT) this.fanal.setFrame(0);
    else this.fanal.play('fanal-eteint');
  }

  /** Le bilan dit au lecteur d’écran : une phrase par Appel, et pour ×10 un seul résumé. */
  private bilan(revelations: Revelation[], cireGagnee: number): string {
    const nom = (r: Revelation) => creatures.find((c) => c.id === r.id)!.nom;
    const solde = `Il te reste ${Math.floor(etat.partie.cire)} Cire.`;
    if (revelations.length === 1) {
      const r = revelations[0]!;
      return `${nom(r)}, ${NOM_DE_RARETE[r.rarete]}${r.garantie === 'epique' || r.garantie === 'legendaire' ? ', par la garantie' : ''}. ${this.gainEnMots(r)}${r.variante ? ` Variante ${r.variante === 'prisme' ? 'Prisme' : 'Autre-lueur'}.` : ''}${r.palier ? ` Palier du Registre : ${r.palier} Cire.` : ''} ${solde}`;
    }
    const nouvelles = revelations.filter((r) => r.gain.type === 'nouvelle').map(nom);
    const eclats = revelations.filter((r) => r.gain.type === 'eclat').length;
    const hautes = revelations.filter((r) => RANG[r.rarete] >= 2).map((r) => `${nom(r)} (${NOM_DE_RARETE[r.rarete]})`);
    const variantes = revelations.filter((r) => r.variante).map(nom);
    return [
      `Dix venues : ${nouvelles.length} nouvelle${nouvelles.length > 1 ? 's' : ''}${nouvelles.length ? ` (${nouvelles.join(', ')})` : ''}, ${eclats} Éclat${eclats > 1 ? 's' : ''}.`,
      hautes.length ? `Dont ${hautes.join(', ')}.` : '',
      variantes.length ? `Variantes : ${variantes.join(', ')}.` : '',
      cireGagnee > 0 ? `+${cireGagnee} Cire${revelations.some((r) => r.palier) ? `, dont ${revelations.reduce((t, r) => t + (r.palier ?? 0), 0)} ${revelations.filter((r) => r.palier).length > 1 ? 'des paliers' : 'du palier'} du Registre` : ''}.` : '',
      solde,
    ].filter(Boolean).join(' ');
  }

  private gainEnMots(r: Revelation): string {
    const d = creatures.find((c) => c.id === r.id)!;
    return r.gain.type === 'nouvelle' ? 'Nouvelle au Registre !' : r.gain.type === 'eclat' ? `+1 Éclat de ${d.nom}` : `+${r.gain.cire} Cire (Éveil déjà payé)`;
  }

  /** Une révélation : la lueur arrive du fond du marais, se pose sur le ponton, la créature se dessine. */
  private async uneRevelation(r: Revelation, i: number, n: number): Promise<void> {
    const d = creatures.find((c) => c.id === r.id)!;
    const couleur = COULEUR_DE_RARETE[r.rarete];
    const rang = RANG[r.rarete];
    const vite = () => this.presse || MOUVEMENT_REDUIT;
    const objets: Phaser.GameObjects.GameObject[] = [];

    // 1. la lueur approche sur l’eau : petite et lointaine, puis grande ; sa couleur dit déjà la rareté (étape 31)
    const lueur = this.add.sprite(LOIN.x, LOIN.y, 'fx-lueurs', RANG[r.rarete] * 8).setDepth(700).setBlendMode(Phaser.BlendModes.ADD).setOrigin(0.5, 0.42);
    if (!MOUVEMENT_REDUIT) lueur.play(`lueur-${r.rarete}`);
    jouer('approche', rang * 3);
    const echelle = 0.55 + rang * 0.08;
    const duree = vite() ? 120 : n > 1 ? 420 : 1100;
    await this.animer(duree, (k) => {
      // mouvement réduit : la lueur ne traverse pas l’écran, elle s’allume sur place
      const e = MOUVEMENT_REDUIT ? 1 : 1 - (1 - k) ** 2;
      lueur.setPosition(Math.round(LOIN.x + (PONTON.x - LOIN.x) * e), Math.round(LOIN.y + (PONTON.y - 34 - LOIN.y) * e));
      lueur.setScale(0.18 + (echelle - 0.18) * e).setAlpha(MOUVEMENT_REDUIT ? k : 0.7 + 0.3 * e);
      this.dessinerHalo(MOUVEMENT_REDUIT ? 1.1 : 1.1 + 0.2 * Math.sin(k * 12), couleur);
    });

    // 2. la créature se dessine : sa lueur d’abord (silhouette pleine de couleur), son corps ensuite,
    // dans une colonne de lumière teintée de la rareté
    const colonne = this.add.sprite(PONTON.x, PONTON.y + 4, 'fx-apparition').setOrigin(0.5, 0.92).setDepth(712).setBlendMode(Phaser.BlendModes.ADD).setScale(0.75 + rang * 0.1).setTint(hex(couleur));
    if (MOUVEMENT_REDUIT) colonne.setFrame(4).setAlpha(0.6);
    else colonne.play('fx-apparition');
    // à l’échelle 2, en pixels entiers : la venue se voit bien, posée sur les planches du ponton
    const silhouette = this.add.image(PONTON.x, PONTON.y, `creature-${r.id}`).setOrigin(0.5, 111 / 128).setDepth(710).setScale(2);
    silhouette.setTint(hex(couleur)).setTintMode(Phaser.TintModes.FILL).setAlpha(0);
    // une variante se montre telle qu’elle est trouvée : l’Autre-lueur repeinte, le Prisme qui chatoie
    const apparence: Apparence = r.variante ?? 'ordinaire';
    const corps = this.add.sprite(PONTON.x, PONTON.y, texteFixe(this, r.id, apparence)).setOrigin(0.5, 111 / 128).setDepth(711).setScale(2).setAlpha(0);
    if (apparence === 'prisme') habiller(corps, r.id, 'prisme', false);
    objets.push(silhouette, corps);
    jouer('revelation', rang);
    if (rang >= 2 && !MOUVEMENT_REDUIT) this.cameras.main.flash(rang === 3 ? 260 : 160, ...rgb(couleur));
    await this.animer(vite() ? 80 : n > 1 ? 150 : 260, (k) => {
      silhouette.setAlpha(k);
      lueur.setAlpha(1 - k);
    });
    lueur.destroy();
    await this.animer(vite() ? 80 : n > 1 ? 220 : 380, (k) => {
      corps.setAlpha(k);
      silhouette.setAlpha(1 - k);
    });
    silhouette.destroy();
    objets.splice(objets.indexOf(silhouette), 1);
    if (MOUVEMENT_REDUIT) colonne.destroy();
    else colonne.once('animationcomplete', () => colonne.destroy());

    // 3. le cartel : le nom, la rareté, ce que l’exemplaire rapporte
    const gain = this.gainEnMots(r);
    const variante = r.variante === 'prisme' ? '  ·  variante Prisme !' : r.variante === 'autre-lueur' ? '  ·  variante Autre-lueur !' : '';
    const nom = texte(this, PONTON.x, 64, d.nom, { couleur: C.parchemin[2]!, police: 'titre', contour: true }, [0.5, 0.5]).setDepth(720);
    const garantie = r.garantie === 'epique' || r.garantie === 'legendaire' ? ' (garantie)' : '';
    const sous = texte(this, PONTON.x, 84, `${NOM_DE_RARETE[r.rarete]}${garantie}${variante}`, { couleur, police: 'nom', contour: true }, [0.5, 0.5]).setDepth(720);
    const ligne = texte(this, PONTON.x, 100, gain, { couleur: r.gain.type === 'nouvelle' ? C.foudre[4]! : C.parchemin[1]!, police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(720);
    objets.push(nom, sous, ligne);
    if (r.palier > 0) objets.push(texte(this, PONTON.x, 114, `Palier du Registre : +${r.palier} Cire`, { couleur: C.foudre[4]!, police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(720));
    if (n > 1) objets.push(texte(this, 18, 48, `${i + 1} / ${n}`, { couleur: C.parchemin[1]!, police: 'chiffre', contour: true }, [0, 0.5]).setDepth(720));
    // le lecteur d’écran suit chaque venue d’un ×10 (sa zone est un journal : les phrases s’enchaînent), puis le bilan ;
    // « Tout révéler » saute droit au bilan
    if (n > 1 && !this.toutReveler) direAuLecteur(`${i + 1} sur ${n} : ${d.nom}, ${NOM_DE_RARETE[r.rarete]}${r.gain.type === 'nouvelle' ? ', nouvelle' : ''}${r.variante ? ', variante' : ''}.`);

    // la dernière (ou la seule) reste à l’écran jusqu’au prochain geste ; les autres passent d’elles-mêmes
    if (i < n - 1) {
      this.presse = this.toutReveler;
      // un ×10 garde son rythme : une commune déjà vue passe vite, une nouvelle ou une rare s'attarde (audit D40)
      await this.attendre(r.gain.type === 'nouvelle' || RANG[r.rarete] >= 2 || r.variante ? 700 : 280, true);
      await this.animer(this.presse ? 60 : 200, (k) => objets.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha?.(1 - k)));
      objets.forEach((o) => o.destroy());
    } else {
      this.scene10.push(...objets);
    }
  }

  /** Après un Appel ×10 : les dix venues en rang, dans leur cadre de rareté. */
  private montrerLeResume(revelations: Revelation[], cireGagnee: number): void {
    // la dernière révélation laisse sa place au rang des dix
    this.viderLeResume();
    const l = 34;
    const pas = 40;
    const x0 = Math.round(320 - (revelations.length * pas - 6) / 2);
    const y = 200;
    revelations.forEach((r, i) => {
      const x = x0 + i * pas;
      const cadre = this.add.image(x, y, `kit-cadre-${r.rarete}`).setOrigin(0, 0).setDepth(720);
      const s = this.add.image(x + l / 2, y + l / 2, portrait(this, r.id, 28, false, texteFixe(this, r.id, r.variante ?? 'ordinaire'))).setDepth(721).setScale(1 / affichage.facteur);
      // sous le cadre : la rareté en toutes lettres abrégées (pas seulement sa couleur), puis ce que la venue a donné
      const rarete = texte(this, x + l / 2, y + l + 6, ABREGE[r.rarete], { couleur: COULEUR_DE_RARETE[r.rarete], police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(722);
      // une nouvelle venue porte le ruban d’or (étape 32) ; sinon, ce qu’elle a donné
      const gain = r.gain.type === 'eclat' ? '+1 Éclat' : r.gain.type === 'cire' ? `+${r.gain.cire} Cire` : '';
      const marque = r.gain.type === 'nouvelle'
        ? this.add.image(x + l / 2, y + l + 16, 'kit-ruban').setDepth(722)
        : texte(this, x + l / 2, y + l + 16, gain, { couleur: C.parchemin[1]!, police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(722);
      // une variante : une pastille d’or au coin du cadre, avec sa lettre
      const pastille = r.variante ? this.add.rectangle(x + l - 3, y + 3, 11, 11, hex('#1e1620')).setStrokeStyle(1, hex(C.foudre[4]!)).setDepth(723) : undefined;
      const variante = r.variante ? texte(this, x + l - 3, y + 3, r.variante === 'prisme' ? 'P' : 'V', { couleur: C.foudre[4]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(724) : undefined;
      const objets = [cadre, s, rarete, marque, ...(pastille ? [pastille] : []), ...(variante ? [variante] : [])];
      this.scene10.push(...objets);
      if (!MOUVEMENT_REDUIT) {
        objets.forEach((o) => o.setAlpha(0));
        this.tweens.add({ targets: objets, alpha: 1, delay: i * 50, duration: 160 });
      }
    });
    const nouvelles = revelations.filter((r) => r.gain.type === 'nouvelle').length;
    const titre = nouvelles > 0 ? `${nouvelles} nouvelle${nouvelles > 1 ? 's' : ''} au Registre` : 'Aucune nouvelle : des Éclats pour l’Éveil';
    // la Cire gagnée, dite en détail : découvertes, paliers du Registre, Éveils déjà payés (audit : « +400 » pour 6 × 50 sans le palier)
    const paliers = revelations.reduce((t, r) => t + (r.palier ?? 0), 0);
    const decouvertes = revelations.filter((r) => r.gain.type === 'nouvelle').length * APPEL.cireDeDecouverte;
    const reste = cireGagnee - paliers - decouvertes;
    const nPaliers = revelations.filter((r) => r.palier).length;
    const detail = [decouvertes ? `${decouvertes} des nouvelles` : '', paliers ? `${paliers} ${nPaliers > 1 ? 'des paliers' : 'du palier'} du Registre` : '', reste > 0 ? `${reste} des Éveils complets` : ''].filter(Boolean);
    const t = texte(this, 320, 178, cireGagnee > 0 ? `${titre} · +${cireGagnee} Cire${detail.length > 1 ? ` (${detail.join(' + ')})` : ''}` : titre, { couleur: C.parchemin[2]!, police: 'nom', contour: true }, [0.5, 0.5]).setDepth(720);
    this.scene10.push(t);
    const legende = [revelations.some((r) => r.gain.type === 'nouvelle') ? 'Ruban d’or : nouvelle au Registre' : '', revelations.some((r) => r.variante) ? 'V : variante Autre-lueur · P : variante Prisme' : ''].filter(Boolean).join(' · ');
    if (legende) this.scene10.push(texte(this, 320, y + l + 30, legende, { couleur: C.parchemin[1]!, police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(720));
  }

  private viderLeResume(): void {
    this.scene10.forEach((o) => o.destroy());
    this.scene10 = [];
  }

  // ————————————————————————— les taux

  /** Le tableau complet des taux et des garanties (section 4.8) : toujours à un appui. */
  private ouvrirLesTaux(): void {
    if (this.fenetre.length > 0 || this.enCours) return;
    const P = 5001;
    const pool = poolDeLAppel();
    // aujourd’hui : avec les créatures en jeu, garanties comprises (la chaîne des compteurs, calculée)
    // chaque colonne arrondie au dixième sans que son total s’écarte de 100 %
    const taux = partsArrondies(tauxAvecGaranties(pool));
    const prevus = partsArrondies(APPEL.taux);
    const reels = partsArrondies(APPEL.tauxReels);
    this.data.set('fenetre', true);
    const voile = this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.75).setOrigin(0, 0).setDepth(5000).setInteractive();
    voile.on('pointerdown', () => this.fermerLaFenetre());
    const fond = panneau(this, 90, 40, 460, 300, 'panneau-grand').setDepth(P);
    const titre = plaque(this, 320, 32, 'Taux et garanties');
    titre.fond.setDepth(P + 1);
    titre.texte.setDepth(P + 2);
    this.fenetre.push(voile, fond, titre.fond, titre.texte);
    const ecrire = (x: number, y: number, contenu: string, couleur: string, origine: [number, number] = [0, 0.5], police: 'nom' | 'etiquette' | 'chiffre' = 'nom') => {
      const t = texte(this, x, y, contenu, { couleur, police }, origine).setDepth(P + 2);
      this.fenetre.push(t);
      return t;
    };
    const pc = (v: number) => `${(v * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
    const actives = garantiesActives(pool);
    ecrire(110, 62, 'Rareté', C.parchemin[1]!);
    ecrire(272, 56, 'Prévu', C.parchemin[1]!, [1, 0.5], 'etiquette');
    ecrire(352, 56, 'Garanties', C.parchemin[1]!, [1, 0.5], 'etiquette');
    ecrire(352, 66, 'comprises', C.parchemin[1]!, [1, 0.5], 'etiquette');
    ecrire(436, 56, 'Aujourd’hui', C.parchemin[1]!, [1, 0.5], 'etiquette');
    ecrire(530, 56, 'En jeu', C.parchemin[1]!, [1, 0.5], 'etiquette');
    RARETES.forEach((r, i) => {
      const y = 84 + i * 17;
      ecrire(110, y, NOM_DE_RARETE[r], COULEUR_DE_RARETE[r]);
      ecrire(272, y, pc(prevus[r]), C.parchemin[1]!, [1, 0.5], 'chiffre');
      ecrire(352, y, pc(reels[r]), C.parchemin[1]!, [1, 0.5], 'chiffre');
      ecrire(436, y, pc(taux[r]), C.parchemin[2]!, [1, 0.5], 'chiffre');
      ecrire(530, y, String(pool.filter((c) => c.rarete === r).length), C.parchemin[2]!, [1, 0.5], 'chiffre');
    });
    const sommeil = actives.epique ? '' : ' (en sommeil tant qu’aucune Épique n’est en jeu)';
    const paliers = APPEL.paliersDuRegistre.map((p) => `${p.entrees} : ${p.cire}`).join(', ');
    const lignes = [
      '« Garanties comprises » : Registre complet. « Aujourd’hui » : créatures en jeu, garanties comprises.',
      ...this.lignesDuPhare(pool, taux, pc),
      `Le ${APPEL.garantieEpique}e Appel sans Épique ni Légendaire est au moins Épique${sommeil}.`,
      `Le ${APPEL.garantieLegendaire}e Appel sans Légendaire en donne une${actives.legendaire ? '' : ' (en sommeil tant qu’aucune Légendaire n’est en jeu)'}.`,
      'Tant qu’une rareté n’a aucune créature en jeu, sa part va à celle du dessous.',
      `Variantes : Autre-lueur 2 %, Prisme 0,2 % ; une garantie au ${APPEL.variantes.garantie}e Appel sans variante.`,
      `Un doublon donne 1 Éclat. Une fois les 5 étoiles payées, il donne de la Cire : ${RARETES.map((r) => APPEL.cireDuSurplus[r]).join(', ')} selon la rareté.`,
      `Une créature nouvelle : ${APPEL.cireDeDecouverte} Cire. Paliers du Registre (créatures : Cire) : ${paliers}, et +${Math.round(BONUS_PAR_PALIER * 100)} % de Lueur chacun.`,
    ];
    // une ligne de plus avec un Phare : on serre l’interligne
    const pas = lignes.length > 8 ? 15 : 17;
    lignes.forEach((l, i) => ecrire(110, 160 + i * pas, l, i === 1 && Appel.phare ? C.braise[4]! : C.parchemin[2]!, [0, 0.5], 'etiquette'));
    const b = new Bouton(this, 270, 304, 100, 22, 'Fermer', () => this.fermerLaFenetre(), 'sombre', 'nom');
    b.monterAu(P + 1);
    this.boutonsFenetre.push(b);
    direAuLecteur(
      `Taux. ${RARETES.map((r) => `${NOM_DE_RARETE[r]} : prévu ${pc(prevus[r])}, garanties comprises ${pc(reels[r])}, aujourd’hui garanties comprises ${pc(taux[r])}, ${pool.filter((c) => c.rarete === r).length} en jeu`).join('. ')}. ${lignes.join(' ')} Échap pour fermer.`,
    );
  }

  /**
   * La règle à l’intérieur d’une rareté : la même chance pour chaque créature, ou, avec un Phare visé, la chance
   * de chaque créature de l’élément (et de tout le Registre pour les raretés que l’élément n’a pas).
   */
  private lignesDuPhare(pool: readonly { id: string; rarete: Rarete }[], taux: Record<Rarete, number>, pc: (v: number) => string): string[] {
    const el = Appel.phare;
    if (!el) return ['À l’intérieur d’une rareté, toutes les créatures ont la même chance.'];
    const delElement = (r: Rarete) => pool.filter((c) => c.rarete === r && creatures.find((d) => d.id === c.id)?.element === el).length;
    const avec = RARETES.filter((r) => delElement(r) > 0).map((r) => `${NOM_DE_RARETE[r]} ${pc(taux[r] / delElement(r))}`);
    const sans = RARETES.filter((r) => delElement(r) === 0 && pool.some((c) => c.rarete === r));
    return [
      `Phare de ${NOM_DE_L_ELEMENT[el]} : mêmes taux ; dans la rareté, la créature vient de cet élément. Chacune : ${avec.join(', ')}.`,
      sans.length ? `L’élément n’a pas de ${sans.map((r) => NOM_DE_RARETE[r]).join(' ni de ')} : celles-ci viennent de tout le Registre, à chance égale.` : 'Les autres éléments n’ont aucune chance tant que ce Phare est visé.',
    ];
  }

  private fermerLaFenetre(): void {
    if (this.fenetre.length > 0) this.data.set('fenetre', false);
    this.fenetre.forEach((o) => o.destroy());
    this.boutonsFenetre.forEach((b) => b.detruire());
    this.fenetre = [];
    this.boutonsFenetre = [];
  }

  // ————————————————————————— le temps

  /** Une animation de k = 0 à 1 ; un appui la raccourcit. */
  private animer(duree: number, pas: (k: number) => void): Promise<void> {
    return new Promise((fini) => {
      const debut = this.time.now;
      const ev = this.time.addEvent({
        delay: 16,
        loop: true,
        callback: () => {
          const d = this.presse ? Math.min(duree, 60) : duree;
          const k = Math.min(1, (this.time.now - debut) / Math.max(1, d));
          pas(k);
          if (k >= 1) {
            ev.remove();
            fini();
          }
        },
      });
      pas(0);
    });
  }

  private attendre(ms: number, pressable = false): Promise<void> {
    return new Promise((fini) => {
      const debut = this.time.now;
      const ev = this.time.addEvent({
        delay: 16,
        loop: true,
        callback: () => {
          if (this.time.now - debut >= ms || (pressable && this.presse)) {
            ev.remove();
            fini();
          }
        },
      });
    });
  }
}

function rgb(c: string): [number, number, number] {
  const n = hex(c);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

