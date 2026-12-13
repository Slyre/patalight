/**
 * Les outils de Patalight, en ligne de commande.
 *
 *   npm run outil -- nettoyer ressources/brut/n03.png
 *   npm run outil -- grille 3x2
 */
import { writeFileSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { creatures, veille48 } from '@patalight/donnees';
import { rapportDeSortie, tournoiDeSortie } from './critere-w';
import { cadreCentral, coteParDefaut, grilleDAlignement } from './alignement';
import { indexerPalette } from './couleur';
import { agrandir, ecrirePng, lirePng } from './image';
import { nettoyer } from './nettoyer';
import { couperPlanche, nettoyerPlanche } from './planche';
import { pixeliser } from './pixeliser';
import { creerImage } from './image';
import { rapport } from './rapport';
import { rapportDeSimulation, simuler } from './simuler';
import { mesurerLesRenforts, rapportDesRenforts } from './eveil';
import { parcourir, rapportDeParcours } from './parcours';
import { pixeliserLesStades } from './stades';
import { mesurerLesFormes } from './formes';

const AIDE = `Outils de Patalight

  nettoyer <image.png> [...]   Ramène un sprite de Nano Banana 3 à ses pixels logiques
      --grille auto | 128 | 96x48 grille du dessin, en cases (défaut : auto, celle du modèle)
      --toile 128                 pose la créature sur une toile de ce côté (défaut : 128 ; 0 = aucune)
      --zone 96                   refuse une créature plus grande que ce côté (défaut : 96)
      --sortie <dossier>          où écrire (défaut : ressources/propre)
      --rampes terre,braise       limite la palette à ces rampes, plus le contour et le blanc
      --sans-palette              garde les couleurs d’origine
      --couleurs <n>              nombre de couleurs au plus (défaut : 16 ; 0 = sans limite)
      --seuil <pourcent>          netteté de grille exigée (défaut : 95)
      --sans-diagnostic           n’écrit ni l’image de trame ni l’aperçu agrandi
    Écrit <nom>.png, <nom>.x8.png (aperçu), <nom>.trame.png (trame détectée, cases
    impures en rouge) et <nom>.mesures.json. Sort en erreur si une image est refusée.

  planche <image.png> [...]    Découpe une planche en cases et nettoie chaque créature
      --grille 6x4                cases de la planche (défaut : 6x4, le bestiaire entier)
      --noms 3,6,7,…              numéros d’emplacement des cases, dans l’ordre de lecture
      --sortie <dossier>          où écrire (défaut : ressources/propre/<nom de la planche>)
      et les options de nettoyer : --toile, --zone, --rampes, --couleurs, --seuil
    Écrit une image par case, nommée n03.png, n06.png… avec --noms, sinon case-01.png…

  formes                       Écrit paquets/jeu/src/mesures-formes.ts : tailles, yeux, lueur et effet des formes évoluées
  stades                       Pixelise les 48 stades des 16 lignées à l’échelle de chaque lignée
      (après python3 outils/kit-lanterne/sprites_stades.py) ; écrit ressources/propre/stades
  pixeliser <image.png> [...]  Découpe une planche dessinée en illustration et pixelise chaque créature
      --grille 6x4 · --noms 3,6,7,… · --sortie <dossier> (défaut : ressources/propre/<nom>-pixel)
      --cote 92                   plus grand côté de la créature, contour non compris (défaut : 92)
      --couleurs 16               nombre de couleurs au plus, contour compris (défaut : 16)
    Réduit chaque créature par moyenne de surface, la ramène à Veille 48, efface les îlots
    détachés, ajoute un contour d’un pixel et la pose sur la toile de 128, le bas sur la ligne 111.
    Écrit nXX.png, nXX.x8.png, nXX.mesures.json et apercu.png, toute la planche agrandie deux fois.

  grille <colonnes>x<rangées>  Crée une grille d’alignement à joindre à un prompt
      --case <px>                 côté d’une case (défaut : selon la grille)
      --trait <px>                épaisseur du trait (défaut : 4, ou 1 pour une trame de pixels)
      --sortie <fichier.png>      défaut : ressources/grilles/grille-<c>x<r>.png

  cadre <cases>                Crée le gabarit d’une toile : un cadre autour de la zone centrale
      --zone <n>                  côté de la zone, en cases (défaut : 96)
      --case <px>                 côté d’une case (défaut : 4)
      --sortie <fichier.png>      défaut : ressources/grilles/cadre-<cases>.png

  parcours                     Joue la Route entière comme un joueur en ligne et donne le temps de chaque étape (étape K)
  eveil                        Mesure chaque renfort d’Éveil (passif ★1, spéciale ★3) : mêmes combats, avec et sans
      --combats 3000 · --a-sa-place (devant pour un Rempart ou le contact, derrière un allié sinon)
  simuler                      Joue des milliers de combats entre équipes tirées au hasard (section 9.6)
      --combats 4000              nombre de combats (défaut : 4000)
      --flamme 10                 Flamme des deux camps (défaut : 10)
      --graine 1                  graine du tirage des équipes (défaut : 1)
      --stade 2 | 3               toutes les lignées, lot 4 compris, à leur forme évoluée (étape T0)
    Donne le taux de victoire de chaque créature et signale celles hors de 42 à 60 %.
    Sort en erreur (code 1) si une créature est hors plage.

  aide                         Affiche cette aide
`;

class ErreurDUsage extends Error {}

interface Arguments {
  positions: string[];
  options: Map<string, string | true>;
}

/** Options qui attendent une valeur ; les autres sont des drapeaux. */
const AVEC_VALEUR = new Set(['grille', 'sortie', 'couleurs', 'seuil', 'case', 'trait', 'zone', 'rampes', 'toile', 'noms', 'cote', 'combats', 'flamme', 'graine', 'stade', 'equipes']);

function lireArguments(argv: string[]): Arguments {
  const positions: string[] = [];
  const options = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const mot = argv[i]!;
    if (!mot.startsWith('--')) {
      positions.push(mot);
      continue;
    }
    const nom = mot.slice(2);
    if (AVEC_VALEUR.has(nom)) {
      const valeur = argv[++i];
      if (valeur === undefined) throw new ErreurDUsage(`L’option --${nom} attend une valeur.`);
      options.set(nom, valeur);
    } else {
      options.set(nom, true);
    }
  }
  return { positions, options };
}

