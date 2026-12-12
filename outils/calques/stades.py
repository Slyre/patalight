"""
Calques, poses et yeux des formes du jalon 6 (conversations Gemini A, B et C) :
le lot 4 au stade 1 (Crépitin, Lamille) et les 16 lignées aux stades 2 et 3.

Tout se lit dans les manifestes des conversations (ressources/brut/conversation-*/
manifeste.json) : la grille de chaque planche, l'ordre des rendus (recu/1.jpeg,
2.jpeg…), l'identifiant et le stade de chaque case. Mêmes règles que lot3.py :
- chaque pixel visible de l'empilement reprend la couleur exacte du sprite de
  ressources/propre/stades ; seul le caché garde la reconstruction de Gemini ;
- l'empilement est recalé sur la silhouette du sprite (±8 pixels) ;
- un pixel du sprite qu'aucun calque ne couvre va au calque voisin le plus présent.
Les poses sont fabriquées depuis les calques, penchés vers la gauche (plus fort à
l'avant), avec un repli plus doux si la pose se coupe en morceaux.
Yeux : pour chaque Mécha, les pixels qui changent dans sa tête (calque 5) entre
le sprite et « fermé » / « touché » forment ses calques d'yeux.

Clés : orage, lames (stade 1) ; <id>-s2 et <id>-s3 pour les stades 2 et 3.
Usage : python3 stades.py <racine> calques | yeux | tout
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from extraire_calques import magenta, palette
from lot3 import cases, nettoyer, frange, N, BLEUS

RACINE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/patalight'
BRUT = f'{RACINE}/ressources/brut/'
STADES = f'{RACINE}/ressources/propre/stades/'
PUB = f'{RACINE}/paquets/jeu/public/combat/'
PENCHES = [[(1, 0), (0, 0), (-1, 0), (-2, 0), (-2, -1)], [(1, 0), (0, 0), (0, 0), (-1, 0), (-1, 0)],
           [(0, 0), (0, 0), (0, 0), (-1, 0), (-1, 0)], [(0, 0), (0, 0), (0, 0), (0, 0), (-1, 0)], [(0, 0), (0, 0), (0, 0), (-1, 0), (0, 0)],
           [(0, 0), (0, 0), (0, 0), (0, 0), (0, -1)], [(0, 0)] * 5]


def cle(id_, stade):
    return id_ if stade == 1 else f'{id_}-s{stade}'


def recu(conv, n):
    for ext in ('jpeg', 'jpg', 'png'):
        p = f'{BRUT}{conv}/recu/{n}.{ext}'
        if os.path.exists(p): return Image.open(p)
    raise FileNotFoundError(f'{conv}/recu/{n}')


def une_case(conv, couches, case, id_, stade):
    ref = np.asarray(Image.open(STADES + f'{id_}-{stade}.png').convert('RGBA')).astype(int)
    masques = [nettoyer(~magenta(c) & ~frange(c)) for c in couches]
    union = np.zeros((N, N), bool)
    for m in masques: union |= m
    mo0 = ref[..., 3] > 0
    meilleur = (-1e9, 0, 0)
    for dy in range(-8, 9):
        for dx in range(-8, 9):
            u = np.roll(np.roll(union, dy, 0), dx, 1)
            s = (u & mo0).sum() - 0.5 * (u & ~mo0).sum()
            if s > meilleur[0]: meilleur = (s, dy, dx)
    _, dy, dx = meilleur
    masques = [np.roll(np.roll(m, dy, 0), dx, 1) for m in masques]
    couches = [np.roll(np.roll(c, dy, 0), dx, 1) for c in couches]
    mo = mo0
    couvert = np.zeros((N, N), bool)
    for m in masques: couvert |= m
    dessus = np.full((N, N), -1)
    for k in range(5): dessus[masques[k] & mo] = k
    orphelins = mo & (dessus < 0)
    # un pixel qu'aucun calque ne couvre va au calque proche (3 pixels au plus) dont les pixels voisins ont la couleur la
    # plus proche de la sienne dans le sprite : le bord d'une aile reste à l'aile, même si le torse est plus présent autour
    distances = [ndimage.distance_transform_edt(~(masques[k] & mo)) if (masques[k] & mo).any() else np.full((N, N), 1e9) for k in range(5)]
    for y, x in zip(*np.nonzero(orphelins)):
        meilleur = None
        for k in range(5):
            if distances[k][y, x] > 3.5: continue
            y0, y1, x0, x1 = max(0, y - 3), y + 4, max(0, x - 3), x + 4
            voisins = (dessus[y0:y1, x0:x1] == k)
            if not voisins.any(): continue
            teinte = np.abs(ref[y0:y1, x0:x1, :3][voisins] - ref[y, x, :3]).sum(-1).min()
            cle_ = (teinte, distances[k][y, x])
            if meilleur is None or cle_ < meilleur[0]: meilleur = (cle_, k)
        if meilleur is None:
            fen = dessus[max(0, y - 3):y + 4, max(0, x - 3):x + 4]
            v = fen[fen >= 0]
            k = int(np.bincount(v).argmax()) if v.size else int(np.argmax([m.sum() for m in masques]))
        else:
            k = meilleur[1]
        dessus[y, x] = k; masques[k][y, x] = True
    lab_o, n_o = ndimage.label(orphelins)
    tache = int(ndimage.sum(orphelins, lab_o, range(1, n_o + 1)).max()) if n_o else 0
    calques = []
    for k in range(5):
        rgba = np.zeros((N, N, 4), np.uint8)
        m = masques[k]
        plus_avant = np.zeros((N, N), bool)
        for k2 in range(k + 1, 5): plus_avant |= masques[k2] & mo
        visible = m & mo & (dessus == k)
        cache = m & mo & plus_avant & (dessus != k)
        rgba[visible, :3] = ref[visible, :3]
        rgba[cache, :3] = palette(couches[k][cache])
        rgba[visible | cache, 3] = 255
        calques.append(rgba)
    # un calque vide en fin de pile est retiré ; vide au milieu, il reste (le squelette compte les rangs)
    while len(calques) > 1 and calques[-1][..., 3].sum() == 0: calques.pop()
    pile = np.zeros((N, N, 4), np.uint8)
    for c in calques:
        a = c[..., 3] > 0; pile[a] = c[a]
    k_ = cle(id_, stade)
    for k, c in enumerate(calques):
        Image.fromarray(c, 'RGBA').save(PUB + f'calques/{k_}-{k + 1}.png')
    Image.fromarray(ref.astype(np.uint8), 'RGBA').save(PUB + f'creatures/{k_}.png')
    # la pose : penchée vers la gauche, d'un seul tenant comme au repos
    _, au_repos = ndimage.label(mo, structure=np.ones((3, 3)))
    for penche in PENCHES:
        pose = np.zeros((N, N, 4), np.uint8)
        for k, c in enumerate(calques):
            ddx, ddy = penche[k]
            c2 = np.roll(np.roll(c, ddy, 0), ddx, 1); a = c2[..., 3] > 0; pose[a] = c2[a]
        _, morceaux = ndimage.label(pose[..., 3] > 0, structure=np.ones((3, 3)))
        if morceaux <= au_repos: break
    Image.fromarray(pose, 'RGBA').save(PUB + f'poses/{k_}.png')
    alerte = []
    if orphelins.sum() > 0.10 * mo.sum() or tache > 40: alerte.append('orphelins')
    if PENCHES.index(penche) == len(PENCHES) - 1: alerte.append('pose immobile')
    # le calque 5 (la tête, le plus en avant) doit être peu caché : moins de pixels cachés que de visibles
    c5 = calques[-1][..., 3] > 0
    if c5.any() and (c5 & (dessus != len(calques) - 1)).sum() > (c5 & (dessus == len(calques) - 1)).sum(): alerte.append('dernier calque très caché')
    return {'cle': k_, 'alerte': alerte, 'tache_d_orphelins': tache, 'recalage': [dy, dx], 'couverture': round(float((couvert & mo).sum() / mo.sum()), 3),
            'debord': round(float((couvert & ~mo).sum() / mo.sum()), 3), 'orphelins': int(orphelins.sum()),
            'pixels': int(mo.sum()), 'ecart': int((np.abs(pile.astype(int) - ref).max(-1) > 0).sum()),
            'calques': len(calques), 'pieces': [int(c[..., 3].astype(bool).sum()) for c in calques],
            'pose': PENCHES.index(penche)}


def calques():
    rapport = {}
    for conv in ('conversation-A-calques-stade-2', 'conversation-B-calques-stade-3'):
        man = json.load(open(BRUT + conv + '/manifeste.json'))
        for msg in man['messages']:
            g = msg['grille']
            rendus = [int(r.split('.')[0]) for r in msg['rendus']]
            planches = [cases(recu(conv, r), g['colonnes'], N, g['rangees']) for r in rendus]
            for c in msg['cases']:
                i = c['case'] - 1
                r = une_case(conv, [planches[k][i] for k in range(5)], c['case'], c['id'], c['stade'])
                rapport[r['cle']] = r
                print(f"{r['cle']:12s} {'/'.join(r['alerte']) or 'ok':28s} tache {r['tache_d_orphelins']:3d} couverture {r['couverture']:.2f} débord {r['debord']:.2f} recalage {r['recalage']} orphelins {r['orphelins']:3d} écart {r['ecart']} calques {r['calques']} pièces {r['pieces']} pose {r['pose']}")
    json.dump(rapport, open(STADES + 'rapport-calques.json', 'w'), indent=1)


def yeux():
    conv = 'conversation-C-yeux'
    man = json.load(open(BRUT + conv + '/manifeste.json'))
    msg = man['messages'][0]
    g = msg['grille']
    planches = {(2, 'ferme'): 1, (2, 'touche'): 2, (3, 'ferme'): 3, (3, 'touche'): 4}
    zones = {}
    bilan = {}
    for (stade, regard), n in planches.items():
        cs = cases(recu(conv, n), g['colonnes'], N, g['rangees'])
        for c in msg['cases']:
            k_ = cle(c['id'], stade)
            tete = np.asarray(Image.open(PUB + f'calques/{k_}-5.png').convert('RGBA')).astype(int)
            spr = np.asarray(Image.open(STADES + f"{c['id']}-{stade}.png").convert('RGBA')).astype(int)
            a = tete[..., 3] > 0
            v = palette(cs[c['case'] - 1])
            # recalage de la planche sur le sprite entier (Gemini a pu décaler de quelques pixels)
            mo = spr[..., 3] > 0
            meilleur = (1e18, 0, 0)
            for dy in range(-8, 9):
                for dx in range(-8, 9):
                    w = np.roll(np.roll(v, dy, 0), dx, 1)
                    d = (np.abs(w - spr[..., :3]).sum(-1) * mo).sum()
                    if d < meilleur[0]: meilleur = (d, dy, dx)
            _, dy, dx = meilleur
            w = np.roll(np.roll(v, dy, 0), dx, 1)
            # l'œil : ce qui change dans la tête, même en tolérant un pixel de décalage de Gemini (le reste de la
            # tête est redessiné à peu près, pas changé) ; on garde le groupe de taches autour de la plus forte
            ecart = np.full((N, N), 10**9)
            for ey in (-1, 0, 1):
                for ex in (-1, 0, 1):
                    ecart = np.minimum(ecart, np.abs(w - np.roll(np.roll(tete[..., :3], ey, 0), ex, 1)).sum(-1))
            change = a & (ecart > 90)
            lab, nb = ndimage.label(change, structure=np.ones((3, 3)))
            if nb == 0:
                print(k_, regard, 'aucun changement'); continue
            forces = ndimage.sum(ecart * change, lab, range(1, nb + 1))
            tailles = ndimage.sum(change, lab, range(1, nb + 1))
            centres = ndimage.center_of_mass(change, lab, range(1, nb + 1))
            j0 = int(np.argmax(forces))
            garde = np.isin(lab, [j + 1 for j in range(nb) if tailles[j] >= 2 and np.hypot(centres[j][0] - centres[j0][0], centres[j][1] - centres[j0][1]) <= 10])
            zone = ndimage.binary_dilation(garde, iterations=1) & a
            # « touché » reste près de l'œil trouvé pour « fermé » (deux pixels de marge) : le casque ne bouge pas
            if regard == 'touche' and k_ in zones: zone &= ndimage.binary_dilation(zones[k_], iterations=2)
            if regard == 'ferme': zones[k_] = zone
            sortie = tete.copy()
            sortie[zone, :3] = w[zone]
            if regard == 'touche' and int((np.abs(sortie - tete).sum(-1) > 0).sum()) < 3:
                # Gemini n'a rien changé : l'œil « touché » est fait ici, ses bleus poussés de deux crans vers le blanc
                onde = [np.array(c) for c in [(0x16, 0x2c, 0x55), (0x08, 0x54, 0x91), (0x02, 0x8c, 0xbc), (0x46, 0xc7, 0xdf), (0xba, 0xf0, 0xf3)]]
                for i in (4, 3, 2, 1):
                    m = a & zones.get(k_, a) & (np.abs(tete[..., :3] - onde[i]).sum(-1) == 0)
                    sortie[m, :3] = onde[min(4, i + 2)] if i + 2 <= 4 else (255, 255, 255)
            Image.fromarray(sortie.astype(np.uint8), 'RGBA').save(PUB + f'calques/{k_}-5-{regard}.png')
            # contrôle : fermé assombrit l'œil, touché l'éclaircit
            ch = np.abs(sortie - tete).sum(-1) > 0
            lum = lambda im: float(im[ch][:, :3].mean()) if ch.any() else 0.0
            sens = lum(sortie) - lum(tete)
            ok = ch.any() and ((regard == 'ferme' and sens < 0) or (regard == 'touche' and sens > 0))
            bilan[f'{k_}-{regard}'] = {'pixels': int(ch.sum()), 'luminosite': round(sens, 1), 'ok': bool(ok)}
            print(k_, regard, 'décalage', dy, dx, 'pixels changés', int(ch.sum()), 'luminosité', round(sens, 1), 'ok' if ok else 'À VÉRIFIER')
    json.dump(bilan, open(STADES + 'rapport-yeux.json', 'w'), indent=1)


if __name__ == '__main__':
    quoi = sys.argv[2] if len(sys.argv) > 2 else 'tout'
    if quoi in ('calques', 'tout'): calques()
    if quoi in ('yeux', 'tout'): yeux()
