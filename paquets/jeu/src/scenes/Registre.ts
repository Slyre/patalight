import Phaser from 'phaser';
import { APPEL, BONUS_PAR_PALIER, BRELOQUES, breloquesLibres, porterBreloque, TOUTES_LES_BRELOQUES, type Breloque, choisirLApparence, EVOLUTION, evoluer, manquePourEvoluer, eclatsJusquACinq, eveillerDansLaPartie, peutEveiller, remplirLaReserve, type Rarete } from '@patalight/coeur';
import { creatures, equilibrage, type CreatureDeDonnees } from '@patalight/donnees';
import { apparenceDe, coutDeLaSpeciale, eveilDe, texteDeLaSpeciale, texteDuPassif, statsDansLaPartie, cleVisuelle, formeDe, nomDansLaPartie, nomDeLaSpeciale, stadeDeLaPartie } from '../creatures';
import { affichage, net, netDans } from '../echelle';
import { etat } from '../etat';
import { breloquesOuvertes } from '../deblocages';
import { sauver } from '../persistance';
import { jouer } from '../sons';
import { compact, insecable } from '../textes';
import { COULEUR_DE_RARETE, NOM_DE_RARETE } from './Appel';
import { AIDE_ONGLETS, Bouton, murmurer, C, HAUTEUR, LARGEUR, MOUVEMENT_REDUIT, etoiles, fenetreOuverte, cadrer, chargerLesImages, direAuLecteur, entrerParVolet, faireArriver, filet, hex, ombre, panneau, poserDecor, poserOnglets, portrait, quitterVers, texte, type Texte } from './commun';
import { aSonRepos, composerRepos, faireCligner } from './repos';
import { habiller, texteFixe } from './apparence';
import { NOM_D_APPARENCE, type Apparence } from '../variantes';
import { eteindre } from '../silhouette';

/**
 * Le Registre (sections 4.10, 7.1 et 7.3) : la collection. Une créature
 * inconnue apparaît en silhouette noire, lueur allumée : on sait ce qu’il
 * reste à trouver sans le voir. Un appui sur une créature connue fait glisser
 * sa fiche par-dessus l’écran : stats à la Flamme et à l’Éveil, talents, Éveil.
 */

const NOM: Record<string, string> = { braise: 'Braise', onde: 'Onde', seve: 'Sève', foudre: 'Foudre', follets: 'Follets', mechas: 'Méchas', ombres: 'Ombres' };
const NOM_ROLE: Record<string, string> = { rempart: 'Rempart', assaillant: 'Assaillant', guerisseur: 'Guérisseur', entraveur: 'Entraveur', soutien: 'Soutien' };
const FILTRES = ['tous', 'braise', 'onde', 'seve', 'foudre', 'follets', 'mechas', 'ombres'] as const;
type Filtre = (typeof FILTRES)[number];

const GRILLE = { x: 8, y: 64, l: 376, h: 288 };
const CARTE = { l: 52, h: 62, pas: 60, hpas: 68 };
const PAR_LIGNE = 6;
const PAR_PAGE = 18;
const FICHE = { x: 384, y: 40, l: 248, h: 312 };

const phrase = (t: string) => {
  if (!t) return t;
  const s = insecable(t.charAt(0).toUpperCase() + t.slice(1));
  return /[.!?]$/.test(s) ? s : `${s}.`;
};

/**
 * La silhouette d’une créature inconnue : tout est noir de nuit, sauf sa lueur
 * (les pixels clairs et colorés : flamme, noyau, cristaux), qui reste allumée.
 */
export function silhouette(scene: Phaser.Scene, id: string, element: string): string {
  const cle = `silhouette-${id}`;
  if (scene.textures.exists(cle)) return cle;
  const source = scene.textures.get(`creature-${id}`).getSourceImage() as HTMLImageElement;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, 128, 128);
  eteindre(img.data, 128, 128, hex((C as unknown as Record<string, string[] | undefined>)[element]?.[4] ?? C.parchemin[2]!));
  ctx.putImageData(img, 0, 0);
  scene.textures.addCanvas(cle, c);
  return cle;
}

export class Registre extends Phaser.Scene {
  private parti = false;
  private animerDecor: (t: number) => void = () => undefined;
  private filtre: Filtre = 'tous';
  private cartes: Phaser.GameObjects.GameObject[] = [];
  private boutonsFiltre: Bouton[] = [];
  private fiche: Phaser.GameObjects.GameObject[] = [];
  private boutonsFiche: Bouton[] = [];
  private ficheOuverte?: string;
  private focus = 0;
  private cadreFocus!: Phaser.GameObjects.Graphics;
  private visibles: CreatureDeDonnees[] = [];
  private compteur!: Texte;
  private palierTexte!: Texte;
  /** La page de la grille : 18 cartes par page (3 lignes de 6). */
  private page = 0;
  private boutonsPage: Bouton[] = [];

  constructor() {
    super('registre');
  }

  /** Une créature à montrer en arrivant (la flèche d’Éveil de l’Équipe). */
  private ouvrirSur?: string;
  /** Le sprite de la vitrine de la fiche ouverte (l’évolution le fait grandir). */
  private vitrine?: Phaser.GameObjects.Sprite;
  /** Vrai pendant le fondu d’une évolution. */
  private evolutionEnCours = false;
  /** Ouvert depuis l’Équipe pour choisir (section 7.1) : seules les créatures possédées, et un choix renvoie à l’Équipe. */
  private choisir = false;

