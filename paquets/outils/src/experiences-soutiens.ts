import { creatures, equilibrage, type CreatureDeDonnees } from '@patalight/donnees';
import { REGLES_DE_COMBAT } from '@patalight/coeur';
import { simuler } from './simuler';
import { tournoi } from './tournoi';

/**
 * Expériences sur les soutiens : on remplace en mémoire les stats de rôle et
 * les talents, et on mesure les taux de victoire de tout le monde, ainsi que
 * la part des combats gagnés par le camp « joueur » (équipes tirées pareil des
 * deux côtés : tout écart à 50 % vient des règles de départage). Rien n’est
 * écrit dans les données.
 */

type Stats = { pv: number; atq: number; def: number; vit: number };
type Variante = { nom: string; usure?: number; roles?: Partial<Record<'guerisseur' | 'soutien', Partial<Stats>>>; talents?: (c: Record<string, CreatureDeDonnees>) => void };
const ROLES0 = structuredClone(equilibrage.roles) as Record<string, Stats>;
const copie = (): Record<string, CreatureDeDonnees> => Object.fromEntries(creatures.map((c) => [c.id, structuredClone(c)]));
const plus8 = (r: Stats): Partial<Stats> => ({ pv: Math.round(r.pv * 1.08), atq: Math.round(r.atq * 1.08), def: Math.round(r.def * 1.08) });

/** Les identités voulues : Aiglot amplificateur, Azurin protecteur, Gouttelin relance l’équipe ; les hausses de la nuit retirées. */
const identites = (c: Record<string, CreatureDeDonnees>) => {
  c.aigle!.speciale = { ...c.aigle!.speciale, cout: 50, effets: [{ type: 'energie', montant: 30 }, { type: 'bonus', stat: 'atq', pct: 15, tours: 2 }, { type: 'rejouer' }] };
  c.aigle!.passif = { ...c.aigle!.passif!, points: 15 } as CreatureDeDonnees['passif'];
  c.azur!.speciale = { ...c.azur!.speciale, cout: 40, effets: [{ type: 'soin', coef: 2.6 }, { type: 'bouclier', pct: 30 }] };
  c.azur!.passif = { ...c.azur!.passif!, pct: 7 } as CreatureDeDonnees['passif'];
  c.maree!.speciale = { ...c.maree!.speciale, cout: 50, effets: [{ type: 'soin', coef: 1.6 }] };
  c.maree!.passif = { ...c.maree!.passif!, montant: 15 } as CreatureDeDonnees['passif'];
};

const VARIANTES: Variante[] = [
  {
    nom: 'finale : +8 %, Guérisseur VIT 105, Soutien VIT 106, identités, Goutte qui érode (−15 % de DEF)',
    roles: { guerisseur: { ...plus8(ROLES0.guerisseur!), vit: 105 }, soutien: { ...plus8(ROLES0.soutien!), vit: 106 } },
    talents: (c) => {
      identites(c);
      c.maree!.base = { ...c.maree!.base, effets: [{ type: 'degats', coef: 1.0 }, { type: 'bonus', stat: 'def', pct: -15, tours: 2 }] };
    },
  },
];

for (const v of VARIANTES) {
  for (const r of ['guerisseur', 'soutien'] as const) (equilibrage.roles as Record<string, Stats>)[r] = { ...ROLES0[r]!, ...(v.roles?.[r] ?? {}) };
  (REGLES_DE_COMBAT as { usure: number }).usure = v.usure ?? 0;
  const c = copie();
  v.talents?.(c);
  const liste = Object.values(c);
  const taux = new Map<string, number[]>();
  let joueur = 0;
  let total = 0;
  for (const flamme of [5, 10, 20])
    for (const graine of [1, 2]) {
      const s = simuler(20000, flamme, graine, liste);
      joueur += s.victoiresJoueur;
      total += s.combats - s.nuls;
      for (const l of s.lignes) taux.set(l.nom, [...(taux.get(l.nom) ?? []), l.taux * 100]);
    }
  const ligne = [...taux].map(([n, t]) => ({ n, moy: t.reduce((a, b) => a + b) / t.length })).sort((a, b) => b.moy - a.moy);
  console.log(`\n== ${v.nom} : écart ${(ligne[0]!.moy - ligne[ligne.length - 1]!.moy).toFixed(1)} points, camp joueur ${((joueur / total) * 100).toFixed(1)} %`);
  console.log(ligne.map((x) => `${x.n} ${x.moy.toFixed(1)}`).join(' · '));
  const t = tournoi(10, liste);
  console.log(`tournoi F10 : meilleure équipe ${(t.equipes[0]!.taux * 100).toFixed(1)} % (${t.equipes[0]!.noms.join(', ')})`);
  console.log('présence dans le premier dixième : ' + [...t.presenceTop].sort((a, b) => b[1] - a[1]).map(([n, p]) => `${n} ${(p * 100).toFixed(0)} %`).join(' · '));
  const duo = t.equipes.slice(0, 10).filter((e) => e.noms.includes('Aiglot') && e.noms.includes('Prismot')).length;
  console.log(`duo Aiglot + Prismot dans les 10 meilleures : ${duo}/10`);
}
