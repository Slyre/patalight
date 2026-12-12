"""Kit d'interface « Lanterne » de Patalight, dessiné pixel par pixel dans la palette Veille 48.

Chaque pièce est une fonction qui dessine sur une image RGBA à l'échelle 1 (écran de 640×360).
Le script exporte les pièces du kit et deux écrans de démonstration (combat et Route).
"""
from PIL import Image, ImageDraw, ImageFont
import math, os, sys

# ——— palette (rampes Veille 48)
NUIT = ['#0e0d1c', '#1a1a31', '#292d4e', '#3d4870', '#586b95', '#7f97bb']
TERRE = ['#3d241e', '#66402e', '#916343', '#b98f67', '#dac09d']
OR = ['#5e4205', '#937706', '#c9b200', '#eae142', '#f7f7b0']
BRAISE = ['#5b161f', '#a51f1e', '#df500c', '#f8962d', '#fdd990']
ONDE = ['#162c55', '#085491', '#028cbc', '#46c7df', '#baf0f3']
SEVE = ['#013a2a', '#03663b', '#2b9c3f', '#85cf4c', '#d7f296']
LUNE = ['#382551', '#5f4193', '#8b6ed0', '#b8abf5', '#e3e1ff']
AUBE = ['#652139', '#aa3458', '#e1627c', '#faa29f', '#ffdccd']
PARCH = ['#ab9476', '#d6c5a7', '#f3ebd5']
CONTOUR = NUIT[0]


def rgba(c, a=255):
    c = c.lstrip('#')
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)


class Toile:
    def __init__(self, img):
        self.img = img
        self.p = img.load()
        self.w, self.h = img.size

    def px(self, x, y, c, a=255):
        if 0 <= x < self.w and 0 <= y < self.h:
            if a >= 255:
                self.p[x, y] = rgba(c)
            else:
                r, g, b, _ = rgba(c)
                R, G, B, A = self.p[x, y]
                t = a / 255
                self.p[x, y] = (round(R * (1 - t) + r * t), round(G * (1 - t) + g * t), round(B * (1 - t) + b * t), max(A, a))

    def rect(self, x, y, w, h, c, a=255):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.px(i, j, c, a)

    def hline(self, x, y, w, c, a=255):
        self.rect(x, y, w, 1, c, a)

    def vline(self, x, y, h, c, a=255):
        self.rect(x, y, 1, h, c, a)

    def coller(self, img, x, y):
        self.img.alpha_composite(img, (x, y))
        self.p = self.img.load()


# ——— polices
F = os.path.join(os.path.dirname(__file__), 'node_modules/@fontsource/')
TITRE = ImageFont.truetype(F + 'jersey-10/files/jersey-10-latin-400-normal.woff', 20)
NOM = ImageFont.truetype(F + 'jersey-10/files/jersey-10-latin-400-normal.woff', 20)
GROS = ImageFont.truetype(F + 'jersey-10/files/jersey-10-latin-400-normal.woff', 30)
ETIQ = ImageFont.truetype(F + 'silkscreen/files/silkscreen-latin-400-normal.woff', 8)
PETIT = ImageFont.truetype(F + 'pixelify-sans/files/pixelify-sans-latin-400-normal.woff', 12)


def masque_texte(texte, police):
    l, t, r, b = police.getbbox(texte)
    # 4 pixels de marge en haut : les accents des capitales dépassent la ligne d'ascendance
    m = Image.new('L', (r + 2, b + 6), 0)
    d = ImageDraw.Draw(m)
    d.fontmode = '1'
    d.text((0, 4), texte, font=police, fill=255)
    return m


def texte(t: Toile, x, y, chaine, police, couleur, contour=None, ombre=None, ancre='g', epais=1):
    """Texte net, avec contour d'un pixel (ou ombre portée) ; ancre g, c ou d."""
    m = masque_texte(chaine, police)
    y -= 4
    bb = m.getbbox() or (0, 0, 1, 1)
    m = m.crop((0, bb[1] if False else 0, bb[2], m.height))
    largeur = bb[2]
    if ancre == 'c':
        x -= largeur // 2
    elif ancre == 'd':
        x -= largeur
    mp = m.load()
    W, H = m.size
    on = lambda i, j: 0 <= i < W and 0 <= j < H and mp[i, j] > 0
    if contour:
        for j in range(-epais, H + epais):
            for i in range(-epais, W + epais):
                if on(i, j):
                    continue
                if any(on(i + di, j + dj) for di in range(-epais, epais + 1) for dj in range(-epais, epais + 1)):
                    t.px(x + i, y + j, contour)
    if ombre:
        for j in range(H):
            for i in range(W):
                if on(i, j) and not on(i, j + 1):
                    t.px(x + i, y + j + 1, ombre)
    for j in range(H):
        for i in range(W):
            if on(i, j):
                t.px(x + i, y + j, couleur)
    return largeur


