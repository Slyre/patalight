import { describe, expect, it } from 'vitest';
import {
  APPEL,
  appeler,
  appelsVierges,
  eveillerDansLaPartie,
  lancerLAppel,
  lueurParMinuteDeLaPartie,
  nouvellePartie,
  peutEveiller,
  prochainesGaranties,
  tauxAvecGaranties,
  tauxEffectifs,
  type CreatureAppelable,
  type EtatDePartie,
  type EtatDesAppels,
  type Possession,
  type Rarete,
} from '../src/index';

/** Le Registre complet du prototype : 10 Communes, 8 Rares, 4 Épiques, 2 Légendaires. */
const COMPLET: CreatureAppelable[] = [
  ...Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, rarete: 'commune' as const })),
  ...Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, rarete: 'rare' as const })),
  ...Array.from({ length: 4 }, (_, i) => ({ id: `e${i}`, rarete: 'epique' as const })),
  ...Array.from({ length: 2 }, (_, i) => ({ id: `l${i}`, rarete: 'legendaire' as const })),
];

describe("l’Appel", () => {
  it('un million de tirages : les taux réels, garanties comprises, sont ceux de la section 4.8', () => {
    let a: EtatDesAppels = appelsVierges();
    // une collection déjà complète : on ne mesure que les raretés
    const coll: Record<string, Possession> = Object.fromEntries(COMPLET.map((c) => [c.id, { eveil: 5, eclats: 0, variantes: [] }]));
    const compte: Record<Rarete, number> = { commune: 0, rare: 0, epique: 0, legendaire: 0 };
    let plusLongSansEpique = 0;
    let plusLongSansLegendaire = 0;
    let variantes = 0;
    let prismes = 0;
    let plusLongSansVariante = 0;
    const N = 1_000_000;
    for (let i = 0; i < N; i++) {
      const r = appeler(a, coll, COMPLET, 12345);
      a = r.appels;
      compte[r.revelation.rarete]++;
      if (r.revelation.variante) variantes++;
      if (r.revelation.variante === 'prisme') prismes++;
      plusLongSansVariante = Math.max(plusLongSansVariante, a.sansVariante);
      plusLongSansEpique = Math.max(plusLongSansEpique, a.sansEpique);
      plusLongSansLegendaire = Math.max(plusLongSansLegendaire, a.sansLegendaire);
    }
    // à un million de tirages, l’écart type est sous 0,05 point : on exige 0,15 point
    for (const r of ['commune', 'rare', 'epique', 'legendaire'] as const) expect(Math.abs(compte[r] / N - APPEL.tauxReels[r])).toBeLessThan(0.0015);
    expect(Math.abs(prismes / N - APPEL.variantes.prisme)).toBeLessThan(0.0002);
    expect(plusLongSansVariante).toBeLessThanOrEqual(99);
    // les garanties tiennent toujours : jamais dix Appels sans Épique, jamais soixante sans Légendaire
    expect(plusLongSansEpique).toBeLessThanOrEqual(9);
    expect(plusLongSansLegendaire).toBeLessThanOrEqual(59);
    // une variante tous les 41 Appels environ (section 4.9)
    expect(N / variantes).toBeGreaterThan(38);
    expect(N / variantes).toBeLessThan(44);
  });

  it('est déterministe : la même graine et les mêmes compteurs donnent la même créature', () => {
    const a = { ...appelsVierges(), total: 41 };
    expect(appeler(a, {}, COMPLET, 7).revelation).toEqual(appeler(a, {}, COMPLET, 7).revelation);
  });

  it('le dixième Appel sans Épique est au moins Épique ; le soixantième sans Légendaire en est un', () => {
    const a10 = { ...appelsVierges(), sansEpique: 9, sansLegendaire: 9 };
    for (let g = 0; g < 50; g++) expect(['epique', 'legendaire']).toContain(appeler(a10, {}, COMPLET, g).revelation.rarete);
    const a60 = { ...appelsVierges(), sansLegendaire: 59 };
    for (let g = 0; g < 50; g++) expect(appeler(a60, {}, COMPLET, g).revelation.rarete).toBe('legendaire');
    expect(prochainesGaranties(a10)).toMatchObject({ epique: 1, legendaire: 51 });
  });

  it('sans Légendaire ni Épique en jeu, leur part revient à la Rare et les garanties se taisent', () => {
    const pool = COMPLET.filter((c) => c.rarete === 'commune' || c.rarete === 'rare');
    const t = tauxEffectifs(pool);
    expect(t.commune).toBeCloseTo(0.6);
    expect(t.rare).toBeCloseTo(0.4);
    expect(t.epique + t.legendaire).toBe(0);
    const a = { ...appelsVierges(), sansEpique: 9, sansLegendaire: 59 };
    expect(['commune', 'rare']).toContain(appeler(a, {}, pool, 3).revelation.rarete);
  });

  it('un doublon donne un Éclat ; une fois ★5 payé d’avance, il se change en Cire', () => {
    const pool: CreatureAppelable[] = [{ id: 'seule', rarete: 'commune' }];
    let a = appelsVierges();
    let coll: Record<string, Possession> = {};
    const gains: string[] = [];
    let cire = 0;
    for (let i = 0; i < 18; i++) {
      const r = appeler(a, coll, pool, 1);
      a = r.appels;
      coll = r.collection;
      cire += r.cire;
      gains.push(r.revelation.gain.type);
    }
    expect(gains[0]).toBe('nouvelle');
    expect(gains.filter((g) => g === 'eclat')).toHaveLength(15);
    expect(gains.slice(16)).toEqual(['cire', 'cire']);
    expect(cire).toBe(APPEL.cireDeDecouverte + 2 * APPEL.cireDuSurplus.commune);
    expect(coll.seule!.eclats).toBe(15);
  });

  it('chaque palier du Registre paie une fois', () => {
    let a = appelsVierges();
    let coll: Record<string, Possession> = Object.fromEntries(['c0', 'c1', 'c2', 'c3', 'c4'].map((id) => [id, { eveil: 0, eclats: 0, variantes: [] }]));
    const pool: CreatureAppelable[] = [{ id: 'r0', rarete: 'rare' }];
    const r = appeler(a, coll, pool, 1);
    expect(r.cire).toBe(APPEL.cireDeDecouverte + 100);
    expect(r.appels.paliers).toBe(1);
    a = r.appels;
    coll = r.collection;
    expect(appeler(a, coll, pool, 1).cire).toBe(0);
  });
});