  init(donnees?: { fiche?: string; choisir?: boolean }): void {
    this.ouvrirSur = donnees?.fiche;
    this.choisir = donnees?.choisir === true;
    this.parti = false;
    this.filtre = 'tous';
    this.cartes = [];
    this.boutonsFiltre = [];
    this.fiche = [];
    this.boutonsFiche = [];
    this.ficheOuverte = undefined;
    this.focus = 0;
    this.page = 0;
    this.boutonsPage = [];
  }

  preload(): void {
    chargerLesImages(this);
    for (const r of ['commune', 'rare', 'epique', 'legendaire']) this.load.image(`kit-cadre-${r}`, `combat/kit/cadre-${r}.png`);
  }

  create(): void {
    this.evolutionEnCours = false;
    this.input.enabled = true;
    cadrer(this);
    composerRepos(this);
    const decor = poserDecor(this, 5, 'champignons');
    this.animerDecor = decor.animer;
    this.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.78).setOrigin(0, 0).setDepth(500);
    poserOnglets(this, 'registre', (cle) => this.aller(cle));

    panneau(this, 8, 8, 190, 22);
    texte(this, 18, 19, 'Registre', { couleur: C.parchemin[1]!, police: 'nom' }, [0, 0.5]).setDepth(1002);
    this.compteur = texte(this, 188, 19, '', { couleur: C.parchemin[2]!, police: 'gros' }, [1, 0.5]).setDepth(1002);
    // les paliers : en pied de la grille (le bandeau du haut appartient aux onglets)
    this.palierTexte = texte(this, GRILLE.x + 14, GRILLE.y + GRILLE.h - 12, '', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002);
    this.palierTexte.setStyle({ wordWrap: { width: GRILLE.l - 28 }, maxLines: 2 });
    texte(this, GRILLE.x + 14, GRILLE.y + GRILLE.h - 26, this.choisir ? 'Choisis une créature pour l’Équipe : appui ou Entrée · Échap : retour sans choisir' : `Clavier : flèches, Entrée, E Éveil, G évoluer, ${breloquesOuvertes(etat.partie.franchies) ? 'B breloque, ' : ''}V apparence, Tab filtres, Page · ` + AIDE_ONGLETS, { couleur: this.choisir ? C.foudre[4]! : C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(1002);

    panneau(this, GRILLE.x, GRILLE.y - 24, GRILLE.l, GRILLE.h + 24, 'panneau-grand');
    FILTRES.forEach((f, i) => {
      const b = new Bouton(this, GRILLE.x + 10 + i * 45, GRILLE.y - 16, 42, 16, f === 'tous' ? 'Tous' : NOM[f]!, () => this.filtrer(f), 'sombre', 'etiquette');
      this.boutonsFiltre.push(b);
    });
    this.cadreFocus = this.add.graphics().setDepth(1005);

    this.majEntete();
    this.dessinerGrille();

    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.clavier(e));
    entrerParVolet(this);
    faireArriver(this);
    if (this.ouvrirSur && etat.partie.collection[this.ouvrirSur]) {
      const i = this.visibles.findIndex((c) => c.id === this.ouvrirSur);
      if (i >= 0) {
        this.focus = i;
        this.page = Math.floor(i / PAR_PAGE);
        this.dessinerGrille();
      }
      this.ouvrirLaFiche(this.ouvrirSur);
      return;
    }
    // sans créature demandée : la première connue s'ouvre et prend le focus (audit D43 : la moitié droite restait vide)
    if (!this.choisir) {
      const i = this.visibles.findIndex((c) => etat.partie.collection[c.id]);
      if (i >= 0) {
        this.focus = i;
        this.page = Math.floor(i / PAR_PAGE);
        this.dessinerGrille();
        this.ouvrirLaFiche(this.visibles[i]!.id, false);
      }
    }
    direAuLecteur(this.choisir ? `Registre, pour choisir : ${this.visibles.length} créatures à toi. Flèches puis Entrée pour la montrer dans l’Équipe, Échap pour revenir.` : `Registre. ${this.compteur.text} créatures. ${this.palierTexte.text}`);
  }

  override update(temps: number, delta: number): void {
    this.animerDecor(temps);
    etat.partie = remplirLaReserve(etat.partie, delta, equilibrage.economie);
  }

  private aller(cle: string, donnees?: object): void {
    if (this.parti) return;
    this.parti = true;
    jouer('onglet');
    quitterVers(this, cle, donnees);
  }

  /** En mode « choisir » : la créature retenue est montrée dans l’Équipe, sa tuile en vue et prête à placer. */
  private retenir(id: string): void {
    direAuLecteur(`${creatures.find((c) => c.id === id)!.nom} : retour à l’Équipe.`);
    this.aller('equipe', { montrer: id });
  }

  private majEntete(): void {
    const connues = creatures.filter((c) => etat.partie.collection[c.id]).length;
    this.compteur.setText(`${connues} / ${creatures.length}`);
    const n = Object.keys(etat.partie.collection).length;
    const prochain = APPEL.paliersDuRegistre.find((p) => p.entrees > n);
    const paliers = etat.partie.appels.paliers;
    const bonus = Math.round(BONUS_PAR_PALIER * 100);
    this.palierTexte.setText(
      (paliers > 0 ? `Paliers : +${paliers * bonus} % de Lueur. ` : '') + (prochain ? `Palier suivant à ${prochain.entrees} créatures : +${prochain.cire} Cire et +${bonus} % de Lueur.` : 'Tous les paliers sont atteints.'),
    );
  }

