import { avantageElementaire, lireSynergies, type Element } from '@patalight/coeur';
import { creatures, type CaseDeFormation } from '@patalight/donnees';
import { exposees } from './equipe';

const ELEMENTS: Element[] = ['braise', 'onde', 'seve', 'foudre'];
const NOM: Record<string, string> = { braise: 'Braise', onde: 'Onde', seve: 'Sève', foudre: 'Foudre', follets: 'Follets', mechas: 'Méchas', ombres: 'Ombres' };
/** L'article devant le nom d'un élément : « l'Onde », « la Braise ». */
const avecArticle = (e: string) => (e === 'onde' ? 'l’Onde' : `la ${NOM[e]}`);

export interface Conseil {
  /** Ce qu'on dit au joueur, en une phrase. */
  texte: string;
  /** Le levier : recomposer (ouvre l'Équipe), appeler une créature (ouvre l'Appel) ou raviver la Flamme. */
  levier: 'equipe' | 'appel' | 'flamme';
}

const donnees = (id: string) => creatures.find((c) => c.id === id)!;

/**
 * Le conseil après une défaite (section 4.7) : le levier le plus prometteur,
 * dans cet ordre. Un élément fort contre l'adversaire qu'on n'aligne pas
 * encore ; un palier de synergie à une créature près ; une créature de
 * l'arrière exposée ; l'Appel, si la créature forte manque à la collection et
 * que la Cire le paie ; sinon, raviver la Flamme.
 */
export function conseilApresDefaite(
  equipe: readonly CaseDeFormation[],
  adversaires: readonly CaseDeFormation[],
  possedees: readonly string[] = creatures.map((c) => c.id),
  /** La Cire paie-t-elle un Appel ? Alors l'Appel devient un levier quand la bonne créature manque. */
  appelPossible = false,
): Conseil {
  const dans = new Set(equipe.map(([id]) => id));
  const reserve = possedees.filter((id) => !dans.has(id));

  // 1. l'élément dominant de l'adversaire, et celui qui le bat
  const compte = new Map<string, number>();
  for (const [id] of adversaires) compte.set(donnees(id).element, (compte.get(donnees(id).element) ?? 0) + 1);
  const [dominant, n] = [...compte.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  if (dominant && n >= 2) {
    const fort = ELEMENTS.find((e) => avantageElementaire(e, dominant as Element) > 1)!;
    const alignes = equipe.filter(([id]) => donnees(id).element === fort).length;
    if (alignes < 2 && reserve.some((id) => donnees(id).element === fort))
      return { texte: `Les ennemis sont surtout de ${NOM[dominant]} : ${avecArticle(fort)} est forte contre eux.`, levier: 'equipe' };
  }

  // 2. un palier de synergie à une créature près, qu'une créature de la réserve compléterait
  const membres = (ids: readonly string[]) => ids.map((id) => ({ id, element: donnees(id).element, famille: donnees(id).famille }));
  const lues = lireSynergies(membres(equipe.map(([id]) => id)));
  for (const s of lues) {
    if (s.manque !== 1 || s.membres.length === 0) continue;
    const candidat = reserve.find((id) => (s.axe === 'element' ? donnees(id).element : donnees(id).famille) === s.cle);
    if (candidat) return { texte: `Une créature de plus allumerait le palier ${s.palier === 1 ? 4 : 2} de ${NOM[s.cle]} : essaie ${donnees(candidat).nom}.`, levier: 'equipe' };
  }

  // 3. une créature de l'arrière sans Abri
  // seulement si une créature hors de l'équipe peut venir la couvrir (avec trois créatures pour six cases, on ne couvre
  // qu'une rangée : le conseil serait impossible à suivre — audit)
  const exposee = exposees(equipe)[0];
  if (exposee && reserve.length > 0) return { texte: `${donnees(exposee).nom} est exposée à l’arrière : mets une créature dans la colonne Avant, sur sa rangée.`, levier: 'equipe' };

  // 4. l'élément fort manque à la collection : l'Appel, en avant-dernier recours (jamais avant ce qu'on peut faire avec ce qu'on a)
  if (dominant && n >= 2 && appelPossible) {
    const fort = ELEMENTS.find((e) => avantageElementaire(e, dominant as Element) > 1)!;
    const alignes = equipe.filter(([id]) => donnees(id).element === fort).length;
    if (alignes < 2 && !reserve.some((id) => donnees(id).element === fort) && creatures.some((c) => c.element === fort && !possedees.includes(c.id)))
      return { texte: `Les ennemis sont surtout de ${NOM[dominant]} : ${avecArticle(fort)} est forte contre eux, et l’Appel peut t’en amener.`, levier: 'appel' };
  }

  // 5. sinon : la Flamme
  return { texte: 'Ton équipe tient la route : ravive la Flamme pour gagner en force.', levier: 'flamme' };
}
