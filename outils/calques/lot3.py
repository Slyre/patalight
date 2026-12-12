"""
Calques, yeux et poses du lot 3 (étapes 28 et 29) : Ferlou, Écuyor, Brumet.

La planche envoyée à Gemini (2-planche.png) a une rangée de 3 cases, chacune la
toile 128×128 entière agrandie 6 fois. Mêmes règles que extraire_calques.py :
- Ferlou et Brumet : chaque pixel visible de l'empilement reprend la couleur
  exacte du sprite d'origine ; seul le caché garde la reconstruction de Gemini ;
- Écuyor : son pistolet devient un bouclier doré (demandé à Gemini), donc son
  sprite de référence est l'empilement lui-même, ramené sur Veille 48 et
  nettoyé ; il est écrit en paladin-1-bouclier.png, l'original reste. Décision du
  11 décembre : le bouclier passe à droite de l'image, comme dans sa lignée
  (bouclier_a_droite).
- Yeux (étape 29) : planche de 2 cases 640×640 (toile ×5). Les pixels qui
  changent dans la tête entre l'original et « fermé » / « touché » forment le
  calque des yeux, posé sur une copie du calque 5 (la tête).
- Poses : celles de Gemini ont dérivé (plus grandes, Ferlou a pris les pointes
  de son stade 2) ; elles sont fabriquées depuis les calques, penchés vers la gauche.

Usage : python3 lot3.py <racine du dépôt> [calques | yeux | tout]
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from extraire_calques import magenta, palette

RACINE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/patalight'
RECU = f'{RACINE}/ressources/brut/etape-28-calques-lot3/recu/'
YEUX_RECU = f'{RACINE}/ressources/brut/etape-29-yeux-lot3/recu/'
SPRITES = f'{RACINE}/ressources/propre/lot3/'
PUB = f'{RACINE}/paquets/jeu/public/combat/'
IDS = ['loup', 'paladin', 'spectre']
N = 128


def cases(im, cols, n=N, rows=1):
    a = np.asarray(im.convert('RGB')).astype(int)
    H, W = a.shape[:2]
    cw, ch = W / cols, H / rows
    out = []
    for i in range(cols * rows):
        cx, cy = (i % cols) * cw, (i // cols) * ch
        g = np.zeros((n, n, 3), int)
        for j in range(n):
            y0 = int(cy + (j + 0.3) * ch / n); y1 = max(y0 + 1, int(cy + (j + 0.7) * ch / n))
            for k in range(n):
                x0 = int(cx + (k + 0.3) * cw / n); x1 = max(x0 + 1, int(cx + (k + 0.7) * cw / n))
                g[j, k] = np.median(a[y0:y1, x0:x1].reshape(-1, 3), axis=0)
        out.append(g)
    return out


def nettoyer(m):
    # une ouverture 2×2 retire les poussières ; on rend ensuite les pointes d'un pixel qui touchent le corps
    ouvert = ndimage.binary_opening(m, structure=np.ones((2, 2)))
    m = ouvert | (m & ndimage.binary_dilation(ouvert, structure=np.ones((3, 3))))
    lab, n = ndimage.label(m)
    if n > 1:
        tailles = ndimage.sum(m, lab, range(1, n + 1))
        for i, t in enumerate(tailles):
            if t < 4: m[lab == i + 1] = False
    return m


def frange(c):
    """Un pixel de bord teinté de magenta (mélange avec le fond) est du fond."""
    return (c[..., 0] > 150) & (c[..., 2] > 140) & (c[..., 1] < np.minimum(c[..., 0], c[..., 2]) - 50)


def main():
    couches = [cases(Image.open(RECU + f'layer_{k}.jpg'), 3) for k in range(1, 6)]
    rapport = {}
    for i, cid in enumerate(IDS):
        masques = []
        for k in range(5):
            c = couches[k][i]
            m = ~magenta(c) & ~frange(c)
            if cid == 'paladin':
                # Écuyor n'a aucun rose : un pixel qui tombe sur la rampe rose est une frange du fond magenta
                roses = np.array([[0x65, 0x21, 0x39], [0xaa, 0x34, 0x58], [0xe1, 0x62, 0x7c], [0xfa, 0xa2, 0x9f], [0xff, 0xdc, 0xcd], [0x5f, 0x41, 0x93], [0x8b, 0x6e, 0xd0]])
                sp = palette(c)
                m &= ((sp[..., None, :] - roses) ** 2).sum(-1).min(-1) > 0
            masques.append(nettoyer(m))
        if cid == 'paladin':
            # la référence est l'empilement de Gemini lui-même (le bouclier remplace le pistolet)
            ref = np.zeros((N, N, 4), int)
            for k in range(5):
                m = masques[k]
                ref[m, :3] = palette(couches[k][i][m]); ref[m, 3] = 255
            # le bas de la créature sur la ligne 111, comme les autres
            ys = np.nonzero(ref[..., 3])[0]
            dy = 111 - ys.max()
            ref = np.roll(ref, dy, axis=0)
            masques = [np.roll(m, dy, axis=0) for m in masques]
            couches_i = [np.roll(couches[k][i], dy, axis=0) for k in range(5)]
            # le sprite d'origine (au pistolet) reste dans propre ; la version au bouclier est écrite à côté
            Image.fromarray(ref.astype(np.uint8), 'RGBA').save(SPRITES + 'paladin-1-bouclier.png')
        else:
            ref = np.asarray(Image.open(SPRITES + f'{cid}-1.png').convert('RGBA')).astype(int)
            couches_i = [couches[k][i] for k in range(5)]
            # recalage : le décalage qui superpose le mieux l'empilement et la silhouette d'origine
            union = np.zeros((N, N), bool)
            for m in masques: union |= m
            mo0 = ref[..., 3] > 0
            meilleur = (-1, 0, 0)
            for dy in range(-6, 7):
                for dx in range(-6, 7):
                    s = (np.roll(np.roll(union, dy, 0), dx, 1) & mo0).sum() - 0.5 * (np.roll(np.roll(union, dy, 0), dx, 1) & ~mo0).sum()
                    if s > meilleur[0]: meilleur = (s, dy, dx)
            _, dy, dx = meilleur
            masques = [np.roll(np.roll(m, dy, 0), dx, 1) for m in masques]
            couches_i = [np.roll(np.roll(c, dy, 0), dx, 1) for c in couches_i]
        mo = ref[..., 3] > 0
        dessus = np.full((N, N), -1)
        for k in range(5):
            dessus[masques[k] & mo] = k
        orphelins = mo & (dessus < 0)
        for y, x in zip(*np.nonzero(orphelins)):
            fen = dessus[max(0, y - 3):y + 4, max(0, x - 3):x + 4]
            v = fen[fen >= 0]
            k = int(np.bincount(v).argmax()) if v.size else int(np.argmax([m.sum() for m in masques]))
            dessus[y, x] = k; masques[k][y, x] = True
        calques = []
        for k in range(5):
            rgba = np.zeros((N, N, 4), np.uint8)
            m = masques[k]
            plus_avant = np.zeros((N, N), bool)
            for k2 in range(k + 1, 5): plus_avant |= masques[k2] & mo
            visible = m & mo & (dessus == k)
            cache = m & mo & plus_avant & (dessus != k)
            rgba[visible, :3] = ref[visible, :3]
            rgba[cache, :3] = palette(couches_i[k][cache])
            rgba[visible | cache, 3] = 255
            calques.append(rgba)
        if cid == 'spectre':
            # Brumet se fondait dans la nuit : son corps monte d'un cran sur la rampe de la nuit, et la lune
            # accroche le haut et la gauche de sa silhouette assemblée (pas le bord de chaque pièce : pas de couture)
            sombre = np.array([0x16, 0x2c, 0x55])
            union = np.zeros((N, N), bool)
            for c in calques: union |= c[..., 3] > 0
            dessus_vide = np.zeros_like(union); dessus_vide[1:] = ~union[:-1]; dessus_vide[0] = True
            gauche_vide = np.zeros_like(union); gauche_vide[:, 1:] = ~union[:, :-1]; gauche_vide[:, 0] = True
            haut = union & (dessus_vide | gauche_vide)
            for c in calques:
                a = c[..., 3] > 0
                fonce = a & (np.abs(c[..., :3].astype(int) - sombre).sum(-1) == 0)
                c[fonce & ~haut, :3] = [0x3d, 0x48, 0x70]
                c[fonce & haut, :3] = [0x58, 0x6b, 0x95]
            ref = ref.copy()
            pile0 = np.zeros((N, N, 4), np.uint8)
            for c in calques:
                a = c[..., 3] > 0; pile0[a] = c[a]
            ref[..., :3] = np.where(pile0[..., 3:] > 0, pile0[..., :3], ref[..., :3])
        if cid == 'paladin':
            calques = bouclier_a_droite(calques)
            ref = np.zeros((N, N, 4), int)
            for c in calques:
                a = c[..., 3] > 0; ref[a] = c[a]
        pile = np.zeros((N, N, 4), np.uint8)
        for c in calques:
            a = c[..., 3] > 0; pile[a] = c[a]
        ecart = int((np.abs(pile.astype(int) - ref).max(-1) > 0).sum())
        pieces = [int(c[..., 3].astype(bool).sum()) for c in calques]
        rapport[cid] = {'pixels': int(mo.sum()), 'ecart': ecart, 'orphelins': int(orphelins.sum()), 'pieces': pieces}
        n_calques = 5 if pieces[4] > 0 else 4
        for k in range(n_calques):
            Image.fromarray(calques[k], 'RGBA').save(PUB + f'calques/{cid}-{k + 1}.png')
        Image.fromarray(ref.astype(np.uint8), 'RGBA').save(PUB + f'creatures/{cid}.png')
        if cid in YEUX: recaler_les_yeux(cid, YEUX[cid])
        rapport[cid]['calques'] = n_calques
        # la pose de combat : chaque calque décalé vers la gauche, plus fort à l'avant (la créature se penche)
        # Ferlou : la tête plonge, l'arrière-train se lève ; Écuyor : le bouclier suit le bras qui le tient
        penche = {'loup': [(2, -1), (3, -2), (0, 0), (-2, 0), (-4, 1)], 'paladin': [(1, 0), (0, 0), (-1, 0), (-1, 0), (-2, -1)], 'spectre': [(0, 0), (-1, 0), (-3, -1), (-2, 0)]}[cid]
        pose = np.zeros((N, N, 4), np.uint8)
        for k in range(n_calques):
            dx, dy = penche[k]
            c = np.roll(np.roll(calques[k], dy, 0), dx, 1)
            a = c[..., 3] > 0; pose[a] = c[a]
        # une pose d'un seul tenant (la flamme de Brumet flotte à part, comme au repos)
        _, morceaux = ndimage.label(pose[..., 3] > 0, structure=np.ones((3, 3)))
        _, au_repos = ndimage.label(ref[..., 3] > 0, structure=np.ones((3, 3)))
        assert morceaux <= au_repos, f'{cid} : la pose se coupe en {morceaux} morceaux (repos : {au_repos})'
        rapport[cid]['morceaux_de_la_pose'] = int(morceaux)
        Image.fromarray(pose, 'RGBA').save(PUB + f'poses/{cid}.png')
    json.dump(rapport, open(f'{RACINE}/ressources/brut/etape-28-calques-lot3/rapport.json', 'w'), indent=1)
    for k, v in rapport.items():
        print(f"{k:8s} écart {v['ecart']:3d} / {v['pixels']}  orphelins {v['orphelins']:3d}  pièces {v['pieces']}")


def bouclier_a_droite(calques):
    """Décision du 11 décembre : Écuyor tient son bouclier à droite de l'image, comme ses stades 2 et 3.
    Les deux bras (calques 1 et 4) passent de l'autre côté du torse par symétrie autour de son axe ;
    l'intérieur du bouclier est ensuite retourné sur lui-même pour que la lumière reste en haut à gauche."""
    def boite(m):
        ys, xs = np.nonzero(m); return xs.min(), xs.max(), ys.min(), ys.max()
    t = boite(calques[2][..., 3] > 0)
    somme = t[0] + t[1]

    def miroir(c):
        o = np.zeros_like(c); ys, xs = np.nonzero(c[..., 3]); o[ys, somme - xs] = c[ys, xs]; return o
    bras = miroir(calques[3])
    a = bras[..., 3] > 0
    rgb = bras[..., :3].astype(float) / 255
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    vif = a & (sat > 0.45) & (mx > 0.35)
    lab, n = ndimage.label(vif, structure=np.ones((3, 3)))
    disque = lab == int(np.argmax(ndimage.sum(vif, lab, range(1, n + 1)))) + 1
    disque = ndimage.binary_fill_holes(ndimage.binary_closing(disque, iterations=2))
    x0, x1, _, _ = boite(disque)
    ys, xs = np.nonzero(disque)
    src = x0 + x1 - xs
    ok = disque[ys, src]
    sortie = bras.copy()
    sortie[ys[ok], xs[ok]] = bras[ys[ok], src[ok]]
    sortie_calques = [miroir(calques[0]), calques[1], calques[2], sortie, calques[4]]
    # la symétrie autour du torse déporte la silhouette : on la recentre dans la toile (centre 63,5, comme les autres)
    union = np.zeros((N, N), bool)
    for c in sortie_calques: union |= c[..., 3] > 0
    x0, x1, _, _ = boite(union)
    dx = int(np.floor(63.5 - (x0 + x1) / 2 + 0.5))
    return [np.roll(c, dx, 1) for c in sortie_calques]