  private filtrer(f: Filtre): void {
    this.filtre = f;
    this.focus = 0;
    this.page = 0;
    jouer('clic');
    this.dessinerGrille();
    direAuLecteur(`Filtre : ${f === 'tous' ? 'toutes les créatures' : NOM[f]}. ${this.visibles.length} créatures.`);
  }

  private dessinerGrille(): void {
    this.cartes.forEach((o) => o.destroy());
    this.cartes = [];
    this.boutonsFiltre.forEach((b, i) => b.briller(FILTRES[i] === this.filtre));
    this.boutonsFiltre.forEach((b, i) => b.fond.setTint(FILTRES[i] === this.filtre ? 0xffe2b8 : 0xffffff));
    this.visibles = creatures.filter((c) => (this.filtre === 'tous' || c.element === this.filtre || c.famille === this.filtre) && (!this.choisir || !!etat.partie.collection[c.id]));
    const pages = Math.max(1, Math.ceil(this.visibles.length / PAR_PAGE));
    this.page = Math.min(this.page, pages - 1);
    this.boutonsPage.forEach((b) => b.detruire());
    this.boutonsPage = [];
    if (pages > 1) {
      // au-delà de 18 créatures, la grille se lit par pages
      const precedente = new Bouton(this, GRILLE.x + GRILLE.l - 58, GRILLE.y + GRILLE.h - 48, 20, 16, '<', () => this.tourner(-1), 'sombre', 'nom');
      const suivante = new Bouton(this, GRILLE.x + GRILLE.l - 32, GRILLE.y + GRILLE.h - 48, 20, 16, '>', () => this.tourner(1), 'sombre', 'nom');
      precedente.activer(this.page > 0, '<');
      suivante.activer(this.page < pages - 1, '>');
      this.boutonsPage.push(precedente, suivante);
    }
    const x0 = GRILLE.x + Math.round((GRILLE.l - (PAR_LIGNE * CARTE.pas - (CARTE.pas - CARTE.l))) / 2);
    this.visibles.forEach((d, i) => {
      if (Math.floor(i / PAR_PAGE) !== this.page) return;
      const k = i % PAR_PAGE;
      const x = x0 + (k % PAR_LIGNE) * CARTE.pas;
      const y = GRILLE.y + 10 + Math.floor(k / PAR_LIGNE) * CARTE.hpas;
      const connue = !!etat.partie.collection[d.id];
      const cadre = this.add.image(x + 9, y, `kit-cadre-${d.rarete}`).setOrigin(0, 0).setDepth(1002);
      if (!connue) cadre.setTint(0x8080a0);
      const dedans = connue
        ? this.add.image(x + 26, y + 17, portrait(this, d.id, 30, false, texteFixe(this, cleVisuelle(etat.partie, d.id), apparenceDe(etat.partie, d.id)))).setScale(1 / affichage.facteur).setDepth(1003)
        : this.add.image(x + 26, y + 17, portrait(this, d.id, 30, false, silhouette(this, d.id, d.element))).setScale(1 / affichage.facteur).setDepth(1003);
      const nom = texte(this, x + 26, y + 42, connue ? nomDansLaPartie(etat.partie, d) : '???', { couleur: connue ? C.parchemin[2]! : C.pierre[1]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(1002);
      const eveil = connue ? eveilDe(etat.partie, d.id) : 0;
      const marques = connue ? etoiles(this, x + 4, y + 49, eveil, 5, 1002) : undefined;
      const zone = this.add.zone(x, y, CARTE.l, CARTE.h).setOrigin(0, 0).setDepth(1006).setInteractive({ useHandCursor: connue });
      zone.on('pointerup', () => {
        this.focus = i;
        this.dessinerFocus();
        if (fenetreOuverte(this)) return;
        if (connue && this.choisir) this.retenir(d.id);
        else if (connue) this.ouvrirLaFiche(d.id);
        else direAuLecteur(this.phraseDeCarte(d));
      });
      this.cartes.push(cadre, dedans, nom, zone, ...(marques ? [marques] : []));
    });
    this.dessinerFocus();
  }

  private dessinerFocus(): void {
    const g = this.cadreFocus.clear();
    if (this.visibles.length === 0) return;
    const x0 = GRILLE.x + Math.round((GRILLE.l - (PAR_LIGNE * CARTE.pas - (CARTE.pas - CARTE.l))) / 2);
    const i = Math.min(this.focus, this.visibles.length - 1) % PAR_PAGE;
    const x = x0 + (i % PAR_LIGNE) * CARTE.pas;
    const y = GRILLE.y + 10 + Math.floor(i / PAR_LIGNE) * CARTE.hpas;
    g.lineStyle(1, hex(C.braise[4]!), 1).strokeRect(x + 0.5, y - 3.5, CARTE.l - 1, CARTE.h + 1);
  }

  private clavier(e: KeyboardEvent): void {
    if (fenetreOuverte(this)) return;
    if (e.key === 'Escape' && this.choisir && !this.ficheOuverte) return this.aller('equipe');
    if (e.key === 'Escape') {
      // sans fiche ouverte, Échap rend le clavier à la page (le Tab des filtres ne piège jamais)
      if (!this.ficheOuverte) (document.activeElement as HTMLElement | null)?.blur?.();
      return this.fermerLaFiche();
    }
    if (e.repeat && e.key.toLowerCase() === 'e') return;
    if (e.key.toLowerCase() === 'e' && this.ficheOuverte) return this.eveiller(this.ficheOuverte);
    // B : la breloque suivante
    if (e.key.toLowerCase() === 'b' && !e.repeat && !breloquesOuvertes(etat.partie.franchies)) return murmurer(this, 'Les breloques s’ouvrent après l’étape 2-10, le deuxième Gardien.');
    if (e.key.toLowerCase() === 'b' && !e.repeat && this.ficheOuverte) return this.changerDeBreloque(this.ficheOuverte);
    // O : l’évolution, si la Flamme et les Cœurs la permettent
    if (e.key.toLowerCase() === 'g' && !e.repeat && this.ficheOuverte) return this.evoluer(this.ficheOuverte);
    // V : l’apparence suivante parmi l’ordinaire et les variantes trouvées
    if (e.key.toLowerCase() === 'v' && !e.repeat && this.ficheOuverte) return this.apparenceSuivante(this.ficheOuverte);
    // Tab : filtre suivant, Maj+Tab : précédent (F reste la Flamme ailleurs) ; Page↑ / Page↓ : pages
    if (e.key === 'Tab' && !e.repeat && !e.altKey) {
      e.preventDefault();
      const i = FILTRES.indexOf(this.filtre);
      return this.filtrer(FILTRES[(i + (e.shiftKey ? FILTRES.length - 1 : 1)) % FILTRES.length]!);
    }
    if (e.key === 'PageDown' || e.key === 'PageUp') {
      const pages = Math.max(1, Math.ceil(this.visibles.length / PAR_PAGE));
      const cible = Math.max(0, Math.min(pages - 1, this.page + (e.key === 'PageDown' ? 1 : -1)));
      if (cible !== this.page) this.tourner(cible - this.page);
      return;
    }
    const n = this.visibles.length;
    if (n === 0) return;
    const pas: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: PAR_LIGNE, ArrowUp: -PAR_LIGNE };
    if (e.key in pas) {
      this.focus = Math.max(0, Math.min(n - 1, this.focus + pas[e.key]!));
      if (Math.floor(this.focus / PAR_PAGE) !== this.page) {
        this.page = Math.floor(this.focus / PAR_PAGE);
        this.dessinerGrille();
      } else this.dessinerFocus();
      const d = this.visibles[this.focus]!;
      direAuLecteur(this.phraseDeCarte(d));
      if (this.ficheOuverte && etat.partie.collection[d.id]) this.ouvrirLaFiche(d.id, false);
    } else if (e.key === 'Enter' || e.key === ' ') {
      const d = this.visibles[this.focus]!;
      if (etat.partie.collection[d.id] && this.choisir) this.retenir(d.id);
      else if (etat.partie.collection[d.id]) this.ouvrirLaFiche(d.id);
      else direAuLecteur(this.phraseDeCarte(d));
    }
  }

  private phraseDeCarte(d: CreatureDeDonnees): string {
    if (!etat.partie.collection[d.id]) return `Créature inconnue, ${NOM_DE_RARETE[d.rarete as Rarete]}. L’Appel peut l’amener.`;
    const n = eveilDe(etat.partie, d.id);
    return `${nomDansLaPartie(etat.partie, d)}, ${NOM_DE_RARETE[d.rarete as Rarete]}, Éveil ${n} étoile${n > 1 ? 's' : ''}.`;
  }

  private tourner(sens: number): void {
    this.page = Math.max(0, this.page + sens);
    this.focus = this.page * PAR_PAGE;
    this.dessinerGrille();
    direAuLecteur(`Page ${this.page + 1}.`);
  }

  // ————————————————————————— la fiche

  private fermerLaFiche(): void {
    if (!this.ficheOuverte) return;
    this.ficheOuverte = undefined;
    const objets = this.fiche;
    const boutons = this.boutonsFiche;
    this.fiche = [];
    this.boutonsFiche = [];
    if (MOUVEMENT_REDUIT) {
      objets.forEach((o) => o.destroy());
      boutons.forEach((b) => b.detruire());
      return;
    }
    // elle se referme en glissant vers la droite, ses boutons avec elle (ils ne répondent plus)
    boutons.forEach((b) => b.fond.disableInteractive());
    this.tweens.add({
      targets: [...objets, ...boutons.flatMap((b) => b.objets())],
      x: `+=${FICHE.l + 16}`,
      duration: 180,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        objets.forEach((o) => o.destroy());
        boutons.forEach((b) => b.detruire());
      },
    });
  }

