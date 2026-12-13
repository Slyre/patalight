import { finirCombat, plafondDeLaReserve, primeDeLEtape, remplirLaReserve, simulerCombat, type EtatDePartie } from '@patalight/coeur';
import { equilibrage, type CaseDeFormation } from '@patalight/donnees';
import { attendLeJoueur, etapeDeLaRoute, formations, graineDuCombat, ROUTE } from './route';

/**
 * Le calcul hors ligne (section 4.7). Le temps compté est le plus petit de
 * l’absence réelle et du plafond de la Réserve ; une horloge qui recule compte
 * pour zéro. Toutes les 5 minutes, la Réserve se remplit puis l’équipe tente
 * l’étape suivante par une simulation instantanée. Elle s’arrête après trois
 * échecs de suite, ou devant un Gardien, qui attend toujours le joueur ; la
 * Réserve, elle, continue de se remplir. Ce que rapportent ces combats tombe
 * dans la Réserve : on le récupère en la relevant.
 */

export const PAS_D_ABSENCE = 5 * 60 * 1000;
export const ECHECS_AVANT_ARRET = 3;

export interface ResumeDAbsence {
  /** Le temps compté, en millisecondes (absence plafonnée). */
  compte: number;
  /** L’absence réelle, en millisecondes. */
  reelle: number;
  franchiesAvant: number;
  franchiesApres: number;
  combats: number;
  victoires: number;
  /** Ce qui est entré dans la Réserve pendant l’absence. */
  lueur: number;
  cire: number;
  /** Les Cœurs de lueur : ceux des premières victoires (au compteur) et ceux que la Réserve a mûris (à relever). */
  coeurs: number;
  /** Pourquoi l’équipe a cessé d’avancer. */
  arret: 'gardien' | 'echecs' | 'fin' | 'temps';
}

export function calculerAbsence(partie: EtatDePartie, equipe: readonly CaseDeFormation[], reelle: number): { partie: EtatDePartie; resume: ResumeDAbsence } {
  const compte = Math.max(0, Math.min(Number.isFinite(reelle) ? reelle : 0, plafondDeLaReserve(partie.franchies) * 1000));
  const avant = partie;
  let etat = partie;
  let echecs = 0;
  let combats = 0;
  let victoires = 0;
  let arret: ResumeDAbsence['arret'] = 'temps';
  let tente = true;
  for (let t = PAS_D_ABSENCE; t <= compte; t += PAS_D_ABSENCE) {
    etat = remplirLaReserve(etat, PAS_D_ABSENCE, equilibrage.economie);
    if (!tente) continue;
    const etape = etat.franchies;
    if (etape >= ROUTE.length) {
      arret = 'fin';
      tente = false;
      continue;
    }
    if (attendLeJoueur(etat, etape)) {
      arret = 'gardien';
      tente = false;
      continue;
    }
    const { joueur, adversaire } = formations(etat, etape, equipe);
    const victoire = simulerCombat(joueur, adversaire, graineDuCombat(etat, etape)).vainqueur === 'joueur';
    const e = etapeDeLaRoute(etape);
    const apres = finirCombat(etat, etape, victoire, e.lueur, ROUTE.length, primeDeLEtape(etat, Boolean(e.gardien), equilibrage.economie));
    // les gains du combat vont dans la Réserve, pas dans les compteurs
    etat = {
      ...apres,
      lueur: etat.lueur,
      cire: etat.cire,
      reserve: { ...apres.reserve, lueur: apres.reserve.lueur + (apres.lueur - etat.lueur), cire: apres.reserve.cire + (apres.cire - etat.cire) },
    };
    combats += 1;
    if (victoire) {
      victoires += 1;
      echecs = 0;
    } else if (++echecs >= ECHECS_AVANT_ARRET) {
      arret = 'echecs';
      tente = false;
    }
  }
  // le reste, moins de 5 minutes, remplit encore la Réserve
  etat = remplirLaReserve(etat, compte % PAS_D_ABSENCE, equilibrage.economie);
  return {
    partie: etat,
    resume: {
      compte,
      reelle: Math.max(0, reelle),
      franchiesAvant: avant.franchies,
      franchiesApres: etat.franchies,
      combats,
      victoires,
      lueur: etat.reserve.lueur - avant.reserve.lueur,
      cire: etat.reserve.cire - avant.reserve.cire,
      // les primes, plus les Cœurs entiers qu’a mûris la Réserve
      coeurs: (etat.coeurs ?? 0) - (avant.coeurs ?? 0) + Math.floor((etat.reserve.coeurs ?? 0) + 1e-9) - Math.floor((avant.reserve.coeurs ?? 0) + 1e-9),
      arret,
    },
  };
}
