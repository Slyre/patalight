import { insecable } from '../textes';
import { APPEL, TOUTES_LES_BRELOQUES, type Camp, type Placement } from '@patalight/coeur';
import { creatures, formes, rampe, veille48 } from '@patalight/donnees';
import Phaser from 'phaser';
import { chargerLesCoups } from './coups';
import { EPHEMERE, exporter, importer, recommencer, sauver } from '../persistance';
import { etat } from '../etat';
import { choisirLeMouvement, choixDuMouvement, MOUVEMENT_REDUIT as MR, type ChoixDuMouvement } from '../accessibilite';
import { aSonRepos, chargerCalques, composerRepos, faireCligner, IMAGES_DE_REPOS } from './repos';
import { habiller } from './apparence';
import type { Apparence } from '../variantes';
import { HAUTEUR_DE_BASE, LARGEUR_DE_BASE, affichage } from '../echelle';
import { jouer } from '../sons';


/** Ce que partagent la Route et le combat : couleurs, décor, textes, panneaux, ombres. */

export const C = {
  nuit: rampe(veille48, 'nuit').couleurs,
  parchemin: rampe(veille48, 'parchemin').couleurs,
  pierre: rampe(veille48, 'pierre').couleurs,
  braise: rampe(veille48, 'braise').couleurs,
  onde: rampe(veille48, 'onde').couleurs,
  seve: rampe(veille48, 'seve').couleurs,
  foudre: rampe(veille48, 'foudre').couleurs,
  lune: rampe(veille48, 'lune').couleurs,
  aube: rampe(veille48, 'aube').couleurs,
  contour: veille48.contour,
  blanc: '#ffffff',
};
export const hex = (c: string): number => parseInt(c.slice(1), 16);

export const CALQUES = ['1-ciel', '2-collines', '3-pierres', '4-sol', '5-premier-plan'] as const;
/** Les calques ont 8 pixels de bord en miroir de chaque côté. */
const MARGE_DECOR = 8;

const EFFETS = ['arc', 'baisse', 'barriere', 'braises', 'eclaboussure', 'entaille', 'etourdissement', 'extinction', 'fumee', 'hausse', 'impact', 'lueur', 'onde-de-choc', 'poussiere', 'soin', 'spores'];
const ICONES = [
  'statut-brulure', 'statut-etourdissement', 'statut-ralentissement', 'statut-marque', 'statut-provocation', 'statut-regeneration', 'statut-bouclier',
  // les statuts des stades 2 et 3 (étape 37 bis)
  'statut-renvoi', 'statut-riposte', 'statut-sursis', 'statut-reduction',
  'element-braise', 'element-onde', 'element-seve', 'element-foudre', 'monnaie-lueur', 'monnaie-flamme', 'monnaie-cire', 'monnaie-eclat',
  'famille-follets', 'famille-mechas', 'famille-ombres',
  'role-rempart', 'role-assaillant', 'role-guerisseur', 'role-entraveur', 'role-soutien',
  'stat-pv', 'stat-atq', 'stat-def', 'stat-vit',
  // le Cœur de lueur (étape T), qui paie l’évolution
  'coeur-de-lueur',
];

export { HAUTEUR, LARGEUR } from '../mesures';
import { LARGEUR, SPECIALES } from '../mesures';

/** Les pièces du kit Lanterne, découpées dans la planche de Gemini (outils/kit-lanterne). */
const KIT_LANTERNE = [
  'panneau-grand', 'panneau-petit', 'plaque-titre', 'plaque-nombre', 'plaque-nombre-petite', 'chaine', 'medaillon', 'medaillon-moyen', 'medaillon-petit', 'tube-vide',
  'flamme-allumee', 'flamme-eteinte', 'lanterne-allumee', 'lanterne-eteinte', 'lanterne-gardien', 'equerre',
  'tringle-gauche', 'tringle-milieu', 'tringle-droite', 'rail-gauche', 'rail-milieu', 'rail-droite',
  'bouton-repos', 'bouton-survol', 'bouton-enfonce', 'bouton-inactif', 'bouton-petit', 'interrupteur-oui', 'interrupteur-non',
];
/** Les effets animés des capacités spéciales : 8 images de 160×180, sur fond noir, posés en lumière. */
export const EFFETS_ANIMES = [
  'brasier', 'jet-de-braises', 'blizzard', 'flamme-pansante', 'carapace', 'pique-eclaireur',
  // lot 2 (étape 23)
  'volte', 'venin', 'ressac', 'prise-de-la-mante', 'cristallisation',
  // lot 3 (étape 30)
  'curee', 'rempart-dore', 'ballet-des-lames',
  // l’Appel (étape 31) : la créature qui se dessine
  'apparition',
  // les mécaniques des Gardiens (étape 26)
  'veille-des-pierres', 'maree-montante', 'sporee',
  // lot 4 (étape 37)
  'surcharge', 'double-entaille',
] as const;

/** Les planches propres des formes évoluées (hors provisoires) : [nom, grande (Apogée de 12 images)]. */
export function effetsDesFormes(): [string, boolean][] {
  const vus = new Map<string, boolean>();
  for (const f of formes) {
    const s = SPECIALES[f.id];
    if (s && !s.provisoire && !(EFFETS_ANIMES as readonly string[]).includes(s.fx)) vus.set(s.fx, !!s.grande);
  }
  // l’évolution elle-même (étape 46), en 12 images comme une Apogée
  vus.set('evolution', true);
  return [...vus];
}