  /** La fiche glisse depuis la droite par-dessus l’écran (section 7.2). */
  private ouvrirLaFiche(id: string, glisser = true): void {
    const deja = !!this.ficheOuverte;
    this.fiche.forEach((o) => o.destroy());
    this.boutonsFiche.forEach((b) => b.detruire());
    this.fiche = [];
    this.boutonsFiche = [];
    this.ficheOuverte = id;
    const d = creatures.find((c) => c.id === id)!;
    const possede = etat.partie.collection[id]!;
    const P = 1100;
    const x0 = FICHE.x + 12;
    const l = FICHE.l - 24;
    const cx = FICHE.x + FICHE.l / 2;
    const ajouter = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.fiche.push(o);
      return o;
    };

    ajouter(panneau(this, FICHE.x, FICHE.y, FICHE.l, FICHE.h, 'panneau-grand').setDepth(P));
    const fermer = new Bouton(this, FICHE.x + FICHE.l - 30, FICHE.y + 8, 20, 18, '×', () => this.fermerLaFiche(), 'sombre', 'nom');
    fermer.monterAu(P + 4);
    this.boutonsFiche.push(fermer);

    // la vitrine : le sprite à l’échelle 2, qui joue sa boucle de repos
    const pieds = FICHE.y + 112;
    // sa forme du moment (étape T) : une forme plus grande se réduit pour tenir entre les apparences et l’évolution
    const stade = stadeDeLaPartie(etat.partie, id);
    const cle = cleVisuelle(etat.partie, id);
    const ech = netDans(Math.min(2, 100 / HAUTEUR[cle]!, 92 / LARGEUR[cle]!));
    ajouter(this.add.image(cx, pieds, ombre(this, Math.max(20, Math.min(46, Math.round(LARGEUR[cle]! * ech * 0.7))))).setAlpha(0.8).setDepth(P + 1));
    const s = ajouter(this.add.sprite(cx, pieds, `creature-${cle}`).setOrigin(0.5, 112 / 128).setScale(ech).setDepth(P + 2));
    // dans l’apparence choisie : ordinaire, Autre-lueur ou Prisme (section 4.9)
    if (habiller(s, cle, apparenceDe(etat.partie, id), aSonRepos(this, cle), 0)) faireCligner(s, cle, 0);
    this.vitrine = s;
    ajouter(texte(this, cx, FICHE.y + 124, nomDansLaPartie(etat.partie, d), { couleur: C.parchemin[2]!, police: 'titre' }, [0.5, 0.5]).setDepth(P + 2));
    // l’évolution, en colonne à droite de la vitrine : le stade, ce qu’il faut pour le suivant, le bouton
    const xE = x0 + l;
    ajouter(texte(this, xE, FICHE.y + 36, `Stade ${stade} / 3`, { couleur: C.foudre[4]!, police: 'etiquette' }, [1, 0.5]).setDepth(P + 2));
    const nbCoeurs = ajouter(texte(this, xE, FICHE.y + 48, `${etat.partie.coeurs ?? 0} Cœur${(etat.partie.coeurs ?? 0) > 1 ? 's' : ''}`, { couleur: C.parchemin[2]!, police: 'etiquette' }, [1, 0.5]).setDepth(P + 2));
    ajouter(this.add.image(Math.round(xE - nbCoeurs.width - 7), FICHE.y + 48, 'coeur-de-lueur').setScale(net(0.5)).setDepth(P + 2));
    const manque = manquePourEvoluer(etat.partie, id, (k) => !!formeDe(id, k));
    if (manque === null) {
      const b = new Bouton(this, xE - 62, FICHE.y + 58, 62, 16, 'Évoluer (G)', () => this.evoluer(id), 'petit', 'etiquette');
      b.monterAu(P + 3);
      this.boutonsFiche.push(b);
    } else if (manque !== 'fini' && manque !== 'inconnue') {
      const suivant = (stade + 1) as 2 | 3;
      // ce qui est déjà atteint passe au vert
      const lignes: [string, boolean][] = [[`Stade ${suivant} :`, false], [`Flamme ${EVOLUTION[suivant].flamme}`, !manque.flamme], [`${EVOLUTION[suivant].coeurs} Cœurs`, !manque.coeurs]];
      lignes.forEach(([t, ok], k) => ajouter(texte(this, xE, FICHE.y + 62 + k * 9, t, { couleur: k === 0 ? C.parchemin[1]! : ok ? C.seve[3]! : C.pierre[2]!, police: 'etiquette' }, [1, 0.5]).setDepth(P + 2)));
    }
    ajouter(texte(this, cx, FICHE.y + 140, `${NOM_DE_RARETE[d.rarete as Rarete]} · ${NOM[d.element]} · ${NOM[d.famille]} · ${NOM_ROLE[d.role]}, ${d.portee === 'contact' ? 'au contact' : 'à distance'}`, { couleur: COULEUR_DE_RARETE[d.rarete as Rarete], police: 'etiquette' }, [0.5, 0.5]).setDepth(P + 2));