describe("l’Appel dans la partie", () => {
  it('le cadeau de départ paie dix Appels ; l’Appel ×10 coûte 1 000 Cire et rend dix révélations', () => {
    const p = nouvellePartie(['c0'], 99);
    expect(p.cire).toBe(1000);
    const r = lancerLAppel(p, COMPLET, 10);
    expect(r.revelations).toHaveLength(10);
    expect(r.etat.cire).toBe(r.cireGagnee);
    expect(r.etat.appels.total).toBe(10);
    // dix Appels d’affilée depuis zéro : la garantie Épique a forcément joué
    expect(r.revelations.some((v) => v.rarete === 'epique' || v.rarete === 'legendaire')).toBe(true);
    expect(() => lancerLAppel({ ...p, cire: 99 }, COMPLET, 1)).toThrow(/100 Cire/);
  });

  it('le compteur de variante suit l’Appel ×10 : remis à zéro par la variante, puis un par venue qui suit (audit)', () => {
    let vues = 0;
    for (let graine = 1; graine < 400 && vues < 5; graine++) {
      const p = { ...nouvellePartie(['c0'], graine), appels: { ...appelsVierges(), sansVariante: 1 } };
      const r = lancerLAppel(p, COMPLET, 10);
      const derniere = r.revelations.map((v) => v.variante !== null).lastIndexOf(true);
      if (derniere < 0) {
        expect(prochainesGaranties(r.etat.appels).variante).toBe(APPEL.variantes.garantie - 11);
        continue;
      }
      vues++;
      // une variante au 6e Appel du ×10 : quatre venues après elle, donc 96 au compteur
      expect(prochainesGaranties(r.etat.appels).variante).toBe(APPEL.variantes.garantie - (9 - derniere));
    }
    expect(vues).toBeGreaterThan(0);
  });

  it("l’Éveil coûte 1, 2, 3, 4 puis 5 Éclats", () => {
    let p: EtatDePartie = { ...nouvellePartie(['c0']), collection: { c0: { eveil: 0, eclats: 3, variantes: [] } } };
    p = eveillerDansLaPartie(p, 'c0');
    p = eveillerDansLaPartie(p, 'c0');
    expect(p.collection.c0).toMatchObject({ eveil: 2, eclats: 0 });
    expect(peutEveiller(p.collection.c0)).toBe(false);
    expect(() => eveillerDansLaPartie(p, 'c0')).toThrow(/3 Éclats/);
  });
});

