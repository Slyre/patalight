"""Cadres de rareté au kit bronze-lanterne, avec une à quatre pierres (audit visuel D09 et D31).

Les anciens cadres étaient des anneaux bleus, violets, gris ou orange d'un autre style (un kit « techno »), et la
couleur seule distinguait les raretés : Rare et Épique se confondaient en deutéranopie et en protanopie. Ici, un
même anneau de bronze pour toutes, et des pierres serties en haut : une pour Commune, deux pour Rare, trois pour
Épique, quatre pour Légendaire. Le nombre se lit sans la couleur ; la couleur des pierres reste en plus.

Usage : python3 outils/kit-lanterne/audit_cadres_rarete.py  (écrit paquets/jeu/public/combat/kit/cadre-*.png)
"""
from pathlib import Path

from PIL import Image

RACINE = Path(__file__).resolve().parents[2]
SORTIE = RACINE / 'paquets/jeu/public/combat/kit'
T = 34
CONTOUR = (26, 18, 32, 255)
FOND = (30, 22, 32, 255)
BRONZE = {'clair': (226, 174, 98, 255), 'moyen': (176, 120, 60, 255), 'sombre': (116, 74, 40, 255)}
PIERRES = {
    'commune': ((214, 212, 224, 255), (150, 146, 168, 255)),
    'rare': ((96, 196, 240, 255), (34, 116, 176, 255)),
    'epique': ((196, 150, 255, 255), (112, 70, 186, 255)),
    'legendaire': ((255, 214, 96, 255), (214, 126, 28, 255)),
}
NOMBRE = {'commune': 1, 'rare': 2, 'epique': 3, 'legendaire': 4}


def cadre(rarete: str) -> Image.Image:
    im = Image.new('RGBA', (T, T), (0, 0, 0, 0))
    px = im.load()
    # l'anneau : coins coupés d'un pixel, contour sombre, bronze clair en haut et à gauche, sombre en bas et à droite
    for y in range(T):
        for x in range(T):
            coin = (x in (0, T - 1)) and (y in (0, T - 1))
            if coin:
                continue
            bord = min(x, y, T - 1 - x, T - 1 - y)
            if bord == 0:
                px[x, y] = CONTOUR
            elif bord == 1:
                px[x, y] = BRONZE['clair'] if (x <= y and x + y < T - 1) or y == 1 or x == 1 else BRONZE['sombre']
                if y == T - 2 or x == T - 2:
                    px[x, y] = BRONZE['sombre']
            elif bord == 2:
                px[x, y] = BRONZE['moyen']
            elif bord == 3:
                px[x, y] = CONTOUR
            else:
                px[x, y] = FOND
    # les pierres : des losanges de 5 px sertis sur le bord du haut, espacés de 6 px, centrés
    claire, sombre = PIERRES[rarete]
    n = NOMBRE[rarete]
    largeur = 5 + 6 * (n - 1)
    x0 = (T - largeur) // 2
    for k in range(n):
        cx = x0 + 2 + 6 * k
        # le sertissage sombre (losange de 7), puis la pierre (losange de 5), son reflet
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if abs(dx) + abs(dy) <= 3:
                    px[cx + dx, 3 + dy] = CONTOUR
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                if abs(dx) + abs(dy) <= 2:
                    px[cx + dx, 3 + dy] = claire if dy < 0 or (dy == 0 and dx <= 0) else sombre
        px[cx - 1, 2] = (255, 255, 255, 255)
    return im


if __name__ == '__main__':
    for r in NOMBRE:
        cadre(r).save(SORTIE / f'cadre-{r}.png')
        print('écrit', SORTIE / f'cadre-{r}.png')
