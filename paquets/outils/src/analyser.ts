import { creerAleatoire, REGLES_DE_COMBAT, simulerCombat, type Evenement } from '@patalight/coeur';
import { creatures, type CreatureDeDonnees } from '@patalight/donnees';
import { former, simuler } from './simuler';

/**
 * Analyse des rôles : ce que chaque créature apporte vraiment en combat
 * (dégâts, soins utiles, boucliers, actions, spéciales), sur des équipes tirées
 * au hasard comme dans la commande simuler. Sert à comprendre pourquoi les
 * soutiens gagnent moins, avant d’en changer la conception.
 */

interface Apport {
  combats: number;
  actions: number;
  speciales: number;
  degats: number;
  soins: number;
  boucliers: number;
  absorbeSurAllies: number;
  koSubis: number;
  pvMax: number;
}

export function analyser(nombre: number, flamme: number, graine = 1, liste: readonly CreatureDeDonnees[] = creatures) {
  const alea = creerAleatoire(graine);
  const tirer = (n: number) => Math.floor(alea.suivant() * n);
  const tirage = () => {
    const pool = [...liste];
    const out: CreatureDeDonnees[] = [];
    while (out.length < 5) out.push(pool.splice(tirer(pool.length), 1)[0]!);
    return out;
  };
  const apports = new Map<string, Apport>(liste.map((d) => [d.id, { combats: 0, actions: 0, speciales: 0, degats: 0, soins: 0, boucliers: 0, absorbeSurAllies: 0, koSubis: 0, pvMax: 0 }]));
  let actionsTotal = 0;
  let pvPerdusVainqueur = 0;
  let pvVainqueur = 0;
  let koVainqueur = 0;
  let premierKo = 0;
  for (let n = 0; n < nombre; n++) {
    const a = tirage();
    const b = tirage();
    const r = simulerCombat(former(a, flamme, tirer), former(b, flamme, tirer), 20_000 + n);
    actionsTotal += r.actions;
    const fiche = new Map<string, string>();
    const camp = new Map<string, string>();
    const pvMax = new Map<string, number>();
    const pv = new Map<string, number>();
    const donneur = new Map<string, string>();
    let acteur = '';
    let ko1 = 0;
    let actionsVues = 0;
    for (const e of r.journal as Evenement[]) {
      switch (e.type) {
        case 'debut':
          for (const u of e.unites) {
            fiche.set(u.id, u.fiche);
            camp.set(u.id, u.camp);
            pvMax.set(u.id, u.pvMax);
            pv.set(u.id, u.pv);
            const ap = apports.get(u.fiche)!;
            ap.combats++;
            ap.pvMax += u.pvMax;
          }
          break;
        case 'action': {
          actionsVues++;
          acteur = e.acteur;
          const ap = apports.get(fiche.get(e.acteur)!)!;
          ap.actions++;
          if (e.speciale) ap.speciales++;
          break;
        }
        case 'degats': {
          apports.get(fiche.get(e.source)!)!.degats += e.montant;
          pv.set(e.cible, e.pv);
          // le bouclier qui a encaissé revient à celui qui l’a donné
          const d = donneur.get(e.cible);
          if (e.absorbe > 0 && d && d !== e.cible) apports.get(fiche.get(d)!)!.absorbeSurAllies += e.absorbe;
          break;
        }
        case 'soin':
          apports.get(fiche.get(e.source)!)!.soins += e.montant;
          pv.set(e.cible, e.pv);
          break;
        case 'bouclier':
          apports.get(fiche.get(acteur)!)!.boucliers += 1;
          donneur.set(e.cible, acteur);
          break;
        case 'ko':
          apports.get(fiche.get(e.cible)!)!.koSubis++;
          if (!ko1) ko1 = actionsVues;
          break;
      }
    }
    premierKo += ko1;
    const v = r.vainqueur;
    for (const [id, c] of camp) {
      if (c !== v) continue;
      pvVainqueur += pvMax.get(id)!;
      pvPerdusVainqueur += pvMax.get(id)! - pv.get(id)!;
      if (pv.get(id)! <= 0) koVainqueur++;
    }
  }
  return { apports, actionsMoyennes: actionsTotal / nombre, partPerdueVainqueur: pvPerdusVainqueur / pvVainqueur, koVainqueur: koVainqueur / nombre, premierKo: premierKo / nombre };
}

function rapport(titre: string, r: ReturnType<typeof analyser>) {
  const l = [`== ${titre}`, `actions par combat ${r.actionsMoyennes.toFixed(1)}, premier K.O. à l’action ${r.premierKo.toFixed(1)}, le vainqueur perd ${(r.partPerdueVainqueur * 100).toFixed(0)} % de ses PV et ${r.koVainqueur.toFixed(2)} créatures`];
  l.push('créature     act/c  spé/c  dégâts/c  soins/c  absorbé alliés/c  K.O./c   PV max');
  for (const d of creatures) {
    const a = r.apports.get(d.id)!;
    const c = a.combats || 1;
    l.push(`${d.nom.padEnd(12)} ${(a.actions / c).toFixed(1).padStart(5)} ${(a.speciales / c).toFixed(2).padStart(6)} ${(a.degats / c).toFixed(0).padStart(9)} ${(a.soins / c).toFixed(0).padStart(8)} ${(a.absorbeSurAllies / c).toFixed(0).padStart(17)} ${(a.koSubis / c).toFixed(2).padStart(7)} ${(a.pvMax / c).toFixed(0).padStart(8)}`);
  }
  return l.join('\n');
}

const flamme = Number(process.argv[2] ?? 10);
console.log(rapport(`Flamme ${flamme}, état actuel`, analyser(6000, flamme)));
// expérience : des combats plus longs (dégâts divisés par 1,5) changent-ils la valeur des soins ?
const degats = REGLES_DE_COMBAT.degats;
(REGLES_DE_COMBAT as { degats: number }).degats = degats / 1.5;
console.log(rapport('dégâts ÷ 1,5 (combats plus longs)', analyser(6000, flamme)));
const s = simuler(20000, flamme, 1);
(REGLES_DE_COMBAT as { degats: number }).degats = degats;
console.log('taux avec dégâts ÷ 1,5 :', s.lignes.map((x) => `${x.nom} ${(x.taux * 100).toFixed(1)}`).join(' · '));