/** Les animations des effets, créées une fois pour tout le jeu, à 14 images par seconde. */
export function creerAnimations(scene: Phaser.Scene): void {
  for (const [k, grande] of effetsDesFormes())
    if (!scene.anims.exists(`fx-${k}`) && scene.textures.exists(`fx-${k}`)) {
      scene.anims.create({ key: `fx-${k}`, frames: scene.anims.generateFrameNumbers(`fx-${k}`, { start: 0, end: grande ? 11 : 7 }), frameRate: grande ? 12 : 14 });
      scene.textures.get(`fx-${k}`).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  for (const k of EFFETS_ANIMES) {
    if (!scene.anims.exists(`fx-${k}`)) {
      scene.anims.create({ key: `fx-${k}`, frames: scene.anims.generateFrameNumbers(`fx-${k}`, { start: 0, end: 7 }), frameRate: 14 });
      scene.textures.get(`fx-${k}`).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }
  // la Veille des pierres se joue en trois temps : elle se lève, elle tient (deux images en boucle), elle se brise
  const veille = (cle: string, images: number[], ips: number, boucle = 0) => {
    if (!scene.anims.exists(cle)) scene.anims.create({ key: cle, frames: images.map((frame) => ({ key: 'fx-veille-des-pierres', frame })), frameRate: ips, repeat: boucle });
  };
  veille('fx-veille-monte', [0, 1, 2, 3], 12);
  veille('fx-veille-tient', [3, 4], 3, -1);
  veille('fx-veille-brise', [5, 6, 7], 12);
}

/**
 * Les styles de texte, en pixels du monde (640×360). Les textes sont rendus à
 * la résolution de l’écran : à l’échelle 3, un texte de 9 px fait 27 pixels
 * réels, fin et net, comme dans les maquettes de Gemini.
 */
export type Police = 'titre' | 'gros' | 'chiffre' | 'petitchiffre' | 'texte' | 'nom' | 'etiquette';
/** Jersey 10 pour les mots (son « e » se lit bien) ; Jersey 15 pour les nombres. */
const POLICES: Record<Police, { taille: number; graisse: string; famille?: string }> = {
  titre: { taille: 15, graisse: '400' },
  gros: { taille: 22, graisse: '400', famille: 'Jersey 15' },
  chiffre: { taille: 15, graisse: '400', famille: 'Jersey 15' },
  petitchiffre: { taille: 11, graisse: '400', famille: 'Jersey 15' },
  nom: { taille: 11.5, graisse: '400' },
  texte: { taille: 10, graisse: '400' },
  etiquette: { taille: 8.5, graisse: '400' },
};

/** Les couleurs du verre des tubes, de haut en bas, prises dans les pièces de Gemini. */
export const TUBE = {
  ambre: ['#d2833e', '#facf7b', '#facf7b', '#dba25f', '#d2833e'],
  rouge: ['#6b1c24', '#af723f', '#873432', '#6b1c24', '#6b1c24'],
  trainee: '#f3ebd5',
  /** Le bouclier : du verre bleu qui prolonge la vie, à la suite de la lumière ambrée. */
  bouclier: ['#46c7df', '#baf0f3', '#baf0f3', '#46c7df', '#028cbc'],
};
/** Allié ou adversaire : or pour ton équipe, rose braise pour l’adversaire, partout dans l’interface. */
export const CAMP = { joueur: '#facf7b', adversaire: '#e1627c' };

/** Tout ce que les deux scènes chargent ; Phaser ne recharge pas une clé déjà connue. */
/**
 * Le premier chargement compte plusieurs centaines d’images (calques des 48 formes, effets) : une ligne au centre
 * de la page dit où il en est, puis disparaît ; les écrans suivants trouvent tout déjà chargé.
 */
function montrerLeChargement(scene: Phaser.Scene): void {
  scene.load.once('start', () => {
    if (scene.load.totalToLoad < 40) return;
    // dix lanternes qui s'allument une à une au-dessus de la ligne (audit D39 : le texte seul sur fond uni)
    let el = document.getElementById('chargement');
    if (!el) {
      el = document.createElement('div');
      el.id = 'chargement';
      el.style.cssText = 'position:fixed;inset:0;margin:auto;height:5em;text-align:center;font:28px "Jersey 15",sans-serif;color:#f6d39a;letter-spacing:1px;pointer-events:none';
      const rang = document.createElement('div');
      rang.setAttribute('aria-hidden', 'true');
      rang.style.cssText = 'display:flex;gap:10px;justify-content:center;margin-bottom:12px';
      for (let k = 0; k < 10; k++) {
        const l = document.createElement('span');
        l.style.cssText = 'width:12px;height:18px;border-radius:5px 5px 3px 3px;border:2px solid #6a4a2a;background:#2a1f2c;transition:background .2s,box-shadow .2s';
        rang.appendChild(l);
      }
      const ligne = document.createElement('p');
      ligne.setAttribute('role', 'status');
      ligne.style.margin = '0';
      el.append(rang, ligne);
      document.body.appendChild(el);
    }
    const lanternes = [...el.firstElementChild!.children] as HTMLElement[];
    const ligne = el.lastElementChild as HTMLElement;
    const ecrire = (v: number) => {
      ligne.textContent = `Les lanternes s’allument… ${Math.round(v * 100)} %`;
      lanternes.forEach((l, k) => {
        const allumee = v * 10 >= k + 1;
        l.style.background = allumee ? '#f8b84e' : '#2a1f2c';
        l.style.boxShadow = allumee && !MOUVEMENT_REDUIT ? '0 0 10px 3px #f8962d88' : 'none';
      });
    };
    ecrire(0);
    scene.load.on('progress', ecrire);
    const retirer = () => {
      scene.load.off('progress', ecrire);
      el?.remove();
    };
    scene.load.once('complete', retirer);
    // un écran quitté pendant le chargement ne laisse pas la ligne derrière lui
    scene.events.once('shutdown', retirer);
  });
}

export function chargerLesImages(scene: Phaser.Scene): void {
  montrerLeChargement(scene);
  for (const k of KIT_LANTERNE) scene.load.image(`lk-${k}`, `combat/lanterne/${k}.png`);
  // la jarre de la Réserve (étape 27) : vide, un tiers, deux tiers, pleine, puis le débouchage en quatre images
  scene.load.spritesheet('lk-reserve', 'combat/lanterne/reserve.png', { frameWidth: 52, frameHeight: 64 });
  // étape 32 : le ruban des nouvelles venues
  // (ramené sur la grille du jeu : 24 × 8, affiché à l’échelle 1)
  scene.load.image('kit-ruban', 'combat/kit/ruban-24.png');
  for (const k of EFFETS_ANIMES) scene.load.spritesheet(`fx-${k}`, `combat/effets-animes/${k}.png`, { frameWidth: 160, frameHeight: 180 });
  // les spéciales des formes évoluées (étape T) : 8 images de 160 × 180, les Apogées 12 images de 320 × 240
  for (const [k, grande] of effetsDesFormes()) scene.load.spritesheet(`fx-${k}`, `combat/effets-animes/${k}.png`, grande ? { frameWidth: 320, frameHeight: 240 } : { frameWidth: 160, frameHeight: 180 });
  // un décor par chapitre (étapes 6, 24 et 25) : la lande dans combat/decor, les autres à côté
  for (const d of DECORS) for (const c of CALQUES) scene.load.image(`decor-${d}-${c}`, d === 'lande' ? `combat/decor/${c}.png` : `combat/decor-${d}/${c}.png`);
  for (const d of creatures) scene.load.image(`pose-${d.id}`, `combat/poses/${d.id}.png`);
  for (const d of creatures) scene.load.image(`creature-${d.id}`, `combat/creatures/${d.id}.png`);
  // les formes évoluées des créatures en jeu (étape T) : sprite et pose de leurs stades 2 et 3
  for (const f of formes) if (creatures.some((c) => c.id === f.lignee)) {
    scene.load.image(`pose-${f.id}`, `combat/poses/${f.id}.png`);
    scene.load.image(`creature-${f.id}`, `combat/creatures/${f.id}.png`);
  }
  for (const e of EFFETS) scene.load.image(`effet-${e}`, `combat/effets/${e}.png`);
  for (const i of ICONES) scene.load.image(i, `combat/icones/${i}.png`);
  // les breloques (étape 5, en jeu à l’étape U) et les Phares d’élément (étape 47)
  for (const b of TOUTES_LES_BRELOQUES) scene.load.image(`breloque-${b}`, `combat/breloques/${b}.png`);
  scene.load.spritesheet('lk-phares', 'combat/lanterne/phares.png', { frameWidth: 34, frameHeight: 58 });
  chargerLesCoups(scene);
  chargerCalques(scene);
}

/**
 * Où se posent les pieds d’une créature, selon sa case. Le sol praticable du
 * décor (le chemin de terre) commence à y = 280, au niveau du pied du
 * lampadaire : au-dessus, c’est la bruyère du fond, et une créature posée là
 * paraîtrait flotter dans le paysage. Les rangées sont décalées en biais : la
 * plus lointaine plus près du centre.
 */
export function positionDeCase(camp: Camp, colonne: Placement['colonne'], rangee: number): { x: number; y: number } {
  const sens = camp === 'joueur' ? 1 : -1;
  // avant et arrière écartés de 98 px, rangées décalées de 40 px en biais et de 24 px en profondeur ; jamais sous
  // les panneaux des côtés (x entre 142 et 498) : chaque créature garde sa place et sa barre (audit D10)
  const brut = 320 + sens * (colonne === 'avant' ? 62 : 160) + sens * (rangee - 1) * 40;
  const x = Math.max(142, Math.min(498, brut));
  return { x, y: 284 + rangee * 24 };
}

/** Le décor en couches, avec ses lucioles ; rend la fonction qui l’anime. */
/** Les décors des trois chapitres, dans l’ordre. */
export const DECORS = ['lande', 'marais', 'champignons'] as const;

/** La bande vide des premiers plans (y 280 à 300 dans les trois décors) : au-dessus, ce qui est posé au fond ; dessous, les racines. */
const COUPE_DU_PREMIER_PLAN = 290;
/** La profondeur des objets du fond : juste sous le pied du premier rang (284). */
const PIED_DU_PREMIER_PLAN = 283;

export function poserDecor(scene: Phaser.Scene, graine: number, decor: string = 'lande'): { calques: Phaser.GameObjects.Image[]; animer: (t: number) => void } {
  const cle = (c: string) => (scene.textures.exists(`decor-${decor}-${c}`) ? `decor-${decor}-${c}` : `decor-lande-${c}`);
  const calques = CALQUES.map((c, i) =>
    // le premier plan : ses racines, en bas, passent devant les créatures
    scene.add.image(-MARGE_DECOR, 0, cle(c)).setOrigin(0, 0).setDepth(c === '5-premier-plan' ? 900 : i),
  );
  // … mais ses pierres, ses champignons et son réverbère, posés au fond du terrain (pied vers y 280), se rangent
  // avec les créatures, par leur pied : une grande forme du rang du fond passe devant (étape T)
  const pp = calques[CALQUES.indexOf('5-premier-plan')];
  if (pp) {
    pp.setCrop(0, COUPE_DU_PREMIER_PLAN, pp.width, pp.height - COUPE_DU_PREMIER_PLAN);
    calques.push(scene.add.image(-MARGE_DECOR, 0, cle('5-premier-plan')).setOrigin(0, 0).setCrop(0, 0, pp.width, COUPE_DU_PREMIER_PLAN).setDepth(PIED_DU_PREMIER_PLAN));
  }
  const couleurs = [C.seve[4]!, C.foudre[4]!, C.onde[4]!];
  const alea = new Phaser.Math.RandomDataGenerator([String(graine)]);
  const lucioles = Array.from({ length: 14 }, (_, i) => ({
    r: scene.add.rectangle(0, 0, 1, 1, hex(couleurs[i % 3]!)).setOrigin(0, 0).setDepth(i % 4 === 0 ? 901 : 11),
    x: alea.between(20, 620),
    y: alea.between(150, 320),
    phase: alea.realInRange(0, 6.28),
  }));
  return {
    calques,
    animer: (t) => {
      // le décor reste immobile : une dérive des calques faisait glisser le sol sous les créatures
      for (const l of lucioles) {
        l.r.setPosition(Math.round(l.x + Math.sin(t / 2300 + l.phase) * 6), Math.round(l.y + Math.sin(t / 1700 + l.phase * 2) * 3));
        l.r.setAlpha(0.35 + 0.65 * Math.max(0, Math.sin(t / 900 + l.phase)));
      }
    },
  };
}

export interface StyleDeTexte {
  couleur: string;
  police?: Police;
  /** Un contour sombre, pour les textes posés sur le décor (chiffres, annonces). */
  contour?: boolean;
}
export type Texte = Phaser.GameObjects.Text;

/** Un texte rendu à la résolution de l’écran ; position en pixels du monde. */
export function texte(scene: Phaser.Scene, x: number, y: number, contenu: string, style: StyleDeTexte, origine: [number, number] = [0, 0]): Texte {
  const p = POLICES[style.police ?? 'texte'];
  // la typographie française partout : pas de « ! » ni de « » » seuls en début de ligne (audit D30)
  const t = scene.add.text(x, y, insecable(contenu), {
    fontFamily: `"${p.famille ?? 'Jersey 10'}", sans-serif`,
    fontSize: `${p.taille}px`,
    fontStyle: p.graisse,
    color: style.couleur,
    stroke: style.contour ? '#1a1220' : undefined,
    strokeThickness: style.contour ? 2 : 0,
    resolution: affichage.facteur,
  });
  t.setOrigin(...origine);
  return t;
}

/** Les icônes réduites (dans les médaillons, à côté des nombres) sont lissées plutôt que pixelisées. */
export function adoucirIcones(scene: Phaser.Scene): void {
  for (const k of ['element-braise', 'element-onde', 'element-seve', 'element-foudre', 'famille-follets', 'famille-mechas', 'famille-ombres', 'stat-pv', 'stat-atq', 'stat-def', 'stat-vit', 'monnaie-lueur', 'monnaie-flamme', 'statut-bouclier', 'statut-brulure', 'statut-etourdissement', 'statut-ralentissement', 'statut-marque', 'statut-provocation', 'statut-regeneration']) {
    if (scene.textures.exists(k)) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}

/** La caméra cadre le monde de 640×360 sur tout le canevas, quelle que soit l’échelle. */
export function cadrer(scene: Phaser.Scene): void {
  const appliquer = () => {
    const f = affichage.facteur;
    scene.cameras.main.setSize(LARGEUR_DE_BASE * f, HAUTEUR_DE_BASE * f).setOrigin(0, 0).setZoom(f).setScroll(0, 0);
  };
  appliquer();
  adoucirIcones(scene);
  scene.events.on('echelle', appliquer);
  scene.events.once('shutdown', () => scene.events.off('echelle', appliquer));
}

/** Un cadre du kit en neuf morceaux : grand (cartes, bandeaux) ou petit (équipes, compteurs). */
export function panneau(scene: Phaser.Scene, x: number, y: number, l: number, h: number, cle: 'panneau-petit' | 'panneau-grand' = 'panneau-petit'): Phaser.GameObjects.NineSlice {
  return scene.add.nineslice(x, y, `lk-${cle}`, undefined, l, h, 16, 16, 16, 16).setOrigin(0, 0).setDepth(1000);
}

/** La plaque de titre en onglet, à cheval sur le haut d’un cadre. */
export function plaque(scene: Phaser.Scene, cx: number, y: number, contenu: string, couleur = C.parchemin[2]!): { fond: Phaser.GameObjects.NineSlice; texte: Texte } {
  const t = texte(scene, cx, y + 8.5, contenu, { couleur, police: 'nom' }, [0.5, 0.5]);
  const l = Math.max(56, Math.round(t.width) + 46);
  const fond = scene.add.nineslice(Math.round(cx - l / 2), y, 'lk-plaque-titre', undefined, l, 17, 23, 23).setOrigin(0, 0).setDepth(1001);
  t.setDepth(1002);
  return { fond, texte: t };
}

/** Un petit cartel carré : numéros d’étape, compteur d’actions. */
export function cartel(scene: Phaser.Scene, cx: number, y: number, contenu: string, couleur = C.parchemin[2]!, police: Police = 'nom', h = 18): Phaser.GameObjects.GameObject[] {
  const t = texte(scene, cx, y + h / 2, contenu, { couleur, police }, [0.5, 0.5]);
  const petit = h < 16;
  const l = Math.max(petit ? 13 : 20, Math.round(t.width) + (petit ? 7 : 12));
  const fond = petit
    ? scene.add.nineslice(Math.round(cx - l / 2), y, 'lk-plaque-nombre-petite', undefined, l, h, 4, 4, 4, 4).setOrigin(0, 0).setDepth(1001)
    : scene.add.nineslice(Math.round(cx - l / 2), y, 'lk-plaque-nombre', undefined, l, h, 6, 6, 6, 6).setOrigin(0, 0).setDepth(1001);
  t.setDepth(1002);
  return [fond, t];
}

/** Un filet de laiton, pour séparer deux lignes dans un cadre. */
export function filet(scene: Phaser.Scene, x: number, y: number, l: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(1001);
  g.fillStyle(hex('#8b6a56'), 1).fillRect(x + 2, y + 1, l - 4, 1);
  g.fillStyle(hex('#b18d6a'), 1).fillRect(x + Math.round(l / 2) - 6, y + 1, 12, 1);
  g.fillStyle(hex('#1e1620'), 1).fillRect(x + 2, y + 2, l - 4, 1);
  g.fillStyle(hex('#b18d6a'), 1).fillRect(x, y, 2, 3).fillRect(x + l - 2, y, 2, 3);
  return g;
}

/**
 * La créature entière en miniature dans un disque, pour les médaillons. Elle est
 * réduite avec lissage à la résolution de l’écran (diamètre × facteur), puis
 * affichée à 1/facteur : une petite figurine nette, lisible d’un coup d'œil.
 */
export function portrait(scene: Phaser.Scene, id: string, d = 20, retourne = false, texture = `creature-${id}`): string {
  const f = affichage.facteur;
  const cle = `portrait-${texture === `creature-${id}` ? id : texture}-${d}-${f}-${retourne ? 'g' : 'd'}`;
  if (scene.textures.exists(cle)) return cle;
  const source = scene.textures.get(texture).getSourceImage() as HTMLImageElement;
  const tmp = document.createElement('canvas');
  tmp.width = 128;
  tmp.height = 128;
  const c0 = tmp.getContext('2d')!;
  c0.drawImage(source, 0, 0);
  const px = c0.getImageData(0, 0, 128, 128).data;
  let x0 = 128, x1 = 0, y0 = 128, y1 = 0;
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) if (px[(j * 128 + i) * 4 + 3]! > 0) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  const lb = x1 - x0 + 1;
  const hb = y1 - y0 + 1;
  const D = d * f;
  const canevas = document.createElement('canvas');
  canevas.width = D;
  canevas.height = D;
  const ctx = canevas.getContext('2d')!;
  // la figurine tient dans 86 % du disque, posée un peu bas pour que la tête respire. Pixels nets (audit D01) :
  // chaque pixel de la créature devient k × k pixels d’écran (k entier), ou n × n pixels de la créature se fondent
  // en un seul (n entier, couleur la plus présente du bloc) ; jamais de lissage
  // L'échelle est la même pour toutes les créatures d'un même disque (celle qui ferait tenir une créature de
  // 64 px), sauf pour une plus grande, qui descend d'un cran pour tenir : pas de créature deux fois plus grosse que
  // sa voisine dans une même rangée de portraits (revue de l'audit D01)
  const echelleDe = (taille: number) => (D * 0.86) / taille;
  const permise = (e: number) => (e >= 1 ? Math.floor(e) : 1 / Math.ceil(1 / e));
  const f0 = Math.min(permise(echelleDe(64)), permise(echelleDe(Math.max(lb, hb))));
  const image = c0.getImageData(x0, y0, lb, hb);
  const reduite = f0 >= 1 ? agrandirNet(image, f0) : reduireNet(image, Math.round(1 / f0));
  const w = reduite.width;
  const h = reduite.height;
  const tmp2 = document.createElement('canvas');
  tmp2.width = w;
  tmp2.height = h;
  tmp2.getContext('2d')!.putImageData(reduite, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.beginPath();
  ctx.arc(D / 2, D / 2, D / 2, 0, Math.PI * 2);
  ctx.clip();
  if (retourne) {
    ctx.translate(D, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(tmp2, Math.round((D - w) / 2), Math.round((D - h) / 2 + D * 0.04));
  ctx.restore();
  scene.textures.addCanvas(cle, canevas);
  scene.textures.get(cle).setFilter(Phaser.Textures.FilterMode.NEAREST);
  return cle;
}

/** Chaque pixel devient un carré de k × k. */
export function agrandirNet(src: ImageData, k: number): ImageData {
  const out = new ImageData(src.width * k, src.height * k);
  for (let j = 0; j < out.height; j++)
    for (let i = 0; i < out.width; i++) {
      const a = ((j / k | 0) * src.width + (i / k | 0)) * 4;
      const b = (j * out.width + i) * 4;
      for (let c = 0; c < 4; c++) out.data[b + c] = src.data[a + c]!;
    }
  return out;
}

/**
 * Chaque bloc de n × n pixels devient un seul pixel : la couleur opaque la plus présente du bloc, s’il est opaque
 * au moins pour un tiers ; les contours sombres gardent la priorité à égalité (ils dessinent la silhouette).
 */
export function reduireNet(src: ImageData, n: number): ImageData {
  const W = Math.ceil(src.width / n);
  const H = Math.ceil(src.height / n);
  const out = new ImageData(W, H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const compte = new Map<number, number>();
      let total = 0;
      let opaques = 0;
      for (let y = j * n; y < Math.min(src.height, (j + 1) * n); y++)
        for (let x = i * n; x < Math.min(src.width, (i + 1) * n); x++) {
          total++;
          const a = (y * src.width + x) * 4;
          if (src.data[a + 3]! < 128) continue;
          opaques++;
          const cle = (src.data[a]! << 16) | (src.data[a + 1]! << 8) | src.data[a + 2]!;
          compte.set(cle, (compte.get(cle) ?? 0) + 1);
        }
      if (opaques * 3 < total) continue;
      let meilleure = 0;
      let vu = -1;
      for (const [c, k] of compte) {
        const sombre = ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255) < 150;
        const score = k + (sombre ? 0.5 : 0);
        if (score > vu) {
          vu = score;
          meilleure = c;
        }
      }
      const b = (j * W + i) * 4;
      out.data[b] = (meilleure >> 16) & 255;
      out.data[b + 1] = (meilleure >> 8) & 255;
      out.data[b + 2] = meilleure & 255;
      out.data[b + 3] = 255;
    }
  return out;
}

/** Le médaillon de laiton avec son contenu (un buste ou une icône), en trois tailles : 28, 22 ou 16 px. */
export function medaillon(scene: Phaser.Scene, x: number, y: number, contenu: string, profondeur = 1001, taille: 28 | 22 | 16 = 28, echelleContenu = 1): Phaser.GameObjects.Image[] {
  const cle = taille === 28 ? 'lk-medaillon' : taille === 22 ? 'lk-medaillon-moyen' : 'lk-medaillon-petit';
  const fond = scene.add.image(x, y, cle).setOrigin(0, 0).setDepth(profondeur);
  const dedans = scene.add.image(x + taille / 2, y + taille / 2, contenu).setDepth(profondeur + 1);
  // une miniature est déjà rendue à la résolution de l’écran : on la ramène à sa taille du monde
  dedans.setScale(contenu.startsWith('portrait-') ? 1 / affichage.facteur : echelleContenu);
  return [fond, dedans];
}

/** Une ellipse pleine de la couleur la plus sombre, aux bords en escalier comme le reste. */
export function ombre(scene: Phaser.Scene, largeur: number): string {
  const cle = `ombre-${largeur}`;
  if (scene.textures.exists(cle)) return cle;
  const hauteur = Math.max(4, Math.round(largeur / 4));
  const canevas = document.createElement('canvas');
  canevas.width = largeur;
  canevas.height = hauteur;
  const ctx = canevas.getContext('2d')!;
  ctx.fillStyle = C.nuit[0]!;
  const rx = largeur / 2;
  const ry = hauteur / 2;
  for (let j = 0; j < hauteur; j++) {
    for (let i = 0; i < largeur; i++) {
      if (((i + 0.5 - rx) / rx) ** 2 + ((j + 0.5 - ry) / ry) ** 2 <= 1) ctx.fillRect(i, j, 1, 1);
    }
  }
  scene.textures.addCanvas(cle, canevas);
  return cle;
}

/** Une créature posée sur sa case, avec son ombre ; l’adversaire est retourné. */
export function poserSprite(scene: Phaser.Scene, id: string, famille: string, camp: Camp, x: number, y: number, apparence: Apparence = 'ordinaire'): { sprite: Phaser.GameObjects.Sprite; ombre: Phaser.GameObjects.Image; flotte: boolean; anime: boolean } {
  const flotte = famille === 'follets';
  const largeurOmbre = Math.max(16, Math.min(40, Math.round(LARGEUR[id]! * (flotte ? 0.6 : 0.8))));
  const o = scene.add.image(x, y, ombre(scene, largeurOmbre)).setOrigin(0.5, 0.5).setDepth(y - 1).setAlpha(flotte ? 0.35 : 0.5);
  // les sprites regardent vers la gauche : l’adversaire, à gauche, est retourné
  const sprite = scene.add.sprite(x, y, `creature-${id}`).setOrigin(0.5, 112 / 128).setDepth(y).setFlipX(camp === 'adversaire');
  // la boucle de repos par calques, si la créature a les siens ; chacune part d’une image différente
  composerRepos(scene);
  const anime = aSonRepos(scene, id);
  // l’apparence choisie (section 4.9) : ordinaire, Autre-lueur ou Prisme
  habiller(sprite, id, apparence, anime, Math.floor(Math.abs(x * 7 + y * 3)) % IMAGES_DE_REPOS);
  if (anime) faireCligner(sprite, id, Math.round(x * 31 + y));
  return { sprite, ombre: o, flotte, anime };
}

/** La respiration d’un pixel (deux pour les Follets, qui flottent). */
export function souffle(t: number, phase: number, flotte: boolean, anime = false): number {
  // une créature animée par calques respire déjà dans sa boucle : seul reste le décalage des créatures qui flottent
  if (anime) return flotte ? -3 : 0;
  return Math.round(Math.sin(t / (flotte ? 700 : 900) + phase) * (flotte ? 2 : 1)) - (flotte ? 3 : 0);
}

/** Un bouton du kit Lanterne : plaque principale lumineuse, plaque sombre, ou petit bouton. */
export class Bouton {
  readonly fond: Phaser.GameObjects.NineSlice;
  private etiquettes: Texte[] = [];
  private actif = true;
  private readonly y0: number;
  private rebond?: Phaser.Tweens.Tween;
  private presse = false;
  private action: () => void = () => undefined;
  /** La profondeur du fond ; les étiquettes passent juste au-dessus. */
  private profondeur = 1000;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly largeur: number,
    private readonly hauteur: number,
    contenu: string,
    action: () => void,
    private readonly genre: 'principal' | 'sombre' | 'petit' = 'principal',
    /** Une police imposée (les onglets gardent la même, plaque claire ou sombre). */
    private readonly police?: Police,
  ) {
    this.y0 = y;
    const cle = genre === 'petit' ? 'lk-bouton-petit' : genre === 'sombre' ? 'lk-bouton-enfonce' : 'lk-bouton-repos';
    const [l, h] = genre === 'petit' ? [6, 5] : [10, 8];
    this.fond = scene.add.nineslice(x, y, cle, undefined, largeur, hauteur, l, l, h, h).setOrigin(0, 0).setDepth(1000);
    this.fond.setInteractive({ useHandCursor: true });
    // au doigt, un bouton se touche sur 28 × 28 pixels du jeu au moins, même s'il est dessiné plus petit (audit D24)
    if (TACTILE) {
      const dx = Math.max(0, Math.ceil((28 - largeur) / 2));
      const dy = Math.max(0, Math.ceil((28 - hauteur) / 2));
      if (dx || dy) this.agrandirZone(dx, dy, dy);
    }
    this.fond.on('pointerover', () => this.actif && this.etat('survol'));
    this.fond.on('pointerout', () => {
      this.presse = false;
      if (!this.actif) return;
      this.etat('repos');
      this.decaler(0);
    });
    this.fond.on('pointerdown', () => {
      if (!this.actif) return;
      this.presse = true;
      this.etat('enfonce');
      this.decaler(1);
    });
    // un relâcher compte seulement si le clic a commencé sur ce bouton (une créature lâchée dessus ne le déclenche pas)
    this.fond.on('pointerup', () => {
      if (!this.actif || !this.presse) return;
      this.presse = false;
      this.etat('survol');
      this.declencher();
    });
    this.action = action;
    this.ecrire(contenu);
  }

  /** L’action du bouton, avec son rebond et son clic (aussi pour un raccourci clavier). */
  declencher(): void {
    if (!this.actif) return;
    this.rebondir();
    jouer('clic');
    this.action();
  }

  /** Le bouton enfoncé descend d’un pixel, étiquettes comprises. */
  private decaler(dy: number): void {
    this.rebond?.stop();
    this.rebond = undefined;
    this.fond.y = this.y0 + dy;
    this.etiquettes.forEach((e) => (e.y = (e.getData('y0') as number) + dy));
  }

  /** Relâché, il remonte en dépassant d’un pixel vers le haut avant de se poser (section 8.6). */
  private rebondir(): void {
    if (!this.fond.active) return;
    this.rebond?.stop();
    // en pixels entiers : on remonte à la place de repos, un pixel plus haut, puis on se pose
    this.rebond = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 160,
      onUpdate: (tw) => {
        if (!this.fond.active) return;
        const k = tw.getValue() ?? 1;
        const dy = k > 0.3 && k < 0.7 ? -1 : 0;
        this.fond.y = this.y0 + dy;
        this.etiquettes.forEach((e) => (e.y = (e.getData('y0') as number) + dy));
      },
    });
  }

  private etat(e: 'repos' | 'survol' | 'enfonce'): void {
    if (this.genre === 'principal') {
      this.fond.setTexture(`lk-bouton-${e}`);
      this.fond.clearTint();
    } else {
      this.fond.setTint(e === 'survol' ? 0xffe2b8 : e === 'enfonce' ? 0xb0a090 : 0xffffff);
    }
  }

  /** Une ligne, ou deux séparées par « | » : un libellé et un détail. */
  ecrire(contenu: string): this {
    this.etiquettes.forEach((e) => e.destroy());
    const [haut, bas] = contenu.split('|');
    const couleur = this.actif ? (this.genre === 'principal' ? C.parchemin[2]! : C.parchemin[1]!) : C.pierre[1]!;
    const police: Police = this.police ?? (this.genre === 'principal' && !bas ? 'titre' : 'nom');
    const cx = this.fond.x + this.largeur / 2;
    if (bas) {
      this.etiquettes = [
        texte(this.scene, cx, this.fond.y + this.hauteur * 0.34, haut!, { couleur, police: 'nom' }, [0.5, 0.5]).setDepth(this.profondeur + 1),
        texte(this.scene, cx, this.fond.y + this.hauteur * 0.7, bas, { couleur: this.actif ? C.braise[4]! : C.pierre[1]!, police: 'chiffre' }, [0.5, 0.5]).setDepth(this.profondeur + 1),
      ];
    } else {
      this.etiquettes = [texte(this.scene, cx, this.fond.y + this.hauteur / 2, haut!, { couleur, police }, [0.5, 0.5]).setDepth(this.profondeur + 1)];
    }
    const dy = this.fond.y - this.y0;
    this.etiquettes.forEach((e) => e.setData('y0', e.y - dy));
    return this;
  }

  activer(actif: boolean, contenu: string): this {
    this.actif = actif;
    if (this.genre === 'principal') this.fond.setTexture(actif ? 'lk-bouton-repos' : 'lk-bouton-inactif');
    else this.fond.setTint(actif ? 0xffffff : 0x8a8090);
    return this.ecrire(contenu);
  }

  /** La plaque principale qui brille : survol permanent. */
  briller(oui: boolean): void {
    if (this.genre === 'principal' && this.actif) this.fond.setTexture(oui ? 'lk-bouton-survol' : 'lk-bouton-repos');
  }

  /** Agrandit la zone qui répond au doigt, sans changer le dessin : marges à gauche et à droite, en haut, en bas. */
  agrandirZone(cotes: number, haut: number, bas: number): this {
    const zone = this.fond.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    zone?.setTo(-cotes, -haut, this.largeur + 2 * cotes, this.hauteur + haut + bas);
    return this;
  }

  /** Cache ou montre le bouton (caché, il ne répond plus). */
  montrer(oui: boolean): this {
    this.fond.setVisible(oui);
    this.etiquettes.forEach((e) => e.setVisible(oui));
    if (oui) this.fond.setInteractive({ useHandCursor: true });
    else this.fond.disableInteractive();
    return this;
  }

  /** Monte le bouton au-dessus d’une fenêtre (les Réglages). */
  monterAu(profondeur: number): this {
    this.profondeur = profondeur;
    this.fond.setDepth(profondeur);
    this.etiquettes.forEach((e) => e.setDepth(profondeur + 1));
    return this;
  }

  /** Le fond et les étiquettes, pour les faire glisser avec un panneau. */
  objets(): (Phaser.GameObjects.NineSlice | Texte)[] {
    return [this.fond, ...this.etiquettes];
  }

  /** Retire le bouton de la scène. */
  detruire(): void {
    this.rebond?.stop();
    this.etiquettes.forEach((e) => e.destroy());
    this.etiquettes = [];
    this.fond.destroy();
  }
}

/** Les écrans que la barre d’onglets relie, dans l’ordre. */
export const ONGLETS = [
  { cle: 'route', nom: 'Route' },
  { cle: 'equipe', nom: 'Équipe' },
  { cle: 'appel', nom: 'Appel' },
  { cle: 'registre', nom: 'Registre' },
] as const;

/**
 * La barre d’onglets, en haut à droite, sur tous les écrans : l’onglet de
 * l’écran ouvert est une plaque claire, les autres des plaques sombres.
 */
export function poserOnglets(scene: Phaser.Scene, actif: (typeof ONGLETS)[number]['cle'], aller: (cle: string) => void, hauteur = 22): void {
  const l = 48;
  // l’onglet d’Appel compte les Appels que la Cire paie déjà (maquette 7.3), dans une petite plaque à son coin
  const appels = Math.floor((etat.partie.cire ?? 0) / APPEL.prix);
  ONGLETS.forEach((o, i) => {
    const x = 640 - 8 - (ONGLETS.length - i) * (l + 3) + 3;
    if (o.cle === actif) {
      const b = new Bouton(scene, x, 8, l, hauteur, o.nom, () => undefined, 'principal', 'nom');
      b.fond.disableInteractive();
      b.briller(true);
    } else new Bouton(scene, x, 8, l, hauteur, o.nom, () => aller(o.cle), 'sombre', 'nom');
    if (o.cle === 'appel' && appels > 0 && actif !== 'appel') {
      const [fond, t] = cartel(scene, x + l - 2, 0, appels > 99 ? '99+' : String(appels), C.braise[4]!, 'etiquette', 12) as [Phaser.GameObjects.NineSlice, Texte];
      fond.setDepth(1004);
      t.setDepth(1005);
    }
  });
  // à gauche des onglets : les Réglages, trois traits de laiton
  const xr = 640 - 8 - ONGLETS.length * (l + 3) + 3 - 26;
  new Bouton(scene, xr, 8, 22, hauteur, '', () => ouvrirReglages(scene), 'sombre', 'nom');
  const g = scene.add.graphics().setDepth(1003);
  g.fillStyle(hex(C.parchemin[2]!), 1);
  for (let k = 0; k < 3; k++) g.fillRect(xr + 6, 8 + 6 + k * 4, 10, 2);
  // au clavier, sur tous les écrans : 1 à 4 pour les onglets, R pour les Réglages (jamais derrière une fenêtre)
  scene.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
    if (e.repeat || fenetreOuverte(scene) || e.ctrlKey || e.metaKey || e.altKey) return;
    // e.code ne dépend pas de la disposition : la rangée du haut d’un clavier AZERTY (&, é, ", ') marche sans Maj, le pavé numérique aussi
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    const n = m ? Number(m[1]) : NaN;
    if (Number.isInteger(n) && n >= 1 && n <= ONGLETS.length) {
      const cle = ONGLETS[n - 1]!.cle;
      if (cle !== actif) aller(cle);
    } else if (e.key.toLowerCase() === 'r') ouvrirReglages(scene);
  });
}