def recaler_les_yeux(cid, k):
    """Les calques « fermé » et « touché » suivent la tête quand elle a bougé (recentrage d'Écuyor).
    Idempotent : le décalage est celui qui superpose le mieux chaque fichier à la tête du moment."""
    tete = np.asarray(Image.open(PUB + f'calques/{cid}-{k}.png').convert('RGBA'))
    for r in ('ferme', 'touche'):
        chemin = PUB + f'calques/{cid}-{k}-{r}.png'
        if not os.path.exists(chemin): continue
        y = np.asarray(Image.open(chemin).convert('RGBA'))
        meilleur = max(range(-16, 17), key=lambda d: ((np.roll(y[..., 3], d, 1) > 0) == (tete[..., 3] > 0)).sum())
        if meilleur:
            Image.fromarray(np.roll(y, meilleur, 1), 'RGBA').save(chemin)
            print(cid, r, 'recalé de', meilleur)


COMMANDES = {'calques': lambda: main(), 'yeux': lambda: yeux()}


# ————————————————————————— les yeux (étape 29)

YEUX = {'loup': 5, 'paladin': 5}
BLEUS = np.array([[0x16, 0x2c, 0x55], [0x08, 0x54, 0x91], [0x02, 0x8c, 0xbc], [0x46, 0xc7, 0xdf], [0xba, 0xf0, 0xf3]])