    // l’Éveil : cinq étoiles, les Éclats, le bouton
    const eveil = possede.eveil;
    ajouter(texte(this, x0, FICHE.y + 156, 'Éveil', { couleur: eveil > 0 ? C.foudre[4]! : C.parchemin[1]!, police: 'nom' }, [0, 0.5]).setDepth(P + 2));
    // les cinq étoiles d’Éveil, en 9 × 9 sur la grille du jeu
    ajouter(etoiles(this, x0 + 34, FICHE.y + 152, eveil, 5, P + 2, true));
    const reste = eveil >= APPEL.coutEveil.length ? 'complet' : `${possede.eclats} Éclats (${APPEL.coutEveil[eveil]} pour l’étoile ${eveil + 1})`;
    ajouter(texte(this, x0 + l, FICHE.y + 156, reste, { couleur: C.parchemin[1]!, police: 'etiquette' }, [1, 0.5]).setDepth(P + 2));
    if (peutEveiller(possede)) {
      const b = new Bouton(this, x0 + l - 72, FICHE.y + 163, 72, 16, 'Éveiller (E)', () => this.eveiller(id), 'petit', 'etiquette');
      b.monterAu(P + 3);
      b.agrandirZone(4, 2, 4);
      this.boutonsFiche.push(b);
    }
    if (possede.eclats >= eclatsJusquACinq(possede) && eveil < APPEL.coutEveil.length) {
      ajouter(texte(this, x0, FICHE.y + 171, 'Assez d’Éclats pour les 5 étoiles', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(P + 2));
    } else if (eveil >= APPEL.coutEveil.length) {
      ajouter(texte(this, x0, FICHE.y + 171, 'Éveil complet : les doublons donnent de la Cire', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0, 0.5]).setDepth(P + 2));
    }

