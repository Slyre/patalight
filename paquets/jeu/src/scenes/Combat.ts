import { net } from '../echelle';
import { SPECIALES } from '../mesures';
import { BRELOQUES, finirCombat, MECANIQUES, remplirLaReserve, primeDeLEtape, simulerCombat, type Breloque, type Camp, type Evenement, type FicheDeCombat, type MecaniqueDeGardien, type Statut } from '@patalight/coeur';
import { chapitres, equilibrage } from '@patalight/donnees';
import Phaser from 'phaser';
import { etat } from '../etat';
import { sauver } from '../persistance';
import { dansLesPlaces, nouveauxDeblocages, vitessesOuvertes } from '../deblocages';
import { etapeDeLaRoute, formations, graineDuCombat, ROUTE } from '../route';
import { jouer } from '../sons';
import { creerHalo } from './Route';
import { ANIMS_DE_STATUT, coupAuContact, creerTexturesDeCoups, departDeCoup, effetDeStatut, impactDeCoup, jouerCoupSur, volDeCoup } from './coups';
import { Bouton, C, CAMP, HAUTEUR, TUBE, cadrer, cartel, creerAnimations, entrerParVolet, quitterVers, chargerLesImages, filet, hex, medaillon, panneau, plaque, direAuLecteur, portrait, poserDecor, poserSprite, positionDeCase, souffle, texte, type StyleDeTexte, type Texte } from './commun';
import { secouer } from './commun';
import { regarder } from './repos';
import { habiller, poser, texteFixe } from './apparence';
import { apparenceDe, statutDeLaRiposte } from '../creatures';
import type { Apparence } from '../variantes';
import { eteindre, entrerEnScene, vaciller } from './gestes';
import { MOUVEMENT_REDUIT } from '../accessibilite';
import { DEFI, defiDeLaSemaine, defiReleve, formationsDuDefi, releverLeDefi, semaineDe, type DefiDeLaSemaine } from '../defi';

/**
 * L’écran de combat du jalon 1.
 *
 * Le moteur du cœur résout tout le combat d’un coup et rend un journal ; cette
 * scène ne décide rien, elle rejoue le journal, 0,65 s par action à ×1. Les
 * créatures sont animées en entier (sans calques) : respiration d’un pixel,
 * élan ou projectile, éclair blanc et recul à l’impact, chiffres de dégâts,
 * extinction au KO.
 */

/**
 * Les animations sont réglées pour un tour de 400 ms de temps de jeu ; à ×1,
 * l’horloge de la scène tourne au ralenti pour qu’un tour dure 650 ms réelles.
 * Tout ralentit ensemble (élans, chiffres, attentes) : la chorégraphie ne bouge pas.
 */
const MS_PAR_ACTION = 400;
const MS_REELLES_PAR_ACTION_A_X1 = 650;
const RALENTI = MS_PAR_ACTION / MS_REELLES_PAR_ACTION_A_X1;




/** Secousses du guide de style : 2 px pour un coup, 4 pour un critique, 6 pour un K.O. (en part de la largeur). */
const SECOUSSE = { coup: 2 / 640, critique: 4 / 640, ko: 6 / 640 };

/**
 * Les statuts des stades 2 et 3 (Riposte, Renvoi, Sursis) attendent leurs planches et leurs icônes (étape 37) :
 * en attendant, ils empruntent celles d’un statut proche.
 */

/** Sous cette part de ses PV, une créature est à bout de forces : repos ralenti, corps affaissé d’un pixel. */
const SEUIL_D_EPUISEMENT = 0.25;

/** La teinte de la Riposte selon le statut qu’elle rend ; un statut sans couleur la laisse blanche. */
const TEINTE_DE_RIPOSTE: Record<string, number> = { brulure: hex(C.braise[3]!), ralentissement: hex(C.onde[3]!) };

/** Le milieu des six cases d’un camp, au sol : là où se joue une Apogée. */
function milieuDuCamp(camp: Camp): { x: number; y: number } {
  const a = positionDeCase(camp, 'avant', 1);
  const b = positionDeCase(camp, 'arriere', 1);
  return { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) };
}

interface Vue {
  id: string;
  camp: Camp;
  fiche: FicheDeCombat;
  x: number;
  y: number;
  /** Décalages animés : élan, recul. */
  dx: number;
  dy: number;
  /** À bout de forces (sous 25 % de PV) : la respiration ralentit et le corps s’affaisse d’un pixel. */
  epuise?: boolean;
  phase: number;
  flotte: boolean;
  sprite: Phaser.GameObjects.Sprite;
  anime: boolean;
  /** L’apparence choisie (section 4.9) : celle de ta collection ; l’adversaire est ordinaire. */
  apparence: Apparence;
  socle: Phaser.GameObjects.Image;
  barres: Phaser.GameObjects.Graphics;
  pv: number;
  pvMax: number;
  pvAffiche: number;
  energie: number;
  bouclier: number;
  debout: boolean;
  statuts: Set<Statut>;
  provocation?: Phaser.GameObjects.Image;
  /** Les icônes des statuts, en rang au-dessus de la mini-jauge. */
  icones: Phaser.GameObjects.Image[];
  etoiles?: Phaser.GameObjects.Sprite;
  aura?: Phaser.GameObjects.Image;
  /** Le Gardien : sa mécanique, le halo rouge à ses pieds, et le voile de pierre de la Veille. */
  gardien?: MecaniqueDeGardien;
  halo?: Phaser.GameObjects.Image;
  veille?: Phaser.GameObjects.Sprite;
  ligne: { tube: Phaser.GameObjects.Graphics; valeur?: Texte; icone?: Phaser.GameObjects.Image; x: number; y: number; w: number; flammes: Phaser.GameObjects.Image[]; xFlammes: number; groupe: Phaser.GameObjects.GameObject[] };
}

declare global {
  interface Window {
    patalight?: { scene: 'combat' | 'route'; fin: boolean; vainqueur?: Camp; actions?: number; etape: number; vitesse: number; flamme: number; lueur: number; franchies: number; combats: number };
  }
}

export class Combat extends Phaser.Scene {
  private vues = new Map<string, Vue>();
  private calques: Phaser.GameObjects.Image[] = [];
  private animerDecor: (t: number) => void = () => undefined;
  private etape = 0;
  private voileDeNuit!: Phaser.GameObjects.Rectangle;
  private lanterneDuHaut?: Phaser.GameObjects.Image;
  private compteur: Phaser.GameObjects.GameObject[] = [];
  private nuitDans?: Texte;
  private annonceNuit?: Texte;
  private boutonVitesse!: Bouton;
  private ordre: Phaser.GameObjects.GameObject[] = [];
  /** L’acteur de chaque tour, lu d’avance dans le journal : l’ordre des prochains tours. */
  private acteurs: string[] = [];
  private graine = 1;
  private vitesse = 1;
  private boutonPasser?: Bouton;
  private generation = 0;
  private t0 = 0;
  /** L’issue du combat, connue d’avance, pour Passer. */
  private resultatFinal?: { vainqueur: Camp; actions: number };
  /** L’écran de fin est posé : rien ne le repose. */
  private fini = false;
  /** Le défi de la semaine, quand c’est lui qu’on joue. */
  private defi?: DefiDeLaSemaine;
  /** Le Gardien de l’étape (jamais pendant le défi). */
  private get gardienDeLEtape() {
    return this.defi ? undefined : etapeDeLaRoute(this.etape).gardien;
  }

  constructor() {
    super('combat');
  }

  init(donnees?: { defi?: boolean }): void {
    // l’équipe ne dépasse jamais ses places (section 4.10)
    etat.equipe = dansLesPlaces(etat.equipe, etat.partie.franchies);
    this.etape = etat.etape;
    // le défi de la semaine (étape U) : l’équipe et la graine viennent de la semaine
    this.defi = donnees?.defi ? defiDeLaSemaine(semaineDe(Date.now())) : undefined;
    this.graine = this.defi ? (this.defi.semaine * 7919) >>> 0 : graineDuCombat(etat.partie, this.etape);
    // seules les vitesses débloquées (1-3 pour ×2, 2-10 pour ×4) sont proposées
    const ouvertes = vitessesOuvertes(etat.partie.franchies);
    this.vitesse = ouvertes.includes(etat.vitesse) ? etat.vitesse : ouvertes[ouvertes.length - 1]!;
    this.vues = new Map();
    this.calques = [];
    this.compteur = [];
    this.ordre = [];
    this.nuitDans = undefined;
    this.annonceNuit = undefined;
    this.generation += 1;
  }

  preload(): void {
    chargerLesImages(this);
  }