def yeux():
    variantes = {r: cases(Image.open(YEUX_RECU + f), 2) for r, f in [('ferme', '1-yeux-fermes.jpg'), ('touche', '2-yeux-touche.jpg')]}
    for i, cid in enumerate(['loup', 'paladin']):
        k = YEUX[cid]
        tete = np.asarray(Image.open(PUB + f'calques/{cid}-{k}.png').convert('RGBA')).astype(int)
        a = tete[..., 3] > 0
        bleu = a & (((tete[..., None, :3] - BLEUS) ** 2).sum(-1).min(-1) == 0)
        # l'œil : la plus grande tache bleue de la tête, un pixel de marge
        lab, n = ndimage.label(bleu)
        if n == 0: continue
        tailles = ndimage.sum(bleu, lab, range(1, n + 1))
        garde = np.isin(lab, [j + 1 for j, t in enumerate(tailles) if t >= max(3, 0.25 * tailles.max())])
        zone = ndimage.binary_dilation(garde, iterations=1) & a
        for r, imgs in variantes.items():
            v = imgs[i]
            # recalage de la planche des yeux sur la tête (Gemini a pu décaler d'un pixel)
            meilleur = (1e18, 0, 0)
            sv = palette(v)
            for dy in range(-4, 5):
                for dx in range(-4, 5):
                    w = np.roll(np.roll(sv, dy, 0), dx, 1)
                    d = (np.abs(w - tete[..., :3]).sum(-1) * (a & ~zone)).sum()
                    if d < meilleur[0]: meilleur = (d, dy, dx)
            _, dy, dx = meilleur
            w = np.roll(np.roll(sv, dy, 0), dx, 1)
            sortie = tete.copy()
            sortie[zone, :3] = w[zone]
            Image.fromarray(sortie.astype(np.uint8), 'RGBA').save(PUB + f'calques/{cid}-{k}-{r}.png')
            print(cid, r, 'décalage', dy, dx, 'pixels changés', int((np.abs(sortie - tete).sum(-1) > 0).sum()), 'zone', int(zone.sum()))


if __name__ == '__main__':
    # une étape par commande : python3 lot3.py <racine> calques | yeux | tout
    quoi = sys.argv[2] if len(sys.argv) > 2 else 'tout'
    for c in (['calques', 'yeux'] if quoi == 'tout' else [quoi]):
        COMMANDES[c]()
