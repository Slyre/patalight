import { simulerCombat, type Placement } from '/home/claude/patalight/paquets/coeur/src/index';
import { lot1 } from '/home/claude/patalight/paquets/donnees/src/index';
import { ficheDeCombat } from '/home/claude/patalight/paquets/jeu/src/creatures';
type Case = [string, 'avant' | 'arriere', 0 | 1 | 2];
const eq = (cases: Case[], F: number): Placement[] => cases.map(([id, colonne, rangee]) => ({ fiche: ficheDeCombat(lot1.find((d) => d.id === id)!, F), colonne, rangee }));
const J: Case[] = [['flammeche', 'avant', 1], ['braise', 'arriere', 0], ['azur', 'arriere', 2]];
const E: [string, Case[], number][] = [
  ['4 g F10', [['rempart', 'avant', 1], ['braise', 'arriere', 0], ['aigle', 'arriere', 2]], 10],
  ['4 g F12', [['rempart', 'avant', 1], ['braise', 'arriere', 0], ['aigle', 'arriere', 2]], 12],
  ['4 g F14', [['rempart', 'avant', 1], ['braise', 'arriere', 0], ['aigle', 'arriere', 2]], 14],
];
for (const [nom, cases, Fa] of E) {
  const l: string[] = [];
  for (let F = 1; F <= 10; F++) {
    let v = 0, n = 0;
    for (let g = 1; g <= 40; g++) { const r = simulerCombat(eq(J, F), eq(cases, Fa), g); if (r.vainqueur === 'joueur') v++; n += r.actions; }
    l.push(`F${F}:${Math.round(v / 0.4)}%/${Math.round(n / 40)}`);
  }
  console.log(nom.padEnd(8), l.join(' '));
}