def largeur_texte(chaine, police):
    return (masque_texte(chaine, police).getbbox() or (0, 0, 0, 0))[2]


# ——— pièces

def rivet(t, x, y):
    """Un rivet de laiton 3×3 avec reflet."""
    t.px(x + 1, y, OR[2]); t.px(x, y + 1, OR[2]); t.px(x + 1, y + 1, OR[4]); t.px(x + 2, y + 1, OR[1]); t.px(x + 1, y + 2, OR[0])


def ornement_coin(t, x, y, sx, sy):
    """Équerre de laiton ajourée au coin d'un panneau (sx, sy = sens ±1)."""
    pts_contour = []
    forme = [
        "XXXXXXX..",
        "XoohhhX..",
        "XohXXXX..",
        "XhX......",
        "XhX......",
        "XhX......",
        "XXX......",
    ]
    for j, ligne in enumerate(forme):
        for i, ch in enumerate(ligne):
            X = x + (i if sx > 0 else -i)
            Y = y + (j if sy > 0 else -j)
            if ch == 'X':
                t.px(X, Y, CONTOUR)
            elif ch == 'o':
                t.px(X, Y, OR[4])
            elif ch == 'h':
                t.px(X, Y, OR[3])


def panneau(t, x, y, w, h, verre=228, coins=True):
    """Le panneau de base : verre sombre dans un cadre de laiton biseauté."""
    # contour extérieur
    t.rect(x + 1, y, w - 2, 1, CONTOUR); t.rect(x + 1, y + h - 1, w - 2, 1, CONTOUR)
    t.rect(x, y + 1, 1, h - 2, CONTOUR); t.rect(x + w - 1, y + 1, 1, h - 2, CONTOUR)
    # bande de laiton : clair en haut et à gauche, sombre en bas et à droite
    for k, (clair, sombre) in enumerate([(OR[3], OR[1]), (OR[2], OR[1]), (OR[1], OR[0])]):
        t.hline(x + 1 + k, y + 1 + k, w - 2 - 2 * k, clair)
        t.vline(x + 1 + k, y + 1 + k, h - 2 - 2 * k, clair)
        t.hline(x + 1 + k, y + h - 2 - k, w - 2 - 2 * k, sombre)
        t.vline(x + w - 2 - k, y + 1 + k, h - 2 - 2 * k, sombre)
    # liseré intérieur
    t.rect(x + 4, y + 4, w - 8, 1, CONTOUR); t.rect(x + 4, y + h - 5, w - 8, 1, CONTOUR)
    t.rect(x + 4, y + 4, 1, h - 8, CONTOUR); t.rect(x + w - 5, y + 4, 1, h - 8, CONTOUR)
    # verre
    t.rect(x + 5, y + 5, w - 10, h - 10, NUIT[1], verre)
    t.hline(x + 5, y + 5, w - 10, NUIT[2], 255)
    # reflet en diagonale, en haut à gauche
    for k in range(6):
        t.px(x + 9 + k, y + 12 - k, NUIT[3], 150)
        t.px(x + 12 + k, y + 12 - k, NUIT[3], 90)
    if coins:
        ornement_coin(t, x - 2, y - 2, 1, 1)
        ornement_coin(t, x + w + 1, y - 2, -1, 1)
        ornement_coin(t, x - 2, y + h + 1, 1, -1)
        ornement_coin(t, x + w + 1, y + h + 1, -1, -1)


def cartouche(t, cx, y, chaine):
    """Plaque de laiton gravée, posée à cheval sur le haut d'un panneau."""
    lt = largeur_texte(chaine, ETIQ)
    w = lt + 18
    x = cx - w // 2
    h = 13
    # pointes latérales façon toit de lanterne
    for k in range(4):
        t.vline(x - 4 + k, y + 6 - k, 1 + 2 * k, OR[1])
        t.vline(x + w + 3 - k, y + 6 - k, 1 + 2 * k, OR[1])
        t.px(x - 4 + k, y + 5 - k, CONTOUR); t.px(x - 4 + k, y + 7 + k, CONTOUR)
        t.px(x + w + 3 - k, y + 5 - k, CONTOUR); t.px(x + w + 3 - k, y + 7 + k, CONTOUR)
    t.px(x - 5, y + 6, CONTOUR); t.px(x + w + 4, y + 6, CONTOUR)
    t.rect(x, y, w, h, CONTOUR)
    t.rect(x + 1, y + 1, w - 2, h - 2, OR[2])
    t.hline(x + 1, y + 1, w - 2, OR[4])
    t.hline(x + 1, y + h - 3, w - 2, OR[1]); t.hline(x + 1, y + h - 2, w - 2, OR[0])
    rivet(t, x + 3, y + 4); rivet(t, x + w - 6, y + 4)
    # gravure : texte sombre avec reflet clair dessous
    texte(t, cx, y + 2, chaine, ETIQ, TERRE[0], ombre=OR[4], ancre='c')


