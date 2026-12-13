import { APPEL, eveillerDansLaPartie, lireSynergies, monterLaFlamme, peutEveiller, peutMonterLaFlamme, prixDeLaFlamme, puissanceDEquipe, SYNERGIES, type CleDeSynergie, type SynergieLue } from '@patalight/coeur';
import { creatures as toutes, equilibrage, type CaseDeFormation, type CreatureDeDonnees, chapitres } from '@patalight/donnees';
import Phaser from 'phaser';
import { apparenceDe, coutDeLaSpeciale, eveilDe, texteDeLaSpeciale, texteDuPassif, ficheDeLaPartie, cleVisuelle, nomDansLaPartie, nomDeLaSpeciale, stadeDeLaPartie, statsDansLaPartie } from '../creatures';
import { MAX_EQUIPE, equipeApresGeste, exposees, type Cible, type Colonne, type Origine } from '../equipe';
import { dansLesPlaces, placesDEquipe } from '../deblocages';
import { etat } from '../etat';
import { affichage, net, netDans } from '../echelle';
import { etapeDeLaRoute } from '../route';
import { compact, insecable } from '../textes';
import { jouer } from '../sons';
import { sauver } from '../persistance';
import { Bouton, etoiles, fenetreOuverte, direAuLecteur, MOUVEMENT_REDUIT, C, HAUTEUR, LARGEUR, cadrer, chargerLesImages, entrerParVolet, faireArriver, filet, hex, ombre, panneau, plaque, poserDecor, poserOnglets, quitterVers, texte, type Texte } from './commun';
import { creerTexturesDeCoups } from './coups';
import { aSonRepos, composerRepos, faireCligner } from './repos';
import { habiller, texteFixe } from './apparence';

/**
 * L’écran d’Équipe (jalon 3, section 7.3).
 *
 * Grille de 8 px. À gauche, la puissance et la fiche de ce qu’on survole (une
 * créature ou une synergie). Au centre, les six cases de ta formation, colonne
 * avant à gauche comme sur le terrain (ton équipe regarde vers la gauche). À
 * droite, les sept synergies. En bas, toutes tes créatures.
 *
 * Deux façons de composer : glisser une créature vers une case, ou la toucher
 * puis toucher la case (au doigt, un premier toucher montre le résultat, un
 * second le confirme). Pendant le geste, la formation, la réserve, les
 * synergies et la puissance montrent déjà ce qu’on obtiendrait. Une pose se
 * défait pendant quelques secondes avec « Annuler ».
 */

interface Case {
  colonne: Colonne;
  rangee: 0 | 1 | 2;
  x: number;
  y: number;
}

// ——— la grille de l’écran (pixels du monde, pas de 8)
const HAUT = { y: 8, h: 26 };
const FORMATION = { x: 144, y: 44, l: 248, h: 214 };
const SYNERGIE = { x: 400, y: 44, l: 232, h: 214 };
const FICHE = { x: 8, y: 44, l: 128, h: 214 };
const RESERVE = { x: 8, y: 272, l: 624, h: 80 };
// six cases de 92×52, gouttières de 8
const L_CASE = 92;
const H_CASE = 52;
const CASES: Case[] = (['avant', 'arriere'] as const).flatMap((colonne) =>
  ([0, 1, 2] as const).map((rangee) => ({ colonne, rangee, x: colonne === 'avant' ? 218 : 318, y: 94 + rangee * 60 })),
);
// les tuiles de la réserve, 50×50 au pas de 56
const L_TUILE = 50;
const H_TUILE = 50;
const PAS_TUILE = 56;
/**
 * La rangée défile quand elle ne tient plus (section 10.2, E2) : par pas d’une
 * tuile, entre deux flèches. ?defiler la resserre, pour l’essayer avec les
 * onze créatures d’aujourd’hui.
 */
const LARGEUR_UTILE = new URLSearchParams(window.location.search).has('defiler') ? 300 : RESERVE.l - 12;
/** La rangée ne montre que les créatures possédées (section 4.8) : elle se remesure à chaque ouverture. */
let creatures: CreatureDeDonnees[] = [...toutes];
let DEFILE = false;
/** Combien de tuiles se voient à la fois. */
let VISIBLES = 0;
let X_TUILES = 0;
function mesurerLaRangee(): void {
  creatures = toutes.filter((c) => etat.partie.collection[c.id]);
  DEFILE = creatures.length * PAS_TUILE - 6 > LARGEUR_UTILE;
  VISIBLES = DEFILE ? Math.floor((LARGEUR_UTILE - 40 + 6) / PAS_TUILE) : creatures.length;
  X_TUILES = RESERVE.x + (RESERVE.l - (VISIBLES * PAS_TUILE - 6)) / 2;
}
const Y_TUILES = 284;
// sept lignes de synergie de 28, marges égales de 10 à gauche et à droite
const Y_SYNERGIES = 60;
const H_LIGNE = 28;
const X_LIGNE = SYNERGIE.x + 10;
const L_LIGNE = SYNERGIE.l - 20;
/** La ligne du pied de la formation (consigne, rappel, « Annuler »). */
const Y_PIED = FORMATION.y + FORMATION.h - 9;
/** Les bords intérieurs du cartouche de puissance, en haut à gauche. */
const PUISSANCE = { gauche: 18, droite: 126 };
/** Combien de temps « Annuler » reste proposé après une pose. */
const DUREE_ANNULER = 5000;

const COULEUR: Record<CleDeSynergie, string> = { braise: '#f8962d', onde: '#46c7df', seve: '#85cf4c', foudre: '#eae142', follets: '#cfe3d8', mechas: '#a9c4dc', ombres: '#c4a0ea' };
const NOM_AXE: Record<string, string> = { braise: 'Braise', onde: 'Onde', seve: 'Sève', foudre: 'Foudre', follets: 'Follets', mechas: 'Méchas', ombres: 'Ombres' };
const NOM_ROLE: Record<string, string> = { rempart: 'Rempart', assaillant: 'Assaillant', guerisseur: 'Guérisseur', entraveur: 'Entraveur', soutien: 'Soutien' };
const NOM: Record<string, string> = Object.fromEntries(SYNERGIES.map((s) => [s.cle, s.nom]));
// les couleurs de l’écran, chacune pour un seul sens
const ROUGE = '#e1627c'; // refus, perte
const BLANC = '#f3ebd5'; // la case visée, qui accepte
const AMBRE = '#ffe7a3'; // ce qui pulse pendant un geste : cibles possibles, créature choisie
const CYAN = '#a8e6ff'; // les crochets de la créature décrite par la fiche
const ETEINT = '#9a8e98';

const donnees = (id: string): CreatureDeDonnees => toutes.find((c) => c.id === id)!;
const membres = (equipe: readonly CaseDeFormation[]) => equipe.map(([id]) => ({ id, element: donnees(id).element, famille: donnees(id).famille }));
/** L’échelle qui fait tenir une créature dans un cadre, sans jamais dépasser l’échelle donnée. */
/** L’échelle qui fait tenir une créature dans un cadre : sa forme du moment (stade 2 ou 3) est plus grande. */
const echelleDans = (id: string, l: number, h: number, max: number) => {
  const c = cleVisuelle(etat.partie, id);
  return netDans(Math.min(max, h / HAUTEUR[c]!, l / LARGEUR[c]!));
};
const largeurDe = (id: string) => LARGEUR[cleVisuelle(etat.partie, id)]!;
const echelleCase = (id: string) => echelleDans(id, L_CASE - 16, H_CASE - 12, 0.8);
const caseDe = (colonne: Colonne, rangee: number) => CASES.find((c) => c.colonne === colonne && c.rangee === rangee)!;
const memeCase = (a: Case | 'reserve' | undefined, b: Case | 'reserve' | undefined) => a !== undefined && a === b;
/** Après un deux-points, pas de majuscule. */
const minuscule = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** Une majuscule en tête et un point au bout. */
const phrase = (t: string) => {
  if (!t) return t;
  const s = insecable(t.charAt(0).toUpperCase() + t.slice(1));
  return /[.!?]$/.test(s) ? s : `${s}.`;
};

/** Le geste en cours : glissé (la créature suit le pointeur) ou choisi (touchée, en attente d’une case). */
interface Geste {
  origine: Origine;
  fantome: Phaser.GameObjects.Image;
  ombre: Phaser.GameObjects.Image;
  survol?: Case | 'reserve';
  depart: { x: number; y: number };
  glisse: boolean;
  choisi: boolean;
  /** Au doigt : la case touchée une première fois, qu’un second toucher confirme. */
  aConfirmer?: Case | 'reserve';
  /** Les cases où ce geste peut aboutir, calculées à la saisie. */
  possibles: Set<Case>;
  /** Le retour en réserve est-il permis (jamais pour la dernière créature) ? */
  versReserve: boolean;
  /** Le geste a commencé au doigt : les consignes disent « touche », sinon « clique ». */
  auDoigt: boolean;
  /** Un lâcher refusé : le fantôme repart seul vers son origine. */
  rendu?: boolean;
  /** Saisie depuis sa tuile de la réserve (créature déjà en équipe) : y revenir annule, sans la retirer. */
  depuisTuile?: boolean;
  /** Ce que montre l’aperçu en ce moment, pour ne pas le redessiner pour rien. */
  cleApercu?: string;
  /** La fiche montre-t-elle la créature portée comme exposée ? */
  ficheExposee?: boolean;
}

export class Equipe extends Phaser.Scene {
  /** Le clavier (E2) : la tuile ou la case qui a le focus, et son cadre. */
  private focus?: { zone: 'reserve'; i: number } | { zone: 'case'; c: number };
  private cadreFocus!: Phaser.GameObjects.Graphics;
  private flammeTexte!: Texte;
  private boutonFlamme!: Bouton;
  /** La première tuile visible quand la rangée défile. */
  private premiere = 0;
  private flecheG?: Bouton;
  private flecheD?: Bouton;
  /** Un doigt posé sur une tuile d’une rangée qui défile : on ne sait pas encore s’il défile ou s’il porte. */
  private attenteDoigt?: { id: string; x: number; bouge: boolean };
  private plateau: Phaser.GameObjects.GameObject[] = [];
  private reserve: Phaser.GameObjects.GameObject[] = [];
  private lignes: Phaser.GameObjects.GameObject[] = [];
  private fiche: Phaser.GameObjects.GameObject[] = [];
  /** Le joueur s’est servi du clavier : les aides citent les touches. */
  private auClavier = false;
  private eclairage!: Phaser.GameObjects.Graphics;
  private pulsation!: Phaser.GameObjects.Graphics;
  private reperes!: Phaser.GameObjects.Graphics;
  private consigne?: Texte;
  private pied?: Texte;
  private puissanceAffichee = 0;
  private puissanceTexte!: Texte;
  private puissanceLibelle!: Texte;
  private ecartTexte!: Texte;
  private roulement?: Phaser.Tweens.Tween;
  private geste?: Geste;
  private synergieSurvolee?: CleDeSynergie;
  private survolee?: string;
  private ficheMontree?: string;
  private derniereCreature?: string;
  private figurines: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private annuler?: { avant: CaseDeFormation[]; bouton: Bouton; minuterie: Phaser.Time.TimerEvent };
  private animerDecor: (t: number) => void = () => undefined;
  private part = false;

