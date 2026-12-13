import { affichage, net } from '../echelle';
import { BRELOQUES, primeDeLEtape, etapeJouable, peutAppeler, lireSynergies, MECANIQUES, plafondDeLaReserve, puissanceDEquipe, releverLaReserve, remplirLaReserve, lueurParMinuteDeLaPartie, monterLaFlamme, peutMonterLaFlamme, prixDeLaFlamme } from '@patalight/coeur';
import { chapitres, creatures, equilibrage } from '@patalight/donnees';
import Phaser from 'phaser';
import { etat } from '../etat';
import { dansLesPlaces, DEBLOCAGES, nouveauxDeblocages } from '../deblocages';
import { conseilApresDefaite } from '../conseil';
import { attendLeJoueur, etapeAutomatique, etapeDeLaRoute, etapesDuChapitre, ROUTE } from '../route';
import { apparenceDe, cleVisuelle, formeDe, statsDansLaPartie } from '../creatures';
import { DEFI, defiDeLaSemaine, defiOuvert, defiReleve, empechement, flammeDuDefi, semaineDe, stadeDuDefi } from '../defi';
import { compact, groupe } from '../textes';
import { doitAccueillir, marquerAccueilli, sauver } from '../persistance';
import { jouer } from '../sons';
import { Bouton, direAuLecteur, murmurer, MOUVEMENT_REDUIT, C, cadrer, cartel, entrerParVolet, faireArriver, quitterVers, chargerLesImages, filet, hex, panneau, plaque, portrait, poserDecor, poserOnglets, poserSprite, positionDeCase, souffle, texte, type Texte } from './commun';

/**
 * La Route du jalon 1, habillée du kit Lanterne.
 *
 * Une tringle de laiton porte les dix lanternes du chapitre : allumées pour
 * les étapes gagnées, rayonnante et encadrée pour l’étape choisie, verre rouge
 * pour le Gardien. Deux flèches passent d’un chapitre à l’autre. Les deux
 * équipes attendent déjà sur le terrain. Avec « Enchaîner », le combat suivant
 * part tout seul au bout de trois secondes, sauf devant un Gardien jamais
 * vaincu : il attend le joueur (section 3).
 */

const DELAI_ENCHAINEMENT = 3000;
/** L’abscisse de la lanterne n° rang (compté de 0) du chapitre affiché. */
// la tringle s’arrête avant la barre d’onglets (trois onglets et les Réglages, depuis l’Appel)
const xLanterne = (rang: number): number => 146 + rang * 26;

interface Figurant {
  sprite: Phaser.GameObjects.Sprite;
  anime: boolean;
  ombre: Phaser.GameObjects.Image;
  flotte: boolean;
  phase: number;
  y: number;
}

const AIDE_DE_LA_ROUTE = 'Touches : Entrée combattre, D défi de la semaine (après le dernier Gardien), F Flamme, V relever la Réserve, flèches gauche et droite pour l’étape, Espace pour enchaîner, 1 à 4 pour les onglets, R Réglages, H cette aide.';

export class Route extends Phaser.Scene {
  private animerDecor: (t: number) => void = () => undefined;
  private figurants: Figurant[] = [];
  private adversaires: Phaser.GameObjects.GameObject[] = [];
  private infos: Phaser.GameObjects.GameObject[] = [];
  private lanternes: Phaser.GameObjects.GameObject[] = [];
  private lueurs: { img: Phaser.GameObjects.Image; phase: number }[] = [];
  private compteurs: Texte[] = [];
  private conseil: Phaser.GameObjects.GameObject[] = [];
  private combattre!: Bouton;
  private flamme!: Bouton;
  private interrupteur!: Phaser.GameObjects.Image;
  private iconeLueur!: Phaser.GameObjects.Image;
  /** Pendant que la Lueur gagnée vole vers le compteur, celui-ci roule de l’ancien total au nouveau. */
  private lueurRoulante?: number;
  private jaugeEnchainement!: Phaser.GameObjects.Graphics;
  private depuis = 0;
  private lueurAffichee = -1;
  private achatsDemo = 0;
  private parti = false;
  /** Le chapitre dont la tringle montre les lanternes. */
  private chapitreVu = 0;
  /** Le décor posé : quand l’étape choisie passe dans un autre chapitre, la Route se recharge sur le sien (audit D16). */
  private decorPose = '';
  private aideClavier!: Texte;
  /** La liste des touches n’est lue qu’à la première arrivée de la partie. */
  static touchesDites = false;
  private fleches: Bouton[] = [];
  /** La Réserve : la jarre, ses textes, et l’instant du dernier rafraîchissement. */
  private jarre!: Phaser.GameObjects.Sprite;
  private texteReserve: Texte[] = [];
  private majReserveIl = 0;
  private releve = false;
  private recit: Phaser.GameObjects.GameObject[] = [];
  private boutonRecit?: Bouton;
  private boutonPlusTard?: Bouton;
  private jarreRecit?: Phaser.GameObjects.Sprite;
  private deblocagesDuRecit: string[] = [];

  constructor() {
    super('route');
  }

  init(donnees?: { visite?: boolean }): void {
    // l’équipe ne dépasse jamais ses places (section 4.10)
    etat.equipe = dansLesPlaces(etat.equipe, etat.partie.franchies);
    this.figurants = [];
    this.adversaires = [];
    this.infos = [];
    this.lanternes = [];
    this.lueurs = [];
    this.compteurs = [];
    this.depuis = 0;
    this.lueurAffichee = -1;
    this.achatsDemo = 0;
    this.parti = false;
    this.conseil = [];
    this.recit = [];
    this.boutonRecit = undefined;
    this.jarreRecit = undefined;
    this.deblocagesDuRecit = [];
    this.releve = false;
    // une visite d'un autre chapitre (flèches) garde l'étape choisie, même avec l'enchaînement allumé
    if (donnees?.visite) this.depuis = Math.min(this.depuis, -6000);
    else if (etat.enchainer) etat.etape = etapeAutomatique(etat.partie, etat.reculs);
    // sans enchaînement, une victoire qui débloque mène quand même à l’étape suivante (audit : on restait sur l’étape gagnée)
    else if (etat.dernierResultat?.victoire && etat.dernierResultat.debloque && etat.dernierResultat.etape === etat.etape) etat.etape = Math.min(etat.partie.franchies, ROUTE.length - 1);
    this.chapitreVu = etapeDeLaRoute(etat.etape).chapitre;
  }

  preload(): void {
    chargerLesImages(this);
  }

