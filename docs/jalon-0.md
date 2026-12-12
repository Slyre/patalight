# Jalon 0 : le banc d'essai

Les essais disent ce que Nano Banana 3 tient vraiment, avant de produire le premier lot. Les prompts à lancer, avec ce qu'il faut joindre, sont dans l'onglet « Jalon 0 » du plan : <https://claude.ai/artifact/LRS98TsnQCakmEjjUogkkq#7bd4838b-752f>. Ils sont aussi dans `docs/prompts`.

Gemini traite toutes les créatures d'un coup : chaque prompt porte sur la planche entière des 24, en 6 colonnes sur 4 rangées, une rangée par lot. Lance A seul, dans sa propre conversation ; puis B à F à la suite, dans une même conversation. Les prompts par lot et par créature restent dans l'onglet « Bestiaire », en repli.

La règle des yeux vaut pour chaque image : on ne voit jamais les yeux d'un être vivant (Follets armurés, Ombrelins) ; objets, constructions et machines peuvent en avoir. Les dix familles ont été choisies sur `ressources/brut/familles-2.png`, avec le prompt `docs/prompts/00-familles.txt`.

Télécharge toujours le PNG d'origine : une capture d'écran perd la transparence et la grille.

## Ce que les mesures ont tranché

| Question | Réponse | D'après |
| --- | --- | --- |
| Le modèle fait-il du vrai pixel art ? | Oui : grille régulière, plus de 98 % des cases d'une seule couleur | Les deux sprites du n° 3 |
| Suit-il la grille demandée ? | Non : il choisit la sienne, 128 cases puis 80. L'outil la lit et pose la créature sur la toile de 128 | Les deux sprites du n° 3 |
| Tient-il la palette ? | Oui, si les couleurs sont écrites en codes hex dans le prompt : 99,5 % des cases, contre 41 % avec le seul nuancier joint | Le prompt C bis |
| Tient-il un style strict ? | Oui : aplats, contour fermé, ni fumée ni halo, quand chaque règle est écrite | Le prompt C bis |
| Format de toile | 128 × 128, la créature dans le carré central de 96 | Validé le 9 décembre 2026 |
| Règle des visages | Les sprites d'essai du n° 3, une tortue, sont écartés : on repart de la bible A | 9 décembre 2026 |
| Familles | Dix familles retenues sur la planche de recherche ; dix-neuf créatures à yeux, cinq êtres vivants aux yeux cachés. Bible à refaire avec six créatures de ces familles | 9 décembre 2026 |
| Mise au propre | Gemini ne convertit pas une planche entière en pixel art (6 à 66 % de netteté). L'outil `pixeliser` fait la conversion : les 24 créatures passent, 16 couleurs au plus, toutes dans Veille 48 | 9 décembre 2026 |
| Regard des objets | Yeux de style anime, vifs et décidés : les grands yeux ronds de la bible 3 faisaient trop gentils. Retouche A bis pour garder le reste de la bible | 9 décembre 2026 |

## Ce qui reste à mesurer

| N° | Essai | Prompt | Outil |
| --- | --- | --- | --- |
| 2 | Planche 6×4 des 24 créatures, avec grille d'alignement | B, puis C | `planche` |
| 3 | Règle des yeux tenue sur les cinq êtres vivants | B, C | À l'œil, case par case |
| 4 | Découpage en calques, cinq planches | D | `calques`, à écrire |
| 5 | Yeux des dix-neuf créatures qui en ont | F | `masque`, à écrire |
| 6 | Planche d'icônes 6×6 | G | `planche` |
| 7 | Décor 16:9, puis calques | H | `calques` |
| 8 | Plusieurs planches par prompt | B | Aucun : à noter |

## Mesurer la planche

Range la planche propre de C dans `ressources/brut/propre.png`, puis :

```sh
npm run outil -- planche ressources/brut/propre.png --noms 3,6,7,10,16,17,2,8,14,18,21,23,1,5,9,12,20,24,4,11,13,15,19,22
```

Pour chaque créature, le verdict tient à deux lignes : « Netteté » (95 % au moins) et « Cadrage » (96 × 96 pixels au plus). Le résumé final liste les cases refusées. Les sorties sont dans `ressources/propre/propre`.

Pour un sprite seul : `npm run outil -- nettoyer ressources/brut/exemple-synthese.png`, puis ouvre `ressources/propre/exemple-synthese.trame.png` : la trame détectée est en magenta, et les cases impures en rouge.

## Ce qui n'est pas encore outillé

Les outils `calques` et `masque` arrivent avec les images qu'ils mesurent. La police bitmap attend aussi : il faut d'abord télécharger m5x7 et m6x11 chez leur auteur, Daniel Linssen, et les poser dans `ressources/polices`.

- m5x7 : <https://managore.itch.io/m5x7>
- m6x11 : <https://managore.itch.io/m6x11>