  constructor() {
    super('equipe');
  }

  /** Une créature choisie au Registre (mode « choisir ») : sa tuile est mise en vue et prend le focus. */
  private montrer?: string;

  init(donnees?: { montrer?: string }): void {
    this.montrer = donnees?.montrer;
    // l’équipe ne dépasse jamais ses places (section 4.10)
    etat.equipe = dansLesPlaces(etat.equipe, etat.partie.franchies);
    this.premiere = 0;
    this.focus = undefined;
    this.attenteDoigt = undefined;
    this.plateau = [];
    this.reserve = [];
    this.lignes = [];
    this.fiche = [];
    this.figurines = new Map();
    this.geste = undefined;
    this.consigne = undefined;
    this.pied = undefined;
    this.roulement = undefined;
    this.synergieSurvolee = undefined;
    this.survolee = undefined;
    this.ficheMontree = undefined;
    this.derniereCreature = undefined;
    this.annuler = undefined;
    this.part = false;
  }

  preload(): void {
    chargerLesImages(this);
  }

  create(): void {
    mesurerLaRangee();
    // la scène est réutilisée : on rend les entrées coupées au départ précédent
    this.input.enabled = true;
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;
    cadrer(this);
    creerTexturesDeCoups(this);
    composerRepos(this);
    const decor = poserDecor(this, 7, chapitres[etapeDeLaRoute(etat.etape).chapitre]!.decor);
    this.animerDecor = decor.animer;
    // la nuit tombe sur le décor : l’écran de composition se lit au calme, rien de vif ne passe entre les panneaux
    this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.74).setOrigin(0, 0).setDepth(500);
    // entre les panneaux du haut et la réserve, le voile s’épaissit : aucun réverbère du décor n’y passe comme un objet de l’interface
    this.add.rectangle(0, FORMATION.y + FORMATION.h, 640, RESERVE.y - FORMATION.y - FORMATION.h, hex(C.nuit[0]!), 0.92).setOrigin(0, 0).setDepth(999);

    poserOnglets(this, 'equipe', (cle) => this.aller(cle), HAUT.h);

    // en haut à gauche : la puissance de l’équipe, synergies comprises ; pendant un geste, l’écart
    panneau(this, 8, HAUT.y, 128, HAUT.h);
    const yH = HAUT.y + HAUT.h / 2;
    this.puissanceLibelle = texte(this, PUISSANCE.gauche, yH, 'Puissance', { couleur: C.parchemin[1]!, police: 'nom' }, [0, 0.5]).setDepth(1002);
    this.ecartTexte = texte(this, 0, yH, '', { couleur: BLANC, police: 'petitchiffre' }, [1, 0.5]).setDepth(1002);
    this.puissanceTexte = texte(this, PUISSANCE.droite, yH, '0', { couleur: C.braise[4]!, police: 'gros' }, [1, 0.5]).setDepth(1002);

    panneau(this, FICHE.x, FICHE.y, FICHE.l, FICHE.h);
    panneau(this, FORMATION.x, FORMATION.y, FORMATION.l, FORMATION.h, 'panneau-grand');
    plaque(this, FORMATION.x + FORMATION.l / 2, FORMATION.y - 8, 'Formation');
    texte(this, caseDe('avant', 0).x, 60, 'Avant', { couleur: C.parchemin[1]!, police: 'nom' }, [0.5, 0.5]).setDepth(1002);
    texte(this, caseDe('arriere', 0).x, 60, 'Arrière', { couleur: C.parchemin[1]!, police: 'nom' }, [0.5, 0.5]).setDepth(1002);
    panneau(this, SYNERGIE.x, SYNERGIE.y, SYNERGIE.l, SYNERGIE.h, 'panneau-grand');
    plaque(this, SYNERGIE.x + SYNERGIE.l / 2, SYNERGIE.y - 8, 'Synergies');
    panneau(this, RESERVE.x, RESERVE.y, RESERVE.l, RESERVE.h);
    plaque(this, 320, RESERVE.y - 8, 'Tes créatures');
    // le Registre en mode « choisir » : toute la collection, filtres compris, pour trouver vite une créature (section 7.1) ;
    // le bouton se tient sur le bord du panneau, à la hauteur de la plaque du titre
    const auRegistre = new Bouton(this, RESERVE.x + RESERVE.l - 80, RESERVE.y - 8, 70, 17, 'Choisir (C)', () => this.aller('registre', { choisir: true }), 'petit', 'etiquette');
    auRegistre.monterAu(1004);

    // au centre du bandeau du haut : la Flamme, et de quoi la raviver sans quitter l’écran
    panneau(this, 186, HAUT.y, 196, HAUT.h);
    this.add.image(200, HAUT.y + HAUT.h / 2, 'monnaie-flamme').setScale(net(0.5)).setDepth(1002);
    this.flammeTexte = texte(this, 210, HAUT.y + HAUT.h / 2, '', { couleur: C.parchemin[2]!, police: 'nom' }, [0, 0.5]).setDepth(1002);
    this.boutonFlamme = new Bouton(this, 276, HAUT.y + 3, 100, HAUT.h - 6, '', () => this.raviver(), 'sombre', 'etiquette');
    this.majFlamme();