  create(): void {
    this.t0 = this.time.now;
    this.appliquerVitesse();
    cadrer(this);
    this.poserDecor();
    creerHalo(this);
    creerAnimations(this);
    creerTexturesDeCoups(this);
    entrerParVolet(this);

    const { joueur, adversaire } = this.defi ? formationsDuDefi(etat.partie, this.defi, etat.equipe) : formations(etat.partie, this.etape, etat.equipe);
    const resultat = simulerCombat(joueur, adversaire, this.graine);

    const debut = resultat.journal[0];
    if (debut?.type !== 'debut') throw new Error('Le journal doit commencer par « debut ».');
    const fiches = new Map([...joueur, ...adversaire].map((p) => [p.fiche.id, p.fiche]));
    for (const u of debut.unites) this.poserCreature(u, fiches.get(u.fiche)!);
    // l’entrée en scène (6.5) : la lueur de chacun paraît, puis son corps, l’un après l’autre
    [...this.vues.values()].forEach((v, n) => {
      void entrerEnScene(this, v.sprite, v.socle, v.fiche.element, HAUTEUR[v.fiche.id]!, 180 + n * 55);
      // la jauge au-dessus de la tête paraît avec le corps
      v.barres.setAlpha(0);
      this.tweens.add({ targets: v.barres, alpha: 1, duration: 160, delay: 480 + n * 55 });
    });

    this.acteurs = resultat.journal.flatMap((e) => (e.type === 'tour' ? [e.acteur] : []));
    // l’arrivée d’un gardien sonne comme un gong
    const gardien = this.gardienDeLEtape;
    if (gardien) this.time.delayedCall(200, () => jouer('gong'));
    this.resultatFinal = { vainqueur: resultat.vainqueur, actions: resultat.actions };
    this.fini = false;
    this.poserInterface();
    this.signaler(false);
    void this.rejouer(resultat.journal.slice(1), this.generation);
  }

  /**
   * Passer (Échap) : le combat est déjà joué d’avance (journal déterministe) ; on saute à son issue, sans rien
   * changer au résultat. La relecture s’arrête (la génération change), puis l’écran de fin paraît.
   */
  private passer(): void {
    if (this.fini || !this.resultatFinal) return;
    this.generation += 1;
    this.bandeauSpeciale?.destroy();
    this.voile?.destroy();
    // le terrain se fige à l’issue : plus d’élan ni d’éclair en cours ; le camp vaincu s’efface
    // les coups prévus plus tard ne viendront pas ; chaque animation en cours saute à sa fin (et ce qu’elle devait
    // effacer s’efface : chiffres, éclats)
    this.time.removeAllEvents();
    for (const t of this.tweens.getTweens()) t.complete();
    for (const v of this.vues.values()) {
      v.dx = 0;
      v.dy = 0;
      const vaincu = v.camp !== this.resultatFinal.vainqueur;
      v.sprite.clearTint().setAlpha(vaincu ? 0.25 : 1);
      if (vaincu) {
        v.debout = false;
        for (const o of [v.barres, v.socle, v.provocation, v.etoiles, v.aura, ...v.icones]) o?.setAlpha(0.25);
      }
    }
    direAuLecteur(`Combat passé : ${this.resultatFinal.vainqueur === 'joueur' ? 'victoire' : 'défaite'}.`);
    this.finir(this.resultatFinal.vainqueur, this.resultatFinal.actions);
  }

  override update(temps: number, delta: number): void {
    const t = temps - this.t0;
    this.animerDecor(t);
    // la Réserve se remplit aussi pendant les combats
    etat.partie = remplirLaReserve(etat.partie, delta, equilibrage.economie);
    for (const v of this.vues.values()) {
      const respiration = v.debout ? souffle(t, v.phase, v.flotte, v.anime) : v.flotte ? -3 : 0;
      const x = Math.round(v.x + v.dx);
      // à bout de forces (Brave Exvius l’appelle « dying ») : sous 25 % de PV, le repos ralentit et le corps s’affaisse
      const epuise = v.debout && v.pv > 0 && v.pv / v.pvMax < SEUIL_D_EPUISEMENT;
      if (epuise !== !!v.epuise) {
        v.epuise = epuise;
        v.sprite.anims.timeScale = epuise && !MOUVEMENT_REDUIT ? 0.6 : 1;
      }
      const y = Math.round(v.y + v.dy + (epuise ? 1 : 0));
      v.sprite.setPosition(x, y + respiration);
      v.socle.setPosition(Math.round(v.x), v.y);
      const haut = y - (v.flotte ? 3 : 0) - HAUTEUR[v.fiche.id]! - 8;
      v.barres.setPosition(x - 12, haut);
      v.icones.forEach((ic, k) => ic.setPosition(x - (v.icones.length - 1) * 5.5 + k * 11, haut - 7 + (v.statuts.has('provocation') && ic.texture.key === 'statut-provocation' ? Math.round(Math.sin(t / 300)) : 0)));
      v.etoiles?.setPosition(x, y - HAUTEUR[v.fiche.id]! - 2);
      v.aura?.setPosition(x, y - HAUTEUR[v.fiche.id]! / 2);
      v.halo?.setPosition(Math.round(v.x), v.y + 1).setAlpha(v.debout ? 0.75 + 0.2 * Math.sin(t / 240) : 0);
      v.veille?.setPosition(x, y + 2);
    }
  }

  // ————————————————————————— décor et interface

