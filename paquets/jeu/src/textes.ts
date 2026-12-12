/** Petites règles de typographie et d'affichage des nombres, communes aux écrans. */

/** Les textes gardent ensemble « 15 % », « 2,2 × ATQ » et le deux-points : espaces insécables. */
export const insecable = (t: string): string => t.replace(/ (%|×|:|;)/g, ' $1').replace(/× /g, '× ');

/** Un grand nombre en trois chiffres au plus, avec k ou M : 9876, 36,7k, 593k, 2,96M. */
export const compact = (v: number): string => {
  if (v < 10_000) return `${v}`;
  // on arrondit d'abord à trois chiffres significatifs, puis on choisit l'unité sur la valeur arrondie (99 960 → 100k, pas 100,0k)
  const ordre = Math.floor(Math.log10(v));
  const arrondi = Math.round(v / 10 ** (ordre - 2)) * 10 ** (ordre - 2);
  const [n, suffixe] = arrondi < 1_000_000 ? [arrondi / 1000, 'k'] : [arrondi / 1_000_000, 'M'];
  const chiffres = n >= 100 ? 0 : n >= 10 ? 1 : 2;
  return `${n.toFixed(chiffres).replace('.', ',')}${suffixe}`;
};
