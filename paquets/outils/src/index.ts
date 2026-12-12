/** Les outils de fabrication des images, utilisables aussi comme bibliothèque. */
export { cadreCentral, coteParDefaut, grilleDAlignement } from './alignement';
export { depuisHex, ecartCanal, ecartLab, indexerPalette, plusProche, versHex, versOklab } from './couleur';
export type { CouleurDePalette, PaletteIndexee } from './couleur';
export { detecterAxe, detecterGrille, profilDesAretes } from './grille';
export type { AxeDeGrille, Grille } from './grille';
export { agrandir, creerImage, ecrirePng, identiques, lirePng } from './image';
export type { Image } from './image';
export { nettoyer } from './nettoyer';
export type { Mesures, Nettoyage, OptionsDeNettoyage } from './nettoyer';
export { rapport } from './rapport';
export { couperPlanche, nettoyerPlanche, rogner } from './planche';
export { pixeliser } from './pixeliser';
export type { MesuresDePixelisation, OptionsDePixelisation, Pixelisation } from './pixeliser';