    this.reperes = this.add.graphics().setDepth(1003.8);
    this.cadreFocus = this.add.graphics().setDepth(1005.5);
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.clavier(e));
    this.eclairage = this.add.graphics().setDepth(1004);
    this.pulsation = this.add.graphics().setDepth(1005);

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const a = this.attenteDoigt;
      if (a && p.isDown) {
        if (p.worldY < RESERVE.y - 2) {
          // le doigt sort de la réserve : il porte la créature
          this.attenteDoigt = undefined;
          this.saisirTuile(a.id, p);
        } else {
          // le long de la rangée : il défile, une tuile par demi-pas
          if (Math.abs(p.worldX - a.x) >= PAS_TUILE / 2 && this.defiler(p.worldX < a.x ? 1 : -1)) a.x = p.worldX;
          if (Math.abs(p.worldX - a.x) > 4) a.bouge = true;
          return;
        }
      }
      this.deplacer(p);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const a = this.attenteDoigt;
      this.attenteDoigt = undefined;
      // un doigt resté sur place : c’est un toucher, la créature est choisie comme d’habitude
      if (a && !a.bouge) this.saisirTuile(a.id, p);
      this.relacher(p);
    });
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.relacher(p));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.toucherAilleurs(p));
    // sortir de la fenêtre ou la quitter des yeux en portant une créature annule le geste
    this.input.on('gameout', () => this.geste?.glisse && !this.geste.choisi && this.abandonner());
    this.game.events.on(Phaser.Core.Events.BLUR, this.abandonner, this);
    this.events.once('shutdown', () => this.game.events.off(Phaser.Core.Events.BLUR, this.abandonner, this));

    // toutes les zones de clic sont posées une fois : les redessins ne touchent qu’au visible
    this.poserZones();
    this.redessiner();
    this.puissanceAffichee = Math.round(this.calculerPuissance(etat.equipe));
    this.puissanceTexte.setText(compact(this.puissanceAffichee));
    this.decrire(etat.equipe[0]?.[0]);
    faireArriver(this);
    entrerParVolet(this);
    // de retour du Registre (mode « choisir ») : la créature retenue est en vue, en vitrine, et a le focus
    const i = this.montrer ? creatures.findIndex((c) => c.id === this.montrer) : -1;
    if (i >= 0) {
      this.premiere = Math.max(0, Math.min(Math.max(0, creatures.length - VISIBLES), i - Math.floor(VISIBLES / 2)));
      this.dessinerReserve(etat.equipe);
      this.majFleches();
      this.focus = { zone: 'reserve', i };
      this.dessinerFocus(true);
    }
  }

  override update(temps: number): void {
    this.animerDecor(temps);
    this.pulsation.clear();
    const g = this.geste;
    if (!g) return;
    // mouvement réduit : les cibles restent allumées sans pulser
    const a = MOUVEMENT_REDUIT ? 1 : 0.5 + 0.5 * Math.sin(temps / 150);
    const refus = this.refus();
    // les cases où le geste peut aboutir pulsent ; celle qu’on vise est blanche, ou rouge si le geste n’y prend pas
    for (const c of CASES) {
      const sous = g.survol === c;
      if (!sous && !g.possibles.has(c)) continue;
      if (sous) {
        // la case visée se distingue des cases possibles par un trait plus épais et un voile, pas seulement par sa teinte
        this.pulsation.fillStyle(hex(refus ? ROUGE : BLANC), 0.1).fillRect(c.x - L_CASE / 2, c.y - H_CASE / 2, L_CASE, H_CASE);
        this.pulsation.lineStyle(3, hex(refus ? ROUGE : BLANC), 1).strokeRect(c.x - L_CASE / 2 + 1.5, c.y - H_CASE / 2 + 1.5, L_CASE - 3, H_CASE - 3);
        continue;
      }
      this.pulsation.lineStyle(2, hex(AMBRE), 0.35 + 0.55 * a);
      this.pulsation.strokeRect(c.x - L_CASE / 2 + 1, c.y - H_CASE / 2 + 1, L_CASE - 2, H_CASE - 2);
    }
    // la réserve devient une zone de dépôt quand on porte une créature de l’équipe (le cadre entoure les tuiles, pas les noms)
    if (g.origine.de === 'case' && !g.depuisTuile && (g.versReserve || g.survol === 'reserve')) {
      const sous = g.survol === 'reserve';
      this.pulsation.lineStyle(2, hex(sous ? (refus ? ROUGE : BLANC) : AMBRE), sous ? 1 : 0.35 + 0.55 * a);
      this.pulsation.strokeRect(X_TUILES - 2, Y_TUILES - 1, VISIBLES * PAS_TUILE - 6 + 4, H_TUILE + 3);
    }
    // la créature choisie au toucher : son emplacement d’origine pulse
    if (g.choisi) {
      this.pulsation.lineStyle(2, hex(AMBRE), 0.45 + 0.55 * a);
      if (g.origine.de === 'reserve' || g.depuisTuile) {
        const i = creatures.findIndex((d) => d.id === g.origine.id);
        if (this.visible(i)) this.pulsation.strokeRect(this.xTuile(i) + 1, Y_TUILES + 1, L_TUILE - 2, H_TUILE - 2);
      } else {
        const c = caseDe(g.origine.colonne, g.origine.rangee);
        this.pulsation.strokeRect(c.x - L_CASE / 2 + 1, c.y - H_CASE / 2 + 1, L_CASE - 2, H_CASE - 2);
      }
    }
  }

  private aller(cle: string, donnees?: object): void {
    if (this.part) return;
    this.part = true;
    this.abandonner();
    // plus aucun geste ne commence sur un écran qui s’en va
    this.input.enabled = false;
    jouer('onglet');
    quitterVers(this, cle, donnees);
  }

  // ————————————————————————— dessin

  private redessiner(): void {
    this.dessinerPlateau(etat.equipe);
    this.dessinerReserve(etat.equipe);
    this.dessinerSynergies(lireSynergies(membres(etat.equipe)));
    this.eclairer();
    this.dessinerReperes();
  }

  /** Un cadre de laiton : fond sombre, sol plus clair en bas, bordure, coins rivetés. */
  private cadre(g: Phaser.GameObjects.Graphics, x: number, y: number, l: number, h: number, fond: string, sol = '#3a2c3c'): void {
    g.fillStyle(hex('#120e1a'), 1).fillRect(x - 1, y - 1, l + 2, h + 2);
    g.fillStyle(hex(fond), 1).fillRect(x, y, l, h);
    g.fillStyle(hex(sol), 1).fillRect(x + 1, y + h - 11, l - 2, 10);
    g.fillStyle(hex('#4c3b4a'), 1).fillRect(x + 1, y + h - 12, l - 2, 1);
    g.lineStyle(1, hex('#8b6a56'), 1).strokeRect(x + 0.5, y + 0.5, l - 1, h - 1);
    g.fillStyle(hex('#d8b48a'), 1);
    for (const [cx, cy] of [[x + 1, y + 1], [x + l - 3, y + 1], [x + 1, y + h - 3], [x + l - 3, y + h - 3]] as const) g.fillRect(cx, cy, 2, 2);
  }

  /** Une créature posée, qui respire par calques si elle a les siens. */
  private creature(id: string, x: number, pieds: number, echelle: number, depart: number): Phaser.GameObjects.Sprite {
    const s = this.add.sprite(x, pieds, `creature-${id}`).setOrigin(0.5, 112 / 128).setScale(echelle);
    // l’apparence choisie au Registre (section 4.9)
    // sa forme du moment (étape T), dans l’apparence choisie au Registre
    const cle = cleVisuelle(etat.partie, id);
    const anime = habiller(s, cle, apparenceDe(etat.partie, id), aSonRepos(this, cle), depart);
    if (anime) faireCligner(s, cle, depart);
    return s;
  }

  /**
   * Les six cases, pour une formation donnée : l’actuelle au repos, ou celle
   * qu’on obtiendrait pendant un geste. Dans l’aperçu, la créature portée est
   * déjà dans sa case, un peu soulevée.
   */
  private dessinerPlateau(equipe: readonly CaseDeFormation[]): void {
    this.plateau.forEach((o) => o.destroy());
    this.plateau = [];
    this.figurines.clear();
    this.pied = undefined;
    const g = this.add.graphics().setDepth(1001);
    this.plateau.push(g);
    const portee = this.geste?.origine.id;
    const apercu = equipe !== etat.equipe;
    const sansAbri = new Set(exposees(equipe));
    for (const c of CASES) {
      const id = equipe.find(([, col, r]) => col === c.colonne && r === c.rangee)?.[0];
      const x0 = c.x - L_CASE / 2;
      const y0 = c.y - H_CASE / 2;
      // l’avant, plus chaud : c’est lui qui tient la Garde
      this.cadre(g, x0, y0, L_CASE, H_CASE, c.colonne === 'avant' ? '#34273a' : '#251d2b');
      if (!id) {
        const places = placesDEquipe(etat.partie.franchies);
        if (equipe.length < places) {
          // une case libre : une croix discrète, pour inviter à y poser quelqu’un
          g.fillStyle(hex('#4c3b4a'), 1).fillRect(c.x - 4, c.y - 6, 9, 1).fillRect(c.x, c.y - 10, 1, 9);
        } else {
          // l’équipe est au complet : la case vide dit qu’il faut d’abord libérer une place (audit D22), et quand
          // la suivante s’ouvre ; un petit cadenas plutôt que la croix
          g.fillStyle(hex('#4c3b4a'), 1).fillRect(c.x - 3, c.y - 6, 7, 6).fillRect(c.x - 2, c.y - 10, 1, 4).fillRect(c.x + 2, c.y - 10, 1, 4).fillRect(c.x - 2, c.y - 10, 5, 1);
          g.fillStyle(hex('#251d2b'), 1).fillRect(c.x, c.y - 4, 1, 2);
          const mot = places < MAX_EQUIPE ? `${places}/${places} · +1 à ${places === 3 ? '1-5' : '1-10'}` : `${places}/${places}`;
          this.plateau.push(texte(this, c.x, c.y + 6, mot, { couleur: C.pierre[2]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002));
        }
        continue;
      }
      const pieds = y0 + H_CASE - 6;
      const e = echelleCase(id);
      const souleve = portee === id && apercu;
      const o = this.add.image(c.x, pieds, ombre(this, Math.max(14, Math.round(largeurDe(id) * e * 0.75)))).setAlpha(0.8).setDepth(1002);
      const img = this.creature(id, c.x, pieds - (souleve ? 3 : 0), e, c.rangee * 4 + (c.colonne === 'avant' ? 0 : 2)).setDepth(1003);
      // au repos pendant un glisser, la case de départ montre un emplacement vide
      if (portee === id && !apercu && this.geste?.glisse && !this.geste.choisi) img.setAlpha(0.2);
      this.figurines.set(id, img);
      this.plateau.push(o, img);
      this.plateau.push(this.add.image(x0 + 8, y0 + 8, `element-${donnees(id).element}`).setScale(net(0.5)).setDepth(1003.2));
      // l’arrière sans personne devant n’a pas d’Abri : une pastille dans le coin haut droit
      if (sansAbri.has(id)) {
        const t = texte(this, x0 + L_CASE - 6, y0 + 8, 'exposée', { couleur: '#ffe4ea', police: 'etiquette' }, [1, 0.5]).setDepth(1003.4);
        const l = Math.round(t.width) + 8;
        const fond = this.add.rectangle(x0 + L_CASE - 2 - l, y0 + 3, l, 10, hex('#8a2440'), 1).setOrigin(0, 0).setDepth(1003.3).setStrokeStyle(1, hex(ROUGE));
        this.plateau.push(fond, t);
      }
    }
    if (!this.consigne) {
      this.pied = texte(this, FORMATION.x + 12, Y_PIED, '', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002);
      this.ecrirePied(equipe, sansAbri.size > 0);
      this.plateau.push(this.pied);
    }
  }

  /** La ligne sous la formation. */
  private ecrirePied(equipe: readonly CaseDeFormation[] = etat.equipe, exposee = exposees(equipe).length > 0): void {
    if (!this.pied) return;
    const places = placesDEquipe(etat.partie.franchies);
    const n = `${equipe.length}/${places} créatures`;
    // tant que l’équipe n’a pas ses cinq places, on dit où vient la suivante
    const suite = places < 5 ? `une place de plus à l’étape ${places === 3 ? '1-5' : '1-10'}` : 'l’avant protège l’arrière au contact';
    this.pied.setText(insecable(exposee ? `${n} · exposée : personne devant elle, pas d’Abri` : `${n} · ${suite}`));
    this.pied.setX(FORMATION.x + 12);
  }

  private occupant(c: Case): string | undefined {
    return etat.equipe.find(([, col, r]) => col === c.colonne && r === c.rangee)?.[0];
  }

  /** La réserve, pour une formation donnée : pendant un geste, la créature qui sortirait le dit déjà. */
  private dessinerReserve(equipe: readonly CaseDeFormation[]): void {
    this.reserve.forEach((o) => o.destroy());
    this.reserve = [];
    const dans = new Set(equipe.map(([id]) => id));
    const avant = new Set(etat.equipe.map(([id]) => id));
    const g = this.add.graphics().setDepth(1001);
    this.reserve.push(g);
    const prise = this.geste?.glisse && !this.geste.choisi && this.geste.origine.de === 'reserve' ? this.geste.origine.id : undefined;
    creatures.forEach((d, i) => {
      if (!this.visible(i)) return;
      const x0 = this.xTuile(i);
      const cx = x0 + L_TUILE / 2;
      const pris = dans.has(d.id);
      const sort = avant.has(d.id) && !pris;
      this.cadre(g, x0, Y_TUILES, L_TUILE, H_TUILE, pris ? '#1e1824' : '#2c2232', pris ? '#2a2230' : '#3a2c3c');
      // une créature en équipe se tient au-dessus du bandeau « en équipe »
      // le sol de la tuile porte « en équipe », ou les PV et l’ATQ (à la Flamme et à l’Éveil) : la créature se tient au-dessus
      const pieds = Y_TUILES + H_TUILE - 12;
      const e = echelleDans(d.id, L_TUILE - 10, H_TUILE - 20, 0.62);
      const img = this.add.sprite(cx, pieds, texteFixe(this, cleVisuelle(etat.partie, d.id), apparenceDe(etat.partie, d.id))).setOrigin(0.5, 112 / 128).setScale(e).setDepth(1003);
      // le Prisme chatoie aussi dans sa tuile
      if (apparenceDe(etat.partie, d.id) === 'prisme') habiller(img, cleVisuelle(etat.partie, d.id), 'prisme', false);
      // la tuile qu’on a soulevée laisse un emplacement vide
      img.setAlpha(prise === d.id ? 0.15 : pris ? 0.45 : 1);
      const gemme = this.add.image(x0 + 7, Y_TUILES + 7, `element-${d.element}`).setScale(net(0.45)).setDepth(1003.2).setAlpha(pris ? 0.55 : 1);
      // la breloque portée, sous la gemme (étape U)
      const b = etat.partie.collection[d.id]?.breloque;
      if (b) this.reserve.push(this.add.image(x0 + 7, Y_TUILES + 19, `breloque-${b}`).setScale(net(0.4)).setDepth(1003.2).setAlpha(pris ? 0.55 : 1));
      const nom = texte(this, cx, Y_TUILES + H_TUILE + 8, nomDansLaPartie(etat.partie, d), { couleur: pris ? '#b4a8b2' : C.parchemin[2]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002);
      this.reserve.push(img, gemme, nom);
      // une étoile au coin : cette créature peut s’éveiller
      // une flèche d’or au coin : cette créature peut s’éveiller (l’étoile reste le niveau d’Éveil)
      if (peutEveiller(etat.partie.collection[d.id])) {
        // la flèche est un bouton : elle ouvre le Registre sur la fiche de la créature, où l’on éveille
        // une cible de 20 × 20 (40 px réels à l’échelle 2), qui déborde un peu sur le coin de la tuile
        const zone = this.add.zone(x0 + L_TUILE - 18, Y_TUILES - 4, 22, 22).setOrigin(0, 0).setDepth(1007).setInteractive({ useHandCursor: true });
        zone.on('pointerup', (p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
          // un appui qui a glissé est un geste sur la tuile, pas un appui sur la flèche
          if (Phaser.Math.Distance.Between(p.downX, p.downY, p.upX, p.upY) > 4 * affichage.facteur) return;
          ev.stopPropagation();
          // une créature tenue est reposée d’abord : la flèche répond toujours
          this.aller('registre', { fiche: d.id });
        });
        // l’appui commence quand même un geste possible sur la tuile (saisir et glisser depuis le coin)
        zone.on('pointerdown', (p: Phaser.Input.Pointer) => this.saisirTuile(d.id, p));
        this.reserve.push(zone);
        const f = this.add.graphics().setDepth(1003.3);
        const fx = x0 + L_TUILE - 9;
        const fy = Y_TUILES + 3;
        f.fillStyle(hex('#1e1620'), 1).fillRect(fx - 1, fy - 1, 9, 9);
        f.fillStyle(hex('#f7f7b0'), 1).fillRect(fx + 3, fy, 1, 1).fillRect(fx + 2, fy + 1, 3, 1).fillRect(fx + 1, fy + 2, 5, 1).fillRect(fx, fy + 3, 7, 1);
        f.fillStyle(hex('#c9b200'), 1).fillRect(fx + 2, fy + 4, 3, 3);
        this.reserve.push(f);
      }
      if (!pris && !sort) {
        // PV et ATQ, sur le sol de la tuile (section 7.3)
        const st = ficheDeLaPartie(etat.partie, d).stats;
        const yS = Y_TUILES + H_TUILE - 6;
        const pv = texte(this, 0, yS, compact(Math.round(st.pv)), { couleur: C.parchemin[2]!, police: 'petitchiffre' }, [0, 0.5]).setDepth(1003.4);
        const atq = texte(this, 0, yS, compact(Math.round(st.atq)), { couleur: C.parchemin[2]!, police: 'petitchiffre' }, [0, 0.5]).setDepth(1003.4);
        // trop large pour la tuile (audit D21 : « 3202 640 » touchait le cadre) : en milliers, 3,2k
        const court = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')}k` : `${Math.round(v)}`);
        if (6 + 1 + pv.width + 4 + 6 + 1 + atq.width > L_TUILE - 8) {
          pv.setText(court(st.pv));
          atq.setText(court(st.atq));
        }
        // icône 6 px, 1 px, nombre, 4 px, icône, 1 px, nombre : centré dans la tuile
        const total = 6 + 1 + pv.width + 4 + 6 + 1 + atq.width;
        let x = Math.round(cx - total / 2);
        const iPv = this.add.image(x + 3, yS, 'stat-pv').setScale(net(0.42)).setDepth(1003.4);
        pv.setX(x + 7);
        x += 7 + pv.width + 4;
        const iAtq = this.add.image(x + 3, yS, 'stat-atq').setScale(net(0.42)).setDepth(1003.4);
        atq.setX(x + 7);
        g.fillStyle(hex('#1e1620'), 0.55).fillRect(x0 + 2, Y_TUILES + H_TUILE - 11, L_TUILE - 4, 10);
        if (prise === d.id) [pv, atq, iPv, iAtq].forEach((o) => o.setAlpha(0.3));
        this.reserve.push(pv, atq, iPv, iAtq);
      }
      if (pris || sort) {
        // « en équipe » (ou « sortirait », en rouge, pendant un geste), sur le sol de la tuile
        const t = texte(this, cx, Y_TUILES + H_TUILE - 6, sort ? 'sortirait' : 'en équipe', { couleur: sort ? '#ffe4ea' : '#2a1810', police: 'etiquette' }, [0.5, 0.5]).setDepth(1003.4);
        g.fillStyle(hex(sort ? '#8a2440' : C.braise[4]!), 1).fillRect(x0 + 2, Y_TUILES + H_TUILE - 11, L_TUILE - 4, 10);
        g.fillStyle(hex(sort ? ROUGE : '#fff2c8'), 1).fillRect(x0 + 2, Y_TUILES + H_TUILE - 11, L_TUILE - 4, 1);
        this.reserve.push(t);
      }
    });
  }

  /**
   * Les sept lignes : icône, nom, compte, deux pips de palier, et la ligne du
   * palier en cours (ou de celui à atteindre). Pendant un geste, une ligne dont
   * le palier change s’éclaire en vert (gagné) ou en rouge (perdu), et un
   * compte qui bouge passe au vert (il monte) ou au rouge (il baisse).
   */
  private dessinerSynergies(lues: SynergieLue[], apres?: SynergieLue[]): void {
    this.lignes.forEach((o) => o.destroy());
    this.lignes = [];
    const g = this.add.graphics().setDepth(1001);
    this.lignes.push(g);
    lues.forEach((s, i) => {
      const y = Y_SYNERGIES + i * H_LIGNE;
      const futur = apres?.[i];
      const change = futur && futur.palier !== s.palier ? Math.sign(futur.palier - s.palier) : 0;
      const montre = futur ?? s;
      const compteBouge = !!futur && futur.membres.length !== s.membres.length;
      const allumee = montre.palier > 0;
      if (change) g.fillStyle(hex(change > 0 ? '#1f6b34' : '#7a2238'), 0.75).fillRect(X_LIGNE, y, L_LIGNE, H_LIGNE - 2);
      else if (this.synergieSurvolee === s.cle) g.fillStyle(hex('#4c3b4a'), 1).fillRect(X_LIGNE, y, L_LIGNE, H_LIGNE - 2);
      if (i > 0) g.fillStyle(hex('#3a2c38'), 1).fillRect(X_LIGNE + 4, y - 1, L_LIGNE - 8, 1);
      const icone = s.axe === 'element' ? `element-${s.cle}` : `famille-${s.cle}`;
      this.lignes.push(this.add.image(X_LIGNE + 10, y + 9, icone).setScale(net(0.75)).setDepth(1002).setAlpha(allumee ? 1 : 0.45));
      this.lignes.push(texte(this, X_LIGNE + 22, y + 9, s.nom, { couleur: allumee ? COULEUR[s.cle] : ETEINT, police: 'nom' }, [0, 0.5]).setDepth(1002));
      const seuil = montre.palier >= 1 ? 4 : 2;
      // au palier le plus haut, le compte seul (« 5 », pas « 5/4 ») ; un compte qui bouge pendant le geste passe au vert ou au rouge
      const compte = montre.palier === 2 ? `${montre.membres.length}` : `${montre.membres.length}/${seuil}`;
      const sens = futur ? Math.sign(futur.membres.length - s.membres.length) : 0;
      this.lignes.push(texte(this, X_LIGNE + L_LIGNE - 30, y + 9, compte, { couleur: compteBouge ? (sens > 0 ? '#c8f5aa' : '#ffc8d2') : allumee ? C.parchemin[2]! : ETEINT, police: 'petitchiffre' }, [1, 0.5]).setDepth(1002));
      // deux pips : palier 2 puis palier 4
      for (let k = 0; k < 2; k++) {
        const on = montre.palier > k;
        // les paliers 2 et 4 écrits dans leur case (audit D44)
        const px = X_LIGNE + L_LIGNE - 27 + k * 11;
        g.fillStyle(hex('#120e1a'), 1).fillRect(px, y + 4, 10, 10);
        g.fillStyle(hex(on ? C.braise[4]! : '#3a2e3a'), 1).fillRect(px + 1, y + 5, 8, 8);
        this.lignes.push(texte(this, px + 5, y + 9, k === 0 ? '2' : '4', { couleur: on ? '#2a1810' : '#8a7a88', police: 'petitchiffre' }, [0.5, 0.5]).setDepth(1003));
      }
      const ligne =
        change > 0 ? `gagné : ${minuscule(montre.palier === 2 ? montre.bref4 : montre.palier2)}`
        : change < 0 ? `perdu : ${minuscule(s.palier === 2 ? s.bref4 : s.palier2)}`
        : montre.palier === 2 ? montre.bref4
        : montre.palier === 1 ? montre.palier2
        : `à 2 : ${minuscule(s.palier2)}`;
      const coul = change > 0 ? '#d2f7b8' : change < 0 ? '#ffc8d2' : allumee ? C.parchemin[1]! : ETEINT;
      this.lignes.push(texte(this, X_LIGNE + 22, y + 20, insecable(ligne), { couleur: coul, police: 'etiquette' }, [0, 0.5]).setDepth(1002));
    });
  }

  /**
   * Les sept zones de survol des synergies, posées une fois comme toutes les autres (voir poserZones).
   */
  /**
   * Toutes les zones de clic de l’écran (cases, tuiles, lignes de synergie), posées une fois dans create :
   * les recréer à chaque redessin, pendant que Phaser distribue entrées et sorties, laissait des survols bloqués.
   */
  private poserZones(): void {
    for (const c of CASES) {
      const zone = this.add.zone(c.x, c.y, L_CASE, H_CASE).setDepth(1006).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => this.survoler(this.occupant(c)));
      zone.on('pointerout', () => this.survoler(undefined));
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (this.geste?.choisi) return;
        const actuel = this.occupant(c);
        if (actuel) this.saisir({ de: 'case', id: actuel, colonne: c.colonne, rangee: c.rangee }, p);
      });
    }
    // une seule zone pour la rangée : la tuile se lit sous le pointeur, quel que soit le défilement
    const rangee = this.add.zone(X_TUILES - 2, Y_TUILES, VISIBLES * PAS_TUILE - 2, H_TUILE).setOrigin(0, 0).setDepth(1006).setInteractive({ useHandCursor: true });
    rangee.on('pointermove', (p: Phaser.Input.Pointer) => {
      const id = this.tuileSous(p);
      if (id !== this.survolee) this.survoler(id);
    });
    rangee.on('pointerout', () => this.survoler(undefined));
    // une tuile ne fait que commencer un geste ; pendant un choix, c’est toucherAilleurs qui décide, et lui seul
    rangee.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const id = this.tuileSous(p);
      if (!id || this.geste) return;
      // au doigt, quand la rangée défile : on attend de savoir si le doigt glisse le long (défiler) ou en sort (porter)
      if (DEFILE && p.wasTouch) this.attenteDoigt = { id, x: p.worldX, bouge: false };
      else this.saisirTuile(id, p);
    });
    if (DEFILE) {
      this.flecheG = new Bouton(this, RESERVE.x + 6, Y_TUILES + 10, 16, 30, '<', () => this.defiler(-1), 'sombre', 'nom');
      this.flecheD = new Bouton(this, RESERVE.x + RESERVE.l - 22, Y_TUILES + 10, 16, 30, '>', () => this.defiler(1), 'sombre', 'nom');
      // la molette défile, au-dessus de la réserve
      this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, dx: number, dy: number) => {
        if (p.worldY >= RESERVE.y && p.worldY <= RESERVE.y + RESERVE.h) this.defiler(Math.sign(dy || dx));
      });
      this.majFleches();
    }
    this.poserZonesDeSynergie();
  }

  private poserZonesDeSynergie(): void {
    SYNERGIES.forEach((s, i) => {
      const y = Y_SYNERGIES + i * H_LIGNE;
      const zone = this.add.zone(X_LIGNE + L_LIGNE / 2, y + H_LIGNE / 2 - 1, L_LIGNE, H_LIGNE - 2).setDepth(1006).setInteractive();
      // au doigt, entrée et sortie arrivent avec le toucher : seul le toucher compte (il ouvre ou referme)
      zone.on('pointerover', (p: Phaser.Input.Pointer) => !p.wasTouch && this.survolerSynergie(s.cle));
      zone.on('pointerout', (p: Phaser.Input.Pointer) => !p.wasTouch && this.synergieSurvolee === s.cle && this.survolerSynergie(undefined));
      // au doigt, pas de survol : un toucher ouvre ou referme la fiche de la synergie
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => p.wasTouch && this.survolerSynergie(this.synergieSurvolee === s.cle ? undefined : s.cle));
    });
  }

  private survolerSynergie(cle?: CleDeSynergie): void {
    if (this.geste || this.synergieSurvolee === cle) return;
    this.synergieSurvolee = cle;
    this.dessinerSynergies(lireSynergies(membres(etat.equipe)));
    this.eclairer();
    if (cle) this.decrireSynergie(cle);
    // en quittant la synergie, la fiche revient à la créature survolée, ou à la dernière décrite
    else this.decrire(this.survolee ?? this.derniereCreature, true);
    this.dessinerReperes();
  }

  /**
   * La synergie survolée éclaire ses membres dans la formation et ses
   * candidats dans la réserve (liseré de sa couleur) ; tout le reste
   * s’assombrit.
   */
  private eclairer(): void {
    this.eclairage.clear();
    const cle = this.synergieSurvolee;
    if (!cle) return;
    const s = lireSynergies(membres(etat.equipe)).find((k) => k.cle === cle)!;
    const coul = hex(COULEUR[cle]);
    for (const c of CASES) {
      const id = this.occupant(c);
      const x0 = c.x - L_CASE / 2;
      const y0 = c.y - H_CASE / 2;
      if (id && s.membres.includes(id)) this.eclairage.lineStyle(2, coul, 1).strokeRect(x0 + 1, y0 + 1, L_CASE - 2, H_CASE - 2);
      else this.eclairage.fillStyle(hex('#0e0b14'), 0.65).fillRect(x0, y0, L_CASE, H_CASE);
    }
    creatures.forEach((d, i) => {
      if (!this.visible(i)) return;
      const x0 = this.xTuile(i);
      if ((s.axe === 'element' ? d.element : d.famille) === cle) this.eclairage.lineStyle(2, coul, 1).strokeRect(x0 + 1, Y_TUILES + 1, L_TUILE - 2, H_TUILE - 2);
      else this.eclairage.fillStyle(hex('#0e0b14'), 0.65).fillRect(x0, Y_TUILES, L_TUILE, H_TUILE);
    });
  }

  /** Quatre crochets cyan autour de la créature décrite par la fiche, là où elle se trouve. */
  private dessinerReperes(): void {
    this.reperes.clear();
    const id = this.ficheMontree;
    if (!id || this.geste || this.synergieSurvolee) return;
    const crochets = (x: number, y: number, l: number, h: number) => {
      const k = 6;
      this.reperes.fillStyle(hex(CYAN), 1);
      for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + l, y, -1, 1], [x, y + h, 1, -1], [x + l, y + h, -1, -1]] as const) {
        this.reperes.fillRect(sx > 0 ? cx : cx - k, sy > 0 ? cy : cy - 2, k, 2);
        this.reperes.fillRect(sx > 0 ? cx : cx - 2, sy > 0 ? cy : cy - k, 2, k);
      }
    };
    const ou = etat.equipe.find(([i]) => i === id);
    if (ou) {
      const c = caseDe(ou[1], ou[2]);
      crochets(c.x - L_CASE / 2 + 2, c.y - H_CASE / 2 + 2, L_CASE - 4, H_CASE - 4);
    }
    const i = creatures.findIndex((d) => d.id === id);
    if (!this.visible(i)) return;
    // sur une tuile « en équipe », les crochets s’arrêtent au-dessus du bandeau
    crochets(this.xTuile(i) + 2, Y_TUILES + 2, L_TUILE - 4, H_TUILE - (ou ? 15 : 4));
  }

  private survoler(id?: string): void {
    this.survolee = id;
    if (!id || this.geste) return;
    this.decrire(id);
  }

  private viderFiche(): void {
    this.fiche.forEach((o) => o.destroy());
    this.fiche = [];
  }

  /** L’Éveil (section 4.10) : une étoile de plus, +6 % de stats, payée en Éclats. */
  private eveiller(id: string): void {
    if (!peutEveiller(etat.partie.collection[id])) return;
    etat.partie = eveillerDansLaPartie(etat.partie, id);
    jouer('palier');
    sauver();
    direAuLecteur(`${donnees(id).nom} s’éveille : ${etat.partie.collection[id]!.eveil} étoile${etat.partie.collection[id]!.eveil > 1 ? 's' : ''}.`);
    this.decrire(id, true);
    this.roulerPuissance();
    this.redessiner();
  }

  /** Un texte de la fiche, sur trois lignes au plus. */
  private paragraphe(x: number, y: number, t: string, couleur: string, largeur: number, lignes = 3): Texte {
    const p = texte(this, x, y, t, { couleur, police: 'etiquette' }).setDepth(1002).setLineSpacing(-2);
    p.setStyle({ wordWrap: { width: largeur }, maxLines: lignes });
    this.fiche.push(p);
    return p;
  }

  /** La fiche de gauche : la créature en vitrine, sa nature, sa spéciale, son passif et ses stats. */
  private decrire(id?: string, forcer = false, equipe: readonly CaseDeFormation[] = etat.equipe): void {
    if (!id || (id === this.ficheMontree && !forcer)) return;
    this.ficheMontree = id;
    this.derniereCreature = id;
    this.viderFiche();
    const d = donnees(id);
    const x0 = FICHE.x + 8;
    const l = FICHE.l - 16;
    const cx = FICHE.x + FICHE.l / 2;
    const g = this.add.graphics().setDepth(1001);
    this.cadre(g, x0, FICHE.y + 8, l, 58, '#2c2232');
    const e = echelleDans(id, l - 16, 46, 1);
    const pieds = FICHE.y + 8 + 58 - 6;
    const o = this.add.image(cx, pieds, ombre(this, Math.max(16, Math.round(largeurDe(id) * e * 0.75)))).setAlpha(0.8).setDepth(1002);
    const img = this.creature(id, cx, pieds, e, 0).setDepth(1003);
    const nom = texte(this, cx, FICHE.y + 75, nomDansLaPartie(etat.partie, d), { couleur: COULEUR[d.element as CleDeSynergie], police: 'nom' }, [0.5, 0.5]).setDepth(1002);
    const role = texte(this, cx, FICHE.y + 86, `${NOM_ROLE[d.role] ?? d.role} · ${d.portee === 'contact' ? 'au contact' : 'à distance'}`, { couleur: C.parchemin[1]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002);
    this.fiche.push(g, o, img, nom, role);
    // élément et famille : l’icône devant le nom, sur une même ligne centrée
    const nature = [
      { icone: `element-${d.element}`, mot: NOM[d.element]! },
      { icone: `famille-${d.famille}`, mot: NOM[d.famille]! },
    ];
    const mots = nature.map((n) => texte(this, 0, FICHE.y + 96, n.mot, { couleur: C.parchemin[2]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002));
    const largeur = mots.reduce((s, m) => s + 10 + m.width, 0) + 10;
    let x = cx - largeur / 2;
    nature.forEach((n, k) => {
      this.fiche.push(this.add.image(x + 4, FICHE.y + 96, n.icone).setScale(net(0.5)).setDepth(1002));
      mots[k]!.setX(x + 10);
      x += 10 + mots[k]!.width + 10;
    });
    this.fiche.push(...mots);
    // exposée : elle le dit dans sa vitrine
    if (exposees(equipe).includes(id)) {
      const t = texte(this, x0 + l - 5, FICHE.y + 15, 'exposée', { couleur: '#ffe4ea', police: 'etiquette' }, [1, 0.5]).setDepth(1003.4);
      const lp = Math.round(t.width) + 8;
      this.fiche.push(this.add.rectangle(x0 + l - 1 - lp, FICHE.y + 10, lp, 10, hex('#8a2440'), 1).setOrigin(0, 0).setDepth(1003.3).setStrokeStyle(1, hex(ROUGE)), t);
    }
    // l’Éveil, en haut à gauche de la vitrine : les étoiles et les Éclats en attente
    const possede = etat.partie.collection[id];
    if (possede) {
      // ★1 · 1/2 Éclats : l’étoile, et ce qu’il faut pour la suivante
      // les étoiles d’Éveil dessinées, puis les Éclats : « 2 Éclats (1 pour l’étoile 1) »
      this.fiche.push(etoiles(this, x0 + 5, FICHE.y + 12, possede.eveil, 5, 1003.4));
      // en pied de vitrine : l’Éveil possible, sinon les Éclats en attente (« 2 Éclats, 3 pour l’étoile 2 »)
      const pied = peutEveiller(possede)
        ? this.auClavier ? 'Éveil possible : touche E' : 'Éveil possible : flèche d’or'
        : possede.eveil >= APPEL.coutEveil.length ? 'Éveil complet' : `${possede.eclats} Éclat${possede.eclats > 1 ? 's' : ''}, ${APPEL.coutEveil[possede.eveil]} pour l’étoile ${possede.eveil + 1}`;
      this.fiche.push(texte(this, cx, FICHE.y + 59, pied, { couleur: peutEveiller(possede) ? C.foudre[4]! : C.parchemin[1]!, police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(1003.4));
    }
    this.fiche.push(filet(this, x0, FICHE.y + 103, l));
    // spéciale et passif, trois lignes au plus chacun ; les stats restent en bas
    let y = FICHE.y + 110;
    const debutDesTextes = this.fiche.length;
    for (const [titre, t] of [
      [`${stadeDeLaPartie(etat.partie, d.id) === 3 ? 'Apogée' : 'Spéciale'} · ${nomDeLaSpeciale(d, stadeDeLaPartie(etat.partie, d.id))}${coutDeLaSpeciale(d, stadeDeLaPartie(etat.partie, d.id)) ? ` · ${coutDeLaSpeciale(d, stadeDeLaPartie(etat.partie, d.id))}` : ''}`, texteDeLaSpeciale(d, eveilDe(etat.partie, d.id), stadeDeLaPartie(etat.partie, d.id))],
      [`Passif · ${d.passif?.nom ?? '—'}`, texteDuPassif(d, eveilDe(etat.partie, d.id))],
    ] as const) {
      this.fiche.push(texte(this, x0 + 2, y, titre, { couleur: C.braise[4]!, police: 'etiquette' }).setDepth(1002));
      const corps = this.paragraphe(x0 + 2, y + 10, phrase(t ?? ''), C.parchemin[2]!, l - 4);
      y += 14 + corps.height;
    }
    const st = ficheDeLaPartie(etat.partie, d).stats;
    const yStats = FICHE.y + FICHE.h - 36;
    // deux textes de trois lignes touchent le filet des stats : le bloc remonte dans la marge sous le filet du haut (5 px au plus)
    const deborde = Math.min(5, y - 4 - (yStats - 6) + 2);
    if (deborde > 0) for (const o of this.fiche.slice(debutDesTextes)) (o as unknown as { y: number }).y -= deborde;
    this.fiche.push(filet(this, x0, yStats - 6, l));
    this.fiche.push(texte(this, cx, yStats + 1, `Stats à la Flamme ${etat.partie.flamme}${eveilDe(etat.partie, d.id) > 0 ? `, Éveil ${eveilDe(etat.partie, d.id)}` : ''}`, { couleur: ETEINT, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002));
    // une grille 2×2 (PV, ATQ / DEF, VIT) : quatre nombres sur une ligne ne tiennent pas dans la fiche ; au-delà de 9 999, ils s’abrègent
    const valeurs = ([['stat-pv', st.pv], ['stat-atq', st.atq], ['stat-def', st.def], ['stat-vit', Math.round(st.vit)]] as const).map(([icone, v]) => ({ icone, v: Math.round(v) }));
    valeurs.forEach(({ icone, v }, k) => {
      const sx = x0 + 10 + (k % 2) * Math.round(l / 2);
      const sy = yStats + 12 + Math.floor(k / 2) * 11;
      this.fiche.push(this.add.image(sx + 5, sy, icone).setScale(net(0.55)).setDepth(1002));
      this.fiche.push(texte(this, sx + 13, sy, compact(v), { couleur: C.parchemin[2]!, police: 'petitchiffre' }, [0, 0.5]).setDepth(1002));
    });
    this.dessinerReperes();
  }

  /** La fiche d’une synergie : ce qui manque, ses deux paliers en clair, et qui la compléterait. */
  private decrireSynergie(cle: CleDeSynergie): void {
    this.ficheMontree = undefined;
    this.viderFiche();
    const s = lireSynergies(membres(etat.equipe)).find((k) => k.cle === cle)!;
    const x0 = FICHE.x + 10;
    const l = FICHE.l - 20;
    const cx = FICHE.x + FICHE.l / 2;
    const icone = s.axe === 'element' ? `element-${cle}` : `famille-${cle}`;
    this.fiche.push(this.add.image(cx, FICHE.y + 22, icone).setScale(net(1.25)).setDepth(1002));
    this.fiche.push(texte(this, cx, FICHE.y + 42, s.nom, { couleur: COULEUR[cle], police: 'titre' }, [0.5, 0.5]).setDepth(1002));
    const ligne1 = s.palier === 0 ? `${s.membres.length} dans l’équipe` : `${s.membres.length} dans l’équipe · palier ${s.palier === 2 ? 4 : 2} actif`;
    const ligne2 = s.palier === 2 ? 'palier le plus haut atteint' : `encore ${s.manque} pour le palier ${s.palier === 1 ? 4 : 2}`;
    this.fiche.push(texte(this, cx, FICHE.y + 53, ligne1, { couleur: C.parchemin[1]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002));
    this.fiche.push(texte(this, cx, FICHE.y + 62, ligne2, { couleur: s.palier === 2 ? C.braise[4]! : ETEINT, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002));
    this.fiche.push(filet(this, FICHE.x + 8, FICHE.y + 69, FICHE.l - 16));
    let y = FICHE.y + 76;
    for (const [n, t] of [[2, s.palier2], [4, s.palier4]] as const) {
      const atteint = s.membres.length >= n;
      this.fiche.push(texte(this, x0, y, `Palier ${n}${atteint ? ' · actif' : ''}`, { couleur: atteint ? C.braise[4]! : ETEINT, police: 'etiquette' }).setDepth(1002));
      const corps = this.paragraphe(x0, y + 10, phrase(t), atteint ? C.parchemin[2]! : ETEINT, l);
      y += 16 + corps.height;
    }
    const dans = new Set(etat.equipe.map(([id]) => id));
    const candidats = creatures.filter((d) => !dans.has(d.id) && (s.axe === 'element' ? d.element : d.famille) === cle).map((d) => nomDansLaPartie(etat.partie, d));
    this.fiche.push(filet(this, FICHE.x + 8, y + 2, FICHE.l - 16));
    this.fiche.push(texte(this, x0, y + 9, 'Pourraient la rejoindre', { couleur: C.braise[4]!, police: 'etiquette' }).setDepth(1002));
    this.paragraphe(x0, y + 19, candidats.length ? candidats.join(', ') + '.' : 'Personne dans ta réserve.', C.parchemin[2]!, l, 4);
  }

  // ————————————————————————— le geste

  private majFlamme(): void {
    const p = etat.partie;
    this.flammeTexte.setText(`Flamme ${p.flamme}`);
    const prix = prixDeLaFlamme(p, equilibrage.economie);
    this.boutonFlamme.activer(peutMonterLaFlamme(p, equilibrage.economie), `Raviver · ${compact(prix)}`);
  }

  /** La Flamme monte ici aussi : la puissance et la fiche suivent aussitôt. */
  private raviver(): void {
    if (!peutMonterLaFlamme(etat.partie, equilibrage.economie)) return;
    etat.partie = monterLaFlamme(etat.partie, equilibrage.economie);
    jouer('flamme');
    this.majFlamme();
    this.roulerPuissance();
    this.decrire(this.ficheMontree, true);
    direAuLecteur(`Flamme ${etat.partie.flamme}`);
  }

  // ————————————————————————— le clavier (E2) : flèches, Entrée, Échap, Tab

  private clavier(e: KeyboardEvent): void {
    const g = this.geste;
    // E : éveiller la créature qui a le focus (ou celle de la fiche), si ses Éclats suffisent
    this.auClavier = true;
    if (e.repeat || fenetreOuverte(this)) return;
    if (e.key.toLowerCase() === 'f' && !g) return this.raviver();
    // C : chercher dans le Registre (mode « choisir »)
    if (e.key.toLowerCase() === 'c' && !g) return this.aller('registre', { choisir: true });
    if (e.key.toLowerCase() === 'e' && !g) {
      const f = this.focus;
      const id = f ? (f.zone === 'reserve' ? creatures[f.i]?.id : this.occupant(CASES[f.c]!)) : this.ficheMontree;
      if (id && peutEveiller(etat.partie.collection[id])) this.eveiller(id);
      else if (id) direAuLecteur(`${donnees(id).nom} : pas assez d’Éclats pour s’éveiller.`);
      return;
    }
    const touches = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' ', 'Escape', 'Tab'];
    if (!touches.includes(e.key)) return;
    if (e.key === 'Escape') {
      // rien n’est piégé : Échap annule le geste, puis rend le focus
      if (g) this.abandonner();
      else this.focus = undefined;
      this.dessinerFocus();
      return;
    }
    e.preventDefault();
    if (!this.focus) this.focus = { zone: 'reserve', i: this.premiere };
    const f = this.focus;
    if (e.key === 'Tab') this.focus = f.zone === 'reserve' ? { zone: 'case', c: 0 } : { zone: 'reserve', i: this.premiere };
    else if (e.key === 'Enter' || e.key === ' ') return this.validerAuClavier();
    else if (f.zone === 'reserve') {
      if (e.key === 'ArrowUp') this.focus = { zone: 'case', c: 2 };
      else {
        const i = Math.max(0, Math.min(creatures.length - 1, f.i + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0)));
        while (i < this.premiere && this.defiler(-1));
        while (i >= this.premiere + VISIBLES && this.defiler(1));
        this.focus = { zone: 'reserve', i };
      }
    } else {
      // les six cases : colonne avant (0-2), arrière (3-5), rangées de haut en bas
      const col = Math.floor(f.c / 3);
      const r = f.c % 3;
      if (e.key === 'ArrowDown' && r === 2) this.focus = { zone: 'reserve', i: this.premiere };
      else if (e.key === 'ArrowDown') this.focus = { zone: 'case', c: col * 3 + r + 1 };
      else if (e.key === 'ArrowUp') this.focus = { zone: 'case', c: col * 3 + Math.max(0, r - 1) };
      else this.focus = { zone: 'case', c: (e.key === 'ArrowRight' ? 1 : 0) * 3 + r };
    }
    this.dessinerFocus(true);
  }

  /** Le centre de ce qui a le focus, en pixels du monde. */
  private centreDuFocus(): { x: number; y: number } | undefined {
    const f = this.focus;
    if (!f) return undefined;
    if (f.zone === 'reserve') return { x: this.xTuile(f.i) + L_TUILE / 2, y: Y_TUILES + H_TUILE / 2 };
    const c = CASES[f.c]!;
    return { x: c.x, y: c.y };
  }

  /** Un pointeur fictif au centre du focus : le clavier passe par les mêmes règles que la souris et le doigt. */
  private pointeurDuFocus(): Phaser.Input.Pointer | undefined {
    const c = this.centreDuFocus();
    return c ? ({ worldX: c.x, worldY: c.y, x: c.x, y: c.y, wasTouch: false, isDown: false } as unknown as Phaser.Input.Pointer) : undefined;
  }

  private validerAuClavier(): void {
    const f = this.focus;
    const p = this.pointeurDuFocus();
    if (!f || !p) return;
    if (this.geste?.choisi) {
      // une créature choisie : Entrée la pose là où est le focus (ou annule, sur sa propre tuile)
      this.toucherAilleurs(p);
    } else if (!this.geste) {
      if (f.zone === 'reserve') this.saisirTuile(creatures[f.i]!.id, p);
      else {
        const c = CASES[f.c]!;
        const id = this.occupant(c);
        if (!id) return;
        this.saisir({ de: 'case', id, colonne: c.colonne, rangee: c.rangee }, p);
      }
      // comme un toucher : la créature reste choisie, en attente de sa case
      this.relacher(p);
      direAuLecteur(`${this.nomDe((this.geste as Geste | undefined)?.origine.id)} choisie. Flèches pour viser une case, Entrée pour la poser, Échap pour annuler.`);
    }
    this.dessinerFocus();
  }

  private nomDe(id?: string): string {
    return id ? donnees(id).nom : '';
  }

  /** Le cadre du focus, et sa phrase pour les lecteurs d’écran. */
  private dessinerFocus(dire = false): void {
    this.cadreFocus.clear();
    const f = this.focus;
    if (!f) return;
    const c = this.centreDuFocus()!;
    const [l, h] = f.zone === 'reserve' ? [L_TUILE, H_TUILE] : [L_CASE, H_CASE];
    this.cadreFocus.lineStyle(2, hex(BLANC), 1).strokeRect(c.x - l / 2 - 2, c.y - h / 2 - 2, l + 4, h + 4);
    const id = f.zone === 'reserve' ? creatures[f.i]!.id : this.occupant(CASES[f.c]!);
    if (id && !this.geste) this.decrire(id, true);
    if (!dire) return;
    if (f.zone === 'reserve') {
      const d = donnees(id!);
      const dans = etat.equipe.some(([i]) => i === id);
      const st = ficheDeLaPartie(etat.partie, d).stats;
      direAuLecteur(`${nomDansLaPartie(etat.partie, d)}, ${NOM_ROLE[d.role]}, ${NOM_AXE[d.element]}, ${NOM_AXE[d.famille]}${dans ? ', en équipe' : ''}, PV ${Math.round(st.pv)}, ATQ ${Math.round(st.atq)}. ${f.i + 1} sur ${creatures.length}.`);
    } else {
      const k = CASES[f.c]!;
      direAuLecteur(`Case ${k.colonne === 'avant' ? 'avant' : 'arrière'} ${['haut', 'milieu', 'bas'][k.rangee]} : ${id ? this.nomDe(id) : 'vide'}.`);
    }
  }

  /** L’abscisse de la tuile i, défilement compris. */
  private xTuile(i: number): number {
    return X_TUILES + (i - this.premiere) * PAS_TUILE;
  }

  private visible(i: number): boolean {
    return i >= this.premiere && i < this.premiere + VISIBLES;
  }

  /** Défile d’une tuile ; rend vrai si la rangée a bougé. */
  private defiler(sens: number): boolean {
    const avant = this.premiere;
    this.premiere = Math.max(0, Math.min(creatures.length - VISIBLES, this.premiere + sens));
    if (this.premiere === avant) return false;
    jouer('onglet');
    this.dessinerReserve(this.geste ? (this.equipeSiLache() ?? etat.equipe) : etat.equipe);
    this.eclairer();
    this.dessinerReperes();
    this.majFleches();
    return true;
  }

  private majFleches(): void {
    this.flecheG?.activer(this.premiere > 0, '<');
    this.flecheD?.activer(this.premiere + VISIBLES < creatures.length, '>');
  }

  /** Saisir depuis une tuile : une créature libre vient de la réserve ; une créature en équipe, de sa case (y revenir annule). */
  private saisirTuile(id: string, p: Phaser.Input.Pointer): void {
    const ou = etat.equipe.find(([i]) => i === id);
    if (ou) this.saisir({ de: 'case', id, colonne: ou[1], rangee: ou[2] }, p, true);
    else this.saisir({ de: 'reserve', id }, p);
  }

  /** La créature dont la tuile est sous le pointeur, s’il y en a une. */
  private tuileSous(p: Phaser.Input.Pointer): string | undefined {
    if (p.worldY < Y_TUILES || p.worldY > Y_TUILES + H_TUILE) return undefined;
    const k = Math.floor((p.worldX - X_TUILES) / PAS_TUILE);
    if (k < 0 || k >= VISIBLES || p.worldX - X_TUILES - k * PAS_TUILE > L_TUILE) return undefined;
    return creatures[this.premiere + k]?.id;
  }

  private saisir(origine: Origine, p: Phaser.Input.Pointer, depuisTuile = false): void {
    if (this.geste) return;
    jouer('saisie');
    this.synergieSurvolee = undefined;
    // la créature portée, un peu plus grande que posée : elle est soulevée ; son ombre est au sol, sous ses pieds
    const e = net(echelleCase(origine.id) * 1.15);
    const ombreG = this.add.image(p.worldX, p.worldY + 9, ombre(this, Math.max(14, Math.round(largeurDe(origine.id) * e * 0.7)))).setAlpha(0.55).setDepth(1990);
    const fantome = this.add.image(p.worldX, p.worldY + 8, texteFixe(this, cleVisuelle(etat.partie, origine.id), apparenceDe(etat.partie, origine.id))).setOrigin(0.5, 112 / 128).setScale(net(e * 0.9)).setDepth(2000).setAlpha(0.95);
    this.tweens.add({ targets: fantome, scale: e, duration: 120, ease: 'Back.easeOut' });
    // les cases où ce geste peut aboutir : elles seules pulseront
    const possibles = new Set(CASES.filter((c) => equipeApresGeste(etat.equipe, origine, { colonne: c.colonne, rangee: c.rangee }, placesDEquipe(etat.partie.franchies))));
    // depuis une case, toute la réserve veut dire « retirer » ; depuis une tuile, y revenir veut dire « annuler »
    const versReserve = origine.de === 'case' && !depuisTuile && !!equipeApresGeste(etat.equipe, origine, 'reserve');
    this.geste = { origine, fantome, ombre: ombreG, depart: { x: p.worldX, y: p.worldY }, glisse: false, choisi: false, possibles, versReserve, auDoigt: p.wasTouch, depuisTuile, ficheExposee: exposees(etat.equipe).includes(origine.id) };
    this.decrire(origine.id);
    this.reperes.clear();
    this.eclairer();
    this.dessinerReserve(etat.equipe);
    this.dessinerPlateau(etat.equipe);
  }

  /** La cible sous le pointeur : dans la formation, on s’aimante à la case la plus proche. */
  private sousLePointeur(p: Phaser.Input.Pointer): Case | 'reserve' | undefined {
    if (p.worldY >= RESERVE.y - 4 && p.worldY <= RESERVE.y + RESERVE.h && p.worldX >= RESERVE.x && p.worldX <= RESERVE.x + RESERVE.l) return 'reserve';
    const f = FORMATION;
    if (p.worldX < f.x || p.worldX > f.x + f.l || p.worldY < f.y + 20 || p.worldY > f.y + f.h - 10) return undefined;
    let meilleure: Case | undefined;
    let d = Infinity;
    for (const c of CASES) {
      const dc = Math.abs(p.worldX - c.x) / L_CASE + Math.abs(p.worldY - c.y) / H_CASE;
      if (dc < d) [d, meilleure] = [dc, c];
    }
    return meilleure;
  }

  private cible(survol: Case | 'reserve'): Cible {
    return survol === 'reserve' ? 'reserve' : { colonne: survol.colonne, rangee: survol.rangee };
  }

  /** L’équipe telle qu’elle serait si l’on lâchait ici, ou undefined si le geste ne change rien ou n’est pas permis. */
  private equipeSiLache(): CaseDeFormation[] | undefined {
    const g = this.geste;
    if (!g?.survol) return undefined;
    // revenir à la réserve d’où l’on est parti, c’est annuler : la créature reste dans l’équipe
    if (g.depuisTuile && g.survol === 'reserve') return undefined;
    return equipeApresGeste(etat.equipe, g.origine, this.cible(g.survol), placesDEquipe(etat.partie.franchies));
  }

  /** Le geste vise quelque chose où il ne prend pas (et ce n’est pas sa propre place de départ). */
  private refus(): boolean {
    const g = this.geste;
    if (!g?.survol || this.equipeSiLache()) return false;
    if (g.depuisTuile && g.survol === 'reserve') return false;
    if (g.survol !== 'reserve' && g.origine.de === 'case' && g.origine.colonne === g.survol.colonne && g.origine.rangee === g.survol.rangee) return false;
    return !(g.survol === 'reserve' && g.origine.de === 'reserve');
  }

  private deplacer(p: Phaser.Input.Pointer): void {
    const g = this.geste;
    if (!g) return;
    if (!g.glisse && !g.choisi && Math.hypot(p.worldX - g.depart.x, p.worldY - g.depart.y) > 4) {
      g.glisse = true;
      this.dessinerReserve(etat.equipe);
      g.cleApercu = undefined;
    }
    g.fantome.setPosition(p.worldX, p.worldY + 8);
    g.ombre.setPosition(p.worldX, p.worldY + 9);
    // au doigt, en mode choisi, le survol n’existe pas : seuls les touchers comptent
    if (g.choisi && p.wasTouch) return;
    const survol = this.sousLePointeur(p);
    if (survol === g.survol) return;
    g.survol = survol;
    this.majApercu();
  }

  /** La formation, la réserve, les synergies, la puissance et la consigne, telles qu’elles seraient si l’on lâchait ici. */
  private majApercu(): void {
    const g = this.geste;
    if (!g) return;
    const apres = this.equipeSiLache();
    const refus = this.refus();
    // au-dessus d’une case qui accepte, la créature est déjà dans sa case : on cache celle qui suit le pointeur
    const dansUneCase = !!apres && g.survol !== 'reserve';
    g.fantome.setVisible(!g.choisi && !dansUneCase).setTint(refus ? hex(ROUGE) : 0xffffff).setAlpha(refus ? 0.7 : 0.95);
    g.ombre.setVisible(!g.choisi && !dansUneCase);
    this.consigne?.destroy();
    this.consigne = undefined;
    let raison: string | undefined;
    let couleur = '#ffc8d2';
    const verbe = g.auDoigt ? 'Touche' : 'Clique';
    const nom = donnees(g.origine.id).nom;
    const pleine = g.origine.de === 'reserve' && etat.equipe.length >= placesDEquipe(etat.partie.franchies);
    if (refus && pleine) raison = g.choisi ? `Équipe complète : ${verbe.toLowerCase()} une créature de la formation à remplacer` : 'Équipe complète : pose-la sur une créature à remplacer';
    else if (refus && g.survol === 'reserve' && etat.equipe.length <= 1) raison = 'Il faut garder au moins une créature';
    else if (g.choisi) {
      couleur = BLANC;
      raison =
        memeCase(g.aConfirmer, g.survol) && apres ? (g.aConfirmer === 'reserve' ? 'Touche encore la réserve pour confirmer le retrait' : 'Touche encore la même case pour confirmer')
        : pleine ? `${verbe} une créature de la formation à remplacer`
        : g.origine.de === 'case' && g.versReserve ? `${verbe} une case, ou la réserve pour retirer ${nom}`
        : g.origine.de === 'case' ? `${verbe} une case pour déplacer ${nom}`
        : `${verbe} une case pour y poser ${nom}`;
    }
    // pendant un geste, « Annuler » s’efface : la consigne prend toute la largeur
    this.annuler?.bouton.montrer(false);
    if (raison) this.consigne = texte(this, FORMATION.x + FORMATION.l / 2, Y_PIED, insecable(raison), { couleur, police: 'etiquette' }, [0.5, 0.5]).setDepth(1005);
    // on ne redessine que si l’équipe obtenue change (passer d’une case refusée à une autre ne coûte rien)
    const cle = `${JSON.stringify(apres ?? null)}|${!!raison}`;
    if (cle !== g.cleApercu) {
      g.cleApercu = cle;
      this.dessinerPlateau(apres ?? etat.equipe);
      this.dessinerReserve(apres ?? etat.equipe);
      this.dessinerSynergies(lireSynergies(membres(etat.equipe)), apres ? lireSynergies(membres(apres)) : undefined);
    }
    // la fiche ne se refait que si la créature portée deviendrait exposée, ou cesserait de l’être
    const exposee = exposees(apres ?? etat.equipe).includes(g.origine.id);
    if (exposee !== g.ficheExposee) {
      g.ficheExposee = exposee;
      this.decrire(g.origine.id, true, apres ?? etat.equipe);
    }
    // l’écart de puissance qu’apporterait ce geste, à côté du libellé (calculé sur les nombres affichés)
    const ecart = apres ? Math.round(this.calculerPuissance(apres)) - Math.round(this.calculerPuissance(etat.equipe)) : 0;
    this.ecartTexte.setText(ecart ? `${ecart > 0 ? '+' : '−'}${compact(Math.abs(ecart))}` : '').setColor(ecart > 0 ? '#c8f5aa' : '#ffc8d2');
    // collé à gauche du nombre, quelle que soit sa longueur ; le libellé s’efface s’il manque de place
    this.ecartTexte.setX(PUISSANCE.droite - this.puissanceTexte.width - 5);
    this.puissanceLibelle.setVisible(!ecart || this.ecartTexte.x - this.ecartTexte.width > PUISSANCE.gauche + this.puissanceLibelle.width + 3);
  }

  /** Un toucher alors qu’une créature est choisie : sur une case, montrer (au doigt) puis poser ; ailleurs, annuler. */
  private toucherAilleurs(p: Phaser.Input.Pointer): void {
    // au doigt, toucher hors des lignes de synergie referme la synergie ouverte
    if (p.wasTouch && this.synergieSurvolee && !this.geste) {
      const dansLesLignes = p.worldX >= X_LIGNE && p.worldX <= X_LIGNE + L_LIGNE && p.worldY >= Y_SYNERGIES && p.worldY < Y_SYNERGIES + SYNERGIES.length * H_LIGNE;
      if (!dansLesLignes) this.survolerSynergie(undefined);
    }
    const g = this.geste;
    if (!g?.choisi) return;
    const sous = this.sousLePointeur(p);
    if (!sous) {
      this.abandonner();
      return;
    }
    // un choix venu de la réserve (ou d’une tuile) : toucher une tuile libre choisit cette créature, le reste de la réserve annule
    if (sous === 'reserve' && (g.origine.de === 'reserve' || g.depuisTuile)) {
      const id = this.tuileSous(p);
      const libre = id && id !== g.origine.id && !etat.equipe.some(([i]) => i === id);
      this.abandonner();
      if (libre) this.saisirTuile(id, p);
      return;
    }
    g.survol = sous;
    if (this.refus()) {
      // une case où le geste ne prend pas : on garde la créature choisie et on dit pourquoi
      g.aConfirmer = undefined;
      this.majApercu();
      jouer('perte');
      return;
    }
    if (!this.equipeSiLache()) {
      this.abandonner();
      return;
    }
    // au doigt, le premier toucher montre le résultat ; le second, sur la même case, le confirme
    if (p.wasTouch && !memeCase(g.aConfirmer, sous)) {
      g.aConfirmer = sous;
      this.majApercu();
      return;
    }
    this.lacher();
  }

  private relacher(p: Phaser.Input.Pointer): void {
    const g = this.geste;
    if (!g || g.choisi) return;
    if (!g.glisse) {
      // un simple toucher : la créature reste choisie, en attente de la case où la poser
      g.choisi = true;
      g.survol = undefined;
      this.majApercu();
      return;
    }
    g.survol = this.sousLePointeur(p);
    if (this.refus()) {
      // un lâcher refusé : la créature retourne d’où elle vient, avec le son de la perte
      jouer('perte');
      const o = g.origine;
      const retour = o.de === 'reserve'
        ? { x: this.xTuile(creatures.findIndex((d) => d.id === o.id)) + L_TUILE / 2, y: Y_TUILES + H_TUILE - 6 }
        : { x: caseDe(o.colonne, o.rangee).x, y: caseDe(o.colonne, o.rangee).y + H_CASE / 2 - 6 };
      const f = g.fantome;
      f.setVisible(true).clearTint();
      g.rendu = true;
      this.tweens.add({ targets: f, x: retour.x, y: retour.y, alpha: 0.3, duration: 220, ease: 'Cubic.easeIn', onComplete: () => f.destroy() });
      g.survol = undefined;
    }
    this.lacher();
  }

  /** Annule le geste en cours, sans rien changer. */
  private abandonner(): void {
    const g = this.geste;
    if (!g) return;
    g.survol = undefined;
    this.lacher();
  }

  private lacher(): void {
    const g = this.geste;
    if (!g) return;
    const apres = this.equipeSiLache();
    // un fantôme renvoyé à son origine se détruit à la fin de son retour
    if (!g.rendu) g.fantome.destroy();
    g.ombre.destroy();
    this.geste = undefined;
    this.consigne?.destroy();
    this.consigne = undefined;
    this.ecartTexte.setText('');
    this.puissanceLibelle.setVisible(true);
    this.annuler?.bouton.montrer(true);
    if (apres) this.appliquer(apres);
    else this.redessiner();
  }

  /** Pose une nouvelle formation, avec le jus, et propose « Annuler » quelques secondes. */
  private appliquer(apres: CaseDeFormation[], proposerAnnuler = true): void {
    const avant = lireSynergies(membres(etat.equipe));
    const avantEquipe = etat.equipe;
    etat.equipe = apres;
    this.retirerAnnuler();
    if (proposerAnnuler) {
      // à droite du pied de la formation ; le pied, aligné à gauche, lui laisse toujours sa place
      const bouton = new Bouton(this, FORMATION.x + FORMATION.l - 58, Y_PIED - 6, 46, 12, 'Annuler', () => {
        const a = this.annuler;
        if (!a) return;
        this.retirerAnnuler();
        this.appliquer(a.avant, false);
      }, 'petit', 'etiquette');
      // au doigt, la zone de toucher dépasse le dessin vers le bas et les côtés (au-dessus, il y a la case arrière)
      bouton.agrandirZone(4, 0, 14);
      const minuterie = this.time.delayedCall(DUREE_ANNULER, () => this.retirerAnnuler());
      this.annuler = { avant: avantEquipe, bouton, minuterie };
    }
    jouer('pose');
    this.redessiner();
    // le lecteur d’écran entend ce qui a bougé : qui entre, qui change de case, qui sort
    direAuLecteur(this.mouvementsEnMots(avantEquipe, apres));
    this.annoncerPaliers(avant, lireSynergies(membres(etat.equipe)));
    this.roulerPuissance();
    // chaque créature qui a changé de case retombe sur la sienne
    for (const [id, col, r] of apres) {
      const ancienne = avantEquipe.find(([i]) => i === id);
      if (!ancienne || ancienne[1] !== col || ancienne[2] !== r) this.poserAvecRebond(id, caseDe(col, r));
    }
  }

  /** Les changements d’une formation à l’autre, en une phrase. */
  private mouvementsEnMots(avant: readonly CaseDeFormation[], apres: readonly CaseDeFormation[]): string {
    const ou = (col: string, r: number) => `${col === 'avant' ? 'avant' : 'arrière'} ${['haut', 'milieu', 'bas'][r]}`;
    const phrases: string[] = [];
    for (const [id, col, r] of apres) {
      const a = avant.find(([i]) => i === id);
      if (!a) phrases.push(`${this.nomDe(id)} entre en ${ou(col, r)}`);
      else if (a[1] !== col || a[2] !== r) phrases.push(`${this.nomDe(id)} passe en ${ou(col, r)}`);
    }
    for (const [id] of avant) if (!apres.some(([i]) => i === id)) phrases.push(`${this.nomDe(id)} quitte l’équipe`);
    return phrases.length ? `${phrases.join(', ')}. ${apres.length} sur ${MAX_EQUIPE}.` : 'Rien n’a bougé.';
  }

  private retirerAnnuler(): void {
    if (!this.annuler) return;
    this.annuler.minuterie.remove(false);
    this.annuler.bouton.detruire();
    this.annuler = undefined;
  }

  /** La créature posée tombe d’un cran sur sa case, avec un petit nuage de poussière. */
  private poserAvecRebond(id: string, c: Case): void {
    const f = this.figurines.get(id);
    if (!f) return;
    const e = f.scale;
    f.setScale(e * 1.12);
    this.tweens.add({ targets: f, scale: e, duration: 180, ease: 'Back.easeOut' });
    const p = this.add.image(c.x, c.y + H_CASE / 2 - 7, 'effet-poussiere').setDepth(1003.5).setScale(net(0.6));
    this.tweens.add({ targets: p, alpha: 0, scale: 0.9, duration: 300, onComplete: () => p.destroy() });
  }

  /** Un palier qui change : sa ligne s’éclaire sous son texte (or s’il monte, rouge s’il descend) et l’accord sonne. */
  private annoncerPaliers(avant: SynergieLue[], apres: SynergieLue[]): void {
    let gain = 0;
    let perte = false;
    apres.forEach((s, i) => {
      const a = avant[i]!;
      if (s.palier === a.palier) return;
      const monte = s.palier > a.palier;
      if (monte) gain = Math.max(gain, s.palier);
      else perte = true;
      const y = Y_SYNERGIES + i * H_LIGNE;
      const flash = this.add.rectangle(X_LIGNE, y, L_LIGNE, H_LIGNE - 2, hex(monte ? '#c9a227' : ROUGE), monte ? 0.55 : 0.45).setOrigin(0, 0).setDepth(1000.5);
      this.tweens.add({ targets: flash, alpha: 0, duration: monte ? 800 : 500, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
    });
    if (gain) jouer('palier', gain);
    else if (perte) jouer('perte');
  }

  private calculerPuissance(equipe: readonly CaseDeFormation[]): number {
    return puissanceDEquipe(equipe.map(([id]) => ({ id, element: donnees(id).element, famille: donnees(id).famille, stats: statsDansLaPartie(etat.partie, donnees(id)) })));
  }

  /** La puissance roule jusqu’à sa nouvelle valeur ; un nouveau roulement remplace le précédent. */
  private roulerPuissance(): void {
    const cible = Math.round(this.calculerPuissance(etat.equipe));
    if (cible === this.puissanceAffichee) return;
    this.roulement?.stop();
    const roule = { v: this.puissanceAffichee };
    this.roulement = this.tweens.add({
      targets: roule,
      v: cible,
      duration: 420,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        this.puissanceAffichee = Math.round(roule.v);
        this.puissanceTexte.setText(compact(this.puissanceAffichee));
      },
      onComplete: () => {
        this.puissanceAffichee = cible;
        this.puissanceTexte.setText(compact(cible));
      },
    });
    this.tweens.add({ targets: this.puissanceTexte, scale: { from: 1.25, to: 1 }, duration: 260, ease: 'Back.easeOut' });
  }
}