/** Une fenêtre (Réglages, taux…) est ouverte : les raccourcis de l’écran derrière se taisent. */
export function fenetreOuverte(scene: Phaser.Scene): boolean {
  return scene.data.get('fenetre') === true;
}

/** La phrase d’aide du clavier commune à tous les écrans à onglets. */
export const AIDE_ONGLETS = '1 à 4 : onglets · R : Réglages';

/**
 * Des étoiles d’Éveil dessinées au pixel (la police n’a pas d’étoile nette) :
 * total étoiles de 7 px, les n premières pleines d’or, les autres en creux de laiton.
 */
export function etoiles(scene: Phaser.Scene, x: number, y: number, n: number, total = 5, profondeur = 1002, grande = false): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(profondeur);
  // une étoile de 7 × 7 (ou 9 × 9) : rangées de pixels, du haut vers le bas, dans les ors de l’étape 32
  const forme = grande
    ? ['....#....', '...###...', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.###.###.', '.##...##.']
    : ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
  const pas = forme.length + 2;
  for (let k = 0; k < total; k++) {
    const pleine = k < n;
    forme.forEach((ligne, j) =>
      [...ligne].forEach((c, i) => {
        if (c !== '#') return;
        const bord = j === 0 || i === 0 || i === ligne.length - 1 || ligne[i - 1] !== '#' || ligne[i + 1] !== '#' || forme[j - 1]?.[i] !== '#' || forme[j + 1]?.[i] !== '#';
        // pleine : bord d’or brun, cœur d’or clair, un éclat en haut à gauche ; vide : laiton sur fond sombre
        const eclat = pleine && !bord && j <= forme.length / 2 && i <= ligne.length / 2;
        g.fillStyle(hex(pleine ? (bord ? '#937706' : eclat ? '#f7f7b0' : '#eae142') : bord ? '#916343' : '#3d241e'), 1).fillRect(x + k * pas + i, y + j, 1, 1);
      }),
    );
  }
  return g;
}

