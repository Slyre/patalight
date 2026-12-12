"""
Les icônes de statut de la conversation F (étape 37 bis) : une planche de 4 icônes côte à côte sur noir,
lue d'après le manifeste (l'image qui porte une liste « icones »). Chaque icône est détourée (lumière > 40),
réduite à 18 pixels par moyenne prémultipliée et seuil (bords nets), centrée dans 20 × 20, puis cernée d'un
pixel #0e0d1c comme les icônes existantes ; les pixels trop sombres du dessin rejoignent ce contour.
Usage : python3 jalon6_icones.py <racine>
"""
import sys, os, json, numpy as np
from PIL import Image
RACINE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/patalight'
BRUT = f'{RACINE}/ressources/brut/'
O = f'{RACINE}/paquets/jeu/public/combat/icones'
CONTOUR = (14, 13, 28)


def decouper(src, noms, dst):
    im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(int)
    W = a.shape[1] // len(noms)
    for k, nom in enumerate(noms):
        c = a[:, k * W:(k + 1) * W]
        m = c.max(-1) > 40
        ys, xs = np.where(m)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        case = c[y0:y1, x0:x1]; mm = m[y0:y1, x0:x1]
        cote = 18
        s = cote / max(case.shape[0], case.shape[1])
        w, h = max(1, round(case.shape[1] * s)), max(1, round(case.shape[0] * s))
        rgba = np.dstack([case * mm[..., None], mm * 255]).astype(np.uint8)
        p = Image.fromarray(rgba, 'RGBA')
        # moyenne prémultipliée puis seuil : des bords nets
        pm = np.asarray(p).astype(float); pm[..., :3] *= pm[..., 3:4] / 255
        r = np.asarray(Image.fromarray(pm.astype(np.uint8), 'RGBA').resize((w, h), Image.BOX)).astype(float)
        al = r[..., 3] > 110
        rgb = np.where(al[..., None], r[..., :3] / np.maximum(r[..., 3:4], 1) * 255, 0).clip(0, 255)
        T = 20
        out = np.zeros((T, T, 4), np.uint8)
        oy, ox = (T - h) // 2, (T - w) // 2
        out[oy:oy + h, ox:ox + w, :3] = rgb; out[oy:oy + h, ox:ox + w, 3] = al * 255
        # contour d'un pixel, comme les icônes existantes
        A = out[..., 3] > 0
        D = A.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)): D |= np.roll(np.roll(A, dy, 0), dx, 1)
        bord = D & ~A
        out[bord] = (*CONTOUR, 255)
        # pixels trop sombres du dessin : on les ramène au contour
        sombre = A & (out[..., :3].max(-1) < 45)
        out[sombre] = (*CONTOUR, 255)
        Image.fromarray(out, 'RGBA').save(f'{dst}/{nom}.png')
        print(nom, (w, h))


def principal():
    for conv in sorted(d for d in os.listdir(BRUT) if d.startswith('conversation-')):
        man = json.load(open(BRUT + conv + '/manifeste.json'))
        for msg in man['messages']:
            for img in msg.get('images', []):
                if not isinstance(img, dict) or not img.get('icones'): continue
                n = img['fichier'].split('.')[0]
                src = next((f'{BRUT}{conv}/recu/{n}.{e}' for e in ('jpeg', 'jpg', 'png') if os.path.exists(f'{BRUT}{conv}/recu/{n}.{e}')), None)
                if not src:
                    print('pas encore reçue :', conv, img['fichier']); continue
                decouper(src, img['icones'], O)


if __name__ == '__main__':
    principal()
