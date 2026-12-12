"""Découpe la planche du kit Lanterne de Gemini en pièces de jeu.

Chaque pièce : fond magenta retiré, réduite à sa taille de jeu par moyenne des
pixels opaques (le JPEG de Gemini n'a pas de grille régulière), alpha binaire,
couleurs ramenées sur une palette de kit commune (k-moyennes), puis exportée.
usage : python3 extraire_kit.py planche-kit.jpg dossier_de_sortie
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

src_path, sortie = sys.argv[1], sys.argv[2]
os.makedirs(sortie, exist_ok=True)
src = np.array(Image.open(src_path).convert('RGB')).astype(float)
r, g, b = src[..., 0], src[..., 1], src[..., 2]
# magenta, et le liseré rose laissé par le JPEG et les halos
magenta = ((r - g > 70) & (b - g > 70)) | ((r > 200) & (b > 160) & (g < 150))
opaque = ndimage.binary_opening(~magenta, iterations=1)

# (nom, boîte y0, x0, y1, x1 sur la planche de 2576×1449, facteur de réduction)
PIECES = [
    ('panneau-grand', (27, 26, 402, 1262), 5),
    ('panneau-petit', (25, 1313, 366, 2031), 5),
    ('plaque-titre', (464, 28, 616, 604), 8),
    ('plaque-nombre', (460, 653, 620, 825), 8),
    ('chaine', (448, 895, 632, 957), 5.5),
    ('medaillon', (432, 1027, 648, 1241), 7.2),
    ('medaillon-moyen', (432, 1027, 648, 1241), 9),
    ('medaillon-petit', (432, 1027, 648, 1241), 12),
    ('plaque-nombre-petite', (460, 653, 620, 825), 12),
    ('tube-vide', (672, 28, 777, 524), 11.5),
    ('tube-ambre', (672, 550, 777, 1046), 11.5),
    ('tube-rouge', (672, 1071, 777, 1567), 11.5),
    ('flamme-allumee', (680, 1603, 770, 1674), 10),
    ('flamme-eteinte', (687, 1707, 769, 1770), 10),
    ('lanterne-allumee', (803, 94, 1115, 219), 5.5),
    ('lanterne-eteinte', (803, 591, 1116, 723), 5.5),
    ('lanterne-gardien', (803, 822, 1139, 994), 5.5),
    ('equerre', (910, 308, 962, 360), 5.5),
    ('tringle-gauche', (1129, 17, 1273, 374), 7),
    ('tringle-milieu', (1169, 402, 1229, 897), 7),
    ('tringle-droite', (1129, 926, 1273, 1284), 7),
    ('rail-gauche', (1157, 1301, 1240, 1650), 6),
    ('rail-milieu', (1177, 1679, 1220, 2173), 6),
    ('rail-droite', (1157, 2202, 1240, 2551), 6),
    ('bouton-repos', (1282, 24, 1427, 438), 5),
    ('bouton-survol', (1280, 466, 1429, 882), 5),
    ('bouton-enfonce', (1286, 910, 1427, 1324), 5),
    ('bouton-inactif', (1282, 1352, 1427, 1767), 5),
    ('bouton-petit', (1303, 1795, 1406, 2029), 5),
    ('interrupteur-oui', (1312, 2057, 1398, 2206), 5),
    ('interrupteur-non', (1312, 2234, 1398, 2383), 5),
]


def reduire(y0, x0, y1, x1, f):
    c = src[y0:y1, x0:x1]
    a = opaque[y0:y1, x0:x1].astype(float)
    h, w = a.shape
    H, W = max(1, round(h / f)), max(1, round(w / f))
    ys = np.linspace(0, h, H + 1).astype(int)
    xs = np.linspace(0, w, W + 1).astype(int)
    rgb = np.zeros((H, W, 3))
    al = np.zeros((H, W))
    for j in range(H):
        for i in range(W):
            blk = a[ys[j]:ys[j + 1], xs[i]:xs[i + 1]]
            cb = c[ys[j]:ys[j + 1], xs[i]:xs[i + 1]]
            al[j, i] = blk.mean()
            if blk.sum() > 0:
                # la médiane des pixels opaques garde les arêtes nettes mieux que la moyenne
                rgb[j, i] = np.median(cb[blk > 0], axis=0)
    return rgb, al > 0.45


reduites = {}
for nom, (y0, x0, y1, x1), f in PIECES:
    reduites[nom] = reduire(y0, x0, y1, x1, f)

# palette commune du kit : k-moyennes sur tous les pixels opaques
tous = np.concatenate([rgb[m] for rgb, m in reduites.values()])
K = 40
rng = np.random.default_rng(1)
centres = tous[rng.choice(len(tous), K, replace=False)]
for _ in range(25):
    d = ((tous[:, None, :] - centres[None]) ** 2).sum(-1)
    lab = d.argmin(1)
    for k in range(K):
        if (lab == k).any():
            centres[k] = tous[lab == k].mean(0)
centres = centres.round().astype(int)

for nom, (rgb, m) in reduites.items():
    d = ((rgb[..., None, :] - centres) ** 2).sum(-1)
    q = centres[d.argmin(-1)]
    o = np.zeros(rgb.shape[:2] + (4,), np.uint8)
    o[..., :3] = q
    o[..., 3] = np.where(m, 255, 0)
    img = Image.fromarray(o, 'RGBA')
    bb = img.getbbox()
    if bb:
        img = img.crop(bb)
    img.save(os.path.join(sortie, nom + '.png'))
    print(f'{nom:20s} {img.size}')

# aperçu ×4 sur fond de nuit
imgs = [Image.open(os.path.join(sortie, n + '.png')) for n, _, _ in PIECES]
W = 640
x = y = 4
ligne = 0
planche = Image.new('RGBA', (W, 400), (26, 26, 49, 255))
for im in imgs:
    if x + im.width > W - 4:
        x = 4
        y += ligne + 6
        ligne = 0
    planche.alpha_composite(im, (x, y))
    x += im.width + 6
    ligne = max(ligne, im.height)
planche = planche.crop((0, 0, W, y + ligne + 4))
planche.resize((planche.width * 2, planche.height * 2), Image.NEAREST).save('/tmp/kit-gemini-apercu.png')