/**
 * Les Réglages : le son, et la sauvegarde à garder dans un fichier (section 9.4).
 * Une fenêtre par-dessus l’écran ; rien ne bouge derrière tant qu’elle est ouverte.
 */
export function ouvrirReglages(scene: Phaser.Scene): void {
  const objets: Phaser.GameObjects.GameObject[] = [];
  const boutons: Bouton[] = [];
  // tant que la fenêtre est ouverte, l’enchaînement attend (la Route lit ce drapeau)
  scene.data.set('fenetre', true);
  const voile = scene.add.rectangle(0, 0, 640, 360, hex(C.nuit[0]!), 0.7).setOrigin(0, 0).setDepth(5000).setInteractive();
  objets.push(voile);
  const P = 5001;
  const fond = panneau(scene, 200, 84, 240, 230, 'panneau-grand').setDepth(P);
  objets.push(fond);
  const titre = plaque(scene, 320, 76, 'Réglages');
  titre.fond.setDepth(P + 1);
  titre.texte.setDepth(P + 2);
  objets.push(titre.fond, titre.texte);
  const message = texte(scene, 320, 274, EPHEMERE ? 'Partie d’essai : rien n’est sauvegardé.' : 'La partie est sauvegardée dans ce navigateur.', { couleur: C.parchemin[1]!, police: 'etiquette' }, [0.5, 0.5]).setDepth(P + 2);
  objets.push(message);
  let quitterClavier = () => {};
  const fermer = () => {
    scene.input.keyboard?.off('keydown-ESC', fermer);
    quitterClavier();
    scene.data.set('fenetre', false);
    objets.forEach((o) => o.destroy());
    boutons.forEach((b) => b.detruire());
  };
  const bouton = (y: number, contenu: string, agir: () => void) => {
    const b = new Bouton(scene, 230, y, 180, 20, contenu, agir, 'sombre', 'nom');
    b.monterAu(P + 1);
    boutons.push(b);
    return b;
  };
  // au clavier : une lettre par réglage, écrite sur son bouton (S, M, P, X, I, N)
  const touches: Record<string, Bouton> = {};
  const son = bouton(96, `Son : ${etat.son ? 'oui' : 'non'} (S)`, () => {
    etat.son = !etat.son;
    son.ecrire(`Son : ${etat.son ? 'oui' : 'non'} (S)`);
    sauver();
    direAuLecteur(`Son : ${etat.son ? 'oui' : 'non'}.`);
  });
  touches.s = son;
  // le mouvement réduit : celui du système, ou forcé ; il s’applique tout de suite
  const NOM_DU_MOUVEMENT: Record<ChoixDuMouvement, string> = { systeme: 'comme le système', oui: 'oui', non: 'non' };
  const mouvement = bouton(120, `Mouvement réduit : ${NOM_DU_MOUVEMENT[choixDuMouvement()]} (M)`, () => {
    const suite: Record<ChoixDuMouvement, ChoixDuMouvement> = { systeme: 'oui', oui: 'non', non: 'systeme' };
    const nouveau = suite[choixDuMouvement()];
    choisirLeMouvement(nouveau);
    mouvement.ecrire(`Mouvement réduit : ${NOM_DU_MOUVEMENT[nouveau]} (M)`);
    const phrase = MR ? 'Appliqué : les animations se calment.' : 'Appliqué : les animations reprennent.';
    message.setText(phrase);
    direAuLecteur(`Mouvement réduit : ${NOM_DU_MOUVEMENT[nouveau]}. ${phrase}`);
  });
  touches.m = mouvement;
  // le plein écran, quand le navigateur le permet (l’application installée l’est déjà)
  if (document.fullscreenEnabled) {
    const libelle = () => (document.fullscreenElement ? 'Quitter le plein écran (P)' : 'Plein écran (P)');
    const plein = bouton(144, libelle(), () => {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      void p?.then(() => plein.ecrire(libelle())).catch(() => message.setText('Le navigateur a refusé le plein écran.'));
    });
    touches.p = plein;
  }
  touches.x = bouton(170, 'Exporter la sauvegarde (X)', () => {
    exporter();
    // le navigateur seul sait si le fichier est arrivé : on dit ce qu’on sait
    message.setText('Téléchargement lancé : garde le fichier en lieu sûr.');
    direAuLecteur('Téléchargement de la sauvegarde lancé : garde le fichier en lieu sûr.');
  });
  touches.i = bouton(194, 'Importer une sauvegarde (I)', () => {
    message.setText('Choisis le fichier…');
    void importer().then((erreur) => {
      message.setText(erreur ? `Import refusé : ${erreur}.` : 'Import annulé.');
      direAuLecteur(erreur ? `Import refusé : ${erreur}.` : 'Import annulé.');
    });
  });
  // Nouvelle partie : un premier appui demande confirmation, le second efface (l’ancienne reste de côté)
  let confirmer = false;
  const neuve = bouton(218, 'Nouvelle partie (N)', () => {
    if (!confirmer) {
      confirmer = true;
      neuve.ecrire('Confirmer : tout recommencer (N)');
      message.setText(EPHEMERE ? 'Partie d’essai : elle repartira de zéro.' : 'Ta partie actuelle sera mise de côté. Encore N pour confirmer.');
      direAuLecteur('Nouvelle partie : la partie actuelle sera mise de côté et le jeu repartira de zéro. Appuie encore sur N pour confirmer, Échap pour annuler.');
      return;
    }
    recommencer();
  });
  touches.n = neuve;
  bouton(242, 'Fermer (Échap)', fermer);
  const clavier = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    touches[e.key.toLowerCase()]?.declencher();
  };
  // posé au tour suivant : la touche R qui ouvre la fenêtre ne la traverse pas
  scene.time.delayedCall(0, () => scene.data.get('fenetre') && scene.input.keyboard?.on('keydown', clavier));
  quitterClavier = () => scene.input.keyboard?.off('keydown', clavier);
  direAuLecteur(`Réglages : S son, M mouvement réduit${document.fullscreenEnabled ? ', P plein écran' : ''}, X exporter la sauvegarde, I l’importer, N nouvelle partie, Échap pour fermer.`);
  scene.input.keyboard?.once('keydown-ESC', fermer);
}

