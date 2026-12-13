import { finirCombat, lueurParMinuteDeLaPartie, monterLaFlamme, nouvellePartie, peutMonterLaFlamme, primeDeLEtape, simulerCombat, type EtatDePartie } from '@patalight/coeur';
import { equilibrage, equipeDeDepart, type CaseDeFormation } from '@patalight/donnees';
import { etapeAutomatique, etapeDeLaRoute, formations, graineDuCombat, ROUTE } from '../../jeu/src/route';
import { placesDEquipe } from '../../jeu/src/deblocages';

/**
 * Le parcours de la Route (étape K) : un joueur simulé joue en ligne, avec
 * « Enchaîner », à vitesse ×2, et ravive la Flamme dès qu’il le peut. Devant
 * chaque nouvelle étape il choisit, parmi quelques équipes plausibles, celle
 * qui gagne le plus souvent : un joueur qui lit l’élément dominant.
 *
 * Le temps compte la durée des combats (0,65 s par action, divisée par la
 * vitesse) et les trois secondes d’attente entre deux combats ; la Lueur
 * s’écoule pendant ce temps au rythme de la section 4.7.
 */

const A = 'avant';
const R = 'arriere';
/** Des équipes qu’un joueur composerait avec les onze créatures des lots 1 et 2. */
export const EQUIPES_PLAUSIBLES: Record<string, CaseDeFormation[]> = {
  depart: equipeDeDepart,
  onde: [['rempart', A, 0], ['flammeche', A, 2], ['givre', R, 0], ['azur', R, 1], ['maree', R, 2]],
  foudre: [['rempart', A, 0], ['prisme', A, 2], ['aigle', R, 0], ['cobra', R, 1], ['maree', R, 2]],
  braise: [['flammeche', A, 0], ['rubis', A, 2], ['braise', R, 0], ['aigle', R, 1], ['azur', R, 2]],
  ombres: [['mante', A, 0], ['rubis', A, 2], ['braise', R, 0], ['rempart', A, 1], ['azur', R, 2]],
  mechas: [['prisme', A, 0], ['rempart', A, 2], ['aigle', R, 0], ['cobra', R, 1], ['maree', R, 2]],
};

export interface PassageDEtape {
  etape: number;
  numero: string;
  nom: string;
  /** Minutes de jeu au moment de la première victoire. */
  minutes: number;
  flamme: number;
  /** Combats livrés sur cette étape avant de la gagner. */
  essais: number;
  equipe: string;
}

const SECONDES_PAR_ACTION = 0.65;
const ATTENTE = 3;

/** Les sous-équipes de k créatures, avec au moins une créature devant. */
export function sousEquipes(equipe: readonly CaseDeFormation[], k: number): CaseDeFormation[][] {
  if (equipe.length <= k) return [[...equipe]];
  const res: CaseDeFormation[][] = [];
  const rec = (debut: number, pris: CaseDeFormation[]) => {
    if (pris.length === k) {
      if (pris.some(([, c]) => c === 'avant')) res.push([...pris]);
      return;
    }
    for (let i = debut; i < equipe.length; i++) rec(i + 1, [...pris, equipe[i]!]);
  };
  rec(0, []);
  return res;
}

export function tauxDeVictoire(etat: EtatDePartie, etape: number, equipe: readonly CaseDeFormation[], combats = 12): number {
  let v = 0;
  for (let g = 1; g <= combats; g++) {
    const { joueur, adversaire } = formations(etat, etape, equipe);
    if (simulerCombat(joueur, adversaire, 77 * g + etape).vainqueur === 'joueur') v++;
  }
  return v / combats;
}

export function parcourir(options: { vitesse?: number; heuresMax?: number; equipes?: Record<string, CaseDeFormation[]> } = {}): PassageDEtape[] {
  const vitesse = options.vitesse ?? 2;
  const equipes = options.equipes ?? EQUIPES_PLAUSIBLES;
  const eco = equilibrage.economie;
  let etat = nouvellePartie();
  let secondes = 0;
  let reculs = 0;
  let choix: { pour: number; flamme: number; nom: string; equipe: CaseDeFormation[] } = { pour: -1, flamme: 0, nom: 'depart', equipe: [] };
  const passages: PassageDEtape[] = [];
  const essais = new Map<number, number>();
  while (etat.franchies < ROUTE.length && secondes < (options.heuresMax ?? 24) * 3600) {
    while (peutMonterLaFlamme(etat, eco)) etat = monterLaFlamme(etat, eco);
    const etape = etapeAutomatique(etat, reculs);
    // devant une nouvelle étape, ou quand la Flamme a monté, le joueur revoit son équipe
    if (choix.pour !== etape || choix.flamme !== etat.flamme) {
      let meilleur = { nom: 'depart', taux: -1, equipe: [] as CaseDeFormation[] };
      for (const [nom, eq] of Object.entries(equipes)) {
        // avec moins de cinq places, le joueur prend le meilleur sous-ensemble de l’équipe
        for (const sous of sousEquipes(eq, placesDEquipe(etat.franchies))) {
          const t = tauxDeVictoire(etat, etape, sous);
          if (t > meilleur.taux) meilleur = { nom, taux: t, equipe: sous };
        }
      }
      choix = { pour: etape, flamme: etat.flamme, nom: meilleur.nom, equipe: meilleur.equipe };
    }
    const { joueur, adversaire } = formations(etat, etape, choix.equipe);
    const r = simulerCombat(joueur, adversaire, graineDuCombat(etat, etape));
    const duree = (r.actions * SECONDES_PAR_ACTION) / vitesse + ATTENTE;
    secondes += duree;
    etat = { ...etat, lueur: etat.lueur + (lueurParMinuteDeLaPartie(etat, eco) * duree) / 60 };
    const victoire = r.vainqueur === 'joueur';
    essais.set(etape, (essais.get(etape) ?? 0) + 1);
    const e = etapeDeLaRoute(etape);
    const nouvelle = victoire && etape === etat.franchies;
    etat = finirCombat(etat, etape, victoire, e.lueur, ROUTE.length, primeDeLEtape(etat, Boolean(e.gardien), eco));
    if (nouvelle) passages.push({ etape, numero: e.numero, nom: e.nom, minutes: secondes / 60, flamme: etat.flamme, essais: essais.get(etape)!, equipe: choix.nom });
    reculs = victoire ? 0 : Math.min(reculs + 1, 3);
  }
  return passages;
}

export function rapportDeParcours(passages: PassageDEtape[]): string {
  const h = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`);
  const lignes = passages.map((p) => `${p.numero.padEnd(5)} ${p.nom.padEnd(28)} ${h(p.minutes).padStart(8)}  Flamme ${String(p.flamme).padStart(2)}  ${String(p.essais).padStart(3)} essai(s)  ${p.equipe}`);
  return lignes.join('\n');
}
