/**
 * Le système demande-t-il moins de mouvement ? Dans un module sans dépendance,
 * pour que tous les écrans et les aides de dessin le lisent sans import circulaire.
 * Les Réglages peuvent forcer le choix (« oui » ou « non ») ; il s’applique tout de suite (liaison vivante).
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

const systeme = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const effectif = (c: ChoixDuMouvement) => (c === 'systeme' ? systeme() : c === 'oui');
/** Lu au moment de chaque animation : un changement dans les Réglages vaut pour la suite, sans recharger. */
export let MOUVEMENT_REDUIT = effectif(choixDuMouvement());

/** Retient le choix et l’applique tout de suite. */
export function choisirLeMouvement(c: ChoixDuMouvement): void {
  try {
    if (c === 'systeme') localStorage.removeItem(CLE_DU_MOUVEMENT);
    else localStorage.setItem(CLE_DU_MOUVEMENT, c);
  } catch {
    /* stockage refusé : le choix ne tiendra que jusqu’au rechargement */
  }
  MOUVEMENT_REDUIT = effectif(c);
}
