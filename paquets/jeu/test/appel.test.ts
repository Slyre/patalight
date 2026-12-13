import { garantiesActives, lancerLAppel, nouvellePartie, tauxEffectifs } from '@patalight/coeur';
import { equipeDeDepart } from '@patalight/donnees';
import { describe, expect, it } from 'vitest';
import { poolDeLAppel } from '../src/creatures';
import { formations } from '../src/route';

describe("l’Appel avec les créatures en jeu", () => {
  it('six Communes, cinq Rares, trois Épiques, deux Légendaires (lot 4) : les taux du plan, et les deux garanties', () => {
    const pool = poolDeLAppel();
    expect(pool.filter((c) => c.rarete === 'commune')).toHaveLength(6);
    expect(pool.filter((c) => c.rarete === 'rare')).toHaveLength(5);
    expect(pool.filter((c) => c.rarete === 'epique')).toHaveLength(3);
    expect(pool.filter((c) => c.rarete === 'legendaire').map((c) => c.id).sort()).toEqual(['lames', 'orage']);
    const t = tauxEffectifs(pool);
    expect(t.commune).toBeCloseTo(0.6);
    expect(t.rare).toBeCloseTo(0.3);
    expect(t.epique).toBeCloseTo(0.085);
    expect(t.legendaire).toBeCloseTo(0.015);
    // Crépitin et Lamille réveillent la garantie Légendaire
    expect(garantiesActives(pool)).toEqual({ epique: true, legendaire: true });
  });

  it('une partie neuve : les trois créatures de départ et le cadeau ; dix Appels plus tard, la collection a grandi', () => {
    const p = nouvellePartie(equipeDeDepart.map(([id]) => id), 2026);
    expect(Object.keys(p.collection).sort()).toEqual(['azur', 'braise', 'rempart']);
    const r = lancerLAppel(p, poolDeLAppel(), 10);
    expect(Object.keys(r.etat.collection).length).toBeGreaterThan(3);
    expect(r.etat.cire).toBe(r.cireGagnee);
  });

  it('l’Éveil compte en combat : +6 % de PV par étoile', () => {
    const p = nouvellePartie(['rempart', 'braise', 'azur']);
    const sans = formations(p, 0).joueur.find((x) => x.fiche.id === 'rempart')!.fiche.stats.pv;
    const avec = formations({ ...p, collection: { ...p.collection, rempart: { eveil: 2, eclats: 0, variantes: [] } } }, 0).joueur.find((x) => x.fiche.id === 'rempart')!.fiche.stats.pv;
    expect(avec / sans).toBeCloseTo(1.12, 1);
  });
});

describe("les renforts de l’Éveil", () => {
  it('★1 renforce le passif, ★3 la spéciale, de 15 % ; coût et durées ne bougent pas', async () => {
    const { ficheDeCombat } = await import('../src/creatures');
    const { creatures } = await import('@patalight/donnees');
    const tisonnet = creatures.find((c) => c.id === 'braise')!;
    const a0 = ficheDeCombat(tisonnet, 10, 0);
    const a1 = ficheDeCombat(tisonnet, 10, 1);
    const a3 = ficheDeCombat(tisonnet, 10, 3);
    expect((a1.passif as { pct: number }).pct).toBe(Math.round((a0.passif as { pct: number }).pct * 1.15));
    expect(a1.speciale).toEqual(a0.speciale);
    const coef0 = (a0.speciale.effets[0] as { coef: number }).coef;
    expect((a3.speciale.effets[0] as { coef: number }).coef).toBeCloseTo(coef0 * 1.15, 2);
    expect(a3.speciale.cout).toBe(a0.speciale.cout);
    const statut0 = a0.speciale.effets.find((e) => e.type === 'statut') as { tours: number } | undefined;
    const statut3 = a3.speciale.effets.find((e) => e.type === 'statut') as { tours: number } | undefined;
    expect(statut3?.tours).toBe(statut0?.tours);
  });

  it("l’énergie d’un passif monte au multiple de 5 supérieur", async () => {
    const { renforcerLePassif } = await import('../src/creatures');
    expect(renforcerLePassif({ type: 'soins_donnent_energie', montant: 15 }).montant).toBe(20);
    expect(renforcerLePassif({ type: 'energie_par_ko_ennemi', montant: 25 }).montant).toBe(30);
  });
});

