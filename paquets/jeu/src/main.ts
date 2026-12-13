import Phaser from 'phaser';
import { HAUTEUR_DE_BASE, LARGEUR_DE_BASE, affichage, calculerEchelle } from './echelle';
import { Combat } from './scenes/Combat';
import { Equipe } from './scenes/Equipe';
import { Essai } from './scenes/Essai';
import { Atelier } from './scenes/Atelier';
import { Appel } from './scenes/Appel';
import { Registre } from './scenes/Registre';
import { Route } from './scenes/Route';
import { chargerAuDemarrage, demarrerLaSauvegardeAutomatique, EPHEMERE } from './persistance';

// l’application installable (section 9.1) : le service garde le jeu pour le hors-connexion ;
// jamais en développement ni pendant les captures (il servirait de vieilles copies)
if ('serviceWorker' in navigator && import.meta.env.PROD && !new URLSearchParams(window.location.search).has('capture')) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
}

// une partie d’essai (?etape, ?flamme…) ne sauvegarde rien : un bandeau le dit, hors captures
if (EPHEMERE && !new URLSearchParams(window.location.search).has('capture')) {
  const bandeau = document.createElement('div');
  bandeau.id = 'essai';
  bandeau.setAttribute('role', 'status');
  bandeau.textContent = 'Partie d’essai : rien n’est sauvegardé';
  document.body.appendChild(bandeau);
}

// un téléphone tenu droit : l’invitation à tourner (CSS) ; son texte est posé quand elle paraît, pour qu’un lecteur
// d’écran l’annonce (une alerte vide qui se remplit est lue, une alerte seulement montrée ne l’est pas)
const tourner = document.getElementById('tourner-texte');
const portrait = window.matchMedia('(orientation: portrait) and (max-width: 700px), (orientation: portrait) and (pointer: coarse)');
const direTourner = () => {
  if (tourner) tourner.textContent = portrait.matches ? 'Tourne ton écran : Patalight se joue à l’horizontale.' : '';
};
portrait.addEventListener('change', direTourner);
direTourner();

// la partie sauvegardée, et ce qui s’est passé pendant l’absence, avant la première scène
chargerAuDemarrage();
demarrerLaSauvegardeAutomatique();

const essai = new URLSearchParams(window.location.search).get('scene') === 'essai';
// ?scene=atelier : l’Atelier des créatures (développement seulement)
const atelier = new URLSearchParams(window.location.search).get('scene') === 'atelier';
// ?scene=appel : ouvre sur l’écran d’Appel (captures)
const surLAppel = new URLSearchParams(window.location.search).get('scene') === 'appel';
const surLeRegistre = new URLSearchParams(window.location.search).get('scene') === 'registre';
const mesurer = () => calculerEchelle(window.innerWidth, window.innerHeight, window.devicePixelRatio);

affichage.facteur = mesurer().facteur;
// les polices des textes doivent être prêtes avant la première scène
await Promise.all([
  document.fonts.load('400 12px "Jersey 15"'),
  document.fonts.load('400 12px "Jersey 10"'),
]).catch(() => undefined);

const jeu = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  width: LARGEUR_DE_BASE * affichage.facteur,
  height: HAUTEUR_DE_BASE * affichage.facteur,
  backgroundColor: '#1a1a31',
  // pixel art « arrondi » : aucun lissage, tout se pose sur la grille de 640×360
  // ?lisse : essai du mode smoothPixelArt de Phaser 4 (jalon 2) ; par défaut, pixels nets
  pixelArt: !new URLSearchParams(window.location.search).has('lisse'),
  smoothPixelArt: new URLSearchParams(window.location.search).has('lisse'),
  banner: false,
  scale: {
    mode: Phaser.Scale.NONE,
    zoom: mesurer().zoomCanevas,
    expandParent: false,
    autoRound: false,
  },
  // ?scene=essai rouvre la scène d’essai du jalon 0
  scene: atelier ? [Atelier] : essai ? [Essai, Route, Combat, Equipe, Appel, Registre] : surLAppel ? [Appel, Route, Combat, Equipe, Registre, Essai] : surLeRegistre ? [Registre, Route, Combat, Equipe, Appel, Essai] : [Route, Combat, Equipe, Appel, Registre, Essai],
});

/** Recalcule l’échelle entière et recentre le canevas sur un pixel physique. */
function ajuster(): void {
  const echelle = mesurer();
  if (echelle.facteur !== affichage.facteur) {
    affichage.facteur = echelle.facteur;
    jeu.scale.resize(LARGEUR_DE_BASE * echelle.facteur, HAUTEUR_DE_BASE * echelle.facteur);
    for (const scene of jeu.scene.getScenes(true)) scene.events.emit('echelle');
  }
  jeu.scale.setZoom(echelle.zoomCanevas);
  // à l’échelle fractionnaire, le canevas est réduit : un lissage léger vaut mieux que des pixels inégaux
  jeu.canvas.style.imageRendering = echelle.fractionnaire ? 'auto' : 'pixelated';
  jeu.canvas.style.left = `${echelle.gaucheCss}px`;
  jeu.canvas.style.top = `${echelle.hautCss}px`;

  const legende = document.getElementById('legende');
  // la légende technique ne sert qu’à la scène d’essai : en combat, elle passerait sur l’écran
  if (legende && !essai) legende.textContent = '';
  else if (legende) {
    const dpr = window.devicePixelRatio;
    legende.textContent =
      `Patalight, scène d’essai · ${LARGEUR_DE_BASE}×${HAUTEUR_DE_BASE} à l’échelle ×${echelle.facteur}` +
      ` · fenêtre de ${Math.round(window.innerWidth * dpr)}×${Math.round(window.innerHeight * dpr)} px physiques` +
      (dpr !== 1 ? ` · affichage du système à ${Math.round(dpr * 100)} %` : '') +
      (echelle.deborde ? ' · fenêtre trop petite pour l’échelle 1' : '');
  }
}

/** Le rapport de pixels change quand la fenêtre passe d’un écran à l’autre ou que l’on zoome. */
function surveillerLeRapportDePixels(): void {
  const requete = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  requete.addEventListener(
    'change',
    () => {
      ajuster();
      surveillerLeRapportDePixels();
    },
    { once: true },
  );
}

// ?capture expose le jeu, pour filmer image par image : outils de capture seulement
if (new URLSearchParams(window.location.search).has('capture')) (window as unknown as { patalightJeu: Phaser.Game }).patalightJeu = jeu;

window.addEventListener('resize', ajuster);
jeu.events.once(Phaser.Core.Events.READY, ajuster);
surveillerLeRapportDePixels();