    // les stats, à la Flamme et à l’Éveil
    ajouter(filet(this, x0, FICHE.y + 182, l).setDepth(P + 1));
    const st = statsDansLaPartie(etat.partie, d);
    ajouter(texte(this, cx, FICHE.y + 191, `Stats à la Flamme ${etat.partie.flamme}${eveil > 0 ? `, Éveil ${eveil}` : ''}${possede.breloque === 'verre' || possede.breloque === 'ressort' ? ', breloque' : ''}`, { couleur: C.parchemin[1]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(P + 2));
    ([['stat-pv', st.pv], ['stat-atq', st.atq], ['stat-def', st.def], ['stat-vit', st.vit]] as const).forEach(([icone, v], k) => {
      const sx = x0 + 8 + k * Math.round(l / 4);
      ajouter(this.add.image(sx + 4, FICHE.y + 204, icone).setScale(net(0.55)).setDepth(P + 2));
      ajouter(texte(this, sx + 12, FICHE.y + 204, compact(Math.round(v)), { couleur: C.parchemin[2]!, police: 'petitchiffre' }, [0, 0.5]).setDepth(P + 2));
    });

    // les talents
    ajouter(filet(this, x0, FICHE.y + 214, l).setDepth(P + 1));
    let y = FICHE.y + 220;
    for (const [titre, t] of [
      [`Base · ${d.base.nom}`, d.base.texte],
      [`${stade === 3 ? 'Apogée' : 'Spéciale'} · ${nomDeLaSpeciale(d, stade)}${coutDeLaSpeciale(d, stade) ? ` · ${coutDeLaSpeciale(d, stade)}` : ''}${eveil >= 3 ? ' · renforcée à l’Éveil 3' : ''}`, texteDeLaSpeciale(d, eveil, stade)],
      [`Passif · ${d.passif?.nom ?? '—'}${eveil >= 1 && d.passif ? ' · renforcé à l’Éveil 1' : ''}`, texteDuPassif(d, eveil)],
    ] as const) {
      ajouter(texte(this, x0, y, titre, { couleur: C.braise[4]!, police: 'etiquette' }).setDepth(P + 2));
      const corps = ajouter(texte(this, x0, y + 10, phrase(t ?? ''), { couleur: C.parchemin[2]!, police: 'etiquette' }).setDepth(P + 2).setLineSpacing(-2));
      corps.setStyle({ wordWrap: { width: l }, maxLines: 2 });
      // les talents se serrent de 2 px quand la breloque doit tenir dessous
      y += (breloquesOuvertes(etat.partie.franchies) ? 11 : 13) + corps.height;
    }
    // la breloque (étape U), une fois le deuxième Gardien vaincu : celle qu’elle porte, et B pour en changer
    if (breloquesOuvertes(etat.partie.franchies)) {
      const b = possede.breloque;
      ajouter(filet(this, x0, y + 1, l).setDepth(P + 1));
      if (b) ajouter(this.add.image(x0 + 6, y + 12, `breloque-${b}`).setScale(net(0.5)).setDepth(P + 2));
      const xb = b ? x0 + 15 : x0;
      ajouter(texte(this, xb, y + 5, `Breloque · ${b ? BRELOQUES[b].nom : 'aucune'}`, { couleur: C.braise[4]!, police: 'etiquette' }).setDepth(P + 2));
      ajouter(texte(this, xb, y + 14, b ? BRELOQUES[b].texte : this.breloquesAChoisir(id).length > 1 ? 'Choisis-en une parmi les tiennes.' : 'Les Gardiens et le défi de la semaine en donnent.', { couleur: C.parchemin[2]!, police: 'etiquette' }).setDepth(P + 2));
      if (this.breloquesAChoisir(id).length > 1) {
        const bb = new Bouton(this, x0 + l - 62, y + 4, 62, 14, 'Changer (B)', () => this.changerDeBreloque(id), 'petit', 'etiquette');
        bb.monterAu(P + 3);
        this.boutonsFiche.push(bb);
      }
    }
    // l’apparence : l’ordinaire et chaque variante trouvée, au choix (section 4.9) ; en colonne à gauche de la vitrine,
    // le bouton de l’apparence portée reste enfoncé
    const choix = this.apparences(id);
    if (choix.length > 1) {
      const actuelle = apparenceDe(etat.partie, id);
      ajouter(texte(this, x0, FICHE.y + 22, 'Apparence (V)', { couleur: C.foudre[4]!, police: 'etiquette' }, [0, 0.5]).setDepth(P + 2));
      choix.forEach((a, k) => {
        const yB = FICHE.y + 31 + k * 20;
        const b = new Bouton(this, x0 + 6, yB, 62, 16, NOM_D_APPARENCE[a], () => this.choisirApparence(id, a), a === actuelle ? 'sombre' : 'petit', 'etiquette');
        b.monterAu(P + 3);
        this.boutonsFiche.push(b);
        // l’apparence portée : une gemme d’or devant son bouton, en plus du bouton enfoncé
        if (a === actuelle) ajouter(this.add.rectangle(x0 + 1, yB + 8, 3, 3, hex(C.foudre[3]!)).setDepth(P + 3));
      });
    }

    direAuLecteur(`${nomDansLaPartie(etat.partie, d)}. ${NOM_DE_RARETE[d.rarete as Rarete]}, ${NOM[d.element]}, ${NOM[d.famille]}. Éveil ${eveil} étoile${eveil > 1 ? 's' : ''}, ${reste}. PV ${Math.round(st.pv)}, ATQ ${Math.round(st.atq)}, DEF ${Math.round(st.def)}, VIT ${Math.round(st.vit)}. Stade ${stade}. ${stade === 3 ? 'Apogée' : 'Spéciale'} : ${nomDeLaSpeciale(d, stade)}${coutDeLaSpeciale(d, stade) ? `, ${coutDeLaSpeciale(d, stade)}` : ''}, ${texteDeLaSpeciale(d, eveil, stade).replace(/\.$/, '')}.${this.phraseDEvolution(id)} Passif : ${d.passif?.nom ?? 'aucun'}, ${texteDuPassif(d, eveil)}.${choix.length > 1 ? ` Apparence : ${NOM_D_APPARENCE[apparenceDe(etat.partie, id)]}, V pour changer.` : ''}${breloquesOuvertes(etat.partie.franchies) ? ` Breloque : ${possede.breloque ? `${BRELOQUES[possede.breloque].nom}, ${BRELOQUES[possede.breloque].texte}` : 'aucune.'}${this.breloquesAChoisir(id).length > 1 ? ' B pour changer.' : ''}` : ''}`);

    if (glisser && !deja && !MOUVEMENT_REDUIT) {
      const tous = [...this.fiche, ...this.boutonsFiche.flatMap((b) => b.objets())];
      tous.forEach((o) => ((o as unknown as Phaser.GameObjects.Components.Transform).x += FICHE.l + 16));
      this.tweens.add({ targets: tous, x: `-=${FICHE.l + 16}`, duration: 220, ease: 'Cubic.easeOut' });
    }
  }

  /** Les choix de breloque d’une créature : aucune, celle qu’elle porte, et chaque sorte dont un exemplaire est libre. */
  private breloquesAChoisir(id: string): (Breloque | null)[] {
    const portee = etat.partie.collection[id]?.breloque;
    return [null, ...TOUTES_LES_BRELOQUES.filter((b) => b === portee || breloquesLibres(etat.partie, b) > 0)];
  }

  /** B : la breloque suivante parmi les choix, puis aucune ; l’exemplaire quitte son ancienne place. */
  private changerDeBreloque(id: string): void {
    if (!breloquesOuvertes(etat.partie.franchies)) return;
    const choix = this.breloquesAChoisir(id);
    if (choix.length <= 1) return direAuLecteur('Pas de breloque libre : les Gardiens et le défi de la semaine en donnent.');
    const actuelle = etat.partie.collection[id]?.breloque ?? null;
    const suivante = choix[(choix.indexOf(actuelle) + 1) % choix.length]!;
    etat.partie = porterBreloque(porterBreloque(etat.partie, id, null), id, suivante);
    sauver();
    jouer('pose');
    this.ouvrirLaFiche(id, false);
    const d = creatures.find((c) => c.id === id)!;
    direAuLecteur(suivante ? `${nomDansLaPartie(etat.partie, d)} porte ${BRELOQUES[suivante].nom} : ${BRELOQUES[suivante].texte}` : `${nomDansLaPartie(etat.partie, d)} ne porte plus de breloque.`);
  }

  /** Ce que dit le lecteur d’écran de l’évolution, à la fin de la fiche. */
  private phraseDEvolution(id: string): string {
    const m = manquePourEvoluer(etat.partie, id, (k) => !!formeDe(id, k));
    const coeurs = etat.partie.coeurs ?? 0;
    if (m === null) return ` Évolution possible : touche G. ${coeurs} Cœurs de lueur.`;
    if (m === 'fini' || m === 'inconnue') return '';
    const suivant = (stadeDeLaPartie(etat.partie, id) + 1) as 2 | 3;
    return ` Stade ${suivant} : Flamme ${EVOLUTION[suivant].flamme} et ${EVOLUTION[suivant].coeurs} Cœurs de lueur ; tu as la Flamme ${etat.partie.flamme} et ${coeurs} Cœur${coeurs > 1 ? 's' : ''}.${m.coeurs ? ' Les Cœurs viennent de la Réserve, un toutes les deux heures, et des premières victoires.' : ''}`;
  }

  /** L’évolution (Bestiaire) : la lueur passe au blanc, la créature grandit et prend sa nouvelle forme. */
  private evoluer(id: string): void {
    // une seule évolution à la fois : pendant le fondu, ni la touche G ni l’ancien bouton ne relancent
    if (this.evolutionEnCours) return;
    const d = creatures.find((c) => c.id === id)!;
    const existe = (k: 2 | 3) => !!formeDe(id, k);
    if (manquePourEvoluer(etat.partie, id, existe) !== null) {
      direAuLecteur(`${nomDansLaPartie(etat.partie, d)} ne peut pas encore évoluer.${this.phraseDEvolution(id)}`);
      return;
    }
    this.evolutionEnCours = true;
    this.boutonsFiche.forEach((b) => b.detruire());
    this.boutonsFiche = [];
    const avant = nomDansLaPartie(etat.partie, d);
    const ancienne = this.vitrine;
    etat.partie = evoluer(etat.partie, id, existe);
    sauver();
    jouer('palier');
    const stade = stadeDeLaPartie(etat.partie, id);
    const apres = nomDansLaPartie(etat.partie, d);
    const dire = () => {
      const nouvelle = stade === 3 ? `Son Apogée, ${nomDeLaSpeciale(d, stade)}, remplace sa spéciale.` : `${nomDeLaSpeciale(d, stade)} remplace sa spéciale.`;
      direAuLecteur(`${avant} évolue : voici ${apres}, stade ${stade}. ${nouvelle}`);
    };
    // la nouvelle forme paraît (la fiche a pu être fermée pendant l’animation : on ne la rouvre pas)
    const paraitre = (): Phaser.GameObjects.Sprite | undefined => {
      if (this.ficheOuverte === id) this.ouvrirLaFiche(id, false);
      this.dessinerGrille();
      return this.ficheOuverte === id ? this.vitrine : undefined;
    };
    // l’animation de l’évolution se crée à la première fois (le Registre ne passe pas par le combat)
    if (!this.anims.exists('fx-evolution') && this.textures.exists('fx-evolution')) {
      this.anims.create({ key: 'fx-evolution', frames: this.anims.generateFrameNumbers('fx-evolution', { start: 0, end: 11 }), frameRate: 12 });
      this.textures.get('fx-evolution').setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    if (!ancienne || MOUVEMENT_REDUIT || !this.anims.exists('fx-evolution')) {
      paraitre();
      this.evolutionEnCours = false;
      dire();
      return;
    }
    // l’évolution (étape 46) : la lumière tourne et blanchit autour de la créature, qui blanchit et grandit ;
    // au plus fort de l’éclair (image 7), la nouvelle forme paraît, encore blanche, puis prend ses couleurs
    const pieds = ancienne.y;
    const fx = this.add.sprite(ancienne.x, pieds + 4, 'fx-evolution', 0).setOrigin(0.5, 0.86).setScale(1.15).setDepth(1150).setBlendMode(Phaser.BlendModes.ADD);
    fx.once('animationcomplete', () => fx.destroy());
    fx.play('fx-evolution');
    const pic = Math.round((6 / 12) * 1000);
    ancienne.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.tweens.add({ targets: ancienne, scale: ancienne.scale * 1.15, duration: pic, ease: 'Quad.easeIn' });
    this.time.delayedCall(pic, () => {
      // l’éclair reste sur la créature (audit D15 : l’écran entier blanchissait)
      const eclat = this.add.circle(ancienne.x, pieds - 46, 70, 0xfffae6, 0.85).setDepth(1149).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: eclat, alpha: 0, scale: 1.3, duration: 260, ease: 'Quad.easeOut', onComplete: () => eclat.destroy() });
      const nouvelle = paraitre();
      if (nouvelle) {
        nouvelle.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        this.time.delayedCall(220, () => nouvelle.active && nouvelle.setTintMode(Phaser.TintModes.MULTIPLY).clearTint());
      }
      dire();
    });
    // une seule évolution à la fois, jusqu’à la fin de la lumière
    this.time.delayedCall(1000, () => (this.evolutionEnCours = false));
  }