  create(): void {
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;
    cadrer(this);
    this.decorPose = chapitres[etapeDeLaRoute(etat.etape).chapitre]!.decor;
    const decor = poserDecor(this, 7, this.decorPose);
    this.animerDecor = decor.animer;
    creerHalo(this);

    // ton équipe attend à droite
    etat.equipe.forEach(([id, colonne, rangee], n) => {
      const d = creatures.find((c) => c.id === id)!;
      const { x, y } = positionDeCase('joueur', colonne, rangee);
      const s = poserSprite(this, cleVisuelle(etat.partie, id), d.famille, 'joueur', x, y, apparenceDe(etat.partie, id));
      this.figurants.push({ ...s, phase: n * 2.1 + 0.7, y });
    });

    // la tringle des dix étapes du chapitre
    this.add.image(122, 6, 'lk-tringle-gauche').setOrigin(0, 0).setDepth(1000);
    this.add.nineslice(171, 12, 'lk-tringle-milieu', undefined, 180, 7, 3, 3).setOrigin(0, 0).setDepth(1000);
    this.add.image(351, 6, 'lk-tringle-droite').setOrigin(0, 0).setDepth(1000);

    // en haut à gauche : la Lueur et la Flamme (mesures de la maquette de Gemini)
    panneau(this, 10, 10, 99, 60);
    this.iconeLueur = this.add.image(93, 27, 'monnaie-lueur').setScale(net(0.6)).setDepth(1001);
    filet(this, 18, 38, 83);
    this.add.image(93, 53, 'monnaie-flamme').setScale(net(0.6)).setDepth(1001);

    // à gauche, sous la Lueur : les synergies actives de ton équipe (une étoile au palier 2, deux au palier 4)
    this.poserSynergies();

    // en haut à droite : les onglets
    poserOnglets(this, 'route', (cle) => this.aller(cle));

    // en bas à droite : les deux actions
    this.combattre = new Bouton(this, 532, 285, 98, 30, 'Combattre', () => this.lancer());
    this.combattre.briller(true);
    this.flamme = new Bouton(this, 532, 322, 98, 30, 'Raviver la Flamme|', () => this.acheterLaFlamme(), 'sombre');
    this.jaugeEnchainement = this.add.graphics().setDepth(1002);
    // au-dessus : le défi de la semaine, une fois le dernier Gardien vaincu (étape U)
    if (defiOuvert(etat.partie)) {
      const releve = defiReleve(etat.partie, semaineDe(Date.now()));
      new Bouton(this, 532, 260, 98, 20, releve ? 'Défi relevé' : 'Défi de la semaine', () => this.ouvrirLeDefi(), 'sombre', 'nom');
    }

    // en bas à gauche : l’enchaînement
    new Bouton(this, 10, 332, 99, 19, '', () => {
      etat.enchainer = !etat.enchainer;
      etat.echecsALaFrontiere = 0;
      this.depuis = 0;
      this.majEnchainer();
    }, 'sombre');
    texte(this, 18, 341.5, 'Enchaîner', { couleur: C.parchemin[2]!, police: 'nom' }, [0, 0.5]).setDepth(1002);
    this.interrupteur = this.add.image(78, 335, 'lk-interrupteur-oui').setOrigin(0, 0).setDepth(1002);

    // à gauche, au-dessus de l’enchaînement : la Réserve, une jarre-lanterne qui se remplit
    this.poserReserve();

    // au clavier : Entrée combattre, F raviver la Flamme, V relever la Réserve, ← → l’étape, Espace l’enchaînement
    this.aideClavier = texte(this, 320, 348, (defiOuvert(etat.partie) ? 'D défi · ' : '') + 'Entrée combattre · F Flamme · V Réserve · flèches : étape · Espace enchaîner · 1 à 4 onglets · R Réglages', { couleur: C.parchemin[2]!, police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(1002).setVisible(false);
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.clavier(e));

    this.majEnchainer();
    this.majChemin();
    this.majLueur();
    const resultat = this.annoncerLeResultat();
    this.raconterLAbsence();
    this.signaler();
    const p = etat.partie;
    // d’abord ce qui presse (le combat suivant part dans 3 s), puis l’essentiel ; la liste des touches, une seule fois (H la redit)
    const presse = etat.enchainer && (etat.geste || etat.demo) && !attendLeJoueur(p, etat.etape) && !etat.absence ? 'Combat suivant dans 3 secondes, Espace pour arrêter. ' : '';
    if (resultat) direAuLecteur(`${presse}${resultat} ${this.phraseDEtape()}`);
    else direAuLecteur(`${presse}Route. ${this.phraseDEtape()} Flamme ${p.flamme}, ${Math.floor(p.lueur)} Lueur, ${Math.floor(p.cire)} Cire.${Route.touchesDites ? ' H pour l’aide du clavier.' : ` ${AIDE_DE_LA_ROUTE}`}`);
    Route.touchesDites = true;
    faireArriver(this);
    entrerParVolet(this);
    // le cadeau de départ dort encore après la première victoire : l’onglet d’Appel le rappelle (audit : 1-4 demande une
    // créature de l’Appel, et rien n’y menait)
    if (p.appels.total === 0 && p.franchies >= 1 && peutAppeler(p, 10) && Object.keys(p.collection).length < creatures.length) {
      const rappel = texte(this, 557, 38, 'Ton cadeau : 10 Appels t’attendent ici', { couleur: C.braise[4]!, police: 'etiquette', contour: true }, [1, 0]).setDepth(1003);
      if (!MOUVEMENT_REDUIT) this.tweens.add({ targets: rappel, y: 41, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.easeInOut' });
      if (!resultat) direAuLecteur('Ton cadeau de départ paie dix Appels : touche 3 pour l’onglet Appel.');
    }
        // une partie neuve : un mot d’accueil, une seule fois, qui présente les monnaies et la Flamme
    // tout de suite : avant, une Entrée pressée pendant l'arrivée lançait un combat (audit D37)
    if (doitAccueillir()) this.ouvrirLaBienvenue();
  }

  /** La bienvenue d’une partie neuve : ce qu’on fait sur la Route, et les mots du jeu (audit : rien ne les présentait). */
  private ouvrirLaBienvenue(): void {
    if (this.data.get('fenetre') || this.parti) return;
    this.data.set('fenetre', true);
    const objets: Phaser.GameObjects.GameObject[] = [];
    const P = 5001;
    objets.push(this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.72).setOrigin(0, 0).setDepth(5000).setInteractive());
    const cadre = panneau(this, 118, 58, 404, 248, 'panneau-grand').setDepth(P);
    objets.push(cadre);
    const pl = plaque(this, 320, 50, 'Bienvenue sur la Route');
    pl.fond.setDepth(P + 1);
    pl.texte.setDepth(P + 2);
    objets.push(pl.fond, pl.texte);
    const lignes: [string, string][] = [
      ['', 'Tes créatures se battent seules. Choisis l’étape, puis Combattre (Entrée).'],
      ['Lueur', 'chaque victoire en donne, et la Réserve en garde même quand tu es absent.'],
      ['Flamme', 'le niveau de toute l’équipe. « Raviver la Flamme » (F) la monte, contre de la Lueur.'],
      ['Cire', 'paie l’Appel, qui fait venir de nouvelles créatures (onglet Appel).'],
      ['Éclats', 'un double tiré à l’Appel : il éveille la créature (une étoile de plus).'],
      ['Cœurs', 'premières victoires et Réserve en donnent ; ils font évoluer une créature (Registre).'],
    ];
    let y = 78;
    for (const [mot, phrase] of lignes) {
      if (mot) {
        // le mot et sa phrase sur la même ligne de base (audit D49) : la police « nom » est plus haute de 2 px
        const m = texte(this, 138, y - 2, mot, { couleur: C.braise[4]!, police: 'nom' }, [0, 0]).setDepth(P + 2);
        objets.push(m);
      }
      const corps = texte(this, mot ? 196 : 138, y + (mot ? 1 : 0), phrase, { couleur: C.parchemin[2]!, police: mot ? 'etiquette' : 'nom' }, [0, 0]).setDepth(P + 2);
      corps.setStyle({ wordWrap: { width: mot ? 306 : 364 } });
      objets.push(corps);
      y += Math.max(mot ? 16 : 20, corps.height + 7);
    }
    objets.push(filet(this, 138, y + 2, 364).setDepth(P + 1));
    objets.push(texte(this, 320, y + 14, 'Les combats s’enchaînent tout seuls quand tu allumes « Enchaîner » (Espace).', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(P + 2));
    objets.push(texte(this, 320, y + 28, 'Rien de payant, jamais.', { couleur: C.seve[3]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(P + 2));
    let touches: ((e: KeyboardEvent) => void) | undefined;
    const fermer = () => {
      if (touches) this.input.keyboard?.off('keydown', touches);
      this.data.set('fenetre', false);
      objets.forEach((o) => o.destroy());
      bouton.detruire();
      marquerAccueilli();
      direAuLecteur(`Route. ${this.phraseDEtape()} Entrée pour combattre.`);
    };
    // le panneau s’arrête sous le bouton, à la hauteur du texte
    cadre.setSize(404, y + 76 - 58);
    const bouton = new Bouton(this, 260, y + 42, 120, 22, 'Commencer', fermer, 'principal', 'nom');
    bouton.monterAu(P + 3);
    touches = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
        e.stopImmediatePropagation();
        fermer();
      }
    };
    this.input.keyboard?.on('keydown', touches);
    direAuLecteur(`Bienvenue sur la Route. ${lignes.map(([m, l]) => (m ? `${m} : ${l}` : l)).join(' ')} Rien de payant, jamais. Entrée pour commencer.`);
  }

  override update(temps: number, delta: number): void {
    this.animerDecor(temps);
    for (const f of this.figurants) f.sprite.setY(f.y + souffle(temps, f.phase, f.flotte, f.anime));
    // les lanternes respirent : la lueur vacille doucement
    for (const l of this.lueurs) l.img.setAlpha(0.55 + 0.15 * Math.sin(temps / 260 + l.phase) + 0.08 * Math.sin(temps / 97 + l.phase * 3));
    etat.partie = remplirLaReserve(etat.partie, delta, equilibrage.economie);
    this.majReserveIl -= delta;
    if (this.majReserveIl <= 0) this.majReserve();
    // un retour d’onglet caché a pu nourrir la Réserve : on le raconte
    if (etat.absence && this.recit.length === 0) this.raconterLAbsence();
    const montre = Math.floor(this.lueurRoulante ?? etat.partie.lueur);
    if (montre !== this.lueurAffichee) this.majLueur();

    this.jaugeEnchainement.clear();
    // rien ne part tout seul avant le premier geste du joueur (au lancement, ou après un rechargement)
    if (!etat.enchainer || (!etat.geste && !etat.demo) || this.parti || attendLeJoueur(etat.partie, etat.etape) || etat.absence || this.data.get('fenetre')) return;
    this.depuis += delta;
    // ?demo : la Flamme monte toute seule, un niveau toutes les 0,5 s
    if (etat.demo && peutMonterLaFlamme(etat.partie, equilibrage.economie) && this.depuis > 600 + this.achatsDemo * 500) {
      this.achatsDemo += 1;
      this.acheterLaFlamme();
      this.depuis = Math.min(this.depuis, 600 + this.achatsDemo * 500);
    }
    const attente = DELAI_ENCHAINEMENT + this.achatsDemo * 500;
    const reste = Math.max(0, attente - this.depuis);
    // le compte à rebours : un filet de lumière qui grandit sous « Combattre »
    this.jaugeEnchainement.fillStyle(hex('#2e222a'), 1).fillRect(537, 317, 88, 2);
    this.jaugeEnchainement.fillStyle(hex('#facf7b'), 1).fillRect(537, 317, Math.max(0, Math.round(88 * (1 - reste / attente))), 2);
    if (reste <= 0) this.lancer();
  }

  private clavier(e: KeyboardEvent): void {
    if (e.repeat || this.parti || this.data.get('fenetre') || e.ctrlKey || e.metaKey || e.altKey) return;
    // l’aide n’apparaît qu’à qui se sert du clavier
    this.aideClavier.setVisible(true);
    const k = e.key.toLowerCase();
    if (k === 'h' || k === '?') return direAuLecteur(AIDE_DE_LA_ROUTE);
    // l’écran de Retour se ferme d’abord (Entrée ou V relève sa Réserve)
    if (etat.absence || this.recit.length > 0) {
      if (k === 'enter' || k === 'v' || k === ' ') {
        if (etat.partie.reserve.lueur >= 1 && !this.releve) this.relever();
        else this.fermerLeRetour();
      } else if (k === 'escape' && !this.releve) this.fermerLeRecit();
      return;
    }
    if (k === 'enter') this.lancer();
    else if (k === 'd' && defiOuvert(etat.partie)) this.ouvrirLeDefi();
    else if (k === 'd') murmurer(this, 'Le défi de la semaine s’ouvre après le dernier Gardien (étape 3-10).');
    else if (k === 'f') this.acheterLaFlamme();
    else if (k === 'v') this.relever();
    else if (k === ' ') {
      etat.enchainer = !etat.enchainer;
      etat.echecsALaFrontiere = 0;
      this.depuis = 0;
      this.majEnchainer();
      direAuLecteur(etat.enchainer ? 'Enchaîner : oui' : 'Enchaîner : non');
    } else if (k === 'arrowleft' || k === 'arrowright') {
      const cible = etat.etape + (k === 'arrowright' ? 1 : -1);
      if (cible < 0 || !etapeJouable(etat.partie, cible) || cible >= ROUTE.length) return;
      etat.etape = cible;
      this.chapitreVu = etapeDeLaRoute(cible).chapitre;
      this.depuis = 0;
      this.majChemin();
      direAuLecteur(this.phraseDEtape());
    }
  }

  /** L’étape choisie, en une phrase pour le lecteur d’écran : numéro, nom, adversaires, gain, Gardien. */
  private phraseDEtape(): string {
    const e = etapeDeLaRoute(etat.etape);
    const noms = e.adversaires.map(([id]) => creatures.find((c) => c.id === id)!.nom).join(', ');
    const m = e.gardien ? MECANIQUES[e.gardien.mecanique] : undefined;
    return `Étape ${e.chapitre + 1}-${e.rang + 1}, ${e.nom}${m ? `, Gardien : ${m.nom}, ${m.texte}` : ''}. Adversaires : ${noms}. +${e.lueur} Lueur par victoire.${etat.etape < etat.partie.franchies ? ' Déjà franchie.' : ` Première victoire : +${primeDeLEtape(etat.partie, Boolean(e.gardien), equilibrage.economie).lueur} Lueur et +${primeDeLEtape(etat.partie, Boolean(e.gardien), equilibrage.economie).cire} Cire de plus.`}`;
  }

  private signaler(): void {
    const p = etat.partie;
    window.patalight = { scene: 'route', fin: false, etape: etat.etape, vitesse: etat.vitesse, flamme: p.flamme, lueur: Math.floor(p.lueur), franchies: p.franchies, combats: p.combats };
  }

  /**
   * Le défi de la semaine (étape U) : la contrainte, l’équipe adverse, la prime ; « Relever le défi » lance le
   * combat si ton équipe respecte la contrainte, sinon dit ce qui l’en empêche. Échap ferme.
   */
  private ouvrirLeDefi(): void {
    if (this.data.get('fenetre') || this.parti) return;
    const defi = defiDeLaSemaine(semaineDe(Date.now()));
    const deja = defiReleve(etat.partie, defi.semaine);
    const objets: Phaser.GameObjects.GameObject[] = [];
    const boutons: Bouton[] = [];
    this.data.set('fenetre', true);
    const P = 5001;
    objets.push(this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.7).setOrigin(0, 0).setDepth(5000).setInteractive());
    objets.push(panneau(this, 150, 78, 340, 206, 'panneau-grand').setDepth(P));
    const pl = plaque(this, 320, 70, 'Défi de la semaine');
    pl.fond.setDepth(P + 1);
    pl.texte.setDepth(P + 2);
    objets.push(pl.fond, pl.texte);
    const t = (x: number, y: number, contenu: string, couleur: string, police: 'nom' | 'etiquette' | 'titre' = 'etiquette', o: [number, number] = [0.5, 0.5]) => {
      const o2 = texte(this, x, y, contenu, { couleur, police }, o).setDepth(P + 2);
      objets.push(o2);
      return o2;
    };
    t(320, 96, defi.contrainte.titre, C.braise[4]!, 'titre');
    t(320, 112, defi.contrainte.detail, C.parchemin[2]!);
    objets.push(filet(this, 168, 122, 304).setDepth(P + 1));
    const flamme = flammeDuDefi(etat.partie);
    const stade = stadeDuDefi(etat.partie, etat.equipe);
    t(320, 132, `Adversaires · Flamme ${flamme}, stade ${stade} (celui de ton équipe)`, C.parchemin[1]!);
    const n = defi.adversaires.length;
    const nomDe = (id: string) => (stade > 1 ? formeDe(id, stade)?.nom : undefined) ?? creatures.find((c) => c.id === id)!.nom;
    defi.adversaires.forEach(([id], k) => {
      const x = Math.round(320 + (k - (n - 1) / 2) * 62);
      const cle = stade > 1 ? `${id}-s${stade}` : id;
      // une miniature est rendue à la résolution de l’écran : on la ramène à sa taille du monde (audit D18)
      objets.push(this.add.image(x, 160, portrait(this, cle, 34, true, `creature-${cle}`)).setScale(1 / affichage.facteur).setDepth(P + 2));
      t(x, 184, nomDe(id), C.parchemin[2]!);
    });
    objets.push(filet(this, 168, 194, 304).setDepth(P + 1));
    // la prime : 500 Cire et la breloque de la semaine
    const prime = t(314, 204, deja ? 'Déjà relevé cette semaine : la prime reviendra lundi.' : `Prime : ${DEFI.cire} Cire et la breloque ${BRELOQUES[defi.breloque].nom}`, deja ? C.pierre[2]! : C.parchemin[2]!);
    if (!deja) objets.push(this.add.image(Math.round(314 + prime.width / 2 + 9), 203, `breloque-${defi.breloque}`).setScale(net(0.5)).setDepth(P + 2));
    const empeche = empechement(defi, etat.equipe);
    const message = t(320, 222, empeche ?? 'Ton équipe respecte la contrainte.', empeche ? C.aube[3]! : C.seve[3]!);
    let touches: ((e: KeyboardEvent) => void) | undefined;
    const fermer = () => {
      this.input.keyboard?.off('keydown-ESC', fermer);
      if (touches) this.input.keyboard?.off('keydown', touches);
      this.data.set('fenetre', false);
      objets.forEach((o) => o.destroy());
      boutons.forEach((b) => b.detruire());
    };
    const relever = () => {
      if (empeche) {
        message.setText(`${empeche} Change-la d’abord.`);
        direAuLecteur(`${empeche} ${defi.contrainte.detail} Change-la d’abord : touche E ou bouton Changer d’équipe.`);
        return;
      }
      fermer();
      this.parti = true;
      quitterVers(this, 'combat', { defi: true });
    };
    const b1 = new Bouton(this, 178, 244, 130, 22, 'Relever le défi', relever, empeche ? 'sombre' : 'principal', 'nom');
    const b2 = new Bouton(this, 332, 244, 130, 22, 'Changer d’équipe', () => {
      fermer();
      this.aller('equipe');
    }, 'sombre', 'nom');
    const b3 = new Bouton(this, 466, 82, 20, 18, '×', fermer, 'sombre', 'nom');
    for (const b of [b1, b2, b3]) {
      b.monterAu(P + 3);
      boutons.push(b);
    }
    this.input.keyboard?.once('keydown-ESC', fermer);
    // au clavier : Entrée relève le défi, É (ou E) ouvre l’Équipe
    touches = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'enter') relever();
      else if (k === 'é' || k === 'e') b2.declencher();
    };
    // posée au tour suivant : la touche D qui ouvre la fenêtre ne la traverse pas
    this.time.delayedCall(0, () => touches && this.data.get('fenetre') && this.input.keyboard?.on('keydown', touches));
    direAuLecteur(
      `Défi de la semaine : ${defi.contrainte.titre}. ${defi.contrainte.detail} Adversaires à la Flamme ${flamme}, au stade ${stade} : ${defi.adversaires.map(([id]) => nomDe(id)).join(', ')}. ${deja ? 'Déjà relevé cette semaine.' : `Prime : ${DEFI.cire} Cire et la breloque ${BRELOQUES[defi.breloque].nom}.`} ${empeche ?? 'Ton équipe respecte la contrainte.'} Entrée pour relever le défi, E pour changer d’équipe, Échap pour fermer.`,
    );
  }

