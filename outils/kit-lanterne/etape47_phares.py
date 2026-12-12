"""
Les quatre Phares d'élément (étape 47, conversation F, rendu 9) : une planche 4 × 2 sur magenta, colonnes
Braise, Onde, Sève, Foudre ; rangée 1 éteinte, rangée 2 allumée. Chaque case est ramenée à la taille du fanal
de l'étape 31 (34 × 58, la lanterne du décor), par médiane de blocs et nuancier de la bible, comme fanal.png.
Sortie : public/combat/lanterne/phares.png, une bande de 8 images (braise, onde, seve, foudre éteints, puis allumés).
"""
import sys, numpy as np
from PIL import Image
sys.path.insert(0, '/home/claude/patalight/outils/calques')
from extraire_calques import magenta, palette
R = '/home/claude/patalight/ressources/brut/conversation-F-statuts-evolution-phares/recu/'
O = '/home/claude/patalight/paquets/jeu/public/combat/lanterne/'
im = np.asarray(Image.open(R + '9.jpeg').convert('RGB')).astype(int)
H, W = im.shape[:2]; cw, ch = W / 4, H / 2
frames = []
for rangee in range(2):
    for k in range(4):
        c = im[int(rangee * ch):int((rangee + 1) * ch), int(k * cw):int((k + 1) * cw)]
        m = ~magenta(c); ys, xs = np.nonzero(m)
        # la plus grande masse : on écarte les poussières de bord
        x0, x1, y0, y1 = np.percentile(xs, 0.2), np.percentile(xs, 99.8), np.percentile(ys, 0.2), np.percentile(ys, 99.8)
        # même hauteur que le fanal (56 lignes utiles), largeur dans la même proportion
        sy = (y1 - y0 + 1) / 56; sx = sy
        lw = min(34, int(round((x1 - x0 + 1) / sx)))
        ox = (34 - lw) // 2
        out = np.zeros((58, 34, 4), np.uint8)
        for j in range(56):
            for i in range(lw):
                yy = int(y0 + (j + 0.5) * sy); xx = int(x0 + (i + 0.5) * sx)
                blk = c[max(0, yy - 2):yy + 3, max(0, xx - 2):xx + 3].reshape(-1, 3)
                px = np.median(blk, axis=0)
                if magenta(px[None, None])[0, 0]: continue
                out[j + 1, i + ox, :3] = palette(px[None, None])[0, 0]; out[j + 1, i + ox, 3] = 255
        # les franges roses du halo (comme fanal.png) : un pixel violet ou rose qui touche le vide tombe, deux passes
        for _ in range(2):
            vide = out[..., 3] == 0
            touche = np.zeros_like(vide)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)): touche |= np.roll(np.roll(vide, dy, 0), dx, 1)
            r, g, b = (out[..., i].astype(int) for i in range(3))
            rose = (r > g + 25) & (b > g + 25)
            out[touche & rose & ~vide] = 0
        frames.append(out)
        print(['éteint', 'allumé'][rangee], ['braise', 'onde', 'seve', 'foudre'][k], 'largeur', lw)
bande = np.concatenate(frames, axis=1)
Image.fromarray(bande, 'RGBA').save(O + 'phares.png')
Image.fromarray(bande, 'RGBA').resize((34 * 8 * 5, 58 * 5), Image.NEAREST).save('/tmp/y/phares.png')