function entier(texte: string, nom: string, min: number): number {
  const n = Number(texte);
  if (!Number.isInteger(n) || n < min) throw new ErreurDUsage(`${nom} : entier d’au moins ${min} attendu, reçu « ${texte} ».`);
  return n;
}

function taille(texte: string, nom: string): [number, number] {
  const m = /^(\d+)(?:[x×](\d+))?$/i.exec(texte);
  if (!m) throw new ErreurDUsage(`${nom} : attendu « 96 » ou « 96x48 », reçu « ${texte} ».`);
  const colonnes = entier(m[1]!, nom, 1);
  return [colonnes, m[2] ? entier(m[2], nom, 1) : colonnes];
}

function commandeNettoyer(args: Arguments): number {
  if (args.positions.length === 0) throw new ErreurDUsage('nettoyer attend au moins une image.');
  const texteGrille = String(args.options.get('grille') ?? 'auto');
  const [colonnes, rangees] = texteGrille === 'auto' ? [undefined, undefined] : taille(texteGrille, '--grille');
  const toile = entier(String(args.options.get('toile') ?? '128'), '--toile', 0) || undefined;
  const sortie = String(args.options.get('sortie') ?? join('ressources', 'propre'));
  const couleursMax = entier(String(args.options.get('couleurs') ?? '16'), '--couleurs', 0);
  const seuil = Number(args.options.get('seuil') ?? 95);
  if (!(seuil > 0 && seuil <= 100)) throw new ErreurDUsage('--seuil : pourcentage entre 0 et 100 attendu.');
  const palette = args.options.has('sans-palette') ? null : indexerPalette(veille48);
  const avecDiagnostic = !args.options.has('sans-diagnostic');
  const zone = args.options.has('zone')
    ? entier(String(args.options.get('zone')), '--zone', 1)
    : toile === 128
      ? 96
      : undefined;
  let couleursPermises: ReturnType<typeof indexerPalette>['couleurs'] | undefined;
  if (args.options.has('rampes')) {
    if (!palette) throw new ErreurDUsage('--rampes ne va pas avec --sans-palette.');
    const rampes = String(args.options.get('rampes')).split(',').map((r) => r.trim());
    const connues = new Set(palette.couleurs.map((c) => c.rampe));
    for (const r of rampes) if (!connues.has(r)) throw new ErreurDUsage(`--rampes : rampe inconnue « ${r} ». Rampes : ${[...connues].join(', ')}.`);
    couleursPermises = palette.couleurs.filter((c) => rampes.includes(c.rampe) || c === palette.contour || c.rampe === 'blanc');
  }

  let refusees = 0;
  for (const chemin of args.positions) {
    const nom = basename(chemin, extname(chemin));
    const resultat = nettoyer(lirePng(chemin), {
      colonnes,
      rangees,
      toile,
      palette,
      couleursMax,
      seuilNettete: seuil / 100,
      zone,
      couleursPermises,
      effacerLeGabarit: true,
    });
    const base = join(sortie, nom);
    ecrirePng(`${base}.png`, resultat.image);
    if (avecDiagnostic) {
      ecrirePng(`${base}.x8.png`, agrandir(resultat.image, 8));
      ecrirePng(`${base}.trame.png`, resultat.diagnostic);
    }
    writeFileSync(`${base}.mesures.json`, JSON.stringify({ fichier: relative('.', chemin), ...resultat.mesures }, null, 2) + '\n');
    console.log(rapport(`${base}.png`, resultat.mesures));
    console.log('');
    if (!resultat.mesures.verdict.accepte) refusees += 1;
  }
  if (refusees > 0) console.error(`${refusees} image${refusees > 1 ? 's' : ''} refusée${refusees > 1 ? 's' : ''} sur ${args.positions.length}.`);
  return refusees > 0 ? 1 : 0;
}