describe('les paliers du Registre', () => {
  it('chaque palier payé ajoute 5 % à la Lueur par minute', () => {
    const regles = { lueur_par_minute_base: 10, lueur_croissance_par_etape: 1.08, flamme_cout_base: 30, flamme_croissance_du_cout: 1.18 };
    const p = nouvellePartie();
    const deux = { ...p, appels: { ...p.appels, paliers: 2 } };
    expect(lueurParMinuteDeLaPartie(deux, regles) / lueurParMinuteDeLaPartie(p, regles)).toBeCloseTo(1.1);
  });
});

describe('les cas limites de l’Appel', () => {
  it('garanties en sommeil : les compteurs ne montent pas, puis repartent de zéro quand les Épiques arrivent', () => {
    const sansHaute = COMPLET.filter((c) => c.rarete === 'commune' || c.rarete === 'rare');
    let a = appelsVierges();
    for (let i = 0; i < 300; i++) a = appeler(a, {}, sansHaute, 4).appels;
    expect(a.sansEpique).toBe(0);
    expect(a.sansLegendaire).toBe(0);
    expect(prochainesGaranties(a)).toMatchObject({ epique: 10, legendaire: 60 });
    // les Épiques arrivent : pas de garantie immédiate, le compte commence
    const r = appeler(a, {}, COMPLET.filter((c) => c.rarete !== 'legendaire'), 4);
    expect(r.revelation.garantie).not.toBe('legendaire');
    expect(r.appels.sansLegendaire).toBe(0);
  });

  it('la variante est garantie au centième Appel sans variante, exactement', () => {
    const a = { ...appelsVierges(), sansVariante: 99 };
    for (let g = 0; g < 30; g++) expect(appeler(a, {}, COMPLET, g).revelation.variante).not.toBeNull();
    expect(prochainesGaranties(a).variante).toBe(1);
  });

  it('une variante trouvée se montre tout de suite, nouvelle venue ou doublon', () => {
    const a = { ...appelsVierges(), sansVariante: 99 };
    const neuve = appeler(a, {}, COMPLET, 4);
    const id = neuve.revelation.id;
    expect(neuve.collection[id]!.apparence).toBe(neuve.revelation.variante);
    // un doublon qui apporte une variante nouvelle la montre aussi ; une variante déjà connue ne change rien
    const seul = COMPLET.filter((c) => c.id === id);
    const doublon = appeler(a, { [id]: { eveil: 0, eclats: 0, variantes: [] } }, seul, 4);
    expect(doublon.collection[id]!.apparence).toBe(doublon.revelation.variante);
    const deja = appeler(a, { [id]: { eveil: 0, eclats: 0, variantes: [doublon.revelation.variante!] } }, seul, 4);
    expect(deja.collection[id]!.apparence).toBeUndefined();
    // une Autre-lueur trouvée ne remplace pas un Prisme porté ; un Prisme trouvé remplace une Autre-lueur
    const v = doublon.revelation.variante!;
    const autre = v === 'prisme' ? 'autre-lueur' : 'prisme';
    const porte = appeler(a, { [id]: { eveil: 0, eclats: 0, variantes: [autre], apparence: autre } }, seul, 4);
    expect(porte.collection[id]!.apparence).toBe('prisme');
  });

  it('un pool sans Commune (un futur Phare) ne tire jamais une rareté absente', () => {
    const pool = COMPLET.filter((c) => c.rarete !== 'commune');
    const t = tauxEffectifs(pool);
    expect(t.commune).toBe(0);
    expect(t.rare).toBeCloseTo(0.9);
    let a = appelsVierges();
    for (let i = 0; i < 2000; i++) {
      const r = appeler(a, {}, pool, 8);
      expect(r.revelation.rarete).not.toBe('commune');
      a = r.appels;
    }
  });

  it('une partie neuve compte comme acquis les paliers que ses créatures de départ atteignent', () => {
    expect(nouvellePartie(['c0', 'c1', 'c2']).appels.paliers).toBe(0);
    // paliers à 4, 8, 12 et 16 entrées : onze en atteignent deux
    expect(nouvellePartie(COMPLET.slice(0, 11).map((c) => c.id)).appels.paliers).toBe(2);
    expect(nouvellePartie(COMPLET.slice(0, 16).map((c) => c.id)).appels.paliers).toBe(4);
  });
});

