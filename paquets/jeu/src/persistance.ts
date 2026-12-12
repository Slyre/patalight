import { calculerAbsence } from './absence';
import { etat } from './etat';
import { absenceDepuis, depuisSauvegarde, lireSauvegarde, SauvegardeIllisible, versSauvegarde } from './sauvegarde';

/**
 * La sauvegarde dans le navigateur (section 9.4) : localStorage, écrite après
 * chaque action qui compte, toutes les 30 secondes et quand l'onglet passe en
 * arrière-plan. Au lancement, et au retour sur un onglet resté caché, l'écart
 * avec la dernière écriture passe au calcul hors ligne.
 *
 * Les adresses d'essai (?capture, ?etape, ?flamme, ?equipe, ?demo) jouent une
 * partie éphémère : rien n'est lu ni écrit, la vraie partie reste intacte.
 */

const CLE = 'patalight.sauvegarde';
const params = new URLSearchParams(window.location.search);
// ?sauvegarde force la vraie sauvegarde même avec ?capture (essais de la sauvegarde)
export const EPHEMERE = !params.has('sauvegarde') && ['capture', 'etape', 'flamme', 'equipe', 'demo'].some((p) => params.has(p));

/** Une absence plus courte ne mérite pas d'être racontée. */
const ABSENCE_A_RACONTER = 60 * 1000;

let creeLe: string | undefined;
let persistanceDemandee = false;

function stockage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/** Le temps passé loin du jeu nourrit la Réserve et fait avancer l'équipe. */
function revenirApres(ms: number): void {
  const { partie, resume } = calculerAbsence(etat.partie, etat.equipe, ms);
  etat.partie = partie;
  if (resume.reelle >= ABSENCE_A_RACONTER) etat.absence = resume;
}

export function chargerAuDemarrage(): void {
  if (EPHEMERE) return;
  const texte = stockage()?.getItem(CLE);
  if (!texte) return;
  try {
    const avant = (JSON.parse(texte) as { version?: number }).version;
    const s = lireSauvegarde(texte);
    creeLe = s.cree_le;
    Object.assign(etat, depuisSauvegarde(s));
    if (avant === 1) etat.alerte = 'Nouveau : l’Appel et le Registre. Cadeau de départ : 1 000 Cire, et 100 Cire pour le premier palier du Registre.';
    revenirApres(absenceDepuis(s, new Date()));
  } catch (e) {
    // une sauvegarde illisible n'est jamais effacée : on la met de côté et l'on repart de zéro
    stockage()?.setItem(`${CLE}.illisible.${Date.now()}`, texte);
    etat.alerte = e instanceof SauvegardeIllisible ? `Sauvegarde illisible (${e.message}) : mise de côté, nouvelle partie.` : 'Sauvegarde illisible : mise de côté, nouvelle partie.';
  }
}

export function sauver(): void {
  if (EPHEMERE) return;
  const maintenant = new Date();
  creeLe ??= maintenant.toISOString();
  try {
    stockage()?.setItem(CLE, JSON.stringify(versSauvegarde(etat, maintenant, creeLe)));
  } catch {
    // stockage plein ou refusé : la partie continue, la prochaine écriture réessaiera
  }
  if (!persistanceDemandee) {
    persistanceDemandee = true;
    // le navigateur ne videra pas ce stockage de lui-même, s'il l'accepte
    void navigator.storage?.persist?.().catch(() => false);
  }
}

let cacheLe: number | undefined;

export function demarrerLaSauvegardeAutomatique(): void {
  if (EPHEMERE) return;
  window.setInterval(sauver, 30_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      cacheLe = Date.now();
      sauver();
    } else if (cacheLe !== undefined) {
      // un onglet caché ne fait plus tourner le jeu : le temps perdu est compté au retour
      const ecart = Date.now() - cacheLe;
      cacheLe = undefined;
      if (ecart > 5000) {
        revenirApres(ecart);
        sauver();
      }
    }
  });
  window.addEventListener('pagehide', sauver);
}

/** Exporte la sauvegarde dans un fichier à garder (Réglages). */
export function exporter(): void {
  sauver();
  const contenu = JSON.stringify(versSauvegarde(etat, new Date(), creeLe), null, 2);
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
  lien.download = `patalight-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}

/**
 * Importe une sauvegarde depuis un fichier. Rend un message d'erreur lisible,
 * ou recharge la page sur la partie importée. L'ancienne partie est gardée de
 * côté, au cas où.
 */
export function importer(): Promise<string | undefined> {
  return new Promise((fin) => {
    const champ = document.createElement('input');
    champ.type = 'file';
    champ.accept = 'application/json,.json';
    champ.addEventListener('change', () => {
      const fichier = champ.files?.[0];
      if (!fichier) return fin(undefined);
      void fichier.text().then((texte) => {
        try {
          lireSauvegarde(texte);
        } catch (e) {
          return fin(e instanceof SauvegardeIllisible ? e.message : 'fichier illisible');
        }
        const ancienne = stockage()?.getItem(CLE);
        if (ancienne) stockage()?.setItem(`${CLE}.avant-import.${Date.now()}`, ancienne);
        stockage()?.setItem(CLE, texte);
        window.location.reload();
        fin(undefined);
      });
    });
    champ.click();
  });
}