function commandeGrille(args: Arguments): number {
  const [texte] = args.positions;
  if (!texte) throw new ErreurDUsage('grille attend une taille, par exemple 3x2.');
  const [colonnes, rangees] = taille(texte, 'grille');
  const cote = entier(String(args.options.get('case') ?? coteParDefaut(colonnes, rangees)), '--case', 4);
  const trait = entier(String(args.options.get('trait') ?? (cote >= 64 ? 4 : 1)), '--trait', 1);
  const sortie = String(args.options.get('sortie') ?? join('ressources', 'grilles', `grille-${colonnes}x${rangees}.png`));
  const image = grilleDAlignement({ colonnes, rangees, cote, trait });
  ecrirePng(sortie, image);
  console.log(`${sortie} : ${colonnes} × ${rangees} cases de ${cote} px, image de ${image.largeur}×${image.hauteur}`);
  return 0;
}

function commandePlanche(args: Arguments): number {
  if (args.positions.length === 0) throw new ErreurDUsage('planche attend au moins une image.');
  const [colonnes, rangees] = taille(String(args.options.get('grille') ?? '6x4'), '--grille');
  const toile = entier(String(args.options.get('toile') ?? '128'), '--toile', 0) || undefined;
  const zone = args.options.has('zone') ? entier(String(args.options.get('zone')), '--zone', 1) : toile === 128 ? 96 : undefined;
  const couleursMax = entier(String(args.options.get('couleurs') ?? '16'), '--couleurs', 0);
  const seuil = Number(args.options.get('seuil') ?? 95);
  const noms = args.options.has('noms') ? String(args.options.get('noms')).split(',').map((n) => entier(n.trim(), '--noms', 1)) : null;
  if (noms && noms.length !== colonnes * rangees) {
    throw new ErreurDUsage(`--noms : ${colonnes * rangees} numéros attendus, ${noms.length} reçus.`);
  }
  const palette = args.options.has('sans-palette') ? null : indexerPalette(veille48);
  let refusees = 0;
  for (const chemin of args.positions) {
    const dossier = String(args.options.get('sortie') ?? join('ressources', 'propre', basename(chemin, extname(chemin))));
    const cases = nettoyerPlanche(lirePng(chemin), colonnes, rangees, { toile, zone, palette, couleursMax, seuilNettete: seuil / 100 });
    const bilan: string[] = [];
    for (const c of cases) {
      const nom = noms ? `n${String(noms[c.numero - 1]).padStart(2, '0')}` : `case-${String(c.numero).padStart(2, '0')}`;
      if (c.vide) { bilan.push(`${nom} : case vide`); continue; }
      if (!c.resultat) { refusees += 1; bilan.push(`${nom} : illisible (${c.erreur})`); continue; }
      const base = join(dossier, nom);
      ecrirePng(`${base}.png`, c.resultat.image);
      ecrirePng(`${base}.x8.png`, agrandir(c.resultat.image, 8));
      writeFileSync(`${base}.mesures.json`, JSON.stringify({ fichier: relative('.', chemin), case: c.numero, ...c.resultat.mesures }, null, 2) + '\n');
      const m = c.resultat.mesures;
      if (!m.verdict.accepte) refusees += 1;
      const t = m.cadrage.taille;
      bilan.push(
        `${nom} : ${m.verdict.accepte ? 'acceptée' : 'REFUSÉE'} · netteté ${(100 * m.cases.nettete).toFixed(1).replace('.', ',')} %` +
          ` · palette ${m.palette ? (100 * m.palette.conformes).toFixed(0) + ' %' : '-'} · ${t ? `${t[0]} × ${t[1]} px` : 'vide'}` +
          (m.verdict.accepte ? '' : ` · ${m.verdict.raisons.join(' ; ')}`),
      );
    }
    console.log(`${chemin} → ${dossier}\n  ${bilan.join('\n  ')}\n`);
  }
  return refusees > 0 ? 1 : 0;
}

