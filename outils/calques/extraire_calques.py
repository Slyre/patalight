"""
Calques d'une planche Gemini → cinq calques 128×128 par créature, alignés sur le sprite d'origine.

Règles (section 5.6 du Plan) :
- chaque pixel visible de l'empilement reprend la couleur exacte du sprite d'origine ;
- seules les zones cachées (sous une pièce plus en avant) gardent la reconstruction de Gemini,
  ramenée sur la palette Veille 48 ;
- un pixel d'origine qu'aucun calque ne couvre est rattaché au calque voisin qui en a le plus autour ;
- un pixel de calque hors de la silhouette d'origine et visible est retiré (la silhouette ne change pas) ;
- l'empilement final redonne le sprite d'origine à 100 %, ce que le script vérifie.

Usage : python3 extraire_calques.py <planche.png> <dossier des calques recus> <dossier des sprites> <dossier de sortie> id1 id2 ...
La planche est la grille 4×3 de cases 80×80 (×8) envoyée à Gemini ; la case i couvre la zone
x 24..104, y 40..120 de la toile 128×128 du sprite.
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage

H48 = "#0e0d1c #1a1a31 #292d4e #3d4870 #586b95 #7f97bb #ab9476 #d6c5a7 #f3ebd5 #484e55 #7d848c #b8bfc5 #3d241e #66402e #916343 #b98f67 #dac09d #5b161f #a51f1e #df500c #f8962d #fdd990 #162c55 #085491 #028cbc #46c7df #baf0f3 #013a2a #03663b #2b9c3f #85cf4c #d7f296 #5e4205 #937706 #c9b200 #eae142 #f7f7b0 #382551 #5f4193 #8b6ed0 #b8abf5 #e3e1ff #652139 #aa3458 #e1627c #faa29f #ffdccd #ffffff".split()
P = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in H48])
N = 80          # taille d'une case en pixels de sprite
X0, Y0 = 24, 40  # coin de la case dans la toile 128×128


def cases(im, n=N):
    """Échantillonne chaque case de la grille 4×3 en n×n pixels (médiane du cœur de chaque bloc)."""
    a = np.asarray(im.convert('RGB')).astype(int)
    H, W = a.shape[:2]
    cw, ch = W / 4, H / 3
    out = []
    for i in range(12):
        cx, cy = (i % 4) * cw, (i // 4) * ch
        g = np.zeros((n, n, 3), int)
        for j in range(n):
            y0 = int(cy + (j + 0.3) * ch / n); y1 = max(y0 + 1, int(cy + (j + 0.7) * ch / n))
            for k in range(n):
                x0 = int(cx + (k + 0.3) * cw / n); x1 = max(x0 + 1, int(cx + (k + 0.7) * cw / n))
                g[j, k] = np.median(a[y0:y1, x0:x1].reshape(-1, 3), axis=0)
        out.append(g)
    return out


def magenta(c):
    return (c[..., 0] > 190) & (c[..., 1] < 90) & (c[..., 2] > 190)


def palette(c):
    d = ((c[..., None, :] - P) ** 2).sum(-1)
    return P[d.argmin(-1)]


def main():
    planche, recus, sprites, sortie = sys.argv[1:5]
    ids = sys.argv[5:]
    os.makedirs(sortie, exist_ok=True)
    couches = [cases(Image.open(os.path.join(recus, f'layer_{k}.png'))) for k in range(1, 6)]
    rapport = {}
    for i, cid in enumerate(ids):
        sprite = np.asarray(Image.open(os.path.join(sprites, f'{cid}.png')).convert('RGBA')).astype(int)
        orig = sprite[Y0:Y0 + N, X0:X0 + N]
        mo = orig[..., 3] > 0
        masques = [~magenta(couches[k][i]) for k in range(5)]
        # nettoyer : une poussière isolée de 1 pixel n'est pas une pièce
        masques = [ndimage.binary_opening(m, structure=np.ones((2, 2))) | (m & mo) for m in masques]
        # quelle couche se voit en chaque pixel d'origine : la plus en avant qui le couvre
        dessus = np.full((N, N), -1)
        for k in range(5):
            dessus[masques[k] & mo] = k
        # pixels d'origine qu'aucune couche ne couvre : on les donne à la couche la plus présente autour
        orphelins = mo & (dessus < 0)
        if orphelins.any():
            ys, xs = np.nonzero(orphelins)
            for y, x in zip(ys, xs):
                fen = dessus[max(0, y - 3):y + 4, max(0, x - 3):x + 4]
                v = fen[fen >= 0]
                k = int(np.bincount(v).argmax()) if v.size else int(np.argmax([m.sum() for m in masques]))
                dessus[y, x] = k
                masques[k][y, x] = True
        calques = []
        for k in range(5):
            rgba = np.zeros((N, N, 4), np.uint8)
            m = masques[k]
            # caché = couvert par une couche plus en avant ; seul le caché garde la couleur de Gemini
            plus_avant = np.zeros((N, N), bool)
            for k2 in range(k + 1, 5):
                plus_avant |= masques[k2] & mo
            visible = m & mo & (dessus == k)
            cache = m & mo & plus_avant & (dessus != k)
            # hors silhouette : seulement s'il est caché par une couche plus en avant hors silhouette (rare) → on le retire
            rgba[visible, :3] = orig[visible, :3]
            rgba[cache, :3] = palette(couches[k][i][cache])
            rgba[visible | cache, 3] = 255
            calques.append(rgba)
        # vérification : l'empilement redonne l'original
        pile = np.zeros((N, N, 4), np.uint8)
        for c in calques:
            a = c[..., 3] > 0
            pile[a] = c[a]
        ecart = int((np.abs(pile.astype(int) - orig).max(-1) > 0).sum())
        rapport[cid] = {'pixels': int(mo.sum()), 'ecart': ecart, 'orphelins': int(orphelins.sum()), 'pieces': [int(c[..., 3].astype(bool).sum()) for c in calques]}
        for k, c in enumerate(calques):
            toile = np.zeros((128, 128, 4), np.uint8)
            toile[Y0:Y0 + N, X0:X0 + N] = c
            Image.fromarray(toile, 'RGBA').save(os.path.join(sortie, f'{cid}-{k + 1}.png'))
    json.dump(rapport, open(os.path.join(sortie, 'rapport.json'), 'w'), indent=1)
    for k, v in rapport.items():
        print(f"{k:10s} écart {v['ecart']:3d} / {v['pixels']}  orphelins {v['orphelins']:3d}  pièces {v['pieces']}")


if __name__ == '__main__':
    main()