  private poserDecor(): void {
    // le défi se joue dans la forêt du dernier chapitre
    const decor = poserDecor(this, this.graine, chapitres[this.defi ? chapitres.length - 1 : etapeDeLaRoute(this.etape).chapitre]!.decor);
    this.calques = decor.calques;
    this.animerDecor = decor.animer;
    this.voileDeNuit = this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0).setOrigin(0, 0).setDepth(10);
  }

  private texte(x: number, y: number, contenu: string, style: StyleDeTexte, origine: [number, number] = [0, 0]): Texte {
    return texte(this, x, y, contenu, style, origine);
  }

  private panneau(x: number, y: number, l: number, h: number, cle: 'panneau-petit' | 'panneau-grand' = 'panneau-petit'): Phaser.GameObjects.NineSlice {
    return panneau(this, x, y, l, h, cle);
  }

  /** Ce que lit l’outil de capture : où en est la scène et la partie. */
  private signaler(fin: boolean, vainqueur?: Camp, actions?: number): void {
    const p = etat.partie;
    window.patalight = { scene: 'combat', fin, vainqueur, actions, etape: this.etape, vitesse: this.vitesse, flamme: p.flamme, lueur: Math.floor(p.lueur), franchies: p.franchies, combats: p.combats };
  }

  /**
   * Les deux équipes en haut, suspendues à leurs chaînes ; la lanterne du
   * compte des actions au centre ; l’ordre des tours sur un rail en bas.
   */
  private poserInterface(): void {
    // mesures prises sur la maquette de Gemini (1366×768), ramenées en pixels du monde
    const largeur = 208;
    for (const camp of ['adversaire', 'joueur'] as Camp[]) {
      const x0 = camp === 'adversaire' ? 9 : 640 - 9 - largeur;
      const membres = [...this.vues.values()].filter((v) => v.camp === camp);
      membres.sort((a, b) => Number(a.id.split('-')[2]) - Number(b.id.split('-')[2]));
      for (const cx of [x0 + 18, x0 + largeur - 27]) this.add.image(cx, -16, 'lk-chaine').setOrigin(0, 0).setDepth(999);
      // jusqu’à cinq lignes de 18 px : le panneau reste dans le ciel, au-dessus du terrain
      const pas = membres.length > 3 ? 18 : 21.5;
      this.panneau(x0, 15, largeur, Math.round(14 + membres.length * pas + 8));
      plaque(this, x0 + largeur / 2, 7, camp === 'joueur' ? `Ton équipe · Flamme ${etat.partie.flamme}` : this.defi ? `Défi · ${this.defi.contrainte.titre}` : etapeDeLaRoute(this.etape).nom, CAMP[camp]);
      membres.forEach((v, n) => {
        const cy = Math.round((membres.length > 3 ? 33 : 36) + n * pas);
        const groupe: Phaser.GameObjects.GameObject[] = [];
        groupe.push(...medaillon(this, x0 + 12, cy - 8, `element-${v.fiche.element}`, 1001, 16, 0.55));
        // le Gardien se lit dans la liste : son nom en rose, comme sa lanterne
        groupe.push(this.texte(x0 + 34, cy, v.fiche.nom, { couleur: v.gardien ? C.aube[3]! : C.parchemin[2]!, police: 'nom' }, [0, 0.5]).setDepth(1001));
        const xt = x0 + 93;
        const wt = 58;
        groupe.push(this.add.nineslice(xt, cy - 3, 'lk-tube-vide', undefined, wt, 7, 5, 5).setOrigin(0, 0).setDepth(1001));
        const tube = this.add.graphics().setDepth(1002);
        groupe.push(tube);
        v.ligne = { tube, x: xt, y: cy - 3, w: wt, flammes: [], xFlammes: x0 + 157, groupe };
        this.dessinerLigne(v);
      });
    }

    // au centre : la lanterne suspendue et le compte des actions
    this.lanterneDuHaut = this.add.image(320, 4, 'lk-lanterne-allumee').setOrigin(0.5, 0).setDepth(1000);
    this.majCompteur(0);

    // en bas à droite : la vitesse
    this.boutonVitesse = new Bouton(this, 599, 336, 33, 16, `×${this.vitesse}`, () => {
      const ouvertes = vitessesOuvertes(etat.partie.franchies);
      this.vitesse = ouvertes[(ouvertes.indexOf(this.vitesse) + 1) % ouvertes.length]!;
      etat.vitesse = this.vitesse;
      this.appliquerVitesse();
      this.boutonVitesse.ecrire(`×${this.vitesse}`);
    }, 'petit');
    // avant l’étape 1-3, une seule vitesse : le bouton reste grisé, mais dit pourquoi quand on le touche
    if (vitessesOuvertes(etat.partie.franchies).length === 1) {
      this.boutonVitesse.activer(false, '×1');
      const zone = this.add.zone(599, 336, 33, 16).setOrigin(0, 0).setDepth(1004).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.direVitesseFermee());
    }
    this.input.keyboard?.on('keydown-SPACE', () => (vitessesOuvertes(etat.partie.franchies).length === 1 ? this.direVitesseFermee() : this.boutonVitesse.declencher()));
    // Passer : l’issue tout de suite (Échap)
    this.boutonPasser = new Bouton(this, 548, 336, 47, 16, 'Passer', () => this.passer(), 'petit', 'etiquette');
    this.input.keyboard?.on('keydown-ESC', () => this.passer());
  }

  /** La vitesse ×2 n’est pas encore là : on le dit, à l’écran et au lecteur. */
  private direVitesseFermee(): void {
    const t = this.texte(615, 326, '×2 après l’étape 1-3', { couleur: C.parchemin[2]!, police: 'etiquette', contour: true }, [1, 0.5]).setDepth(1105);
    this.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 300, onComplete: () => t.destroy() });
    direAuLecteur('La vitesse ×2 s’ouvre après l’étape 1-3. Échap pour passer le combat.');
  }

  private appliquerVitesse(): void {
    this.time.timeScale = this.vitesse * RALENTI;
    this.tweens.timeScale = this.vitesse * RALENTI;
  }

  /** Le cartel sous la lanterne, la nuit qui approche, et l’ordre des cinq prochains tours. */
  private majCompteur(n: number): void {
    this.compteur.forEach((o) => o.destroy());
    this.compteur = cartel(this, 320, 62, String(n), n >= 80 ? C.lune[3]! : C.parchemin[2]!, 'chiffre', 19);
    this.nuitDans?.destroy();
    const reste = 80 - n;
    if (reste > 0 && reste <= 20) this.nuitDans = this.texte(320, 118, `la nuit tombe dans ${reste}`, { couleur: C.lune[3]!, police: 'texte', contour: true }, [0.5, 0]).setDepth(1001);

    this.ordre.forEach((o) => o.destroy());
    this.ordre = [];
    const suivants = this.acteurs.slice(n, n + 5);
    if (suivants.length === 0) return;
    const pas = 30;
    const largeur = 36 + suivants.length * pas;
    const x0 = Math.round(320 - largeur / 2);
    this.ordre.push(
      this.add.image(x0, 332, 'lk-rail-gauche').setOrigin(0, 0).setDepth(1000).setCrop(0, 0, 30, 11),
      this.add.nineslice(x0 + 30, 335, 'lk-rail-milieu', undefined, largeur - 60, 5, 3, 3).setOrigin(0, 0).setDepth(1000),
      this.add.image(x0 + largeur - 56, 332, 'lk-rail-droite').setOrigin(0, 0).setDepth(1000).setCrop(26, 0, 30, 11),
    );
    suivants.forEach((id, k) => {
      const v = this.vues.get(id);
      if (!v) return;
      const premier = k === 0;
      const t = premier ? 28 : 22;
      const x = Math.round(x0 + 18 + k * pas + (pas - t) / 2);
      const y = 337 - t / 2;
      const ennemi = v.camp === 'adversaire';
      const [fond, dedans] = medaillon(this, x, y, portrait(this, v.fiche.id, t - 6, ennemi, texteFixe(this, v.fiche.id, v.apparence)), 1001, t);
      if (premier) {
        const halo = this.add.image(x + 14, 337, 'halo-lanterne').setBlendMode(Phaser.BlendModes.ADD).setScale(net(0.75)).setDepth(1000);
        this.ordre.push(halo);
      }
      // allié ou adversaire : l’anneau se teinte, et une gemme de couleur le dit sous le médaillon
      if (ennemi) fond!.setTint(premier ? 0xffa090 : 0xd88878);
      else if (!premier) fond!.setTint(0xc8b8a4);
      const gemme = this.add.graphics().setDepth(1003);
      const gx = x + t / 2;
      const gy = y + t - 1;
      // la forme dit le camp sans la couleur (audit D32) : un carré pour les tiens, un losange pour l’adversaire
      if (ennemi) {
        gemme.fillStyle(hex('#1a1220'), 1).fillTriangle(gx - 4, gy + 2, gx, gy - 2, gx + 4, gy + 2).fillTriangle(gx - 4, gy + 2, gx, gy + 6, gx + 4, gy + 2);
        gemme.fillStyle(hex(CAMP[v.camp]), 1).fillTriangle(gx - 2, gy + 2, gx, gy, gx + 2, gy + 2).fillTriangle(gx - 2, gy + 2, gx, gy + 4, gx + 2, gy + 2);
      } else {
        gemme.fillStyle(hex('#1a1220'), 1).fillRect(gx - 3, gy - 1, 6, 5);
        gemme.fillStyle(hex(CAMP[v.camp]), 1).fillRect(gx - 2, gy, 4, 3);
        gemme.fillStyle(hex('#ffffff'), 0.6).fillRect(gx - 2, gy, 1, 1);
      }
      this.ordre.push(fond!, dedans!, gemme);
    });
  }

  /** Une ligne d’équipe : tube de vie rempli de lumière, traînée, bouclier, flammes d’énergie. */
  private dessinerLigne(v: Vue): void {
    const { tube, x, y, w } = v.ligne;
    tube.clear();
    const dedans = w - 10;
    const part = Math.max(0, v.pvAffiche / v.pvMax);
    const vraie = Math.max(0, v.pv / v.pvMax);
    const couleurs = part > 0.3 ? TUBE.ambre : TUBE.rouge;
    if (part > vraie) tube.fillStyle(hex(TUBE.trainee), 1).fillRect(x + 5, y + 1, Math.round(dedans * part), 5);
    const n = Math.round(dedans * vraie);
    couleurs.forEach((c, j) => tube.fillStyle(hex(c), 1).fillRect(x + 5, y + 1 + j, n, 1));
    if (v.bouclier > 0) {
      // le bouclier prolonge la vie : un segment de verre bleu, juste après la lumière
      const b = Math.min(dedans - n, Math.max(2, Math.round((dedans * v.bouclier) / v.pvMax)));
      TUBE.bouclier.forEach((c, j) => tube.fillStyle(hex(c), 1).fillRect(x + 5 + n, y + 1 + j, b, 1));
      if (b < Math.round((dedans * v.bouclier) / v.pvMax)) tube.fillStyle(hex(TUBE.bouclier[1]!), 1).fillRect(x + 5, y + 1, n, 1);
    }
    // l’icône du bouclier, à côté du nom, tant qu’il tient
    v.ligne.icone?.destroy();
    v.ligne.icone = undefined;
    if (v.bouclier > 0 && v.debout) v.ligne.icone = this.add.image(x + 3, y + 3, 'statut-bouclier').setScale(net(0.5)).setDepth(1003);
    if (!v.debout) for (const o of v.ligne.groupe) (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha?.(0.45);

    // cinq flammes d’énergie ; toutes vives quand la spéciale est prête
    const e = v.debout ? Math.min(1, v.energie / v.fiche.speciale.cout) : 0;
    const allumees = Math.floor(e * 5 + 1e-9);
    v.ligne.flammes.forEach((f) => f.destroy());
    v.ligne.flammes = [];
    for (let k = 0; k < 5; k++) {
      const f = this.add.image(v.ligne.xFlammes + k * 9, y, k < allumees ? 'lk-flamme-allumee' : 'lk-flamme-eteinte').setOrigin(0, 0).setDepth(1001);
      if (e >= 1) f.setTint(0xfff0c0);
      v.ligne.flammes.push(f);
    }

    // au-dessus de la créature : un petit tube de vie
    const b = v.barres;
    b.clear();
    if (!v.debout) return;
    const pv = Math.max(1, Math.round(24 * vraie));
    b.fillStyle(hex('#2e222a'), 1).fillRect(-1, -1, 26, 4);
    b.fillStyle(hex(couleurs[1]!), 1).fillRect(0, 0, pv, 1);
    b.fillStyle(hex(couleurs[3]!), 1).fillRect(0, 1, pv, 1);
    if (v.bouclier > 0) {
      const bl = Math.min(24 - pv, Math.max(1, Math.round((24 * v.bouclier) / v.pvMax)));
      b.fillStyle(hex(TUBE.bouclier[1]!), 1).fillRect(pv, 0, bl, 1);
      b.fillStyle(hex(TUBE.bouclier[0]!), 1).fillRect(pv, 1, bl, 1);
    }
    // un liseré sous la barre : or pour ton équipe, rose pour l’adversaire
    b.fillStyle(hex(CAMP[v.camp]), 1).fillRect(0, 3, 24, 1);
  }

  private poserCreature(u: Extract<Evenement, { type: 'debut' }>['unites'][number], fiche: FicheDeCombat): void {
    const { x, y } = positionDeCase(u.camp, u.colonne, u.rangee);
    // une ombre portée, en pixels nets : c’est elle qui pose la créature sur le sol
    const apparence: Apparence = u.camp === 'joueur' ? apparenceDe(etat.partie, fiche.id.replace(/-s[23]$/, '')) : 'ordinaire';
    const { sprite, ombre: socle, flotte, anime } = poserSprite(this, fiche.id, fiche.famille, u.camp, x, y, apparence);
    const barres = this.add.graphics().setDepth(800);
    const vue: Vue = {
      id: u.id,
      camp: u.camp,
      fiche,
      x,
      y,
      dx: 0,
      dy: 0,
      phase: (u.rangee * 2.1 + (u.camp === 'joueur' ? 0.7 : 0)) % 6.28,
      flotte,
      sprite,
      anime,
      apparence,
      socle,
      barres,
      pv: u.pv,
      pvMax: u.pvMax,
      pvAffiche: u.pv,
      energie: u.energie,
      bouclier: u.bouclier,
      debout: true,
      statuts: new Set(),
      icones: [],
      ligne: { tube: undefined as never, x: 0, y: 0, w: 0, flammes: [], xFlammes: 0, groupe: [] },
    };
    if (u.gardien) {
      vue.gardien = u.gardien;
      // un halo rouge au sol, qui respire : c’est lui, le Gardien
      vue.halo = this.add.image(x, y + 1, 'halo-lanterne').setBlendMode(Phaser.BlendModes.ADD).setTint(0xe1627c).setScale(1.7, 0.55).setDepth(y - 2);
    }
    this.vues.set(u.id, vue);
  }

  /** L’arrivée d’un Gardien : sa mécanique, en grand, le temps de la lire. */
  private presenterLeGardien(m: MecaniqueDeGardien): void {
    const { nom, texte: regle } = MECANIQUES[m];
    const fond = this.add.rectangle(320, 150, 300, 46, hex('#1e1620'), 0.9).setDepth(1099);
    const f1 = filet(this, 170, 127, 300).setDepth(1100);
    const f2 = filet(this, 170, 172, 300).setDepth(1100);
    const titre = this.texte(320, 139, `Gardien · ${nom}`, { couleur: C.aube[3]!, police: 'titre' }, [0.5, 0.5]).setDepth(1100);
    const t = this.texte(320, 152, regle, { couleur: C.parchemin[2]!, police: 'etiquette' }, [0.5, 0]).setDepth(1100).setAlign('center').setLineSpacing(-2);
    t.setStyle({ wordWrap: { width: 280 }, maxLines: 2 });
    const tout = [fond, f1, f2, titre, t];
    for (const o of tout) (o as unknown as { alpha: number }).alpha = 0;
    this.tweens.add({ targets: tout, alpha: 1, duration: 220 });
    this.tweens.add({ targets: tout, alpha: 0, delay: 2200, duration: 300, onComplete: () => tout.forEach((o) => o.destroy()) });
  }

  /** La mécanique d’un Gardien se déclenche : ses effets animés viennent de l’étape 26. */
  private mecanique(e: Extract<Evenement, { type: 'mecanique' }>): void {
    const g = this.vues.get(e.porteur);
    if (!g) return;
    this.annoncerPassif(g, e.nom);
    const cibles = e.cibles.map((id) => this.vues.get(id)).filter((v): v is Vue => Boolean(v && v.debout));
    switch (e.mecanique) {
      case 'veille_des_pierres':
        // l’anneau de pierres se lève, puis son dôme respire sur deux images tant que la garde tient
        if (!g.veille) {
          const veille = this.add.sprite(g.x, g.y + 2, 'fx-veille-des-pierres', 0).setOrigin(0.5, 0.83).setScale(net(0.55)).setDepth(g.y + 1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.9);
          veille.play('fx-veille-monte');
          veille.once('animationcomplete', () => veille.active && veille.play('fx-veille-tient'));
          g.veille = veille;
          jouer('bouclier');
        }
        break;
      case 'maree_montante':
        // une vague lourde sur chaque créature de ton équipe ; la secousse tombe avec le rouleau
        jouer('soin');
        cibles.forEach((c, n) => void this.effetAnime('maree-montante', c.x, c.y + 2, [0.5, 0.83], 0.55, c.camp === 'adversaire', n * 60));
        this.time.delayedCall(280, () => secouer(this, 180, SECOUSSE.critique));
        break;
      case 'sporee':
        jouer('soin');
        cibles.forEach((c, n) => void this.effetAnime('sporee', c.x, c.y + 2, [0.5, 0.92], 0.5, false, n * 60));
        break;
    }
  }

  // ————————————————————————— lecture du journal

  private attendre(ms: number): Promise<void> {
    return new Promise((fin) => this.time.delayedCall(ms, fin));
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((fin) => this.tweens.add({ ...config, onComplete: () => fin() }));
  }

  /** Découpe le journal en tours ; chaque tour dure MS_PAR_ACTION à ×1. */
  private async rejouer(journal: Evenement[], generation: number): Promise<void> {
    const vivant = () => generation === this.generation && this.scene.isActive();
    // on laisse les créatures entrer en scène avant le premier mot
    await this.attendre(420);
    // devant un Gardien, sa mécanique remplace le « Combat ! » : le temps de la lire avant le premier coup
    const gardien = this.gardienDeLEtape;
    if (gardien) {
      this.presenterLeGardien(gardien.mecanique);
      await this.attendre(2000);
    } else {
      this.annoncer('COMBAT !', C.parchemin[2]!, 2);
      await this.attendre(700);
    }
    let tour: Evenement[] = [];
    const tours: Evenement[][] = [];
    for (const e of journal) {
      if ((e.type === 'tour' || e.type === 'fin' || e.type === 'nuit') && tour.length > 0) {
        tours.push(tour);
        tour = [];
      }
      tour.push(e);
    }
    tours.push(tour);
    for (const t of tours) {
      if (!vivant()) return;
      // un tour dure au moins MS_PAR_ACTION, en temps de jeu : ×2 et ×4 l’accélèrent
      const minimum = t[0]?.type === 'tour' ? this.attendre(MS_PAR_ACTION) : Promise.resolve();
      await this.jouerTour(t);
      await minimum;
    }
  }

  private async jouerTour(evenements: Evenement[]): Promise<void> {
    let retour: (() => void) | undefined;
    for (const e of evenements) {
      // « Passer » a posé l’issue : la suite du tour ne se joue plus
      if (this.fini) return;
      switch (e.type) {
        case 'tour':
          this.majCompteur(e.numero);
          break;
        case 'action': {
          {
            const acteur = this.vues.get(e.acteur)!;
            // la pose de combat pendant l’action, puis retour à la boucle de repos
            this.prendreLaPose(acteur, true);
            const fin = await this.elan(acteur, e);
            retour = () => {
              fin();
              this.time.delayedCall(140, () => this.prendreLaPose(acteur, false));
            };
          }
          break;
        }
        case 'volet': {
          // un autre volet de la capacité (une Apogée en fait souvent trois) : ses cibles passent dans la lumière,
          // une lueur de l’élément de l’acteur s’allume sur chacune, puis ses effets tombent
          const acteur = this.vues.get(e.acteur);
          const cibles = e.cibles.map((id) => this.vues.get(id)).filter((c): c is Vue => !!c && c.debout);
          for (const c of cibles) {
            c.sprite.setDepth(748);
            c.socle.setDepth(747);
            if (!this.enVedette.includes(c)) this.enVedette.push(c);
            this.effet('lueur', c.x, c.y - HAUTEUR[c.fiche.id]! / 2, 0.9, -6);
          }
          if (acteur && cibles.length > 0) await this.attendre(MOUVEMENT_REDUIT ? 60 : 160);
          break;
        }
        case 'degats':
          this.coup(this.vues.get(e.cible)!, e, this.vues.get(e.source));
          // arrêt sur image à l’impact des coups forts (guide de style, 8.6)
          if (e.critique) await this.attendre(70);
          break;
        case 'brulure': {
          const v = this.vues.get(e.cible)!;
          jouerCoupSur(this, 'impact-braise', v.x, v.y - HAUTEUR[v.fiche.id]! / 2, 0.24);
          this.chiffre(v, `${e.montant}`, C.braise[3]!);
          v.pv = e.pv;
          this.tirerPv(v);
          await this.attendre(120);
          break;
        }
        case 'soin': {
          const v = this.vues.get(e.cible)!;
          if (e.montant > 0) this.statutAnime(v, 'soin');
          if (e.montant > 0) {
            this.chiffre(v, `+${e.montant}`, C.seve[4]!);
            jouer('soin');
          }
          v.pv = e.pv;
          this.tirerPv(v);
          break;
        }
        case 'bouclier': {
          const v = this.vues.get(e.cible)!;
          v.bouclier = e.bouclier;
          this.statutAnime(v, 'bouclier-forme');
          jouer('bouclier');
          this.dessinerLigne(v);
          break;
        }
        case 'statut':
          this.poserStatut(this.vues.get(e.cible)!, e.statut);
          break;
        case 'statut_fin':
          this.retirerStatut(this.vues.get(e.cible)!, e.statut);
          break;
        case 'passif':
          this.annoncerPassif(this.vues.get(e.porteur)!, e.nom);
          break;
        case 'mecanique':
          this.mecanique(e);
          await this.attendre(e.mecanique === 'veille_des_pierres' ? 0 : 420);
          break;
        case 'mecanique_fin': {
          // le dernier garde tombe : le voile se brise
          const g = this.vues.get(e.porteur);
          if (g?.veille) {
            const voile = g.veille;
            g.veille = undefined;
            // le dôme se fend, les pierres éclatent et retombent en poussière
            voile.play('fx-veille-brise');
            voile.once('animationcomplete', () => voile.destroy());
            this.annoncerPassif(g, 'La veille tombe');
            jouer('bouclier-brise');
          }
          break;
        }
        case 'bonus': {
          const v = this.vues.get(e.cible)!;
          // la Réduction des dégâts a sa planche (étape 37 bis) ; les autres bonus montent ou descendent
          this.statutAnime(v, e.stat === 'reduction' && e.pct > 0 ? 'reduction' : e.pct >= 0 ? 'hausse' : 'baisse');
          break;
        }
        case 'energie': {
          const v = this.vues.get(e.cible)!;
          const pret = v.energie < v.fiche.speciale.cout && e.energie >= v.fiche.speciale.cout;
          v.energie = e.energie;
          if (pret && v.debout) this.statutAnime(v, 'energie-pleine');
          this.dessinerLigne(v);
          break;
        }
        case 'passe': {
          const v = this.vues.get(e.acteur)!;
          this.petitTexte(v, 'ÉTOURDI', C.foudre[3]!);
          await this.tween({ targets: v, dx: { from: -2, to: 2 }, duration: 50, yoyo: true, repeat: 2 });
          v.dx = 0;
          break;
        }
        case 'ko': {
          // un temps d’arrêt : le coup qui éteint une créature se sent
          jouer('ko');
          const cible = this.vues.get(e.cible)!;
          // le lecteur d’écran suit les temps forts du combat : les K.O., les spéciales, l’issue
          direAuLecteur(`${cible.fiche.nom}${cible.camp === 'joueur' ? ', de ton équipe,' : ''} est à terre.`);
          cible.veille?.destroy();
          cible.veille = undefined;
          cible.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
          secouer(this, 140, SECOUSSE.ko);
          await this.attendre(140);
          void this.extinction(cible);
          break;
        }
        case 'nuit':
          this.tomberLaNuit(e.multiplicateur);
          await this.attendre(500);
          break;
        case 'fin':
          await this.attendre(500);
          this.finir(e.vainqueur, e.actions);
          break;
        case 'debut':
          break;
      }
    }
    retour?.();
    if (this.finsDEffets.length) {
      await Promise.all(this.finsDEffets);
      this.finsDEffets = [];
    }
    this.leverLeVoile();
  }

  /** L’élan de l’acteur, jusqu’à l’instant de l’impact. Rend de quoi le ramener à sa place. */
  /** La pose de combat (étape 21) remplace la boucle de repos le temps d’une action. */
  private prendreLaPose(v: Vue, oui: boolean): void {
    if (!v.debout || !this.textures.exists(`pose-${v.fiche.id}`)) return;
    if (oui) poser(v.sprite, v.fiche.id, v.apparence);
    else habiller(v.sprite, v.fiche.id, v.apparence, v.anime, 0);
  }

  private async elan(v: Vue, e: Extract<Evenement, { type: 'action' }>): Promise<() => void> {
    const cibles = e.cibles.map((id) => this.vues.get(id)!).filter(Boolean);
    const sens = v.camp === 'joueur' ? -1 : 1;
    this.majJournal(v, e.nom, e.speciale);
    if (e.speciale) {
      await this.annoncerSpeciale(v, e.nom);
      // les cibles passent aussi dans la lumière
      for (const c of cibles) {
        c.sprite.setDepth(748);
        c.socle.setDepth(747);
        this.enVedette.push(c);
      }
    }
    const fx = e.speciale ? SPECIALES[v.fiche.id] : undefined;
    // une planche pas encore chargée (rendu de Gemini en attente) : la spéciale se joue comme un coup ordinaire
    if (fx && this.anims.exists(`fx-${fx.fx}`)) {
      const sens2 = v.camp === 'joueur' ? -1 : 1;
      if (cibles.some((c) => c.camp !== v.camp)) await this.tween({ targets: v, dx: -sens2 * 4, duration: 70, yoyo: true });
      // une Apogée se joue une fois, au milieu du camp qu’elle vise (étape T) ; les autres sur soi ou sur chaque cible
      const camp: Camp | undefined = fx.ou === 'camp-allie' ? v.camp : fx.ou === 'camp-ennemi' ? (v.camp === 'joueur' ? 'adversaire' : 'joueur') : undefined;
      const lieux: { x: number; y: number; camp: Camp; hauteur: number }[] = camp
        ? [{ ...milieuDuCamp(camp), camp, hauteur: 60 }]
        : (fx.ou === 'soi' ? [v] : cibles).map((c) => ({ x: c.x, y: c.y, camp: c.camp, hauteur: HAUTEUR[c.fiche.id]! }));
      // l’effet se joue sur chaque lieu, en léger décalé ; on attend le pic du premier pour faire tomber les coups
      const pics = lieux.map((c, n) => this.effetAnime(fx.fx, c.x, fx.sol ? c.y + 2 : c.y - c.hauteur / 2, fx.origine, fx.echelle, c.camp === 'adversaire' && fx.miroir === true, n * 70));
      await pics[0];
      secouer(this, 140, SECOUSSE.critique);
      return () => undefined;
    }
    const ennemies = cibles.filter((c) => c.camp !== v.camp);
    if (ennemies.length === 0) {
      // sur soi ou sur un allié : un petit bond sur place
      await this.tween({ targets: v, dy: -6, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
      return () => undefined;
    }
    if (e.portee === 'contact') {
      const c = ennemies[0]!;
      const vers = { dx: c.x - v.x - sens * 24, dy: c.y - v.y };
      // l’anticipation tenue (les durées par image de Brave Exvius) : on recule de 3 px et on tient deux images,
      // puis l’élan part d’un coup
      if (!MOUVEMENT_REDUIT) {
        await this.tween({ targets: v, dx: -sens * 3, duration: 40, ease: 'Stepped', easeParams: [1] });
        await this.attendre(70);
      }
      this.effet('poussiere', v.x, v.y - 3, 0.8);
      await this.tween({ targets: v, dx: vers.dx, dy: vers.dy, duration: 120, ease: 'Quad.easeIn' });
      const genre = v.fiche.role === 'assaillant' || v.fiche.role === 'entraveur' ? 'lame' : 'lourd';
      coupAuContact(this, c.x, c.y - HAUTEUR[c.fiche.id]! / 2, c.y, v.fiche.element, sens, genre, e.speciale);
      return () => void this.tween({ targets: v, dx: 0, dy: 0, duration: 160, ease: 'Quad.easeOut' });
    }
    // à distance : un recul d’élan, l’éclat du départ, puis un projectile par cible, sur une courbe
    await this.tween({ targets: v, dx: -sens * 3, duration: 60, yoyo: true });
    const depart = { x: v.x + sens * 14, y: v.y - HAUTEUR[v.fiche.id]! * 0.6 };
    departDeCoup(this, depart.x, depart.y, v.fiche.element, sens);
    await Promise.all(
      ennemies.map((c, n) => {
        const arrivee = { x: c.x, y: c.y - HAUTEUR[c.fiche.id]! / 2 };
        return volDeCoup(this, depart, arrivee, v.fiche.element, 210, n * 40).then(() => impactDeCoup(this, arrivee.x, arrivee.y, v.fiche.element, e.speciale));
      }),
    );
    return () => undefined;
  }

  private coup(v: Vue, e: Extract<Evenement, { type: 'degats' }>, source?: Vue): void {
    const sens = source && source.x < v.x ? 1 : -1;
    v.pv = e.pv;
    const brise = v.bouclier > 0 && e.bouclier <= 0;
    v.bouclier = e.bouclier;
    if (e.absorbe > 0) {
      this.statutAnime(v, 'bouclier-coup', source !== undefined && source.x > v.x);
      jouer(brise ? 'bouclier-brise' : 'bouclier-coup');
    }
    // l’éclair blanc et le recul
    v.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(70, () => v.sprite.clearTint());
    // un Mécha plisse les yeux sous le coup (étape 22)
    if (e.pv > 0 && v.fiche.famille === 'mechas') regarder(v.sprite, v.fiche.id, 'touche', e.critique ? 420 : 300);
    // un Follet ou une Ombre : son noyau de lueur vacille
    else if (e.pv > 0) vaciller(this, v.sprite);
    void this.tween({ targets: v, dx: v.dx + sens * 4, duration: 50, yoyo: true, ease: 'Quad.easeOut' });
    secouer(this, e.critique ? 110 : 60, e.critique ? SECOUSSE.critique : SECOUSSE.coup);
    jouer(e.critique ? 'critique' : 'coup');
    const couleur = e.critique ? C.braise[3]! : e.avantage > 1 ? C.foudre[4]! : e.avantage < 1 ? '#c4bccf' : C.blanc; // un coup mal choisi : gris clair, lisible sur le décor (audit D12 : 1,39:1)
    this.chiffre(v, e.critique ? `${e.montant}!` : `${e.montant}`, couleur, e.critique ? 2 : 1);
    this.tirerPv(v);
  }

  private tirerPv(v: Vue): void {
    this.tweens.add({ targets: v, pvAffiche: v.pv, duration: 220, ease: 'Quad.easeOut', onUpdate: () => this.dessinerLigne(v) });
    this.dessinerLigne(v);
  }

  private poserStatut(v: Vue, s: Statut): void {
    if (!v.debout) return;
    v.statuts.add(s);
    if (s === 'etourdissement') {
      this.statutAnime(v, 'etourdi-coup');
      if (!v.etoiles) v.etoiles = effetDeStatut(this, 'etourdi-boucle', v.x, v.y, HAUTEUR[v.fiche.id]!).setDepth(801);
    } else this.statutAnime(v, s);
    this.dessinerStatuts(v);
    this.dessinerLigne(v);
  }

  /** Le rang d’icônes au-dessus de la créature : un statut, une icône (étourdissement mis à part : ses étoiles tournent). */
  private dessinerStatuts(v: Vue): void {
    v.icones.forEach((i) => i.destroy());
    v.icones = [...v.statuts]
      .filter((s) => s !== 'etourdissement')
      .map((s) => {
        const i = this.add.image(v.x, v.y, this.textures.exists(`statut-${s}`) ? `statut-${s}` : 'statut-marque').setScale(net(0.5)).setDepth(802);
        // l’icône de la Riposte prend, comme son animation, la couleur du statut qu’elle rendra
        const t = s === 'riposte' ? TEINTE_DE_RIPOSTE[statutDeLaRiposte(v.fiche.speciale) ?? ''] : undefined;
        return t !== undefined ? i.setTint(t) : i;
      });
  }

  private retirerStatut(v: Vue, s: Statut): void {
    v.statuts.delete(s);
    if (s === 'etourdissement') {
      v.etoiles?.destroy();
      v.etoiles = undefined;
    }
    this.dessinerStatuts(v);
    this.dessinerLigne(v);
  }

  /**
   * Un effet animé (8 images sur fond noir) posé en lumière additive. La
   * promesse se résout au pic de l’animation (5e image) : c’est là que les
   * coups tombent.
   */
  private effetAnime(cle: string, x: number, y: number, origine: [number, number], echelle: number, retourne = false, delai = 0): Promise<void> {
    let finir: () => void = () => undefined;
    this.finsDEffets.push(new Promise((r) => (finir = r)));
    return new Promise((pic) => {
      const lancer = () => {
        const s = this.add.sprite(x, y, `fx-${cle}`, 0).setOrigin(...origine).setScale(echelle).setDepth(860).setBlendMode(Phaser.BlendModes.ADD).setFlipX(retourne);
        s.anims.timeScale = this.time.timeScale;
        let fait = false;
        s.on('animationupdate', (_a: unknown, frame: Phaser.Animations.AnimationFrame) => {
          if (!fait && frame.index >= 5) {
            fait = true;
            pic();
          }
        });
        s.once('animationcomplete', () => {
          if (!fait) pic();
          s.destroy();
          finir();
        });
        s.play(`fx-${cle}`);
      };
      if (delai > 0) this.time.delayedCall(delai, lancer);
      else lancer();
    });
  }

  private voile?: Phaser.GameObjects.Rectangle;
  private bandeauSpeciale?: Phaser.GameObjects.Container;
  /** Les effets animés en cours : la lumière ne revient qu’une fois qu’ils sont finis. */
  private finsDEffets: Promise<void>[] = [];
  private enVedette: Vue[] = [];

  /**
   * La spéciale se met en scène : le terrain s’assombrit, la créature reste
   * dans la lumière, son nom et celui de la capacité passent en grand.
   */
  private async annoncerSpeciale(v: Vue, nom: string): Promise<void> {
    this.voile?.destroy();
    this.voile = this.add.rectangle(0, 0, 640, 360, hex('#0b0812'), 0).setOrigin(0, 0).setDepth(700);
    this.tweens.add({ targets: this.voile, fillAlpha: 0.5, duration: 120 });
    this.enVedette = [v];
    v.sprite.setDepth(750);
    v.socle.setDepth(749);
    this.effet('lueur', v.x, v.y - HAUTEUR[v.fiche.id]! / 2, 1.6);
    v.sprite.setTint(hex(C.braise[4]!)).setTintMode(Phaser.TintModes.ADD);
    // l’attente avant la spéciale (le « magic standby » de Brave Exvius) : la créature se ramasse de 2 px pendant
    // que l’énergie monte, puis se détend d’un coup ; par pas entiers, sur ses calques
    if (!MOUVEMENT_REDUIT)
      this.tweens.chain({
        targets: v,
        tweens: [
          { dy: 2, duration: 130, ease: 'Stepped', easeParams: [2] },
          { dy: -3, duration: 70, ease: 'Quad.easeOut' },
          { dy: 0, duration: 110, ease: 'Quad.easeIn' },
        ],
      });
    // le nom de la capacité arrive dans un bandeau de biais, comme au théâtre (guide de style, 8.8)
    jouer('speciale');
    direAuLecteur(`${v.fiche.nom}${v.camp === 'joueur' ? '' : ', en face,'} lance ${nom}.`);
    this.bandeauSpeciale?.destroy();
    const bandeau = this.add.container(700, 160).setDepth(1100).setAngle(-5);
    this.bandeauSpeciale = bandeau;
    const g = this.add.graphics();
    g.fillStyle(hex('#1a1220'), 0.92).fillPoints([new Phaser.Math.Vector2(-150, -16), new Phaser.Math.Vector2(160, -16), new Phaser.Math.Vector2(150, 16), new Phaser.Math.Vector2(-160, 16)], true);
    g.fillStyle(hex('#b18d6a'), 1).fillRect(-150, -17, 310, 1).fillRect(-160, 16, 310, 1);
    g.fillStyle(hex(v.camp === 'joueur' ? CAMP.joueur : CAMP.adversaire), 1).fillRect(-150, -15, 4, 30);
    const qui = this.texte(-132, -9, v.fiche.nom, { couleur: v.camp === 'joueur' ? C.parchemin[2]! : C.aube[3]!, police: 'nom' }, [0, 0.5]);
    const titre = this.texte(-132, 5, nom, { couleur: C.braise[4]!, police: 'titre' }, [0, 0.5]);
    bandeau.add([g, qui, titre]);
    this.tweens.add({ targets: bandeau, x: 320, duration: 140, ease: 'Cubic.easeOut' });
    await this.attendre(300);
    v.sprite.clearTint();
    this.tweens.add({ targets: bandeau, x: -60, alpha: 0, duration: 160, delay: 200, ease: 'Cubic.easeIn', onComplete: () => { bandeau.destroy(); if (this.bandeauSpeciale === bandeau) this.bandeauSpeciale = undefined; } });
  }

  /** La fin de la mise en scène d’une spéciale : la lumière revient sur tout le terrain. */
  private leverLeVoile(): void {
    if (!this.voile) return;
    const voile = this.voile;
    this.voile = undefined;
    this.tweens.add({ targets: voile, fillAlpha: 0, duration: 180, onComplete: () => voile.destroy() });
    for (const v of this.enVedette) {
      v.sprite.setDepth(v.y);
      v.socle.setDepth(v.y - 1);
    }
    this.enVedette = [];
  }

  private async extinction(v: Vue): Promise<void> {
    v.debout = false;
    v.statuts.clear();
    v.etoiles?.destroy();
    v.etoiles = undefined;
    this.dessinerStatuts(v);
    v.bouclier = 0;
    this.dessinerLigne(v);
    for (const o of v.ligne.groupe) (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha?.(0.45);
    v.sprite.clearTint();
    this.effet('extinction', v.x, v.y - HAUTEUR[v.fiche.id]! / 2, 1.6);
    this.time.delayedCall(120, () => this.effet('fumee', v.x, v.y - 10, 1, -14));
    // la lueur s’éteint en trois paliers, puis le corps s’affaisse de 4 px et disparaît (6.5)
    await eteindre(this, v.sprite, v.socle, (dy, duree) => this.tweens.add({ targets: v, dy, duration: duree, ease: 'Quad.easeIn' }));
  }

  private tomberLaNuit(m: number): void {
    const force = Math.min(0.42, 0.14 + (m - 1.1) * 0.6);
    this.tweens.add({ targets: this.voileDeNuit, fillAlpha: force, duration: 900 });
    const sombre = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(hex(C.nuit[4]!)), 100, Math.round(force * 100));
    for (const k of [4, 5]) this.calques[k]?.setTint(Phaser.Display.Color.GetColor(sombre.r, sombre.g, sombre.b));
    const pct = Math.round((m - 1) * 100);
    this.annoncer(m <= 1.1 ? 'LA NUIT TOMBE' : `LA NUIT S’ÉPAISSIT · +${pct}%`, C.lune[3]!, m <= 1.1 ? 2 : 1);
  }

  // ————————————————————————— petits effets

  /** Une animation de statut ou de soin (planches de l’étape 19), posée sur la créature. */
  private statutAnime(v: Vue, cle: string, retourne = false): void {
    if (!v.debout && cle !== 'soin') return;
    // la Riposte est dessinée en blanc : elle prend la couleur du statut qu’elle rendra (manifeste F : braise pour
    // la Brûlure de Forge vivante, onde pour le Ralentissement d’Hérisse-rubis), pas celle de l’élément du porteur
    const teinte = cle === 'riposte' ? TEINTE_DE_RIPOSTE[statutDeLaRiposte(v.fiche.speciale) ?? ''] : undefined;
    effetDeStatut(this, ANIMS_DE_STATUT[cle] ? cle : 'marque', v.x, v.y, HAUTEUR[v.fiche.id]!, retourne, teinte);
  }

  private effet(cle: string, x: number, y: number, echelle: number, montee = 0): void {
    const img = this.add.image(Math.round(x), Math.round(y), `effet-${cle}`).setDepth(850).setScale(echelle * 0.6).setAlpha(1);
    this.tweens.add({ targets: img, scale: echelle, duration: 120, ease: 'Back.easeOut' });
    this.tweens.add({ targets: img, alpha: 0, y: y + montee, delay: 140, duration: 220, onComplete: () => img.destroy() });
  }

  /**
   * La victoire éclaire le terrain d’une lueur chaude et douce (un tiers d’opacité, 320 ms), pas d’un éclair blanc
   * plein écran ; rien en mouvement réduit (audit D14).
   */
  private lueurDeVictoire(): void {
    if (MOUVEMENT_REDUIT) return;
    const r = this.add.rectangle(0, 0, 640, 360, 0xffecc8, 0.3).setOrigin(0, 0).setDepth(1090).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: r, alpha: 0, duration: 320, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
  }

  /**
   * La défaite a son ambiance à elle (audit D41 : elle ressemblait trop à la victoire) : la nuit se referme, un voile
   * froid tombe sur le terrain et la lanterne du haut baisse. En mouvement réduit, tout se pose d’un coup.
   */
  private ombreDeDefaite(): void {
    const d = MOUVEMENT_REDUIT ? 0 : 700;
    this.tweens.add({ targets: this.voileDeNuit, fillAlpha: 0.5, duration: d });
    const froid = this.add.rectangle(0, 0, 640, 360, 0x6a7cb0, MOUVEMENT_REDUIT ? 0.3 : 0).setOrigin(0, 0).setDepth(11).setBlendMode(Phaser.BlendModes.MULTIPLY);
    if (!MOUVEMENT_REDUIT) this.tweens.add({ targets: froid, fillAlpha: 0.3, duration: d });
    this.lanterneDuHaut?.setTint(0x8a8aa0);
  }

  /**
   * Les textes qui montent d’une même créature à moins d’une demi-seconde d’écart s’empilent au lieu de se
   * recouvrir (audit D11 : « Four vivant » posé sur « 17 ») : rend l’étage du prochain, de 0 à 3.
   */
  private etages = new WeakMap<Vue, { t: number; n: number }>();
  private etage(v: Vue): number {
    const maintenant = this.time.now;
    const p = this.etages.get(v);
    const n = p && maintenant - p.t < 450 / this.vitesse ? (p.n + 1) % 4 : 0;
    this.etages.set(v, { t: maintenant, n });
    return n;
  }

  /** Un chiffre qui jaillit en arc au-dessus de la créature ; un critique gonfle d’abord. */
  private chiffre(v: Vue, contenu: string, couleur: string, echelle = 1): void {
    const x0 = v.x + Phaser.Math.Between(-4, 4);
    const y0 = v.y - HAUTEUR[v.fiche.id]! - 8 - this.etage(v) * 12;
    const derive = (v.camp === 'joueur' ? 1 : -1) * Phaser.Math.Between(8, 16);
    const img = this.texte(x0, y0, contenu, { couleur, police: echelle > 1 ? 'gros' : 'chiffre', contour: true }, [0.5, 1]).setDepth(950);
    const etat = { t: 0 };
    this.tweens.add({
      targets: etat,
      t: 1,
      duration: 620,
      onUpdate: () => {
        const t = etat.t;
        img.setPosition(x0 + derive * t, y0 - 26 * 4 * t * (1 - t) + 8 * t);
        img.setAlpha(t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
      },
      onComplete: () => img.destroy(),
    });
    if (echelle > 1) this.tweens.add({ targets: img, scale: { from: 1.7, to: 1 }, duration: 200, ease: 'Back.easeOut' });
  }

  /**
   * Un passif qui se déclenche : son nom monte au-dessus de la créature, dans
   * un liseré de lueur, sans arrêter le combat.
   */
  private annoncerPassif(v: Vue, nom: string): void {
    if (!v.debout) return;
    const x0 = v.x;
    const y0 = v.y - HAUTEUR[v.fiche.id]! - 18 - this.etage(v) * 12;
    const t = this.texte(x0, y0, nom, { couleur: C.braise[4]!, police: 'nom', contour: true }, [0.5, 1]).setDepth(951).setAlpha(0);
    const halo = this.add.image(x0, y0 - 4, 'px-halo').setBlendMode(Phaser.BlendModes.ADD).setTint(0xf8962d).setScale(t.width / 22, 0.5).setAlpha(0).setDepth(950);
    this.tweens.add({ targets: [t, halo], alpha: { from: 0, to: 1 }, y: '-=6', duration: 160, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: [t, halo], alpha: 0, y: '-=6', delay: 700, duration: 260, onComplete: () => (t.destroy(), halo.destroy()) });
  }

  private petitTexte(v: Vue, contenu: string, couleur: string): void {
    this.chiffre(v, contenu, couleur);
  }

  /** Le bandeau sous la lanterne : qui agit, et avec quoi. */
  private journal: Phaser.GameObjects.GameObject[] = [];
  private majJournal(v: Vue, nom: string, speciale: boolean): void {
    this.journal.forEach((o) => o.destroy());
    const qui = this.texte(0, 0, `${v.fiche.nom} · `, { couleur: v.camp === 'joueur' ? C.parchemin[2]! : C.aube[4]!, police: 'nom' }).setDepth(1002);
    const quoi = this.texte(0, 0, nom + (speciale ? ' !' : ''), { couleur: speciale ? C.braise[4]! : C.parchemin[2]!, police: 'nom' }).setDepth(1002);
    const l = qui.width + quoi.width;
    const x0 = Math.round(320 - l / 2);
    qui.setPosition(x0, 104).setOrigin(0, 0.5);
    quoi.setPosition(x0 + qui.width, 104).setOrigin(0, 0.5);
    const lb = Math.min(196, Math.max(138, Math.round(l) + 34));
    const fond = this.add.rectangle(Math.round(320 - lb / 2), 95, lb, 18, hex('#1e1620'), 0.85).setOrigin(0, 0).setDepth(1000);
    this.journal = [fond, filet(this, Math.round(320 - lb / 2), 93, lb), filet(this, Math.round(320 - lb / 2), 111, lb), qui, quoi];
  }

  private annoncer(contenu: string, couleur: string, echelle: number): void {
    this.annonceNuit?.destroy();
    const img = this.texte(320, 160, contenu, { couleur, police: echelle > 1 ? 'gros' : 'titre', contour: true }, [0.5, 0.5]).setDepth(1100).setAlpha(0);
    this.annonceNuit = img;
    this.tweens.add({ targets: img, alpha: 1, duration: 200, yoyo: true, hold: 900, onComplete: () => img.destroy() });
  }

  private finir(vainqueur: Camp, actions: number): void {
    if (this.fini) return;
    this.fini = true;
    this.boutonPasser?.detruire();
    if (this.defi) return this.finirLeDefi(this.defi, vainqueur, actions);
    const victoire = vainqueur === 'joueur';
    const e = etapeDeLaRoute(this.etape);
    const avant = etat.partie;
    const prime = primeDeLEtape(avant, Boolean(e.gardien), equilibrage.economie);
    etat.partie = finirCombat(avant, this.etape, victoire, e.lueur, ROUTE.length, prime);
    const debloque = etat.partie.franchies > avant.franchies;
    const gagne = victoire ? etat.partie.lueur - avant.lueur : 0;
    etat.reculs = victoire ? 0 : etat.reculs + 1;
    // trois défaites de suite à l’étape qu’on n’a pas encore franchie : l’enchaînement s’arrête (comme hors ligne)
    let arret = false;
    if (this.etape === avant.franchies && etat.enchainer) {
      etat.echecsALaFrontiere = victoire ? 0 : etat.echecsALaFrontiere + 1;
      if (etat.echecsALaFrontiere >= 3 && etat.enchainer) {
        etat.enchainer = false;
        etat.echecsALaFrontiere = 0;
        arret = true;
      }
    }
    const ouvert = nouveauxDeblocages(avant.franchies, etat.partie.franchies).map((d) => d.cle);
    etat.dernierResultat = { etape: this.etape, victoire, lueur: Math.round(gagne), debloque, deblocages: ouvert, ...(arret ? { arret } : {}) };
    if (victoire) {
      // une première victoire sonne la fanfare (section 8.7)
      jouer(debloque ? 'fanfare' : 'victoire');
      // la nuit recule un instant : le terrain s’éclaircit
      this.tweens.add({ targets: this.voileDeNuit, fillAlpha: 0, duration: MOUVEMENT_REDUIT ? 0 : 400 });
      this.lueurDeVictoire();
    } else this.ombreDeDefaite();

    // la première victoire porte sa prime : la Cire, qui paiera les Appels
    // … et les Cœurs de lueur, qui paient l’évolution ; un Gardien donne aussi sa breloque (étape U)
    const coeurs = prime.coeurs ? ` · +${prime.coeurs} Cœur${prime.coeurs > 1 ? 's' : ''}` : '';
    const note = victoire && debloque ? (e.gardien ? `Le Gardien est vaincu ! +${prime.cire} Cire${coeurs}` : `Étape suivante débloquée · +${prime.cire} Cire${coeurs}`) : `${actions} actions`;
    const breloque = victoire && debloque ? prime.breloque : undefined;
    this.afficherLaFin(victoire, victoire ? `+${Math.round(gagne)} Lueur` : 'Ravive la Flamme', note, vainqueur, actions, breloque);
  }

  /**
   * La posture de victoire (le « win » de Brave Exvius) : les vainqueurs debout font deux petits bonds, l’un après
   * l’autre, et leur lueur s’avive un instant ; rien en mouvement réduit.
   */
  private celebrer(vainqueur: Camp): void {
    if (MOUVEMENT_REDUIT) return;
    [...this.vues.values()]
      .filter((v) => v.camp === vainqueur && v.debout)
      .forEach((v, n) => {
        this.time.delayedCall(n * 90, () => {
          if (!v.debout) return;
          this.tweens.add({ targets: v, dy: -5, duration: 120, ease: 'Quad.easeOut', yoyo: true, repeat: 1, repeatDelay: 40 });
          this.effet('lueur', v.x, v.y - HAUTEUR[v.fiche.id]! / 2, 1.1, -8);
        });
      });
  }

  /** Le défi de la semaine fini : la prime une fois par semaine, rien d’autre ne bouge sur la Route. */
  private finirLeDefi(defi: DefiDeLaSemaine, vainqueur: Camp, actions: number): void {
    const victoire = vainqueur === 'joueur';
    const deja = defiReleve(etat.partie, defi.semaine);
    if (victoire) {
      etat.partie = releverLeDefi(etat.partie, defi);
      // la prime est écrite tout de suite : fermer l’onglet sur l’écran de fin ne la perd pas
      sauver();
      jouer(deja ? 'victoire' : 'fanfare');
      this.tweens.add({ targets: this.voileDeNuit, fillAlpha: 0, duration: MOUVEMENT_REDUIT ? 0 : 400 });
      this.lueurDeVictoire();
    } else this.ombreDeDefaite();
    const note = !victoire ? `${actions} actions · le défi t’attend jusqu’à lundi` : deja ? 'Déjà relevé cette semaine : pas de prime' : `+${DEFI.cire} Cire`;
    const breloque = victoire && !deja ? defi.breloque : undefined;
    this.afficherLaFin(victoire, victoire ? 'Défi relevé' : 'Le défi tient bon', note, vainqueur, actions, breloque);
  }

  /** Le panneau de fin : Victoire ou Défaite, ce qu’on a gagné, puis retour à la Route au clic ou après 2,5 s. */
  private afficherLaFin(victoire: boolean, titreTexte: string, note: string, vainqueur: Camp, actions: number, breloque?: Breloque): void {
    this.celebrer(vainqueur);
    const ligne2 = breloque ? `Breloque : ${BRELOQUES[breloque].nom}` : undefined;
    direAuLecteur(`${victoire ? 'Victoire' : 'Défaite'} : ${titreTexte}. ${note}.${ligne2 ? ` ${ligne2}.` : ''} Clique ou attends pour revenir à la Route.`);
    const fond = this.panneau(210, 140, 220, ligne2 ? 92 : 84, 'panneau-grand').setDepth(1200).setAlpha(0);
    // la défaite garde un panneau refroidi, la victoire son bronze (audit D41)
    if (!victoire) fond.setTint(0xb4bcd6);
    const pl = plaque(this, 320, 132, victoire ? 'Victoire' : 'Défaite', victoire ? C.braise[4]! : C.aube[3]!);
    pl.fond.setDepth(1201).setAlpha(0);
    pl.texte.setDepth(1202).setAlpha(0);
    const titre = this.texte(320, 164, titreTexte, { couleur: victoire ? C.braise[4]! : C.parchemin[2]!, police: victoire ? 'gros' : 'titre' }, [0.5, 0.5]).setDepth(1201).setAlpha(0);
    const sous = this.texte(320, 188, note, { couleur: C.parchemin[1]!, police: 'nom' }, [0.5, 0.5]).setDepth(1201).setAlpha(0);
    // une breloque gagnée : une ligne de plus, avec son image
    const lignes: Phaser.GameObjects.GameObject[] = [];
    if (ligne2) {
      const t = this.texte(326, 202, ligne2, { couleur: C.braise[4]!, police: 'nom' }, [0.5, 0.5]).setDepth(1201).setAlpha(0);
      const ic = this.add.image(Math.round(326 - t.width / 2 - 10), 202, `breloque-${breloque}`).setScale(net(0.5)).setDepth(1201).setAlpha(0);
      lignes.push(t, ic);
    }
    const relance = this.texte(320, ligne2 ? 216 : 206, 'clique pour continuer', { couleur: C.parchemin[0]!, police: 'texte' }, [0.5, 0.5]).setDepth(1201).setAlpha(0);
    this.tweens.add({ targets: [pl.fond, pl.texte], alpha: 1, duration: 300 });
    this.tweens.add({ targets: [fond, titre, sous, relance, ...lignes], alpha: 1, duration: 300 });
    this.signaler(true, vainqueur, actions);
    let parti = false;
    const suivant = () => {
      if (parti) return;
      parti = true;
      quitterVers(this, 'route');
    };
    this.time.delayedCall(400, () => this.input.once('pointerdown', suivant));
    // 2,5 s réelles, quelle que soit la vitesse
    this.time.delayedCall(2500 * this.time.timeScale, suivant);
  }

}