describe('les taux garanties comprises, calculés', () => {
  it('Registre complet : la chaîne redonne les taux réels de la section 4.8, au million de tirages près', () => {
    const t = tauxAvecGaranties(COMPLET);
    // la constante affichée (APPEL.tauxReels) est bien ce que donne le calcul, à 0,1 point près
    for (const r of ['commune', 'rare', 'epique', 'legendaire'] as const) expect(Math.abs(t[r] - APPEL.tauxReels[r])).toBeLessThan(0.001);
    expect(t.commune + t.rare + t.epique + t.legendaire).toBeCloseTo(1, 9);
    // et le calcul est rapide, mis en cache ensuite
    const debut = Date.now();
    tauxAvecGaranties(COMPLET.filter((c) => c.rarete !== 'rare'));
    expect(Date.now() - debut).toBeLessThan(400);
    const deux = Date.now();
    tauxAvecGaranties(COMPLET.filter((c) => c.rarete !== 'rare'));
    expect(Date.now() - deux).toBeLessThan(5);
  }, 30_000);

  it('sans Légendaire en jeu : la garantie Épique monte la part des Épiques (simulé : environ 15,4 %)', () => {
    const pool = COMPLET.filter((c) => c.rarete !== 'legendaire');
    const t = tauxAvecGaranties(pool);
    let a = appelsVierges();
    const coll: Record<string, Possession> = Object.fromEntries(pool.map((c) => [c.id, { eveil: 5, eclats: 0, variantes: [] }]));
    let epiques = 0;
    const N = 200_000;
    for (let i = 0; i < N; i++) {
      const r = appeler(a, coll, pool, 99);
      a = r.appels;
      if (r.revelation.rarete === 'epique') epiques++;
    }
    expect(Math.abs(t.epique - epiques / N)).toBeLessThan(0.004);
    expect(t.legendaire).toBe(0);
  });
});

describe('les Phares d’élément (étape U)', () => {
  it('gardent les taux et les garanties ; la créature vient de l’élément quand sa rareté y en a une', async () => {
    const { appeler, appelsVierges } = await import('../src/index');
    const pool = [
      { id: 'c1', rarete: 'commune' as const },
      { id: 'c2', rarete: 'commune' as const },
      { id: 'r1', rarete: 'rare' as const },
    ];
    const prefere = new Set(['c2']);
    let appels = appelsVierges();
    let collection = {};
    const vus: string[] = [];
    const rarSans: string[] = [];
    for (let i = 0; i < 60; i++) {
      const avec = appeler(appels, collection, pool, 11, prefere);
      const sans = appeler(appels, collection, pool, 11);
      // même rareté tirée, avec ou sans Phare
      expect(pool.find((c) => c.id === avec.revelation.id)!.rarete).toBe(pool.find((c) => c.id === sans.revelation.id)!.rarete);
      vus.push(avec.revelation.id);
      rarSans.push(sans.revelation.id);
      appels = avec.appels;
      collection = avec.collection;
    }
    // les Communes viennent toutes de l’élément (c2) ; les Rares, qu’il n’a pas, de tout le Registre
    expect(vus.filter((id) => id.startsWith('c')).every((id) => id === 'c2')).toBe(true);
    expect(vus).toContain('r1');
    expect(rarSans).toContain('c1');
  });
});

