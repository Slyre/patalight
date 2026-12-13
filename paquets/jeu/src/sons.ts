/**
 * Les sons du jeu, fabriqués sur place avec Web Audio : aucun fichier,
 * aucune licence. Ils seront remplacés par de vrais bruitages au jalon 6.
 */
import { etat } from './etat';

export type Son = 'coup' | 'critique' | 'soin' | 'ko' | 'victoire' | 'lueur' | 'flamme' | 'clic' | 'gong' | 'speciale' | 'palier' | 'perte' | 'pose' | 'saisie' | 'onglet' | 'bouclier' | 'bouclier-coup' | 'bouclier-brise' | 'fanfare' | 'couvercle' | 'fanal' | 'approche' | 'revelation';

let contexte: AudioContext | undefined;
let bruit: AudioBuffer | undefined;
const dernier: Partial<Record<Son, number>> = {};

function ouvrir(): AudioContext | undefined {
  if (typeof AudioContext === 'undefined') return undefined;
  if (!contexte) {
    contexte = new AudioContext();
    // une seconde de bruit blanc, réutilisée par les coups
    bruit = contexte.createBuffer(1, contexte.sampleRate, contexte.sampleRate);
    const d = bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (contexte.state === 'suspended') void contexte.resume();
  return contexte;
}

// le navigateur n’autorise le son qu’après un geste : le premier clic ouvre le contexte
window.addEventListener('pointerdown', () => ouvrir(), { once: true });
window.addEventListener('keydown', () => ouvrir(), { once: true });

function enveloppe(c: AudioContext, debut: number, duree: number, volume: number, attaque = 0.004): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0, debut);
  g.gain.linearRampToValueAtTime(volume, debut + attaque);
  g.gain.exponentialRampToValueAtTime(0.0001, debut + duree);
  g.connect(c.destination);
  return g;
}

function ton(c: AudioContext, type: OscillatorType, de: number, a: number, debut: number, duree: number, volume: number): void {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(de, debut);
  o.frequency.exponentialRampToValueAtTime(a, debut + duree);
  o.connect(enveloppe(c, debut, duree, volume));
  o.start(debut);
  o.stop(debut + duree + 0.02);
}

function souffle(c: AudioContext, filtre: BiquadFilterType, frequence: number, debut: number, duree: number, volume: number): void {
  if (!bruit) return;
  const s = c.createBufferSource();
  s.buffer = bruit;
  const f = c.createBiquadFilter();
  f.type = filtre;
  f.frequency.value = frequence;
  s.connect(f).connect(enveloppe(c, debut, duree, volume));
  s.start(debut, Math.random() * 0.5);
  s.stop(debut + duree + 0.02);
}

