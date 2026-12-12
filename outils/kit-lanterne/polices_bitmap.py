"""Fabrique les polices bitmap du jeu (format BMFont XML, lu par Phaser).

Chaque glyphe est rendu sans lissage, en blanc, avec un contour d'un pixel
couleur nuit déjà cuit : dans le jeu, une teinte colore le blanc et laisse le
contour sombre. Polices libres (SIL OFL) : Jersey 10 et 15, Pixelify Sans, Silkscreen.
usage : python3 polices_bitmap.py dossier_de_sortie
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(ICI, 'node_modules/@fontsource/')
sortie = sys.argv[1]
os.makedirs(sortie, exist_ok=True)

POLICES = {
    'titre': (F + 'jersey-10/files/jersey-10-latin-400-normal.woff', 20),
    'gros': (F + 'jersey-15/files/jersey-15-latin-400-normal.woff', 30),
    'texte': (F + 'pixelify-sans/files/pixelify-sans-latin-400-normal.woff', 12),
    'nom': (F + 'jersey-10/files/jersey-10-latin-400-normal.woff', 20),
    'etiquette': (F + 'silkscreen/files/silkscreen-latin-400-normal.woff', 8),
}
CARACTERES = ''.join(chr(c) for c in range(32, 127)) + 'àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŒÆ·×’«»–—…°'
CONTOUR = (14, 13, 28, 255)

for nom, (chemin, taille) in POLICES.items():
    police = ImageFont.truetype(chemin, taille)
    ascent, descent = police.getmetrics()
    haut = ascent + descent + 9
    glyphes = []
    for ch in CARACTERES:
        avance = round(police.getlength(ch))
        cell = Image.new('L', (avance + 8, haut), 0)
        d = ImageDraw.Draw(cell)
        d.fontmode = '1'
        d.text((3, 6), ch, font=police, fill=255)
        m = np.array(cell) > 0
        # contour : 8 voisins
        c = np.zeros_like(m)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                c |= np.roll(np.roll(m, dy, 0), dx, 1)
        c &= ~m
        rgba = np.zeros(m.shape + (4,), np.uint8)
        rgba[c] = CONTOUR
        rgba[m] = (255, 255, 255, 255)
        cols = np.where((m | c).any(0))[0]
        if len(cols):
            x0, x1 = cols[0], cols[-1] + 1
        else:
            x0, x1 = 3, 3
        glyphes.append((ch, rgba[:, x0:x1], x0 - 3, avance))
    # atlas
    largeur = 512
    x = y = 1
    ligne = haut
    places = []
    for ch, img, xo, av in glyphes:
        w = img.shape[1]
        if x + w + 1 > largeur:
            x = 1
            y += ligne + 1
        places.append((ch, x, y, img, xo, av))
        x += w + 1
    hauteur_atlas = y + ligne + 1
    atlas = np.zeros((hauteur_atlas, largeur, 4), np.uint8)
    for ch, px, py, img, xo, av in places:
        atlas[py:py + img.shape[0], px:px + img.shape[1]] = img
    Image.fromarray(atlas, 'RGBA').save(os.path.join(sortie, f'{nom}.png'))
    lignes = [
        '<?xml version="1.0"?>',
        '<font>',
        f'  <info face="{nom}" size="{taille}"/>',
        f'  <common lineHeight="{ascent + descent + 2}" base="{ascent}" scaleW="{largeur}" scaleH="{hauteur_atlas}" pages="1"/>',
        f'  <pages><page id="0" file="{nom}.png"/></pages>',
        f'  <chars count="{len(places)}">',
    ]
    for ch, px, py, img, xo, av in places:
        lignes.append(f'    <char id="{ord(ch)}" x="{px}" y="{py}" width="{img.shape[1]}" height="{img.shape[0]}" xoffset="{xo}" yoffset="-6" xadvance="{av + 1}" page="0" chnl="15"/>')
    lignes += ['  </chars>', '</font>']
    open(os.path.join(sortie, f'{nom}.xml'), 'w').write('\n'.join(lignes))
    print(nom, 'atlas', largeur, hauteur_atlas, 'ligne', ascent + descent)