function commandePixeliser(args: Arguments): number {
  if (args.positions.length === 0) throw new ErreurDUsage('pixeliser attend au moins une image.');
  const [colonnes, rangees] = taille(String(args.options.get('grille') ?? '6x4'), '--grille');
  const cote = entier(String(args.options.get('cote') ?? '92'), '--cote', 8);
  const couleursMax = entier(String(args.options.get('couleurs') ?? '16'), '--couleurs', 0);
  const noms = args.options.has('noms') ? String(args.options.get('noms')).split(',').map((n) => entier(n.trim(), '--noms', 1)) : null;
  if (noms && noms.length !== colonnes * rangees) {
    throw new ErreurDUsage(`--noms : ${colonnes * rangees} numéros attendus, ${noms.length} reçus.`);
  }
  const palette = indexerPalette(veille48);
  let echecs = 0;
  for (const chemin of args.positions) {
    const dossier = String(args.options.get('sortie') ?? join('ressources', 'propre', `${basename(chemin, extname(chemin))}-pixel`));
    const apercu = creerImage(colonnes * 128, rangees * 128);
    const bilan: string[] = [];
    couperPlanche(lirePng(chemin), colonnes, rangees).forEach((cellule, i) => {
      const nom = noms ? `n${String(noms[i]).padStart(2, '0')}` : `case-${String(i + 1).padStart(2, '0')}`;
      try {
        const { image, mesures } = pixeliser(cellule, { palette, cote, couleursMax });
        const base = join(dossier, nom);
        ecrirePng(`${base}.png`, image);
        ecrirePng(`${base}.x8.png`, agrandir(image, 8));
        writeFileSync(`${base}.mesures.json`, JSON.stringify({ fichier: relative('.', chemin), case: i + 1, ...mesures }, null, 2) + '\n');
        const ox = (i % colonnes) * 128, oy = Math.floor(i / colonnes) * 128;
        for (let y = 0; y < 128; y++) apercu.rgba.set(image.rgba.subarray(y * 512, (y + 1) * 512), ((oy + y) * apercu.largeur + ox) * 4);
        bilan.push(`${nom} : ${mesures.taille[0]} × ${mesures.taille[1]} px · ${mesures.couleurs} couleurs` +
          (mesures.ilotsEffaces ? ` · ${mesures.ilotsEffaces} îlots effacés (${mesures.pixelsEffaces} px)` : ''));
      } catch (e) {
        echecs += 1;
        bilan.push(`${nom} : ÉCHEC · ${e instanceof Error ? e.message : String(e)}`);
      }
    });
    ecrirePng(join(dossier, 'apercu.png'), agrandir(apercu, 2));
    console.log(`${chemin} → ${dossier}\n  ${bilan.join('\n  ')}\n`);
  }
  return echecs > 0 ? 1 : 0;
}

function commandeCadre(args: Arguments): number {
  const [texte] = args.positions;
  if (!texte) throw new ErreurDUsage('cadre attend la taille de la toile en cases, par exemple 128.');
  const cases = entier(texte, 'cadre', 3);
  const zone = entier(String(args.options.get('zone') ?? '96'), '--zone', 1);
  const cote = entier(String(args.options.get('case') ?? '4'), '--case', 1);
  const sortie = String(args.options.get('sortie') ?? join('ressources', 'grilles', `cadre-${cases}.png`));
  const image = cadreCentral({ cases, zone, cote });
  ecrirePng(sortie, image);
  console.log(`${sortie} : toile de ${cases} cases, zone centrale de ${zone}, image de ${image.largeur}×${image.hauteur}`);
  return 0;
}

