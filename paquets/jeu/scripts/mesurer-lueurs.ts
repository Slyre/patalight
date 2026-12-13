// Mesure, pour chaque sprite de créature, la part de pixels que repeignent l’Autre-lueur et le Prisme, et ses rampes dominantes.
// Usage : npx tsx paquets/jeu/scripts/mesurer-lueurs.ts
import { readFileSync, readdirSync } from 'node:fs';
import { PNG } from 'pngjs';
import { rampe, veille48 } from '@patalight/donnees';
import { LUEUR } from '../src/mesures';
import { tableAutreLueur, tableDuPrisme, teindre, cycleDuPrisme } from '../src/variantes';
const RAMPES = ['braise','onde','seve','foudre','lune','aube','terre','pierre','parchemin','nuit','bronze','mousse','rouille'];
const rampeDe = new Map<number,string>();
for (const r of RAMPES) { try { rampe(veille48 as never, r as never).couleurs.forEach((c: string, i: number) => { if (i>0) rampeDe.set(parseInt(c.slice(1),16), r); }); } catch {} }
const dir = 'paquets/jeu/public/combat/creatures';
for (const f of readdirSync(dir).sort()) {
  const id = f.replace('.png','');
  const png = PNG.sync.read(readFileSync(`${dir}/${f}`));
  const px = png.data; let op = 0; const parRampe = new Map<string,number>();
  for (let i=0;i<px.length;i+=4) { if (px[i+3]===0) continue; op++; const r = rampeDe.get((px[i]!<<16)|(px[i+1]!<<8)|px[i+2]!); if (r) parRampe.set(r,(parRampe.get(r)??0)+1); }
  const a = new Uint8ClampedArray(px); const na = teindre(a, tableAutreLueur(id));
  const b = new Uint8ClampedArray(px); const nb = teindre(b, tableDuPrisme(id,0));
  const cible = LUEUR[id]?.[0]?.[1]; const c0 = cycleDuPrisme(id)[0];
  const top = [...parRampe].sort((x,y)=>y[1]-x[1]).slice(0,4).map(([r,n])=>`${r}:${Math.round(100*n/op)}`).join(' ');
  console.log(id.padEnd(14), `autre ${Math.round(100*na/op)}%`.padEnd(10), `p0 ${c0}${c0===cible?' =AUTRE':''}`.padEnd(18), top);
}
