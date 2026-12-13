"""Ramène chaque calque de décor à une palette restreinte (audit visuel D07).

Les décors venus de Gemini comptaient de 20 000 à 77 000 couleurs : des micro-variations de teinte qui trahissent
une image peinte, pas du pixel art. La palette du jeu (48 couleurs) ne leur convient pas telle quelle : la lande y
perd son vert et sa bruyère (essayé : le sol vire au brun). Chaque calque reçoit donc sa propre palette de 96
couleurs (octree, sans tramage) : à l'œil, l'image ne change pas, mais les aplats redeviennent des aplats.
La transparence est gardée telle quelle.

Usage : python3 outils/kit-lanterne/audit_decors_palette.py   (réécrit paquets/jeu/public/combat/decor*/*.png)
"""
from pathlib import Path

from PIL import Image

RACINE = Path(__file__).resolve().parents[2]
COULEURS = 96

for f in sorted((RACINE / 'paquets/jeu/public/combat').glob('decor*/*.png')):
    im = Image.open(f).convert('RGBA')
    avant = len(im.getcolors(1 << 24) or [])
    # le ciel garde ses dégradés : réduit, le halo de la lune du marais faisait des anneaux (l'octree ne garde
    # que quelques dizaines de teintes, même quand on lui en laisse 192)
    if f.name.startswith('1-ciel'):
        print(f'{f.parent.name}/{f.name} : {avant} couleurs, gardé tel quel (dégradés)')
        continue
    n = COULEURS
    rgb = im.convert('RGB').quantize(colors=n, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE, kmeans=3).convert('RGBA')
    rgb.putalpha(im.getchannel('A'))
    rgb.save(f)
    print(f'{f.parent.name}/{f.name} : {avant} → {len(rgb.convert("RGB").getcolors(1 << 24) or [])} couleurs')
