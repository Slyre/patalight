"""
Étape 1 sur 2 des 48 stades (jalon 6) : découpe chaque image de lignée Gemini
(ressources/lignees, trois stades côte à côte) en trois illustrations, sans
rien réduire. L'étape 2 est la commande « npm run outil -- stades », qui les
pixelise toutes à l'échelle de la lignée (les écarts de taille sont gardés).

Usage : python3 sprites_stades.py <racine du dépôt>
Sortie : ressources/brut/stades/<id>-<stade>.png
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from sprites_lot import stades
from PIL import Image

RACINE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/patalight'
L = f'{RACINE}/ressources/lignees/'
O = f'{RACINE}/ressources/brut/stades/'
os.makedirs(O, exist_ok=True)
for f in sorted(os.listdir(L)):
    if not f.endswith('.png'): continue
    id_ = f[:-4].split('-', 1)[1]
    st = stades(Image.open(L + f).convert('RGBA'))
    assert len(st) == 3, f'{f} : {len(st)} stades trouvés'
    for k, c in enumerate(st):
        c.save(O + f'{id_}-{k + 1}.png')
    print(id_, [c.size for c in st])