  private lancer(): void {
    if (this.parti) return;
    this.parti = true;
    this.conseil.forEach((o) => o.destroy());
    quitterVers(this, 'combat');
  }

  private poserSynergies(): void {
    const actives = lireSynergies(etat.equipe.map(([id]) => ({ id, element: creatures.find((c) => c.id === id)!.element, famille: creatures.find((c) => c.id === id)!.famille }))).filter((s) => s.palier > 0);
    const lignes = Math.max(1, actives.length);
    const h = 26 + lignes * 14 + 18;
    panneau(this, 10, 96, 99, h);
    // sous les synergies : la puissance de l’équipe, synergies comprises (même calcul que l’écran d’Équipe)
    const yP = 116 + lignes * 14 + 4;
    filet(this, 18, yP - 9, 83);
    texte(this, 18, yP, 'Puissance', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002);
    const puissance = puissanceDEquipe(etat.equipe.map(([id]) => {
      const d = creatures.find((c) => c.id === id)!;
      return { id, element: d.element, famille: d.famille, stats: statsDansLaPartie(etat.partie, d) };
    }));
    texte(this, 101, yP, compact(Math.round(puissance)), { couleur: C.braise[4]!, police: 'petitchiffre' }, [1, 0.5]).setDepth(1002);
    plaque(this, 59, 88, 'Synergies');
    if (actives.length === 0) texte(this, 59, 118, 'aucune', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002);
    const g = this.add.graphics().setDepth(1002);
    actives.forEach((s, i) => {
      const y = 116 + i * 14;
      this.add.image(22, y, s.axe === 'element' ? `element-${s.cle}` : `famille-${s.cle}`).setScale(net(0.55)).setDepth(1002);
      texte(this, 31, y, s.nom, { couleur: C.parchemin[2]!, police: 'nom' }, [0, 0.5]).setDepth(1002);
      // le compte, et ce qui manque pour le palier suivant (section 4.5) : « 3/4 », ou « 4 » au palier le plus haut
      texte(this, 80, y, s.palier === 2 ? `${s.membres.length}` : `${s.membres.length}/4`, { couleur: C.parchemin[1]!, police: 'petitchiffre' }, [1, 0.5]).setDepth(1002);
      // les deux paliers, 2 et 4, écrits dans leur case (audit D44 : deux carrés sans légende)
      for (let k = 0; k < 2; k++) {
        const on = s.palier > k;
        g.fillStyle(hex('#120e1a'), 1).fillRect(83 + k * 11, y - 5, 10, 10);
        g.fillStyle(hex(on ? C.braise[4]! : '#3a2e3a'), 1).fillRect(84 + k * 11, y - 4, 8, 8);
        texte(this, 88 + k * 11, y, k === 0 ? '2' : '4', { couleur: on ? '#2a1810' : '#8a7a88', police: 'petitchiffre' }, [0.5, 0.5]).setDepth(1003);
      }
    });
  }

