/** Petites règles de typographie et d’affichage des nombres, communes aux écrans. */

/** Les textes gardent ensemble « 15 % », « 2,2 × ATQ », le deux-points, « ! », « ? » et les guillemets : espaces insécables. */
export const insecable = (t: string): string =>
  t.replace(/ (%|×|:|;|!|\?|»)/g, '\u00a0$1').replace(/× /g, '×\u00a0').replace(/« /g, '«\u00a0');

/** Un grand nombre en trois chiffres au plus, avec k ou M : 9876, 36,7 k, 593 k, 2,96 M (espace insécable). */
export const compact = (v: number): string => {
  if (v < 10_000) return `${v}`;
  // on arrondit d’abord à trois chiffres significatifs, puis on choisit l’unité sur la valeur arrondie (99 960 → 100k, pas 100,0k)
  const ordre = Math.floor(Math.log10(v));
  const arrondi = Math.round(v / 10 ** (ordre - 2)) * 10 ** (ordre - 2);
  const [n, suffixe] = arrondi < 1_000_000 ? [arrondi / 1000, 'k'] : [arrondi / 1_000_000, 'M'];
  const chiffres = n >= 100 ? 0 : n >= 10 ? 1 : 2;
  return `${n.toFixed(chiffres).replace('.', ',')}\u00a0${suffixe}`;
};

/** Un nombre exact, groupé par trois chiffres (espace insécable) : 522 589. Pour les compteurs. */
export const groupe = (v: number): string => Math.floor(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/**
 * Des parts qui font 1, arrondies au dixième de pour cent sans que le total s’écarte de 100 % :
 * on arrondit vers le bas, puis on rend les dixièmes manquants aux plus grands restes.
 */
export function partsArrondies<K extends string>(parts: Record<K, number>): Record<K, number> {
  const cles = Object.keys(parts) as K[];
  const total = cles.reduce((t, k) => t + parts[k], 0);
  const dixiemes = cles.map((k) => (parts[k] / (total || 1)) * 1000);
  const bas = dixiemes.map(Math.floor);
  let manque = 1000 - bas.reduce((t, v) => t + v, 0);
  const ordre = dixiemes.map((v, i) => [v - bas[i]!, i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of ordre) {
    if (manque <= 0) break;
    bas[i]! += 1;
    manque--;
  }
  return Object.fromEntries(cles.map((k, i) => [k, bas[i]! / 1000])) as Record<K, number>;
}