// ————————————————————————— le mouvement entre les écrans (section 8.6)

const PENTE = 90;
const DUREE_VOLET = 260;

/** La bande de nuit du volet, bordée d’un fil de lueur ; `bord` est l’abscisse de son bord en haut de l’écran. */
function dessinerVolet(g: Phaser.GameObjects.Graphics, bord: number, couvreADroite: boolean): void {
  g.clear();
  const nuit = hex(C.nuit[0]!);
  const [a, b] = couvreADroite ? [bord, 640 + PENTE + 20] : [-PENTE - 20, bord];
  g.fillStyle(nuit, 1);
  g.fillPoints([new Phaser.Math.Vector2(a, 0), new Phaser.Math.Vector2(b, 0), new Phaser.Math.Vector2(b - PENTE, 360), new Phaser.Math.Vector2(a - PENTE, 360)], true);
  // le fil de lueur suit le bord qui avance
  g.lineStyle(2, hex(C.braise[4]!), 0.9);
  g.lineBetween(bord, 0, bord - PENTE, 360);
  g.lineStyle(1, hex(C.braise[2]!), 0.6);
  g.lineBetween(bord + (couvreADroite ? 3 : -3), 0, bord - PENTE + (couvreADroite ? 3 : -3), 360);
}

/** Un volet diagonal couvre l’écran de gauche à droite, puis la scène suivante démarre. */
export function quitterVers(scene: Phaser.Scene, cle: string, donnees?: object): void {
  // chaque changement d’écran suit une action qui compte : on écrit la sauvegarde
  sauver();
  const g = scene.add.graphics().setDepth(9000).setScrollFactor(0);
  // mouvement réduit : un fondu bref au noir plutôt que le volet qui balaie l’écran (audit D14)
  if (MOUVEMENT_REDUIT) {
    g.fillStyle(hex(C.nuit[0]!), 1).fillRect(0, 0, 640, 360).setAlpha(0);
    scene.tweens.add({ targets: g, alpha: 1, duration: 140, onComplete: () => scene.scene.start(cle, donnees) }).timeScale = 1 / (scene.tweens.timeScale || 1);
    return;
  }
  const v = { bord: 0 };
  scene.tweens.add({
    targets: v,
    bord: 640 + PENTE + 4,
    duration: DUREE_VOLET,
    ease: 'Cubic.easeIn',
    onUpdate: () => dessinerVolet(g, Math.round(v.bord), false),
    onComplete: () => scene.scene.start(cle, donnees),
  }).timeScale = 1 / (scene.tweens.timeScale || 1);
}