function principal(argv: string[]): number {
  const [commande, ...reste] = argv;
  const args = lireArguments(reste);
  switch (commande) {
    case 'nettoyer':
      return commandeNettoyer(args);
    case 'grille':
      return commandeGrille(args);
    case 'cadre':
      return commandeCadre(args);
    case 'planche':
      return commandePlanche(args);
    case 'pixeliser':
      return commandePixeliser(args);
    case 'formes':
      console.log(mesurerLesFormes());
      return 0;
    case 'stades': {
      // les 48 stades : ressources/brut/stades (découpés par outils/kit-lanterne/sprites_stades.py) → ressources/propre/stades
      const lignees = [...new Set(creatures.map((c) => c.lignee))];
      const toutes = ['flammeche', 'givre', 'maree', 'orage', 'spectre', 'aigle', 'cobra', 'loup', 'paladin', 'prisme', 'azur', 'braise', 'lames', 'mante', 'rempart', 'rubis'];
      const enJeu = (id: string) => (creatures.some((c) => c.id === id) ? join('paquets', 'jeu', 'public', 'combat', 'creatures', `${id}.png`) : undefined);
      const bilan = pixeliserLesStades(join('ressources', 'brut', 'stades'), join('ressources', 'propre', 'stades'), toutes, enJeu);
      for (const b of bilan) console.log(`${b.id}-${b.stade} : côté ${b.cote} · ${b.taille[0]} × ${b.taille[1]} px · ${b.couleurs} couleurs`);
      console.log(`${bilan.length} stades pixelisés (${lignees.length} lignées en jeu gardent leur stade 1).`);
      return 0;
    }
    case 'eveil': {
      const combats = entier(String(args.options.get('combats') ?? 3000), '--combats', 10);
      const liste = creatures;
      const placer = args.options.has('a-sa-place');
      for (const quoi of ['passif', 'speciale'] as const) console.log(rapportDesRenforts(mesurerLesRenforts(quoi, combats, 10, liste, placer), (quoi === 'passif' ? 'du passif (★1)' : 'de la spéciale (★3)') + (placer ? ', chacune à sa place' : '')), '\n');
      return 0;
    }
    case 'parcours':
      console.log(rapportDeParcours(parcourir({ heuresMax: 30 })));
      return 0;
    case 'simuler': {
      const combats = entier(String(args.options.get('combats') ?? 4000), '--combats', 10);
      const flamme = entier(String(args.options.get('flamme') ?? 10), '--flamme', 1);
      const graine = entier(String(args.options.get('graine') ?? 1), '--graine', 0);
      // --stade 2 ou 3 : toutes les lignées à leur forme évoluée (le lot 4 est en jeu depuis le 12 décembre)
      const stade = entier(String(args.options.get('stade') ?? 1), '--stade', 1);
      const r = simuler(combats, flamme, graine, creatures, Math.min(3, stade));
      console.log(rapportDeSimulation(r, flamme));
      return r.lignes.some((l) => l.horsPlage) ? 1 : 0;
    }
    case 'sortie': {
      // le critère de sortie W : aucune équipe ne domine toutes les autres
      const equipes = entier(String(args.options.get('equipes') ?? 120), '--equipes', 10);
      const flamme = entier(String(args.options.get('flamme') ?? 30), '--flamme', 1);
      const stade = Math.min(3, entier(String(args.options.get('stade') ?? 1), '--stade', 1));
      // le verdict sur plusieurs graines (7, 11, 23 par défaut) : il tombe si l’une d’elles le fait tomber
      const graines = args.options.has('graine') ? [entier(String(args.options.get('graine')), '--graine', 0)] : [7, 11, 23];
      let tient = true;
      for (const graine of graines) {
        const r = tournoiDeSortie(equipes, flamme, stade, graine);
        console.log(`— graine ${graine} —`);
        console.log(rapportDeSortie(r, flamme, stade));
        console.log('');
        tient &&= r.tient;
      }
      console.log(tient ? `Critère W tenu sur ${graines.length} graine${graines.length > 1 ? 's' : ''}.` : 'Critère W NON tenu sur au moins une graine.');
      return tient ? 0 : 1;
    }
    case undefined:
    case 'aide':
    case '--aide':
    case '--help':
      console.log(AIDE);
      return 0;
    default:
      throw new ErreurDUsage(`Commande inconnue : ${commande}.`);
  }
}

try {
  process.exitCode = principal(process.argv.slice(2));
} catch (erreur) {
  if (erreur instanceof ErreurDUsage) {
    console.error(`${erreur.message}\n\n${AIDE}`);
    process.exitCode = 2;
  } else {
    console.error(erreur instanceof Error ? erreur.message : erreur);
    process.exitCode = 1;
  }
}
