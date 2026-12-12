/**
 * La silhouette d'une créature inconnue du Registre (section 7.3), calculée sur
 * ses pixels RGBA : tout devient noir de nuit sauf sa lueur, les pixels les
 * plus vifs (au plus 12 % de la créature). Une créature presque sans lueur
 * reçoit un petit cœur de la couleur de son élément, sur le pixel opaque le
 * plus proche du centre de sa forme. Un liseré couleur de brume fait lire la
 * forme sur la nuit. Pur : rien ne touche au navigateur, d'où les tests.
 */
export const PART_ALLUMEE = 0.12;
export const SEUIL_DU_COEUR = 0.02;
const NUIT = [0x0e, 0x0d, 0x1c] as const;
const BRUME = [0x58, 0x6b, 0x95] as const;

export function eteindre(p: Uint8ClampedArray, largeur: number, hauteur: number, coeur: number): { allumes: number; opaques: number; coeur: boolean } {
  const notes: { i: number; note: number }[] = [];
  let opaques = 0;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3]! === 0) continue;
    opaques++;
    const max = Math.max(p[i]!, p[i + 1]!, p[i + 2]!);
    const min = Math.min(p[i]!, p[i + 1]!, p[i + 2]!);
    if (max >= 150 && max - min >= 60) notes.push({ i, note: max + (max - min) });
  }
  notes.sort((a, b) => b.note - a.note);
  const allumes = new Set(notes.slice(0, Math.round(opaques * PART_ALLUMEE)).map((n) => n.i));
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3]! === 0) continue;
    sx += (i / 4) % largeur;
    sy += Math.floor(i / 4 / largeur);
    if (allumes.has(i)) continue;
    p[i] = NUIT[0];
    p[i + 1] = NUIT[1];
    p[i + 2] = NUIT[2];
  }
  let avecCoeur = false;
  if (opaques > 0 && allumes.size < opaques * SEUIL_DU_COEUR) {
    // le pixel opaque le plus proche du centre de la forme (une forme en anneau n'a rien en son centre)
    const cx = sx / opaques;
    const cy = sy / opaques;
    let meilleur = -1;
    let d2 = Infinity;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3]! === 0) continue;
      const x = (i / 4) % largeur;
      const y = Math.floor(i / 4 / largeur);
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < d2) {
        d2 = d;
        meilleur = i / 4;
      }
    }
    const x0 = meilleur % largeur;
    const y0 = Math.floor(meilleur / largeur);
    // une petite croix de 5 pixels, seulement sur la créature
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = x0 + dx;
      const y = y0 + dy;
      if (x < 0 || y < 0 || x >= largeur || y >= hauteur) continue;
      const i = (y * largeur + x) * 4;
      if (p[i + 3]! === 0) continue;
      p[i] = (coeur >> 16) & 255;
      p[i + 1] = (coeur >> 8) & 255;
      p[i + 2] = coeur & 255;
      avecCoeur = true;
    }
  }
  const opaque = (x: number, y: number) => x >= 0 && y >= 0 && x < largeur && y < hauteur && p[(y * largeur + x) * 4 + 3]! > 0;
  const lisere: number[] = [];
  for (let y = 0; y < hauteur; y++)
    for (let x = 0; x < largeur; x++) if (!opaque(x, y) && (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1))) lisere.push((y * largeur + x) * 4);
  for (const i of lisere) {
    p[i] = BRUME[0];
    p[i + 1] = BRUME[1];
    p[i + 2] = BRUME[2];
    p[i + 3] = 255;
  }
  return { allumes: allumes.size, opaques, coeur: avecCoeur };
}
