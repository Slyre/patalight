"""
Découpe les planches d'effets du jalon 6 (conversations Gemini D, E et F), d'après
leurs manifestes : chaque planche 16:9 sur fond noir devient une bande d'images.
- spéciales (stade 1 et 2) : 4 × 2 cases → 8 images de 160 × 180 (comme l'étape 30) ;
- Apogées et évolution : 4 × 3 cases → 12 images de 320 × 240 (affichées à 1/2 :
  160 × 120 dans le monde, un bon quart de l'écran).
Le noir presque pur est ramené à zéro, les bords de chaque case sont adoucis sur
10 pixels : aucune lumière coupée net. Réduction par moyenne de surface : ces
effets sont de la lumière posée en mode additif, une exception assumée à la règle
des pixels nets (comme les lueurs de l'Appel). Une planche dont la lumière
déborde sur les séparations de cases (grille irrégulière) est signalée. Le nom de fichier est celui de la capacité,
en minuscules sans accents (Éclats de verglas → eclats-de-verglas.png).
Usage : python3 jalon6_effets.py <racine>
"""
import sys, os, json, unicodedata, re
import numpy as np
from PIL import Image

RACINE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/patalight'
BRUT = f'{RACINE}/ressources/brut/'
O = f'{RACINE}/paquets/jeu/public/combat/effets-animes/'


def slug(nom):
    s = unicodedata.normalize('NFD', nom.lower().replace('œ', 'oe').replace('æ', 'ae'))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def recu(conv, fichier):
    n = fichier.split('.')[0]
    for ext in ('jpeg', 'jpg', 'png'):
        p = f'{BRUT}{conv}/recu/{n}.{ext}'
        if os.path.exists(p): return p
    return None


def decouper(src, colonnes, rangees, W, H):
    im = Image.open(src).convert('RGB')
    cw, ch = im.width / colonnes, im.height / rangees
    n = colonnes * rangees
    bande = Image.new('RGB', (W * n, H))
    yy, xx = np.mgrid[0:H, 0:W]
    bord = np.clip(np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]) / 10, 0, 1)[..., None]
    for k in range(n):
        c, r = k % colonnes, k // colonnes
        case = im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))).resize((W, H), Image.BOX)
        a = np.asarray(case).astype(float)
        a[a.max(-1) < 14] = 0
        bande.paste(Image.fromarray((a * bord).clip(0, 255).astype(np.uint8)), (k * W, 0))
    return bande


def principal():
    faits, manquants, derives = [], [], []
    for conv in sorted(d for d in os.listdir(BRUT) if d.startswith('conversation-')):
        man = json.load(open(BRUT + conv + '/manifeste.json'))
        # un rendu refait (clé « remplace ») écarte l'ancien, dès qu'il est reçu : l'ordre de traitement n'y est pour rien
        remplaces = {img['remplace'] for msg in man['messages'] for img in msg.get('images', []) if isinstance(img, dict) and img.get('remplace') and recu(conv, img['fichier'])}
        for msg in man['messages']:
            if msg['type'] not in ('speciales-stade-2', 'apogees', 'speciales-lot-4-et-statuts', 'evolution-phares-icone'): continue
            for img in msg['images']:
                g = img.get('grille', msg.get('grille', {}))
                if img.get('quoi') in ('phares', 'icone') or img.get('icones'): continue
                if img['fichier'] in remplaces: continue
                nom = img.get('nom') or img.get('statut') or img.get('quoi')
                src = recu(conv, img['fichier'])
                if not src:
                    manquants.append(f'{conv} {img["fichier"]} ({nom})'); continue
                douze = g.get('rangees') == 3
                b = decouper(src, 4, g.get('rangees', 2), 320 if douze else 160, 240 if douze else 180)
                sortie = ('statut-' if img.get('statut') else '') + slug(nom)
                # les statuts rejoignent les planches de statuts du jeu (160 × 180, 8 images)
                b.save((O.replace('effets-animes/', 'statuts/') + img['statut'] if img.get('statut') else O + sortie) + '.png')
                faits.append(sortie)
                # la grille de Gemini n'est pas toujours régulière : une lumière qui touche le bord d'une case
                # (et sera coupée par le fondu) est signalée, avec la part de lumière concernée
                g_ = np.asarray(Image.open(src).convert('L')).astype(float)
                cw_, ch_ = g_.shape[1] / 4, g_.shape[0] / g.get('rangees', 2)
                bord_ = np.zeros_like(g_, bool)
                for c_ in range(0, 5): bord_[:, max(0, round(c_ * cw_) - 3):round(c_ * cw_) + 3] = True
                for r_ in range(0, g.get('rangees', 2) + 1): bord_[max(0, round(r_ * ch_) - 3):round(r_ * ch_) + 3, :] = True
                part = (g_[bord_] > 60).sum() / max(1, (g_ > 60).sum())
                if part > 0.01: derives.append(f'{sortie} ({100 * part:.1f} % de lumière sur les bords)')

    print(len(faits), 'planches découpées :', ', '.join(faits))
    if manquants: print('pas encore reçues :', '; '.join(manquants))
    if derives: print('lumière sur les séparations de cases (à regarder en jeu) :', ', '.join(derives))


if __name__ == '__main__':
    principal()