  /** L’ordinaire, puis les variantes trouvées, dans l’ordre du plan. */
  private apparences(id: string): Apparence[] {
    const v = etat.partie.collection[id]?.variantes ?? [];
    return ['ordinaire', ...(['autre-lueur', 'prisme'] as const).filter((a) => v.includes(a))];
  }

  private choisirApparence(id: string, a: Apparence): void {
    if (apparenceDe(etat.partie, id) === a) return;
    etat.partie = choisirLApparence(etat.partie, id, a);
    sauver();
    jouer('onglet');
    this.ouvrirLaFiche(id, false);
    this.dessinerGrille();
    direAuLecteur(`${creatures.find((c) => c.id === id)!.nom} : apparence ${NOM_D_APPARENCE[a]}.`);
  }

  private apparenceSuivante(id: string): void {
    const choix = this.apparences(id);
    if (choix.length < 2) {
      direAuLecteur('Aucune variante trouvée pour cette créature.');
      return;
    }
    const i = choix.indexOf(apparenceDe(etat.partie, id));
    this.choisirApparence(id, choix[(i + 1) % choix.length]!);
  }

  private eveiller(id: string): void {
    if (!peutEveiller(etat.partie.collection[id])) {
      direAuLecteur(`${creatures.find((c) => c.id === id)!.nom} : pas assez d’Éclats pour s’éveiller.`);
      return;
    }
    etat.partie = eveillerDansLaPartie(etat.partie, id);
    jouer('palier');
    sauver();
    this.ouvrirLaFiche(id, false);
    this.dessinerGrille();
    const n = etat.partie.collection[id]!.eveil;
    const d = creatures.find((c) => c.id === id)!;
    // ce qui change à cette étoile : le passif à 1, la spéciale à 3, sinon les stats
    const change = n === 1 ? `Passif renforcé : ${texteDuPassif(d, n)}.` : n === 3 ? `${stadeDeLaPartie(etat.partie, d.id) === 3 ? 'Apogée' : 'Spéciale'} renforcée : ${texteDeLaSpeciale(d, n, stadeDeLaPartie(etat.partie, d.id)).replace(/\.$/, '')}.` : '+6 % de stats.';
    direAuLecteur(`${nomDansLaPartie(etat.partie, d)} s’éveille : ${n} étoile${n > 1 ? 's' : ''}. ${change}`);
  }
}