def tube(t, x, y, w, part, couleur='ambre', trainee=0.0, bouclier=0.0):
    """Jauge de vie : un tube de verre entre deux bagues de laiton, rempli de lumière."""
    h = 8
    t.rect(x, y, w, h, CONTOUR)
    t.rect(x + 3, y + 2, w - 6, h - 4, NUIT[1])
    t.hline(x + 3, y + 2, w - 6, NUIT[2])
    # bagues
    for bx in (x + 1, x + w - 3):
        t.rect(bx, y + 1, 2, h - 2, OR[2]); t.vline(bx, y + 1, h - 2, OR[3]); t.px(bx + 1, y + h - 2, OR[1])
    inner = w - 6
    n = max(0, round(inner * part))
    rampes = {'ambre': BRAISE[1:], 'braise': [BRAISE[0], BRAISE[1], BRAISE[2], BRAISE[3]], 'onde': ONDE[1:]}
    r = rampes[couleur]
    if trainee > part:
        m = round(inner * trainee)
        t.rect(x + 3 + n, y + 2, m - n, h - 4, PARCH[2])
    if n:
        t.hline(x + 3, y + 2, n, r[3]); t.hline(x + 3, y + 3, n, r[2]); t.hline(x + 3, y + 4, n, r[2]); t.hline(x + 3, y + 5, n, r[1])
        t.vline(x + 3 + n - 1, y + 2, 4, r[3])  # ménisque lumineux
    if bouclier:
        b = round(inner * bouclier)
        t.hline(x + 3, y + 2, b, ONDE[4]); t.hline(x + 3, y + 3, b, ONDE[3])


FLAMME = ["..o..", ".ooo.", "oohoo", "ohhho", ".ohh."]


def flammes(t, x, y, n, total=5, pret=False):
    """L'énergie en petites flammes : allumées, éteintes ; toutes vives quand la spéciale est prête."""
    for k in range(total):
        fx = x + k * 6
        for j, ligne in enumerate(FLAMME):
            for i, ch in enumerate(ligne):
                if ch == '.':
                    continue
                if k < n:
                    c = (BRAISE[4] if ch == 'h' else BRAISE[3]) if pret else (BRAISE[3] if ch == 'h' else BRAISE[2])
                else:
                    c = NUIT[3] if ch == 'o' else NUIT[2]
                t.px(fx + i, y + j, c)
        if pret:
            t.px(fx + 2, y - 1, BRAISE[4], 160)


