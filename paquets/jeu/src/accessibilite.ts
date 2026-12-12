/**
 * Le système demande-t-il moins de mouvement ? Dans un module sans dépendance,
 * pour que tous les écrans et les aides de dessin le lisent sans import circulaire.
 * Les Réglages peuvent forcer le choix (« oui » ou « non ») ; il s'applique au lancement suivant.
 */
export const CLE_DU_MOUVEMENT = 'patalight.mouvement';
export type ChoixDuMouvement = 'systeme' | 'oui' | 'non';

export function choixDuMouvement(): ChoixDuMouvement {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(CLE_DU_MOUVEMENT) : null;
    return v === 'oui' || v === 'non' ? v : 'systeme';
  } catch {
    return 'systeme';
  }
}

const systeme = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const choix = choixDuMouvement();
export const MOUVEMENT_REDUIT = choix === 'systeme' ? systeme : choix === 'oui';
