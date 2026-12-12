/** Le défi de la semaine au simulateur : part de victoires d'équipes tirées au hasard qui respectent la contrainte. Usage : npx tsx scripts/simuler-defi.ts <Flamme> <stade> */
import { creerAleatoire, nouvellePartie, simulerCombat } from '@patalight/coeur';
import { creatures } from '@patalight/donnees';
import { defiDeLaSemaine, formationsDuDefi } from '../src/defi';

const flamme = Number(process.argv[2] ?? 40), stade = Number(process.argv[3] ?? 2);
let gagnes = 0, total = 0;
const alea = creerAleatoire(5);
const parSemaine: number[] = [];
for (let semaine = 2900; semaine < 2916; semaine++) {
  const defi = defiDeLaSemaine(semaine);
  let g = 0, n = 0;
  for (let essai = 0; essai < 400 && n < 60; essai++) {
    const ids: string[] = [];
    // « Une seule famille » : on tire dans une famille (au hasard), sinon on ne trouverait presque jamais d'équipe valide
    const familles = ['follets', 'mechas', 'ombres'];
    const source = defi.contrainte.cle === 'une_famille' ? creatures.filter((c) => c.famille === familles[essai % 3]) : creatures;
    const taille = Math.min(defi.contrainte.cle === 'trois' ? 3 : 5, source.length);
    while (ids.length < taille) { const id = source[alea.entier(source.length)]!.id; if (!ids.includes(id)) ids.push(id); }
    const ds = ids.map((id) => creatures.find((c) => c.id === id)!);
    if (!defi.contrainte.respectee(ds)) continue;
    const cases = [['avant', 0], ['avant', 1], ['avant', 2], ['arriere', 0], ['arriere', 1]] as const;
    const equipe = ids.map((id, i) => [id, cases[i]![0], cases[i]![1]] as [string, 'avant' | 'arriere', number]);
    const p = { ...nouvellePartie(ids, 1), flamme, collection: Object.fromEntries(ids.map((id) => [id, { eveil: 0, eclats: 0, variantes: [], ...(stade > 1 ? { stade: stade as 2 | 3 } : {}) }])) };
    const f = formationsDuDefi(p, defi, equipe as never);
    const r = simulerCombat(f.joueur, f.adversaire, semaine * 31 + essai);
    n++; if (r.vainqueur === 'joueur') g++;
  }
  parSemaine.push(Math.round((100 * g) / Math.max(1, n)));
  if (process.env.DEBUG) console.error(semaine, defi.contrainte.cle, n, g);
  gagnes += g; total += n;
}
console.log(`Flamme ${flamme}, stade ${stade} : ${Math.round((100 * gagnes) / total)} % ; par semaine ${parSemaine.join(' ')}`);
