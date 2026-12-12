import { tournoi } from './tournoi';
const t = tournoi(Number(process.argv[2] ?? 10));
console.log(`meilleure équipe ${(t.equipes[0]!.taux * 100).toFixed(1)} % (${t.equipes[0]!.noms.join(', ')})`);
console.log([...t.presenceTop].sort((a, b) => b[1] - a[1]).map(([n, p]) => `${n} ${(p * 100).toFixed(0)} %`).join(' · '));
