"""
Poses de combat → toiles 128×128, sur la palette Veille 48 et la ligne de sol du sprite de repos.

- Poses prises chez Gemini : cases de la planche de poses (grille 4×3 de cases 80×80), ramenées sur la palette,
  nettoyées des poussières, recalées pour que le bas de la créature tombe sur le même rang que son sprite.
- Poses fabriquées à partir des calques, quand celle de Gemini a dérivé du design : chaque calque est décalé
  de quelques pixels vers la gauche (la créature se penche vers l'adversaire).
- Grésil : pose de Gemini (deuxième essai) + son noyau doré repris du calque 5, recalé sur le corps.

Usage : python3 poses.py <dossier recus> <dossier calques> <dossier sprites> <dossier sortie>
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from extraire_calques import cases, magenta, palette, N, X0, Y0

ORDRE = ['flammeche', 'rempart', 'braise', 'givre', 'azur', 'aigle', 'maree', 'prisme', 'cobra', 'mante', 'rubis']
# d'où vient chaque pose
SOURCE = {'flammeche': 'poses', 'rempart': 'poses', 'braise': 'poses', 'givre': 'poses-2', 'azur': 'calques', 'aigle': 'poses-2',
          'maree': 'poses', 'prisme': 'calques', 'cobra': 'poses', 'mante': 'poses', 'rubis': 'poses'}
# décalages des calques pour les poses fabriquées : (dx, dy) par calque, de l'arrière vers l'avant
PENCHE = {
    'azur': [(2, 0), (-2, 0), (-3, -1), (-1, 0)],
    'prisme': [(-1, -1), (0, 0), (-2, 0), (-3, -1), (-3, 0)],
}


def toile_de(c80, sol_cible, couleurs):
    """Une case 80×80 ramenée sur les couleurs du sprite de repos, sans poussière ni frange magenta, posée sur le rang de sol voulu."""
    m = ~magenta(c80)
    # la frange : un pixel de bord teinté de magenta (mélange avec le fond) est du fond
    teinte = (c80[..., 0] > 150) & (c80[..., 2] > 140) & (c80[..., 1] < np.minimum(c80[..., 0], c80[..., 2]) - 50)
    bord = m & ~ndimage.binary_erosion(m)
    m &= ~(bord & teinte)
    m = ndimage.binary_opening(m, structure=np.ones((2, 2)))
    lab, n = ndimage.label(m)
    if n > 1:
        tailles = ndimage.sum(m, lab, range(1, n + 1))
        garde = [i + 1 for i, t in enumerate(tailles) if t >= 6]
        m = np.isin(lab, garde)
    rgba = np.zeros((N, N, 4), np.uint8)
    d = ((c80[m][:, None, :] - couleurs) ** 2).sum(-1)
    rgba[m, :3] = couleurs[d.argmin(-1)]
    rgba[m, 3] = 255
    ys = np.nonzero(m)[0]
    dy = sol_cible - (Y0 + ys.max())
    toile = np.zeros((128, 128, 4), np.uint8)
    toile[Y0:Y0 + N, X0:X0 + N] = rgba
    return np.roll(toile, dy, axis=0)


def sol_de(arr):
    return np.nonzero(arr[..., 3] > 0)[0].max()


def main():
    recus, dcalques, dsprites, sortie = sys.argv[1:5]
    os.makedirs(sortie, exist_ok=True)
    planches = {k: cases(Image.open(os.path.join(recus, f'{k}.png'))) for k in ('poses', 'poses-2')}
    for i, cid in enumerate(ORDRE):
        sprite = np.asarray(Image.open(os.path.join(dsprites, f'{cid}.png')).convert('RGBA'))
        sol = sol_de(sprite)
        src = SOURCE[cid]
        if src == 'calques':
            toile = np.zeros((128, 128, 4), np.uint8)
            for k, (dx, dy) in enumerate(PENCHE[cid]):
                c = np.asarray(Image.open(os.path.join(dcalques, f'{cid}-{k + 1}.png')).convert('RGBA'))
                c = np.roll(np.roll(c, dy, 0), dx, 1)
                a = c[..., 3] > 0
                toile[a] = c[a]
        else:
            # les couleurs de la créature : celles de son sprite de repos, rien d'autre
            couleurs = np.unique(sprite[sprite[..., 3] > 0][:, :3], axis=0).astype(int)
            toile = toile_de(planches[src][i], sol, couleurs)
            if cid == 'givre':
                # le noyau doré du calque 5, posé au même endroit relatif du corps
                corps = np.asarray(Image.open(os.path.join(dcalques, 'givre-2.png')))[..., 3] > 0
                noyau = np.asarray(Image.open(os.path.join(dcalques, 'givre-5.png')).convert('RGBA'))
                yc, xc = np.nonzero(corps)
                yn, xn = np.nonzero(noyau[..., 3] > 0)
                rx = (xn.mean() - xc.min()) / (xc.max() - xc.min())
                ry = (yn.mean() - yc.min()) / (yc.max() - yc.min())
                yp, xp = np.nonzero(toile[..., 3] > 0)
                cible_x = xp.min() + rx * (xp.max() - xp.min())
                cible_y = yp.min() + ry * (yp.max() - yp.min())
                dx = int(round(cible_x - xn.mean()))
                dy = int(round(cible_y - yn.mean()))
                n2 = np.roll(np.roll(noyau, dy, 0), dx, 1)
                a = (n2[..., 3] > 0) & (toile[..., 3] > 0)
                toile[a] = n2[a]
        Image.fromarray(toile, 'RGBA').save(os.path.join(sortie, f'{cid}.png'))
        h = 112 - np.nonzero(toile[..., 3] > 0)[0].min()
        print(f'{cid:10s} {src:8s} sol {sol_de(toile)} (repos {sol})  hauteur {h}  pixels {int((toile[..., 3] > 0).sum())}')


if __name__ == '__main__':
    main()