  /**
   * Après une défaite : un bandeau sous la carte de l’étape nomme le levier le
   * plus prometteur, et son bouton y mène (l’Équipe, ou la Flamme).
   */
  private poserConseil(etape: number): string {
    const e = etapeDeLaRoute(etape);
    const c = conseilApresDefaite(etat.equipe, e.adversaires, Object.keys(etat.partie.collection), peutAppeler(etat.partie, 1));
    const fond = panneau(this, 186, 210, 268, 42);
    const titre = texte(this, 196, 216, 'Défaite · un conseil', { couleur: C.aube[3]!, police: 'etiquette' }).setDepth(1002);
    const t = texte(this, 196, 226, c.texte, { couleur: C.parchemin[2]!, police: 'etiquette' }).setDepth(1002).setLineSpacing(-2);
    t.setStyle({ wordWrap: { width: 178 }, maxLines: 2 });
    const bouton = c.levier === 'equipe'
      ? new Bouton(this, 382, 219, 64, 24, 'Équipe', () => this.aller('equipe'), 'principal', 'nom')
      : c.levier === 'appel'
        ? new Bouton(this, 382, 219, 64, 24, 'Appel', () => this.aller('appel'), 'principal', 'nom')
        : new Bouton(this, 382, 219, 64, 24, 'Raviver', () => this.acheterLaFlamme(), 'principal', 'nom');
    bouton.briller(true);
    // le bandeau glisse depuis le bas, avec un léger dépassement (le bouton et son étiquette ensemble)
    for (const o of [fond, t, titre, ...bouton.objets()]) {
      const y0 = o.y;
      (o as unknown as { y: number }).y = y0 + 12;
      (o as unknown as { alpha: number }).alpha = 0;
      this.tweens.add({ targets: o, y: y0, alpha: 1, duration: 260, ease: 'Back.easeOut', delay: 200 });
    }
    this.conseil = [fond, t, titre, ...bouton.objets()];
    return c.texte;
  }

  private aller(cle: string): void {
    if (this.parti) return;
    this.parti = true;
    jouer('onglet');
    quitterVers(this, cle);
  }

