# Patalight

Idle auto-battler de collection : on réunit de petites créatures porteuses de lumière, on compose une escouade de cinq, et le jeu combat seul, y compris hors ligne. Projet personnel : **rien de payant, jamais** — aucun achat, aucune monnaie réelle, aucun tirage payant, aucune publicité, aucune clé d'API pour jouer.

Le plan du jeu fait référence : <https://claude.ai/artifact/LRS98TsnQCakmEjjUogkkq>.

**Jouer en ligne** : <https://slyre.github.io/patalight/> — le jeu est construit et publié à chaque envoi sur `main` (`.github/workflows/pages.yml`).

![Le défi de la semaine sur la Route](docs/patalight-defi.png)

## Ce qu'il y a dans le jeu

- **16 lignées, 48 créatures** en trois familles : Follets et Ombres (êtres vivants, sans yeux visibles), Méchas (yeux de robot). Chaque forme a sa spéciale animée ; au stade 3, une Apogée qui couvre le terrain.
- **La Route des Phares** : trois chapitres de dix étapes (lande, marais, forêt de champignons), un Gardien à mécanique propre au bout de chacun.
- **Combat automatique déterministe** : un journal d'événements rejoué à l'écran, le même moteur pour le combat affiché, le calcul hors ligne et le simulateur d'équilibrage.
- **L'Appel** : taux et garanties affichés en permanence ; variantes rares (Autre-lueur, Prisme) qui ne changent que l'apparence ; Phares d'élément après le dernier Gardien.
- **La progression** : la Flamme (niveau partagé), l'Éveil (Éclats des doublons), l'évolution (Flamme et Cœurs de lueur), le Registre et ses paliers, huit breloques, le défi de la semaine.
- **Hors ligne** : la Réserve se remplit (Lueur, Cire, Cœurs) et l'équipe tente seule les étapes suivantes ; les Gardiens attendent toujours le joueur.
- **Application installable** (PWA), jouable sans connexion une fois chargée ; sauvegarde locale, export et import en fichier.
- **Accessibilité** : tout se joue au clavier, un lecteur d'écran suit chaque écran, le mouvement réduit est respecté (ou forcé dans les Réglages).

## Jouer

| Écran | Touches |
| --- | --- |
| Partout | 1 à 4 : onglets · R : Réglages (N : nouvelle partie) · H : aide · Échap : fermer une fenêtre |
| Route | Entrée : combattre · F : raviver la Flamme · V : relever la Réserve · flèches : étape · Espace : enchaîner · D : défi de la semaine |
| Combat | Échap : passer à l'issue · Espace : vitesse (×2 dès l'étape 1-3) |
| Équipe | flèches et Entrée : placer · C : choisir dans le Registre |
| Appel | A : un Appel · D : dix Appels · Échap : tout révéler · T : taux · P : Phare d'élément |
| Registre | flèches, Entrée : fiche · E : éveiller · G : évoluer (grandir) · B : breloque · V : apparence · Tab : filtres |

Les sons sont fabriqués par le navigateur (aucun fichier audio) ; il n'y a pas de musique.

**Installer et sauvegarder.** Le jeu construit s'installe comme une application (menu du navigateur, « Installer » ou « Sur l'écran d'accueil ») et se relance ensuite sans connexion ; une mise à jour s'installe en arrière-plan et prend la main au lancement suivant. La partie est gardée dans le navigateur ; les Réglages (R) l'exportent dans un fichier et l'importent. Sur iPhone, l'application installée a son propre stockage, distinct de celui de Safari : exporte ta partie avant d'installer, puis importe-la dans l'application.

## Démarrer

Il faut Node 22 ou plus récent.

```sh
npm install
npm run dev          # le jeu dans le navigateur, rechargé à chaque modification
npm test             # tous les tests
npm run typecheck    # le typage strict de chaque paquet
npm run build        # le jeu construit, dans paquets/jeu/dist (fichiers statiques, à poser n'importe où)
npm run preview      # sert le jeu construit
npm run -s outil -- simuler --stade 2   # l'équilibrage : chaque créature doit gagner entre 42 et 60 %
npm run -s outil -- sortie --stade 1 --flamme 30 --graine 7   # le critère W : la meilleure équipe a-t-elle un contre ?
```