/** À l’arrivée, le volet repart vers la droite et découvre l’écran. */
export function entrerParVolet(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(9000).setScrollFactor(0);
  // l’écran encore couvert ne reçoit pas de clic
  scene.input.enabled = false;
  if (MOUVEMENT_REDUIT) {
    g.fillStyle(hex(C.nuit[0]!), 1).fillRect(0, 0, 640, 360);
    scene.tweens.add({ targets: g, alpha: 0, duration: 140, onComplete: () => (g.destroy(), (scene.input.enabled = true)) }).timeScale = 1 / (scene.tweens.timeScale || 1);
    return;
  }
  const v = { bord: 0 };
  dessinerVolet(g, 0, true);
  scene.tweens.add({
    targets: v,
    bord: 640 + PENTE + 4,
    duration: DUREE_VOLET,
    ease: 'Cubic.easeOut',
    onUpdate: () => dessinerVolet(g, Math.round(v.bord), true),
    onComplete: () => {
      g.destroy();
      scene.input.enabled = true;
    },
  }).timeScale = 1 / (scene.tweens.timeScale || 1);
}

/**
 * Les panneaux arrivent : toute l’interface posée (profondeur 1000 à 1099)
 * monte de 6 px, dépasse de 2 px vers le haut, puis se pose, en pixels entiers.
 * Les objets créés pendant l’arrivée sont déjà à leur place.
 */