  private acheterLaFlamme(): void {
    if (!peutMonterLaFlamme(etat.partie, equilibrage.economie)) {
      direAuLecteur(`Il faut ${prixDeLaFlamme(etat.partie, equilibrage.economie)} Lueur pour raviver la Flamme ; tu en as ${Math.floor(etat.partie.lueur)}.`);
      return;
    }
    etat.partie = monterLaFlamme(etat.partie, equilibrage.economie);
    jouer('flamme');
    for (const f of this.figurants.slice(0, 5)) {
      const img = this.add.image(f.sprite.x + 8, f.y - 30, 'effet-hausse').setDepth(850);
      this.tweens.add({ targets: img, y: img.y - 14, alpha: 0, duration: 600, onComplete: () => img.destroy() });
      f.sprite.setTint(hex(C.braise[4]!)).setTintMode(Phaser.TintModes.ADD);
      this.time.delayedCall(90, () => f.sprite.clearTint());
    }
    this.majLueur();
    this.signaler();
    sauver();
    direAuLecteur(`Flamme ${etat.partie.flamme}. Prochain niveau : ${prixDeLaFlamme(etat.partie, equilibrage.economie)} Lueur.`);
  }

  // ————————————————————————— la Réserve (section 4.7)

  private poserReserve(): void {
    if (!this.anims.exists('reserve-releve')) {
      this.anims.create({ key: 'reserve-releve', frames: this.anims.generateFrameNumbers('lk-reserve', { start: 4, end: 7 }), frameRate: 8 });
    }
    panneau(this, 10, 246, 99, 80);
    plaque(this, 59, 238, 'Réserve');
    this.jarre = this.add.sprite(33, 282, 'lk-reserve', 0).setScale(net(0.75)).setDepth(1002);
    this.jarre.setInteractive({ useHandCursor: true }).on('pointerup', () => this.relever());
    new Bouton(this, 18, 303, 83, 17, 'Relever', () => this.relever(), 'sombre', 'nom');
    this.majReserve();
  }