describe('chaque renfort se voit et se lit', () => {
  it('à ★1 chaque passif change, et son texte avec ; à ★3 chaque spéciale chiffrée aussi', async () => {
    const { renforcerLePassif, texteDuPassif, texteDeLaSpeciale } = await import('../src/creatures');
    const { creatures, lot3 } = await import('@patalight/donnees');
    for (const d of [...creatures, ...lot3]) {
      expect(renforcerLePassif(d.passif!), d.id).not.toEqual(d.passif);
      expect(texteDuPassif(d, 1), d.id).not.toBe(d.passif!.texte);
      expect(texteDuPassif(d, 0)).toBe(d.passif!.texte);
      expect(texteDeLaSpeciale(d, 3), d.id).not.toBe(d.speciale.texte);
    }
  });
});

describe('la réécriture des textes', () => {
  it('chaque valeur renforcée se lit dans le texte, et ne prend pas le « 1 × » de « 2,1 × »', async () => {
    const { renforcerLePassif, texteDuPassif } = await import('../src/creatures');
    const { creatures, lot3 } = await import('@patalight/donnees');
    for (const d of [...creatures, ...lot3]) {
      const r = renforcerLePassif(d.passif!) as Record<string, unknown>;
      const t = texteDuPassif(d, 1);
      for (const k of ['pct', 'points', 'montant', 'energieParCritique', 'tours'])
        if (typeof r[k] === 'number' && r[k] !== (d.passif as Record<string, unknown>)[k]) expect(t, `${d.id}.${k}`).toContain(String(r[k]));
    }
    const { texteDeLaSpeciale } = await import('../src/creatures');
    const faux = { ...creatures[0]!, speciale: { ...creatures[0]!.speciale, texte: '2,1 × ATQ puis 1 × ATQ', effets: [{ type: 'degats', coef: 1 }] } };
    expect(texteDeLaSpeciale(faux, 3)).toBe('2,1 × ATQ puis 1,15 × ATQ');
  });

  it('à ★3, chaque chiffre renforcé des formes évoluées et du lot 4 se lit dans le texte, volets compris', async () => {
    const { renforcerLaSpeciale, texteDeLaSpeciale } = await import('../src/creatures');
    const { creatures, formes, lot4 } = await import('@patalight/donnees');
    const virgule = (v: number) => String(v).replace('.', ',');
    const aplatir = (l: Record<string, unknown>[]): Record<string, unknown>[] =>
      l.flatMap((e) => [e, ...(['effets', 'alors', 'sinon'] as const).flatMap((k) => (Array.isArray(e[k]) ? aplatir(e[k] as Record<string, unknown>[]) : []))]);
    const cas = [...lot4.map((d) => ({ d, stade: 1, sp: d.speciale })), ...formes.map((f) => ({ d: [...creatures, ...lot4].find((c) => c.id === f.lignee)!, stade: f.stade, sp: f.speciale }))];
    for (const { d, stade, sp } of cas) {
      const r = renforcerLaSpeciale(sp);
      const t = texteDeLaSpeciale(d, 3, stade);
      const avant = aplatir([...sp.effets, ...(sp.suite ?? []).flatMap((v) => v.effets)]);
      const apres = aplatir([...r.effets, ...(r.suite ?? []).flatMap((v) => v.effets)]);
      avant.forEach((e, i) => {
        const a = apres[i]!;
        if (typeof a.coef === 'number' && a.coef !== e.coef) expect(t, `${d.id} stade ${stade} coef`).toContain(`${virgule(a.coef)} ×`);
        if (typeof a.pct === 'number' && a.pct !== e.pct) expect(t, `${d.id} stade ${stade} pct`).toContain(`${Math.abs(a.pct)} %`);
        if (a.type === 'energie' && a.montant !== e.montant) expect(t, `${d.id} stade ${stade} énergie`).toContain(`${Math.abs(a.montant as number)} d’énergie`);
      });
    }
  });
});
