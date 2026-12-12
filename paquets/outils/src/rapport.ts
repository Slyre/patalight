/** Mise en forme des mesures d'un nettoyage, pour la ligne de commande. */
import type { Mesures } from './nettoyer';

const nombre = (v: number, decimales = 0): string =>
  v.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
const pourcent = (part: number, decimales = 1): string => `${nombre(100 * part, decimales)} %`;

export function rapport(nom: string, m: Mesures): string {
  const lignes: string[] = [];
  const ligne = (titre: string, texte: string): void => {
    lignes.push(`  ${titre.padEnd(10)} ${texte}`);
  };
  const { x, y, libre, attendu, retenue } = m.grille;

  lignes.push(`${nom}  (${m.source.largeur}×${m.source.hauteur})`);
  if (attendu) {
    ligne(
      'Grille',
      `pas de ${nombre(x.pas, 2)} × ${nombre(y.pas, 2)} px, soit ${nombre(m.source.largeur / x.pas, 1)} × ${nombre(m.source.hauteur / y.pas, 1)} cases` +
        ` (attendu ${attendu.colonnes} × ${attendu.rangees})`,
    );
    ligne('', `recherche libre : ${nombre(libre.pasX, 2)} × ${nombre(libre.pasY, 2)} px, soit ${nombre(libre.casesX, 1)} × ${nombre(libre.casesY, 1)} cases`);
  } else {
    ligne('Grille', `celle du modèle : ${retenue.colonnes} × ${retenue.rangees} cases, au pas de ${nombre(x.pas, 2)} × ${nombre(y.pas, 2)} px`);
  }
  ligne(
    '',
    `arêtes à ${nombre((x.ecartMoyen + y.ecartMoyen) / 2, 2)} px de la trame en moyenne, 95 % sous ${nombre(Math.max(x.ecart95, y.ecart95), 1)} px`,
  );
  ligne('Netteté', `${pourcent(m.cases.nettete)} des ${nombre(m.cases.contenu)} cases dessinées sont d'une seule couleur`);
  ligne('', `aux frontières de couleur : ${pourcent(m.cases.netteteDesFrontieres)} des ${nombre(m.cases.frontieres)} cases`);
  ligne(
    'Alpha',
    `${nombre(m.alpha.bruit)} pixel${m.alpha.bruit > 1 ? 's' : ''} de bruit effacé${m.alpha.bruit > 1 ? 's' : ''} ; ${pourcent(m.alpha.partSemiTransparente)} des pixels visibles sont semi-transparents`,
  );
  if (m.palette) {
    ligne('Palette', `${pourcent(m.palette.conformes)} des cases déjà dans ${m.palette.nom} ; écart moyen de ${nombre(m.palette.ecartMoyen, 1)}`);
    if (m.palette.ecarts.length > 0) {
      const liste = m.palette.ecarts
        .slice(0, 4)
        .map((e) => `${e.couleur} → ${e.vers} (${nombre(e.cases)} case${e.cases > 1 ? 's' : ''})`)
        .join(', ');
      ligne('', `hors palette : ${liste}`);
    }
  }
  const fusions = m.couleurs.fusions.map((f) => `${f.de} → ${f.vers} (${nombre(f.cases)})`).join(', ');
  ligne(
    'Couleurs',
    m.couleurs.fusions.length > 0
      ? `${m.couleurs.avant} ramenées à ${m.couleurs.apres} : ${fusions}`
      : `${m.couleurs.apres}`,
  );
  if (m.contour) ligne('Contour', `${pourcent(m.contour.partSombre, 0)} des ${nombre(m.contour.bord)} pixels de bord ont la couleur du contour`);
  ligne('Isolés', `${nombre(m.orphelins)} pixel${m.orphelins > 1 ? 's' : ''} sans voisin`);
  if (m.cadrage.boite && m.cadrage.taille) {
    const [g, h, d, b] = m.cadrage.boite;
    const [l, t] = m.cadrage.taille;
    const dansLaZone = m.cadrage.zone
      ? ` ; ${m.cadrage.zone.respectee ? 'dans' : 'HORS de'} la zone centrale de ${m.cadrage.zone.cote} × ${m.cadrage.zone.cote}`
      : '';
    const pose = m.cadrage.toile
      ? `posée sur la toile de ${m.cadrage.toile} × ${m.cadrage.toile}, de (${g}, ${h}) à (${d}, ${b})`
      : `de (${g}, ${h}) à (${d}, ${b})${m.cadrage.replace ? ' ; replacé dans le cadre' : ''}`;
    ligne('Cadrage', `créature de ${l} × ${t} pixels, ${pose}${dansLaZone}`);
  }
  if (m.gabarit > 0) ligne('Gabarit', `${nombre(m.gabarit)} pixels magenta effacés : le modèle a laissé une trace du gabarit`);
  ligne('Verdict', m.verdict.accepte ? 'ACCEPTÉE' : `REFUSÉE : ${m.verdict.raisons.join(' ; ')}`);
  return lignes.join('\n');
}