def medaillon(t, x, y, sprite, fond, flip=False, actif=False, d=26, decale=(0, 0)):
    """Portrait rond : anneau de laiton, verre teinté, buste de la créature."""
    r = d / 2
    cx, cy = x + r, y + r
    bb = sprite.getbbox()
    cxs = (bb[0] + bb[2]) // 2 + decale[0]
    top = bb[1] + 1 + decale[1]
    port = sprite.crop((cxs - d // 2, top, cxs - d // 2 + d, top + d))
    if flip:
        port = port.transpose(Image.FLIP_LEFT_RIGHT)
    pp = port.load()
    for j in range(d):
        for i in range(d):
            dist = math.hypot(i + .5 - r, j + .5 - r)
            if dist <= r - 3:
                t.px(x + i, y + j, fond)
                pr = pp[i, j]
                if pr[3] > 0:
                    t.px(x + i, y + j, '#%02x%02x%02x' % pr[:3])
            elif dist <= r - 2:
                t.px(x + i, y + j, CONTOUR)
            elif dist <= r - 0.6:
                ang = math.atan2(j + .5 - r, i + .5 - r)
                c = OR[4] if actif and ang < -1.6 else OR[3] if ang < -0.8 and ang > -2.4 else OR[1] if ang > 0.6 and ang < 2.6 else OR[2]
                t.px(x + i, y + j, c)
            elif dist <= r + 0.4:
                t.px(x + i, y + j, CONTOUR)
    if actif:
        for k in range(0, 360, 30):
            a = math.radians(k)
            t.px(round(cx + math.cos(a) * (r + 2)), round(cy + math.sin(a) * (r + 2)), BRAISE[4], 200)


def bouton(t, x, y, w, h, chaine, etat='repos', police=None, sous=None):
    """Plaque de laiton : repos, survol, enfonce, inactif."""
    police = police or NOM
    dy = 1 if etat == 'enfonce' else 0
    corps = {'repos': OR[2], 'survol': OR[3], 'enfonce': OR[1], 'inactif': NUIT[2]}[etat]
    haut = {'repos': OR[4], 'survol': OR[4], 'enfonce': OR[2], 'inactif': NUIT[3]}[etat]
    bas = {'repos': OR[1], 'survol': OR[2], 'enfonce': OR[0], 'inactif': NUIT[1]}[etat]
    t.rect(x + 1, y + h, w - 2, 1, CONTOUR, 120)  # ombre au sol
    t.rect(x + 1, y + dy, w - 2, h - dy, CONTOUR); t.rect(x, y + 1 + dy, w, h - 2 - dy, CONTOUR)
    t.rect(x + 1, y + 1 + dy, w - 2, h - 2 - dy, corps)
    t.hline(x + 2, y + 1 + dy, w - 4, haut)
    if etat != 'enfonce':
        t.hline(x + 1, y + h - 3, w - 2, bas); t.hline(x + 2, y + h - 2, w - 4, OR[0] if etat != 'inactif' else NUIT[0])
    gr = TERRE[0] if etat != 'inactif' else NUIT[4]
    sh = OR[4] if etat in ('repos', 'survol') else (OR[2] if etat == 'enfonce' else None)
    hauteur = (police.getbbox('Ag')[3])
    if sous:
        texte(t, x + w // 2, y + 3 + dy, chaine, police, gr, ombre=sh, ancre='c')
        texte(t, x + w // 2, y + 20 + dy, sous, ETIQ, TERRE[0] if etat != 'inactif' else NUIT[4], ancre='c')
    else:
        texte(t, x + w // 2, y + (h - hauteur) // 2 - 1 + dy, chaine, police, gr, ombre=sh, ancre='c')
    if etat != 'inactif':
        rivet(t, x + 3, y + h // 2 - 2 + dy); rivet(t, x + w - 6, y + h // 2 - 2 + dy)


def halo(t, cx, cy, r, c, force=120):
    """Lueur en anneaux tramés : plein au centre, une case sur deux, puis une sur quatre."""
    for j in range(-r, r + 1):
        for i in range(-r, r + 1):
            d = math.hypot(i, j) / r
            if d > 1:
                continue
            if d < 0.45:
                a = force
            elif d < 0.75:
                a = force * 0.6 if (i + j) % 2 == 0 else 0
            else:
                a = force * 0.45 if (i % 2 == 0 and j % 2 == 0) else 0
            if a:
                t.px(cx + i, cy + j, c, round(a))


def rayons(t, cx, cy, r, long=4):
    """Rayons de lumière en pixels pleins autour d'une source : huit traits courts."""
    for k in range(8):
        a = math.radians(k * 45 + 22.5)
        for d in range(long):
            c = BRAISE[4] if d < long // 2 else BRAISE[3]
            t.px(round(cx + math.cos(a) * (r + d)), round(cy + math.sin(a) * (r + d)), c)


LANTERNE = [
    "....XXX....",
    "...XoooX...",
    "..XohhooX..",
    ".XohhhoooX.",
    "XXXXXXXXXXX",
    ".XgXgggXgX.",
    ".XgXgggXgX.",
    ".XgXgggXgX.",
    ".XgXgggXgX.",
    ".XgXgggXgX.",
    ".XgXgggXgX.",
    ".XgXgggXgX.",
    "XXXXXXXXXXX",
    ".XooohoooX.",
    "..XXXXXXX..",
]


def lanterne(t, x, y, etat='allumee', echelle=2, verre=None):
    """Une lanterne de la Route : allumee, actuelle, eteinte, gardien. Dessinée en 11×15, agrandie par blocs."""
    verre_allume = [BRAISE[4], BRAISE[3], BRAISE[2]]
    for j, ligne in enumerate(LANTERNE):
        for i, ch in enumerate(ligne):
            if ch == '.':
                continue
            if ch == 'X':
                c = CONTOUR
            elif ch == 'o':
                c = OR[2] if etat != 'eteinte' else OR[1]
            elif ch == 'h':
                c = OR[4] if etat != 'eteinte' else OR[2]
            else:  # verre
                if etat in ('allumee', 'actuelle'):
                    d = abs(i - 5) + abs(j - 8) * 0.6
                    c = verre_allume[0] if d < 1.5 else verre_allume[1] if d < 3 else verre_allume[2]
                elif etat == 'gardien':
                    c = BRAISE[0] if (i + j) % 3 else AUBE[0]
                else:
                    c = NUIT[1] if (i + j) % 4 else NUIT[2]
            t.rect(x + i * echelle, y + j * echelle, echelle, echelle, c)
    if etat == 'eteinte' or etat == 'gardien':
        t.rect(x + 5 * echelle, y + 6 * echelle, echelle, echelle, NUIT[3])  # reflet
    # anneau de suspension
    t.px(x + 5 * echelle, y - 2, CONTOUR); t.px(x + 5 * echelle + 1, y - 2, CONTOUR)