export function faireArriver(scene: Phaser.Scene, delai = 60): void {
  type Mobile = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Depth;
  const mobiles = scene.children.list
    .filter((o): o is Mobile => 'y' in o && 'depth' in o)
    .filter((o) => o.depth >= 1000 && o.depth < 1100)
    .map((o) => ({ o, y: o.y }));
  const poser = (dy: number) => mobiles.forEach(({ o, y }) => o.active && (o.y = y + dy));
  poser(6);
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    delay: delai,
    duration: 240,
    onUpdate: (tw) => {
      const k = tw.getValue() ?? 1;
      // 6 → −2 en ralentissant, puis −2 → 0
      const dy = k < 0.6 ? 6 - 8 * (1 - (1 - k / 0.6) ** 2) : -2 + 2 * ((k - 0.6) / 0.4);
      poser(Math.round(dy));
    },
    onComplete: () => poser(0),
  });
}

// ————————————————————————— accessibilité

/** Le système demande moins de mouvement : pas de secousse d’écran, pas de pulsation. */
export { MOUVEMENT_REDUIT } from '../accessibilite';
import { MOUVEMENT_REDUIT } from '../accessibilite';

/** La secousse d’écran, sauf si le système demande moins de mouvement. */
export function secouer(scene: Phaser.Scene, duree: number, force: number): void {
  if (!MOUVEMENT_REDUIT) scene.cameras.main.shake(duree, force);
}