Adresses utiles en développement : `?capture` (horloge pilotable, aucune sauvegarde), `?scene=atelier` (l'Atelier des créatures), `?etape=N&flamme=F&equipe=a,b,c` (partie d’essai), `?vitrine` (tout est ouvert : Route finie, Flamme 60, variantes, breloques, 999 Cœurs pour faire évoluer ; rien n’est sauvegardé).

## Les paquets

| Paquet | Contenu | Dépend de |
| --- | --- | --- |
| `paquets/coeur` | Les règles, sans affichage : combat déterministe, économie, Réserve et hors ligne, Appel et garanties, Éveil, évolution, breloques. | Rien : ni navigateur, ni Phaser, ni Node |
| `paquets/donnees` | Créatures, formes, squelettes de calques, chapitres, palette Veille 48, équilibrage, en JSON validé par Zod. | Rien |
| `paquets/jeu` | Phaser 4 et Vite : Route, Combat, Équipe, Appel, Registre, Réglages ; sauvegarde ; défi de la semaine ; service hors ligne. | `coeur`, `donnees` |
| `paquets/outils` | La ligne de commande : simulateur, mesures des formes, découpe des planches de Gemini. | `coeur`, `donnees` |

Le typage de `coeur` et de `donnees` n'inclut ni le DOM ni Node : un appel au navigateur dans les règles du jeu ne compile pas. Les images viennent de Gemini, par conversations entières (`ressources/brut/conversation-*`, avec leurs prompts et un manifeste), et sont intégrées par les scripts de `outils/` sans retouche à la main.

## Les outils

```sh
npm run outil -- aide
npm run outil -- planche ressources/brut/propre.png --noms 3,6,7,10,16,17,2,8,14,18,21,23,1,5,9,12,20,24,4,11,13,15,19,22
npm run outil -- nettoyer ressources/brut/exemple-synthese.png
npm run outil -- grille 6x4
npm run outil -- cadre 128
```

### nettoyer

Ramène un sprite sorti de Nano Banana 3 à ses pixels logiques, puis le pose sur la toile de 128 du jeu :

1. lit la grille que le modèle a choisie : il en change d'une image à l'autre, quoi que dise le prompt (128 cases sur le premier essai, 80 sur le deuxième) ;
2. garde la couleur majoritaire de chaque case ;
3. rend l'alpha binaire (tout ce qui est sous 16 devient transparent) et efface le magenta d'un gabarit oublié ;
4. ramène chaque couleur à la plus proche de Veille 48, puis limite l'image à 16 couleurs, sans jamais fusionner le contour ni le blanc des reflets ;
5. pose la créature sur une toile de 128×128, centrée, le bas sur la ligne 111 : tous les sprites partagent la même ligne de sol ;
6. mesure tout ce qu'il a fait, et refuse l'image si la grille n'est pas nette ou si la créature dépasse 96 × 96 pixels.

Il écrit dans `ressources/propre` :

| Fichier | Contenu |
| --- | --- |
| `<nom>.png` | La créature sur sa toile de 128×128, prête pour le jeu |
| `<nom>.x8.png` | La même, agrandie huit fois pour la regarder |
| `<nom>.trame.png` | L'image d'origine avec la trame détectée en magenta et les cases impures en rouge |
| `<nom>.mesures.json` | Toutes les mesures, à archiver avec l'image |

Lire le rapport :

| Ligne | Ce qu'elle dit | Repère |
| --- | --- | --- |
| Grille | La grille du modèle, en cases, et son pas en pixels | 80 cases au pas de 25,6 px au deuxième essai |
| Netteté | La part des cases dessinées qui sont d'une seule couleur. C'est elle qui fait accepter ou refuser l'image. | 95 % au moins |
| Aux frontières | La même mesure sur les seules cases qui touchent une autre couleur : une trame mal posée s'y voit bien avant les aplats. | Indicatif |
| Palette | La part des cases déjà dans Veille 48 avant correction, à 16 niveaux près par canal. | 90 % visés |
| Contour | La part des pixels du bord qui ont la couleur du contour, `#0e0d1c`. | Proche de 100 % |
| Cadrage | La taille de la créature en pixels du jeu, et sa place sur la toile | 96 × 96 au plus |

Sur une centaine d'images de synthèse dégradées exprès, toutes celles qui atteignaient 95 % de netteté ont été rendues exactes au pixel près ; la plus nette des images fautives était à 94 %. Le seuil reste à confirmer sur de vraies sorties du modèle.

Options utiles : `--grille 128` pour imposer une grille, `--toile 0` pour garder la taille de la grille, `--rampes terre,pierre,braise` pour limiter la palette à quelques rampes, `--sans-palette`, `--couleurs 0`, `--seuil 90`.

### planche

Découpe une planche entière, rendue par Nano Banana 3 en un seul prompt, et passe chaque case dans `nettoyer`. La planche des 24 créatures a 6 colonnes sur 4 rangées, une rangée par lot ; c'est la grille par défaut.

- `--noms` : les numéros des créatures, dans l'ordre de lecture des cases. Sans lui, les cases s'appellent `c01`, `c02`…
- `--grille 3x2` : pour une planche d'un seul lot.
- `--sortie` : le dossier des sorties, par défaut `ressources/propre/<nom de la planche>`.
- `--toile`, `--zone`, `--couleurs`, `--seuil` : passés à `nettoyer`.

Les cases vides sont sautées. Une case refusée n'arrête pas les autres : le résumé dit lesquelles reprendre. Chaque créature donne `nXX.png`, `nXX.x8.png` et `nXX.mesures.json`.

### pixeliser

Quand Gemini rend une planche en illustration lisse au lieu de vrai pixel art (c'est le cas de la mise au propre du 9 décembre), la conversion se fait ici :

1. la créature est cadrée, puis réduite à 92 pixels sur son plus grand côté, par moyenne de surface ;
2. chaque pixel prend la couleur la plus proche de Veille 48, puis la créature est limitée à 16 couleurs, contour compris, sans jamais fusionner le blanc des reflets ;
3. les îlots détachés du corps (étincelles, pollen, gouttes) sont effacés ;
4. un contour d'un pixel en `#0e0d1c` l'entoure, et elle est posée sur la toile de 128, le bas sur la ligne 111.

```sh
npm run outil -- pixeliser ressources/brut/propre.png --noms 3,6,7,10,16,17,2,8,14,18,21,23,1,5,9,12,20,24,4,11,13,15,19,22
```

Il écrit dans `ressources/propre/<planche>-pixel` une image par créature (`nXX.png`, `nXX.x8.png`, `nXX.mesures.json`) et `apercu.png`, la planche entière agrandie deux fois. Options : `--cote 92`, `--couleurs 16`, `--grille 6x4`, `--sortie`.

### grille

Crée une grille d'alignement à joindre à un prompt de planche : des cases vides séparées par des traits magenta, sur fond transparent. Le magenta n'est pas dans la palette : un trait oublié par le modèle se repère tout de suite. Les grilles du plan sont déjà dans `ressources/grilles`.

### cadre

Crée le gabarit d'une toile : un cadre magenta autour de la zone centrale où la créature doit tenir. `cadre-128.png`, joint au prompt de mise au propre, est déjà dans `ressources/grilles`.

## Les images

| Dossier | Contenu |
| --- | --- |
| `ressources/brut` | Les images telles que Gemini les donne. On les archive : sans graine, on ne saura pas les refaire. `exemple-synthese.png` est une image de synthèse, pour essayer l'outil. |
| `ressources/propre` | Les sorties des outils |
| `ressources/grilles` | Les grilles d'alignement et les trames de pixels à joindre aux prompts |
| `docs/prompts` | Les prompts du jalon 0, dans leur dernière version : une planche entière par prompt. Les prompts par lot, en repli, sont dans `docs/prompts/repli`. |

## Conventions

- Le vocabulaire du jeu est en français, sans accent dans les identifiants et dans les clés JSON : `coeur`, `donnees`, `nettoyer`.
- Tout le hasard passe par `creerAleatoire` : à graine égale, un calcul redonne le même résultat.
- Les constantes d'équilibrage vivent dans `paquets/donnees/equilibrage.json`, jamais dans le code.