  /** La jarre montre son remplissage en quatre niveaux ; à côté, le temps amassé et la Lueur qui attend. */
  private majReserve(): void {
    this.majReserveIl = 500;
    const r = etat.partie.reserve;
    const plafond = plafondDeLaReserve(etat.partie.franchies);
    const part = r.secondes / plafond;
    if (!this.releve) this.jarre.setFrame(part < 0.02 ? 0 : part < 0.5 ? 1 : part < 0.98 ? 2 : 3);
    this.texteReserve.forEach((t) => t.destroy());
    const h = Math.floor(r.secondes / 3600);
    const m = Math.floor((r.secondes % 3600) / 60);
    const plein = part >= 0.98;
    this.texteReserve = [
      texte(this, 101, 259, h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`, { couleur: plein ? C.braise[4]! : C.parchemin[2]!, police: 'chiffre' }, [1, 0.5]).setDepth(1002),
      texte(this, 101, 271, plein ? 'pleine' : `sur ${plafond / 3600} h`, { couleur: C.parchemin[1]!, police: 'etiquette' }, [1, 0.5]).setDepth(1002),
      texte(this, 92, 287, compact(Math.floor(r.lueur)), { couleur: C.parchemin[2]!, police: 'petitchiffre' }, [1, 0.5]).setDepth(1002),
    ];
    this.texteReserve.push(this.add.image(98, 287, 'monnaie-lueur').setScale(net(0.4)).setDepth(1002) as unknown as Texte);
  }

  /** La relève : la jarre se débouche, la Lueur s’envole vers le compteur, la Cire s’ajoute. */
  private relever(): void {
    if (this.releve) return;
    if (etat.partie.reserve.lueur < 1) {
      direAuLecteur('La Réserve est encore vide.');
      return;
    }
    const { etat: apres, lueur, cire, coeurs } = releverLaReserve(etat.partie);
    direAuLecteur(`Réserve relevée : +${lueur} Lueur${cire > 0 ? `, +${cire} Cire` : ''}${coeurs > 0 ? `, +${coeurs} Cœur${coeurs > 1 ? 's' : ''} de lueur` : ''}.`);
    etat.partie = apres;
    this.releve = true;
    // depuis l’écran de Retour, c’est sa grande jarre qui se débouche ; sinon celle du panneau
    const jarre = this.jarreRecit ?? this.jarre;
    const [x, y] = this.jarreRecit ? [this.jarreRecit.x, this.jarreRecit.y - 18] : [33, 270];
    jouer('couvercle');
    jarre.play('reserve-releve');
    this.fairePleuvoirLaLueurDepuis(x, y, lueur, 380);
    if (cire > 0 || coeurs > 0) {
      const t = texte(this, x, y + 52, [cire > 0 ? `+${cire} Cire` : '', coeurs > 0 ? `+${coeurs} Cœur${coeurs > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '), { couleur: C.parchemin[2]!, police: 'nom', contour: true }, [0.5, 0.5]).setDepth(1400);
      this.tweens.add({ targets: t, y: y + 40, alpha: 0, delay: 1100, duration: 500, onComplete: () => t.destroy() });
    }
    jarre.once('animationcomplete', () => {
      this.time.delayedCall(450, () => {
        this.releve = false;
        this.fermerLeRetour();
        this.majReserve();
      });
    });
    etat.absence = undefined;
    // l’enchaînement laisse le temps de voir la Lueur arriver
    this.depuis = Math.min(this.depuis, -1500);
    this.majReserve();
    sauver();
  }

  /** « Plus tard » (Échap) : le récit se ferme, la Réserve garde sa Lueur pour plus tard. */
  private fermerLeRecit(): void {
    if (this.recit.length === 0) return;
    etat.absence = undefined;
    this.fermerLeRetour();
    direAuLecteur('La Réserve garde sa Lueur : touche V pour la relever.');
  }

  /** L’écran de Retour se retire (120 ms, sans dépassement), puis les déblocages de l’absence passent en bandeau. */
  private fermerLeRetour(): void {
    const objets = this.recit;
    const bouton = this.boutonRecit;
    const ouverts = this.deblocagesDuRecit;
    this.recit = [];
    this.boutonRecit = undefined;
    this.boutonPlusTard?.detruire();
    this.boutonPlusTard = undefined;
    this.jarreRecit = undefined;
    this.deblocagesDuRecit = [];
    if (objets.length === 0) return;
    this.tweens.add({ targets: objets, alpha: 0, duration: 120, onComplete: () => objets.forEach((o) => o.destroy()) });
    bouton?.detruire();
    ouverts.forEach((cle, i) => this.time.delayedCall(300 + i * 2600, () => this.annoncerDeblocage(cle)));
  }

  /**
   * Un déblocage : un bandeau qui traverse l’écran au-dessus du terrain, son
   * titre en or et ce qu’il change, sur la fanfare (sections 4.10 et 8.7).
   */
  private annoncerDeblocage(cle: string): void {
    const d = DEBLOCAGES.find((x) => x.cle === cle);
    if (!d || !this.scene.isActive()) return;
    jouer('fanfare');
    // le prochain combat attend que le bandeau soit passé
    this.depuis = Math.min(this.depuis, -2600);
    const y = 236;
    // entre la Réserve et le bouton Combattre : il ne masque plus l’interface (audit D42)
    const fond = this.add.rectangle(320, y, 400, 34, hex('#1e1620'), 0.94).setDepth(1300);
    const f1 = filet(this, 120, y - 18, 400).setDepth(1301);
    const f2 = filet(this, 120, y + 16, 400).setDepth(1301);
    const t1 = texte(this, 320, y - 6, `Débloqué · ${d.titre}`, { couleur: C.braise[4]!, police: 'titre' }, [0.5, 0.5]).setDepth(1302);
    const t2 = texte(this, 320, y + 8, d.detail, { couleur: C.parchemin[2]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1302);
    direAuLecteur(`Débloqué : ${d.titre}. ${d.detail}`);
    const tout = [fond, f1, f2, t1, t2];
    // il entre par la gauche en dépassant de 2 px, tient, puis repart à droite
    for (const o of tout) {
      const x0 = (o as unknown as { x: number }).x;
      (o as unknown as { x: number }).x = x0 - 660;
      this.tweens.chain({
        targets: o,
        tweens: [
          { x: x0 + 2, duration: 220, ease: 'Cubic.easeOut' },
          { x: x0, duration: 60 },
          { x: x0 + 660, duration: 200, delay: 1900, ease: 'Cubic.easeIn' },
        ],
        onComplete: () => o.destroy(),
      });
    }
  }

  /**
   * L’écran de Retour (sections 7.3 et 8.8) : il s’ouvre au lancement après
   * plus d’une minute d’absence. Les lignes paraissent une à une, chacune avec
   * son compteur qui roule et un tintement un demi-ton plus haut ; la jarre
   * attend, pleine, qu’on la relève : elle se débouche et la Lueur pleut vers
   * le compteur.
   */
  private raconterLAbsence(): void {
    const a = etat.absence;
    if (!a) return;
    const duree = (ms: number) => {
      const h = Math.floor(ms / 3_600_000);
      const m = Math.floor((ms % 3_600_000) / 60_000);
      return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
    };
    const numero = (n: number) => (n >= ROUTE.length ? 'fin' : etapeDeLaRoute(n).numero);
    const plafond = plafondDeLaReserve(a.franchiesAvant) * 1000;
    this.deblocagesDuRecit = nouveauxDeblocages(a.franchiesAvant, a.franchiesApres).map((d) => d.cle);

    const P = 1200;
    const X0 = 170;
    const Y0 = 92;
    const L = 300;
    const lignes: { libelle: string; valeur: string; roule?: number; couleur?: string }[] = [
      {
        libelle: 'Étapes franchies',
        valeur: a.franchiesApres > a.franchiesAvant ? `de ${numero(a.franchiesAvant)} à ${numero(a.franchiesApres)}  (+${a.franchiesApres - a.franchiesAvant})` : a.combats > 0 ? `aucune (${numero(a.franchiesAvant)} tentée)` : 'aucune',
      },
      { libelle: 'Lueur', valeur: '', roule: Math.floor(a.lueur) },
      { libelle: 'Cire', valeur: '', roule: Math.floor(a.cire) },
    ];
    // les Cœurs de lueur (étape T) : seulement s’il en est venu
    if ((a.coeurs ?? 0) > 0) lignes.push({ libelle: 'Cœurs de lueur', valeur: '', roule: a.coeurs });
    if (a.arret === 'gardien') lignes.push({ libelle: 'Arrêt', valeur: `le Gardien ${numero(a.franchiesApres)} t’attend`, couleur: C.aube[3]! });
    else if (a.arret === 'echecs') lignes.push({ libelle: 'Arrêt', valeur: `trois échecs de suite à l’étape ${numero(a.franchiesApres)}`, couleur: C.aube[3]! });
    // la Réserve gardait déjà de la Lueur avant l’absence : son total le dit (audit D19 : +7 101 ici, 7 176 dans la jarre)
    const totalReserve = Math.floor(etat.partie.reserve.lueur);
    if (totalReserve > Math.floor(a.lueur)) lignes.push({ libelle: 'Dans la Réserve', valeur: `${groupe(totalReserve)} Lueur en tout` });
    for (const cle of this.deblocagesDuRecit) lignes.push({ libelle: 'Débloqué', valeur: DEBLOCAGES.find((d) => d.cle === cle)!.titre, couleur: C.braise[4]! });
    const H = 86 + lignes.length * 15;
    // le récit, en une phrase pour le lecteur d’écran (elle suit celle d’arrivée)
    this.time.delayedCall(50, () =>
      direAuLecteur(
        `Pendant ton absence de ${duree(a.reelle)} : ${lignes.map((l) => `${l.libelle} : ${l.roule !== undefined ? l.roule : l.valeur}`).join(', ')}. Entrée ou V pour relever la Réserve, Échap pour plus tard.`,
      ),
    );

    const voile = this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.6).setOrigin(0, 0).setDepth(P - 10).setInteractive();
    const fond = panneau(this, X0, Y0, L, H, 'panneau-grand').setDepth(P);
    const titre = plaque(this, 320, Y0 - 8, 'Pendant ton absence');
    titre.fond.setDepth(P + 1);
    titre.texte.setDepth(P + 2);
    const temps = texte(this, 320, Y0 + 18, a.reelle > plafond ? `${duree(a.reelle)} · plafond ${duree(plafond)}` : duree(a.reelle), { couleur: C.parchemin[2]!, police: 'titre' }, [0.5, 0.5]).setDepth(P + 1);
    const sep = filet(this, X0 + 16, Y0 + 30, L - 32).setDepth(P + 1);
    // la jarre, pleine, à gauche des lignes
    const plein = a.compte >= plafond - 1000;
    this.jarreRecit = this.add.sprite(X0 + 38, Y0 + 40 + Math.min(lignes.length, 4) * 15 / 2 + 22, 'lk-reserve', plein ? 3 : 2).setDepth(P + 1);
    this.recit = [voile, fond, titre.fond, titre.texte, temps, sep, this.jarreRecit];

    const xl = X0 + 76;
    const xv = X0 + L - 18;
    lignes.forEach((l, i) => {
      const y = Y0 + 44 + i * 15;
      const lib = texte(this, xl, y, l.libelle, { couleur: C.parchemin[1]!, police: 'nom' }, [0, 0.5]).setDepth(P + 1).setAlpha(0);
      // sans mouvement, la valeur finale tout de suite ; sinon elle roule depuis +0
      const val = texte(this, xv, y, l.roule !== undefined ? (MOUVEMENT_REDUIT ? `+${groupe(l.roule)}` : '+0') : l.valeur, { couleur: l.couleur ?? C.parchemin[2]!, police: l.roule !== undefined ? 'chiffre' : 'nom' }, [1, 0.5]).setDepth(P + 1).setAlpha(0);
      this.recit.push(lib, val);
      const delai = 300 + i * 380;
      // la ligne paraît : elle arrive de 12 px et dépasse de 2 px avant de se poser
      for (const o of [lib, val]) {
        const x0 = o.x;
        o.x = x0 - 12;
        this.tweens.chain({ targets: o, tweens: [{ x: x0 + 2, alpha: 1, duration: 150, delay: delai, ease: 'Quad.easeOut' }, { x: x0, duration: 30 }] });
      }
      this.time.delayedCall(delai, () => jouer('lueur', i * 2));
      if (l.roule !== undefined && !MOUVEMENT_REDUIT) {
        const compteur = { v: 0 };
        this.tweens.add({ targets: compteur, v: l.roule, delay: delai + 120, duration: 520, ease: 'Cubic.easeOut', onUpdate: () => val.setText(`+${groupe(Math.round(compteur.v))}`) });
      }
    });

    const bouton = new Bouton(this, 285, Y0 + H - 30, 70, 20, 'Relever', () => this.relever(), 'principal', 'nom');
    bouton.monterAu(P + 1);
    bouton.briller(true);
    // le bouton est là dès l’ouverture (audit D19 : on ne savait pas comment fermer) ; « Plus tard » laisse la Réserve pleine
    this.boutonRecit = bouton;
    const plusTard = new Bouton(this, 285 + 80, Y0 + H - 30, 70, 20, 'Plus tard', () => this.fermerLeRecit(), 'sombre', 'nom');
    plusTard.monterAu(P + 1);
    this.boutonPlusTard = plusTard;
    // le panneau arrive de 12 px, dépasse de 2 px et se pose (section 8.6)
    for (const o of [fond, titre.fond, titre.texte, temps, sep, this.jarreRecit]) {
      const y0 = (o as unknown as { y: number }).y;
      const a0 = (o as unknown as { alpha: number }).alpha;
      (o as unknown as { y: number }).y = y0 + 12;
      (o as unknown as { alpha: number }).alpha = 0;
      this.tweens.chain({ targets: o, tweens: [{ y: y0 - 2, alpha: a0, duration: 150, ease: 'Quad.easeOut' }, { y: y0, duration: 30 }] });
    }
  }

  private majLueur(): void {
    const p = etat.partie;
    this.lueurAffichee = Math.floor(this.lueurRoulante ?? p.lueur);
    this.compteurs.forEach((o) => o.destroy());
    const parMinute = Math.round(lueurParMinuteDeLaPartie(p, equilibrage.economie));
    this.compteurs = [
      texte(this, 84, 27, groupe(this.lueurAffichee), { couleur: C.parchemin[2]!, police: 'chiffre' }, [1, 0.5]).setDepth(1002),
      texte(this, 60, 75, `+${parMinute} / min dans la Réserve`, { couleur: C.parchemin[1]!, police: 'etiquette', contour: true }, [0.5, 0]).setDepth(1002),
      texte(this, 84, 53, `Flamme ${p.flamme}`, { couleur: C.parchemin[2]!, police: 'titre' }, [1, 0.5]).setDepth(1002),
    ];
    const prix = prixDeLaFlamme(p, equilibrage.economie);
    this.flamme.activer(peutMonterLaFlamme(p, equilibrage.economie), `Raviver la Flamme|${compact(prix)} Lueur`);
  }

  private majEnchainer(): void {
    this.interrupteur.setTexture(etat.enchainer ? 'lk-interrupteur-oui' : 'lk-interrupteur-non');
  }

  /** Les dix lanternes du chapitre affiché ; un clic sur une lanterne allumée choisit l’étape. */
  private majChemin(): void {
    const voulu = chapitres[etapeDeLaRoute(etat.etape).chapitre]!.decor;
    if (this.decorPose && voulu !== this.decorPose && !this.parti) {
      this.parti = true;
      return quitterVers(this, 'route', { visite: true });
    }
    this.lanternes.forEach((o) => o.destroy());
    this.lanternes = [];
    this.lueurs = [];
    this.fleches.forEach((f) => f.detruire());
    this.fleches = [];
    const p = etat.partie;
    etapesDuChapitre(this.chapitreVu).forEach(({ e, i }) => {
      const x = xLanterne(e.rang);
      const jouable = etapeJouable(p, i);
      const choisie = i === etat.etape;
      const cle = e.gardien ? 'lk-lanterne-gardien' : jouable ? 'lk-lanterne-allumee' : 'lk-lanterne-eteinte';
      this.lanternes.push(this.add.image(x - 4, 12, 'lk-chaine').setOrigin(0, 0).setDepth(1000));
      if (jouable && !e.gardien) {
        const halo = this.add.image(x, 64, 'halo-lanterne').setDepth(999).setBlendMode(Phaser.BlendModes.ADD).setScale(choisie ? 0.9 : 0.6);
        this.lueurs.push({ img: halo, phase: i * 1.7 });
        this.lanternes.push(halo);
      }
      const img = this.add.image(x, e.gardien ? 28 : 30, cle).setOrigin(0.5, 0).setDepth(1001);
      if (e.gardien && !jouable) img.setTint(0x9a8a90);
      this.lanternes.push(img);
      if (jouable) {
        img.setInteractive({ useHandCursor: true });
        img.on('pointerup', () => {
          etat.etape = i;
          this.depuis = 0;
          this.majChemin();
        });
      }
      const etiquette = e.gardien ? 'G' : String(e.rang + 1);
      this.lanternes.push(...cartel(this, x, 88, etiquette, choisie ? C.braise[4]! : jouable ? C.parchemin[2]! : C.pierre[1]!, 'petitchiffre', 13));
      if (choisie) {
        // les quatre équerres de sélection autour de la lanterne
        const [l, h, y0] = e.gardien ? [17, 20, 64] : [13, 16, 67];
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          const eq = this.add.image(x + sx * l, y0 + sy * h, 'equerre-lumiere').setDepth(1002).setFlip(sx > 0, sy > 0);
          this.tweens.add({ targets: eq, x: eq.x + sx, y: eq.y + sy, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
          this.lanternes.push(eq);
        }
      }
    });
    // le nom du chapitre sous la tringle, et les flèches vers les chapitres voisins déjà ouverts
    const ch = chapitres[this.chapitreVu]!;
    this.lanternes.push(texte(this, xLanterne(4.5), 106, `Chapitre ${this.chapitreVu + 1} · ${ch.nom}`, { couleur: C.parchemin[1]!, police: 'etiquette', contour: true }, [0.5, 0.5]).setDepth(1002));
    const premiereDuChapitre = (c: number) => ROUTE.findIndex((e) => e.chapitre === c);
    const ouvert = (c: number) => c >= 0 && c < chapitres.length && etapeJouable(p, premiereDuChapitre(c));
    for (const sens of [-1, 1] as const) {
      const c = this.chapitreVu + sens;
      if (!ouvert(c)) continue;
      const f = new Bouton(this, sens < 0 ? 112 : 400, 50, 16, 18, sens < 0 ? '<' : '>', () => {
        this.chapitreVu = c;
        // on choisit la dernière étape jouable du chapitre montré
        const jouables = etapesDuChapitre(c).filter(({ i }) => etapeJouable(p, i));
        etat.etape = jouables[jouables.length - 1]!.i;
        this.depuis = 0;
        this.majChemin();
      }, 'sombre', 'nom');
      this.fleches.push(f);
    }
    this.majEtape();
  }

  /** L’étape choisie : sa carte, et ses adversaires sur le terrain. */
  private majEtape(): void {
    this.infos.forEach((o) => o.destroy());
    this.adversaires.forEach((o) => o.destroy());
    this.adversaires = [];
    this.figurants = this.figurants.filter((f) => f.sprite.active);
    const e = etapeDeLaRoute(etat.etape);
    const franchie = etat.etape < etat.partie.franchies;
    const noms = e.adversaires.map(([id]) => creatures.find((c) => c.id === id)!.nom).join(' · ');
    // un Gardien : sa carte s’allonge pour dire sa mécanique
    const m = e.gardien ? MECANIQUES[e.gardien.mecanique] : undefined;
    // la carte s’élargit à ce qu’elle dit (audit D17 : cinq noms débordaient), et garde dedans sa dernière ligne :
    // prime de première victoire, « déjà franchie » ou la consigne du Gardien (audit D50)
    const prime = franchie ? undefined : primeDeLEtape(etat.partie, Boolean(e.gardien), equilibrage.economie);
    const morceaux = prime ? [`+${prime.lueur} Lueur`, `+${prime.cire} Cire`, ...(prime.coeurs ? [`+${prime.coeurs} Cœur${prime.coeurs > 1 ? 's' : ''}`] : []), ...(prime.breloque ? ['une breloque'] : [])] : [];
    const titre = texte(this, 320, 133, e.nom, { couleur: e.gardien ? C.aube[3]! : C.braise[4]!, police: 'titre' }, [0.5, 0.5]).setDepth(1002);
    const ligne = texte(this, 320, 156, noms, { couleur: C.parchemin[1]!, police: 'texte' }, [0.5, 0.5]).setDepth(1002);
    const pied = franchie
      ? texte(this, 320, 0, 'Déjà franchie', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0.5, 0.5])
      : texte(this, 320, 0, `1re victoire : ${morceaux.join(', ')}`, { couleur: C.braise[4]!, police: 'etiquette' }, [0.5, 0.5]);
    const consigne = !franchie && attendLeJoueur(etat.partie, etat.etape) ? texte(this, 320, 0, 'Le Gardien t’attend : lance le combat quand tu es prêt', { couleur: C.aube[3]!, police: 'etiquette' }, [0.5, 0.5]) : undefined;
    const l = Math.min(300, Math.max(180, Math.ceil(Math.max(titre.width, ligne.width, pied.width, consigne?.width ?? 0) + 28)));
    const x0 = Math.round(320 - l / 2);
    const h = (m ? 99 : 75) + 10 + (consigne ? 10 : 0);
    const fond = panneau(this, x0, 116, l, h, 'panneau-grand');
    const sep = filet(this, x0 + 16, 144, l - 32);
    this.infos = [fond, titre, sep, ligne];
    if (m) {
      const nom = texte(this, 320, 170, m.nom, { couleur: C.aube[3]!, police: 'nom' }, [0.5, 0.5]).setDepth(1002);
      const regle = texte(this, 320, 179, m.texte, { couleur: C.parchemin[2]!, police: 'etiquette' }, [0.5, 0]).setDepth(1002).setAlign('center').setLineSpacing(-2);
      regle.setStyle({ wordWrap: { width: l - 16 }, maxLines: 2 });
      this.infos.push(nom, regle);
    }
    const yGain = m ? 202 : 174;
    const gain = texte(this, 316, yGain, `+${e.lueur}`, { couleur: C.parchemin[2]!, police: 'chiffre' }, [0.5, 0.5]).setDepth(1002);
    const icone = this.add.image(gain.x + gain.width / 2 + 8, yGain, 'monnaie-lueur').setScale(net(0.6)).setDepth(1002);
    this.infos.push(gain, icone);
    pied.setY(yGain + 12).setDepth(1002);
    this.infos.push(pied);
    if (consigne) this.infos.push(consigne.setY(yGain + 22).setDepth(1002));
    e.adversaires.forEach(([id, colonne, rangee], n) => {
      const d = creatures.find((c) => c.id === id)!;
      const { x, y } = positionDeCase('adversaire', colonne, rangee);
      const s = poserSprite(this, id, d.famille, 'adversaire', x, y);
      this.adversaires.push(s.sprite, s.ombre);
      this.figurants.push({ ...s, phase: n * 2.1, y });
      s.sprite.setAlpha(0);
      s.ombre.setAlpha(0);
      this.tweens.add({ targets: s.sprite, alpha: 1, duration: 250 });
      this.tweens.add({ targets: s.ombre, alpha: s.flotte ? 0.35 : 0.5, duration: 250 });
    });
    this.signaler();
  }

  /** Au retour d’un combat : ce qu’il a rapporté. */
  /** Le résultat du dernier combat, montré, et rendu en une phrase pour le lecteur d’écran. */
  private annoncerLeResultat(): string | undefined {
    const r = etat.dernierResultat;
    if (!r) return undefined;
    etat.dernierResultat = undefined;
    const fini = r.victoire && r.debloque && etapeDeLaRoute(r.etape).gardien !== undefined;
    // ce que la victoire vient d’ouvrir passe en bandeau, l’un après l’autre
    (r.deblocages ?? []).forEach((cle, i) => this.time.delayedCall(1500 + i * 2600, () => this.annoncerDeblocage(cle)));
    // après 1-3 (×2 ouvert), l’enchaînement se propose, une fois les bandeaux passés
    if (r.victoire && r.debloque && r.etape === 2 && !etat.enchainer)
      this.time.delayedCall(1500 + (r.deblocages ?? []).length * 2600, () => !etat.enchainer && murmurer(this, 'Envie de souffler ? Allume « Enchaîner » (Espace) : les combats s’enchaînent seuls.', 318));
    // une défaite n’a pas de texte flottant : le bandeau du conseil la dit
    if (!r.victoire) {
      const conseil = this.poserConseil(r.etape);
      if (r.arret) {
        const t = texte(this, 320, 236, 'Trois défaites de suite : l’enchaînement s’arrête', { couleur: C.aube[3]!, police: 'nom', contour: true }, [0.5, 0.5]).setDepth(1100);
        this.tweens.add({ targets: t, alpha: 0, delay: 3500, duration: 600, onComplete: () => t.destroy() });
      }
      return r.arret ? `Défaite. Trois défaites de suite à cette étape : l’enchaînement s’arrête. Conseil : ${conseil}` : `Défaite. Conseil : ${conseil}`;
    }
    const ligne = fini ? (r.etape === ROUTE.length - 1 ? 'La Route est finie !' : 'Chapitre terminé !') : `+${r.lueur} Lueur`;
    if (r.victoire) this.fairePleuvoirLaLueur(r.etape, r.lueur);
    const img = texte(this, 320, 220, ligne, { couleur: r.victoire ? C.braise[4]! : C.aube[3]!, police: r.victoire && !fini ? 'gros' : 'titre', contour: true }, [0.5, 0.5]).setDepth(1100);
    this.tweens.add({ targets: img, y: 204, alpha: 0, delay: 1300, duration: 600, onComplete: () => img.destroy() });
    if (r.debloque && !fini) {
      const sous = texte(this, 320, 242, 'étape suivante débloquée', { couleur: C.parchemin[2]!, police: 'nom', contour: true }, [0.5, 0.5]).setDepth(1100);
      this.tweens.add({ targets: sous, alpha: 0, delay: 1300, duration: 600, onComplete: () => sous.destroy() });
    }
    return `Victoire : ${ligne}${r.debloque && !fini ? ', étape suivante débloquée' : ''}.`;
  }

  /**
   * Le jus de la victoire (guide de style, 8.8) : la lanterne de l’étape
   * s’embrase, puis la Lueur gagnée vole vers le compteur, qui roule et dont
   * l’icône gonfle à chaque arrivée, sur un tintement qui monte d’un demi-ton.
   */
  private fairePleuvoirLaLueur(etape: number, gain: number): void {
    const e = etapeDeLaRoute(etape);
    const x = e.chapitre === this.chapitreVu ? xLanterne(e.rang) : 320;
    const flash = this.add.image(x, 64, 'halo-lanterne').setBlendMode(Phaser.BlendModes.ADD).setDepth(1003).setScale(net(0.4));
    this.tweens.add({ targets: flash, scale: 2.2, alpha: 0, duration: 700, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
    this.fairePleuvoirLaLueurDepuis(320, 215, gain);
  }

  /** Des gouttes de Lueur partent de (x0, y0), s’écartent, puis volent vers le compteur, qui roule. */
  private fairePleuvoirLaLueurDepuis(x0: number, y0: number, gain: number, attente = 0): void {
    const total = etat.partie.lueur;
    this.lueurRoulante = total - gain;
    const n = Math.max(4, Math.min(10, Math.ceil(gain / 10)));
    const roule = { v: total - gain };
    this.tweens.add({ targets: roule, v: total, delay: attente + 650, duration: 300 + n * 70, onUpdate: () => { this.lueurRoulante = roule.v; }, onComplete: () => { this.lueurRoulante = undefined; } });
    // mouvement réduit : le compteur roule seul, sans gouttes qui volent (audit D14)
    for (let k = 0; k < (MOUVEMENT_REDUIT ? 0 : n); k++) {
      const goutte = this.add.image(x0, y0, 'monnaie-lueur').setScale(net(0.6)).setDepth(1350).setAlpha(0);
      const ecart = { x: Math.max(14, x0 + Phaser.Math.Between(-46, 46)), y: y0 - 19 + Phaser.Math.Between(-22, 18) };
      this.tweens.chain({
        targets: goutte,
        tweens: [
          { x: ecart.x, y: ecart.y, alpha: 1, duration: 260, delay: attente + 300 + k * 30, ease: 'Quad.easeOut' },
          { x: 93, y: 27, scale: net(0.45), duration: 420, delay: 80 + k * 40, ease: 'Cubic.easeIn' },
        ],
        onComplete: () => {
          goutte.destroy();
          jouer('lueur', k);
          this.tweens.add({ targets: this.iconeLueur, scale: { from: net(0.95), to: net(0.6) }, duration: 160, ease: 'Quad.easeOut' });
        },
      });
    }
  }
}

/** Le halo d’une lanterne : un disque chaud tramé, posé en mode additif. */
export function creerHalo(scene: Phaser.Scene): void {
  if (!scene.textures.exists('equerre-lumiere')) {
    // l’équerre de sélection : un angle de lumière ambrée, contour sombre
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const x = c.getContext('2d')!;
    // deux pixels de lumière, contour sombre (audit D51 : à un pixel, l'équerre se perdait)
    x.fillStyle = '#1e1620';
    x.fillRect(0, 0, 8, 4);
    x.fillRect(0, 0, 4, 8);
    x.fillStyle = '#ffe6a6';
    x.fillRect(1, 1, 6, 2);
    x.fillRect(1, 1, 2, 6);
    scene.textures.addCanvas('equerre-lumiere', c);
  }
  if (scene.textures.exists('halo-lanterne')) return;
  const r = 30;
  const canevas = document.createElement('canvas');
  canevas.width = canevas.height = r * 2;
  const ctx = canevas.getContext('2d')!;
  for (let j = 0; j < r * 2; j++) {
    for (let i = 0; i < r * 2; i++) {
      const d = Math.hypot(i + 0.5 - r, j + 0.5 - r) / r;
      if (d > 1) continue;
      const force = (1 - d) ** 1.8;
      // trame ordonnée 2×2 : la lueur reste en pixels
      const seuil = [[0, 0.5], [0.75, 0.25]][j % 2]![i % 2]!;
      if (force * 1.6 < seuil * 0.5) continue;
      ctx.fillStyle = `rgba(250, 160, 70, ${Math.min(1, force * 0.9).toFixed(3)})`;
      ctx.fillRect(i, j, 1, 1);
    }
  }
  scene.textures.addCanvas('halo-lanterne', canevas);
}
