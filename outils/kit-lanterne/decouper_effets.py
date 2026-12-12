"""Découpe les planches d'effets animés de Gemini (4×2 images sur fond noir) en bandes de 8 images.

Chaque case est réduite en douceur (ce sont des lumières, posées à l'écran en mode additif),
le noir presque pur est ramené à zéro pour ne laisser aucun rectangle gris, puis les 8 images
sont mises bout à bout. Taille d'une image : 160×180, affichée à l'échelle 1/2 dans le monde.
usage : python3 decouper_effets.py dossier_des_planches dossier_de_sortie
"""
import sys, os, glob
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
NOMS = {'1_brasier': 'brasier', '2_jet_de_braises': 'jet-de-braises', '3_blizzard': 'blizzard',
        '4_flamme_pansante': 'flamme-pansante', '5_carapace': 'carapace', '6_pique_eclaireur': 'pique-eclaireur',
        # étape 18 : les coups ordinaires (les projectiles : vol en images 0 à 3, départ en images 4 à 7)
        '01-impact-braise': 'impact-braise', '02-impact-onde': 'impact-onde', '03-impact-seve': 'impact-seve', '04-impact-foudre': 'impact-foudre',
        '05-projectile-braise': 'projectile-braise', '06-projectile-onde': 'projectile-onde', '07-projectile-seve': 'projectile-seve',
        '08-projectile-foudre': 'projectile-foudre', '09-entaille': 'entaille', '10-coup-lourd': 'coup-lourd',
        # étape 19 : les statuts et les soins
        '01-brulure': 'brulure', '02-ralentissement': 'ralentissement', '03-etourdissement': 'etourdissement', '04-marque': 'marque',
        '05-provocation': 'provocation', '06-regeneration': 'regeneration', '07-soin': 'soin', '08-bouclier': 'bouclier',
        '09-hausse-et-baisse': 'hausse-et-baisse', '10-energie-pleine': 'energie-pleine'}
W, H = 160, 180
for f in sorted(glob.glob(os.path.join(src, '*.png'))):
    base = os.path.splitext(os.path.basename(f))[0]
    if base not in NOMS:
        continue
    im = Image.open(f).convert('RGB')
    cw, ch = im.width / 4, im.height / 2
    bande = Image.new('RGB', (W * 8, H))
    for k in range(8):
        c, r = k % 4, k // 4
        case = im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
        # on garde le rapport de la case (680×765) dans 160×180
        case = case.resize((W, H), Image.LANCZOS)
        a = np.asarray(case).astype(int)
        lum = a.max(-1)
        a[lum < 14] = 0
        bande.paste(Image.fromarray(a.clip(0, 255).astype(np.uint8)), (k * W, 0))
    bande.save(os.path.join(out, NOMS[base] + '.png'))
    print(NOMS[base], bande.size)
