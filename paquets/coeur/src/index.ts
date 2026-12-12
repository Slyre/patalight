/**
 * Le cœur : les règles du jeu, sans affichage.
 * Rien ici ne touche au navigateur, à Phaser ni à Node : le monster tamer
 * reprendra ce paquet tel quel. Le moteur de combat suit la section 4.6 du plan.
 */
export { creerAleatoire, graineDe } from './aleatoire';
export type { Aleatoire } from './aleatoire';
export { coutDeLaFlamme, lueurParMinute, puissance, statsAuNiveau } from './formules';
export type { Rarete, ReglesDeStats, ReglesEconomie, Stats } from './formules';
export { avantageElementaire, BRELOQUES, degatsDeBase, EFFETS_DES_BRELOQUES, GARDIEN, MECANIQUES, REGLES_DE_COMBAT, simulerCombat, TOUTES_LES_BRELOQUES } from './combat';
export type {
  Action,
  Breloque,
  Camp,
  Capacite,
  Cible,
  Colonne,
  Effet,
  Element,
  Evenement,
  Famille,
  FicheDeCombat,
  MecaniqueDeGardien,
  Passif,
  Placement,
  Portee,
  ResultatDeCombat,
  Role,
  Statut,
  Temperament,
} from './combat';
export { APPEL, appeler, appelsVierges, eclatsJusquACinq, paliersAtteints, eveiller, garantiesActives, peutEveiller, possessionNeuve, prochainesGaranties, RARETES, tauxAvecGaranties, tauxEffectifs } from './appel';
export type { CreatureAppelable, EtatDesAppels, Possession, Revelation, Variante } from './appel';
export { BRELOQUES_DES_GARDIENS, breloquesLibres, gagnerBreloque, porterBreloque, BONUS_PAR_PALIER, choisirLApparence, COEURS_DE_PRIME, EVOLUTION, evoluer, manquePourEvoluer, stadeDe, lueurParMinuteDeLaPartie, CADEAU_DE_DEPART, eveillerDansLaPartie, lancerLAppel, peutAppeler, prixDeLAppel, etapeJouable, finirCombat, plafondDeLaReserve, primeDeLEtape, releverLaReserve, remplirLaReserve, RESERVE, reserveVide, lueurEcoulee, monterLaFlamme, nouvellePartie, peutMonterLaFlamme, prixDeLaFlamme } from './partie';
export type { EtatDePartie, Reserve } from './partie';
export { lireSynergies, palierDe, puissanceDEquipe, SYNERGIES } from './synergies';
export type { CleDeSynergie, DefinitionDeSynergie, MembreAvecStats, MembreDeSynergie, SynergieLue } from './synergies';