/** hauteur : en demi-tons au-dessus de la note de base (les gains qui s’enchaînent montent la gamme). */
export function jouer(son: Son, hauteur = 0): void {
  if (!etat.son) return;
  const c = contexte && contexte.state === 'running' ? contexte : undefined;
  if (!c) return;
  const t = c.currentTime;
  // plusieurs cibles touchées d’un coup : un seul son
  if (son !== 'lueur' && (dernier[son] ?? -1) > t - 0.045) return;
  dernier[son] = t;
  switch (son) {
    case 'coup':
      souffle(c, 'lowpass', 1400, t, 0.08, 0.35);
      ton(c, 'sine', 150, 60, t, 0.09, 0.35);
      break;
    case 'critique':
      souffle(c, 'bandpass', 2600, t, 0.1, 0.4);
      ton(c, 'square', 240, 90, t, 0.13, 0.12);
      ton(c, 'sine', 1180, 880, t + 0.02, 0.18, 0.1);
      break;
    case 'soin':
      [523, 659, 784].forEach((f, i) => ton(c, 'sine', f, f * 1.01, t + i * 0.06, 0.16, 0.1));
      break;
    case 'ko':
      ton(c, 'triangle', 330, 70, t, 0.45, 0.25);
      souffle(c, 'lowpass', 600, t, 0.35, 0.2);
      break;
    case 'lueur': {
      // un tintement de clochette, un demi-ton plus haut à chaque gain qui suit (douze au plus)
      const f = 1046 * 2 ** (Math.min(hauteur, 12) / 12);
      ton(c, 'sine', f, f, t, 0.18, 0.1);
      ton(c, 'sine', f * 2, f * 2, t, 0.08, 0.04);
      break;
    }
    case 'flamme':
      // un embrasement bref, puis trois notes qui montent
      souffle(c, 'bandpass', 900, t, 0.25, 0.25);
      [392, 523, 659].forEach((f, i) => ton(c, 'triangle', f, f, t + 0.08 + i * 0.07, 0.14, 0.12));
      break;
    case 'clic':
      ton(c, 'square', 1800, 1200, t, 0.03, 0.05);
      break;
    case 'gong':
      ton(c, 'sine', 98, 92, t, 1.6, 0.35);
      ton(c, 'sine', 196, 188, t, 1.2, 0.15);
      souffle(c, 'lowpass', 300, t, 0.4, 0.15);
      break;
    case 'speciale':
      // la lueur qui monte avant une capacité spéciale
      ton(c, 'triangle', 220, 880, t, 0.32, 0.12);
      souffle(c, 'highpass', 2000, t + 0.1, 0.25, 0.08);
      break;
    case 'palier':
      // l’accord d’un palier de synergie : deux notes au palier 2, trois au palier 4 (hauteur = palier)
      (hauteur >= 2 ? [523, 659, 784] : [523, 784]).forEach((f, i) => ton(c, 'triangle', f, f, t + i * 0.05, 0.5, 0.11));
      break;
    case 'perte':
      // un palier qui s’éteint : deux notes qui descendent
      [494, 392].forEach((f, i) => ton(c, 'triangle', f, f * 0.98, t + i * 0.07, 0.22, 0.08));
      break;
    case 'pose':
      // une vignette posée sur sa case : un clic de bois, puis un petit choc
      ton(c, 'square', 900, 500, t, 0.025, 0.06);
      ton(c, 'sine', 180, 110, t + 0.01, 0.07, 0.18);
      break;
    case 'saisie':
      ton(c, 'sine', 600, 900, t, 0.06, 0.06);
      break;
    case 'onglet':
      ton(c, 'square', 1200, 1500, t, 0.03, 0.05);
      ton(c, 'sine', 700, 700, t + 0.03, 0.06, 0.05);
      break;
    case 'bouclier':
      // une bulle de verre qui se gonfle : une note qui monte vite, un reflet aigu
      ton(c, 'sine', 300, 820, t, 0.14, 0.12);
      ton(c, 'sine', 1640, 1700, t + 0.1, 0.12, 0.04);
      break;
    case 'bouclier-coup':
      // le coup encaissé par le verre : un tintement court, sans le choc sourd
      ton(c, 'triangle', 1320, 1250, t, 0.09, 0.07);
      souffle(c, 'highpass', 3500, t, 0.04, 0.06);
      break;
    case 'bouclier-brise':
      // le verre qui cède : un éclat de bruit aigu et deux notes qui tombent
      souffle(c, 'highpass', 2800, t, 0.18, 0.18);
      [1500, 900].forEach((f, i) => ton(c, 'triangle', f, f * 0.7, t + i * 0.04, 0.12, 0.06));
      break;
    case 'fanfare':
      // une étape franchie pour la première fois, ou une porte qui s’ouvre : arpège montant puis accord tenu (section 8.7)
      [392, 523, 659, 784].forEach((f, i) => ton(c, 'square', f, f, t + i * 0.09, 0.1, 0.05));
      [523, 659, 784, 1047].forEach((f) => ton(c, 'triangle', f, f, t + 0.38, 0.7, 0.09));
      break;
    case 'couvercle':
      // le bouchon de la Réserve qui saute : un « pop » de liège et un souffle bref
      ton(c, 'sine', 180, 620, t, 0.06, 0.22);
      souffle(c, 'bandpass', 1800, t + 0.02, 0.12, 0.1);
      break;
    case 'fanal':
      // on allume le Fanal : une mèche qui prend, puis une note claire qui s’ouvre sur l’eau
      souffle(c, 'highpass', 3000, t, 0.18, 0.08);
      ton(c, 'sine', 330, 660, t + 0.08, 0.5, 0.12);
      break;
    case 'approche':
      // la lueur glisse sur l’eau : un souffle grave qui monte, d’autant plus haut que la rareté l’est (hauteur)
      souffle(c, 'lowpass', 500 + hauteur * 120, t, 0.9, 0.06);
      ton(c, 'sine', 220 * 2 ** (hauteur / 12), 440 * 2 ** (hauteur / 12), t, 0.9, 0.05);
      break;
    case 'revelation': {
      // la créature se dessine : un accord qui s’élargit avec la rareté (hauteur = 0, 1, 2 ou 3)
      const notes = [523, 659, 784, 1047, 1319].slice(0, 2 + hauteur);
      notes.forEach((f, i) => ton(c, 'triangle', f, f, t + i * 0.06, 0.5 + hauteur * 0.15, 0.08));
      if (hauteur >= 2) souffle(c, 'bandpass', 5000, t + 0.1, 0.6, 0.05);
      break;
    }
    case 'victoire':
      [523, 659, 784, 1047].forEach((f, i) => ton(c, 'triangle', f, f, t + i * 0.1, i === 3 ? 0.5 : 0.14, 0.16));
      break;
  }
}