/**
 * Une zone lue par les lecteurs d’écran, hors du canevas : chaque choix au
 * clavier ou au doigt y est dit en une phrase.
 */
/**
 * Un mot bref en bas de l’écran (une touche qui ne fait encore rien, par exemple), dit aussi au lecteur d’écran :
 * il paraît, reste un peu, puis s’efface. Un nouveau mot remplace le précédent.
 */
/** Un écran qu'on touche du doigt (téléphone, tablette) : les zones à toucher s'agrandissent. */
export const TACTILE = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

export function murmurer(scene: Phaser.Scene, phrase: string, y = 330): void {
  (scene.data.get('murmure') as Phaser.GameObjects.GameObject | undefined)?.destroy();
  const t = texte(scene, 320, y, phrase, { couleur: C.parchemin[2]!, police: 'nom', contour: true }, [0.5, 0.5]).setDepth(1200);
  scene.data.set('murmure', t);
  scene.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 400, onComplete: () => t.destroy() });
  direAuLecteur(phrase);
}

export function direAuLecteur(phrase: string): void {
  let zone = document.getElementById('lecteur');
  if (!zone) {
    zone = document.createElement('div');
    zone.id = 'lecteur';
    zone.setAttribute('aria-live', 'polite');
    zone.setAttribute('aria-relevant', 'additions');
    zone.setAttribute('role', 'log');
    zone.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
    document.body.appendChild(zone);
  }
  // chaque phrase s’ajoute à la suite (un lecteur les lit l’une après l’autre au lieu d’écraser la précédente) ; on n’en garde que trois
  const ligne = document.createElement('p');
  ligne.textContent = phrase;
  zone.appendChild(ligne);
  while (zone.childElementCount > 3) zone.firstElementChild?.remove();
}
