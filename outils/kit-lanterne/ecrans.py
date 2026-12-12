"""Deux écrans de démonstration du kit Lanterne, à l'échelle 1 (640×360)."""
from kit import *

PUB = '/home/claude/patalight/paquets/jeu/public/combat/'
DECOR = Image.open('/tmp/decor.png').convert('RGBA')
spr = {n: Image.open(f'{PUB}creatures/{n}.png').convert('RGBA') for n in ['aigle', 'azur', 'braise', 'flammeche', 'givre', 'rempart']}
ico = {n: Image.open(f'{PUB}icones/{n}.png').convert('RGBA') for n in ['monnaie-lueur', 'monnaie-flamme', 'statut-provocation', 'statut-bouclier', 'element-onde', 'element-seve', 'element-foudre', 'element-braise']}
FOLLETS = {'flammeche', 'givre'}
LARG = {'aigle': 40, 'azur': 34, 'braise': 54, 'flammeche': 27, 'givre': 47, 'rempart': 54}


def case(camp, col, rang):
    sens = 1 if camp == 'j' else -1
    return 320 + sens * (68 if col == 'av' else 150) + sens * (rang - 1) * 12, 284 + rang * 22


def poser(t, nom, camp, col, rang, sombre=False):
    x, y = case(camp, col, rang)
    fl = nom in FOLLETS
    lw = max(16, min(40, round(LARG[nom] * (0.6 if fl else 0.8))))
    lh = max(4, round(lw / 4))
    for j in range(lh):
        for i in range(lw):
            if ((i + .5 - lw / 2) / (lw / 2)) ** 2 + ((j + .5 - lh / 2) / (lh / 2)) ** 2 <= 1:
                t.px(x - lw // 2 + i, y - lh // 2 + j, NUIT[0], 90 if fl else 128)
    s = spr[nom]
    if camp == 'a':
        s = s.transpose(Image.FLIP_LEFT_RIGHT)
    if sombre:
        s = Image.blend(s, Image.new('RGBA', s.size, (14, 13, 28, 0)), 0)
    t.coller(s, x - 64, y - 112 - (3 if fl else 0))


def decor(voile=0):
    im = DECOR.copy()
    t = Toile(im)
    if voile:
        t.rect(0, 0, 640, 360, NUIT[0], voile)
    return im, t


def ligne_creature(t, x, y, w, nom, pv, pvmax, fond, camp, energie=0, pret=False, trainee=None, bouclier=0, statut=None, actif=False, couleur=None):
    part = pv / pvmax
    coul = couleur or ('ambre' if part > 0.35 else 'braise')
    if camp == 'a':
        medaillon(t, x, y, spr[nom], fond, flip=True, decale=DECALE.get(nom, (0, 0)))
        nx = x + 32
        texte(t, nx, y - 3, NOMS[nom], NOM, PARCH[2], contour=CONTOUR)
        if statut:
            t.coller(ico[statut], nx + largeur_texte(NOMS[nom], NOM) + 3, y - 7)
        texte(t, x + w, y + 5, f'{pv}', ETIQ, PARCH[1], contour=CONTOUR, ancre='d')
        tube(t, nx, y + 16, w - 32, part, coul, trainee=trainee or 0, bouclier=bouclier)
        flammes(t, nx + 1, y + 26, energie, pret=pret)
    else:
        medaillon(t, x + w - 26, y, spr[nom], fond, actif=actif, decale=DECALE.get(nom, (0, 0)))
        nx = x + w - 32
        texte(t, nx, y - 3, NOMS[nom], NOM, PARCH[2] if not actif else BRAISE[4], contour=CONTOUR, ancre='d')
        if statut:
            t.coller(ico[statut], nx - largeur_texte(NOMS[nom], NOM) - 23, y - 7)
        texte(t, x, y + 5, f'{pv}', ETIQ, PARCH[1], contour=CONTOUR)
        tube(t, x, y + 16, w - 32, part, coul, trainee=trainee or 0, bouclier=bouclier)
        flammes(t, nx - 29, y + 26, energie, pret=pret)
        if pret:
            texte(t, x, y + 25, 'BRASIER', ETIQ, BRAISE[4], contour=CONTOUR)


DECALE = {'braise': (14, 2)}
NOMS = {'aigle': 'Aiglot', 'azur': 'Azurin', 'braise': 'Tisonnet', 'flammeche': 'Flammèche', 'givre': 'Grésil', 'rempart': 'Écaillon'}


def combat():
    im, t = decor()
    poser(t, 'givre', 'a', 'ar', 0); poser(t, 'rempart', 'a', 'av', 1); poser(t, 'aigle', 'a', 'ar', 2)
    poser(t, 'braise', 'j', 'ar', 0); poser(t, 'flammeche', 'j', 'av', 1); poser(t, 'azur', 'j', 'ar', 2)

    # panneaux d'équipe
    panneau(t, 8, 12, 200, 122)
    cartouche(t, 108, 5, 'LE CERCLE DE PIERRES')
    ligne_creature(t, 18, 26, 180, 'givre', 52, 115, ONDE[0], 'a', energie=2, trainee=0.58)
    ligne_creature(t, 18, 61, 180, 'rempart', 166, 180, SEVE[0], 'a', energie=4, statut='statut-provocation')
    ligne_creature(t, 18, 96, 180, 'aigle', 116, 116, OR[0], 'a', energie=1)

    panneau(t, 432, 12, 200, 122)
    cartouche(t, 532, 5, 'TA VEILLÉE · FLAMME 4')
    ligne_creature(t, 442, 26, 180, 'braise', 98, 104, TERRE[3], 'j', energie=3)
    ligne_creature(t, 442, 61, 180, 'flammeche', 61, 189, BRAISE[1], 'j', energie=5, pret=True, bouclier=0.2, statut='statut-bouclier', actif=True)
    ligne_creature(t, 442, 96, 180, 'azur', 105, 105, ONDE[0], 'j', energie=1)

    # la lanterne suspendue : le compte des actions
    t.vline(320, 0, 10, CONTOUR); t.vline(321, 0, 10, OR[1])
    rayons(t, 321, 34, 20, 4)
    lanterne(t, 305, 12, 'actuelle', echelle=3)
    cartouche(t, 321, 60, 'ACTION 41')
    texte(t, 321, 76, 'la nuit tombe dans 39', PETIT, LUNE[3], contour=CONTOUR, ancre='c')
    # ce qui se passe
    texte(t, 321, 98, 'Grésil lance', TITRE, PARCH[2], contour=CONTOUR, ancre='c')
    texte(t, 321, 114, 'Blizzard', TITRE, ONDE[3], contour=CONTOUR, ancre='c')

    # chiffres
    texte(t, 246, 226, '38!', GROS, BRAISE[3], contour=CONTOUR)
    texte(t, 452, 200, '+24', TITRE, SEVE[4], contour=CONTOUR)

    # l'ordre des prochains tours
    panneau(t, 236, 326, 168, 30, coins=False)
    texte(t, 246, 335, 'ENSUITE', ETIQ, OR[3], contour=CONTOUR)
    medaillon(t, 290, 328, spr['flammeche'], BRAISE[1], actif=True, d=26)
    for k, (n, f, fl) in enumerate([('givre', ONDE[0], True), ('braise', TERRE[3], False), ('aigle', OR[0], True), ('azur', ONDE[0], False)]):
        medaillon(t, 320 + k * 20, 332, spr[n], f, flip=fl, d=18, decale=DECALE.get(n, (0, 0)))
    bouton(t, 592, 334, 40, 18, '×1', police=ETIQ)
    return im


def route():
    im, t = decor(60)
    poser(t, 'braise', 'a', 'ar', 0); poser(t, 'rempart', 'a', 'av', 1); poser(t, 'aigle', 'a', 'ar', 2)
    poser(t, 'braise', 'j', 'ar', 0); poser(t, 'flammeche', 'j', 'av', 1); poser(t, 'azur', 'j', 'ar', 2)

    # la tringle et les cinq lanternes de la Route
    t.hline(0, 6, 640, CONTOUR); t.hline(0, 7, 640, OR[2]); t.hline(0, 8, 640, OR[1]); t.hline(0, 9, 640, CONTOUR)
    for k, etat in enumerate(['allumee', 'allumee', 'allumee', 'actuelle', 'gardien']):
        cx = 196 + k * 62
        long = 10 if etat != 'actuelle' else 14
        t.vline(cx, 10, long, CONTOUR); t.vline(cx + 1, 10, long, OR[1])
        y0 = 10 + long
        if etat == 'actuelle':
            rayons(t, cx + 1, y0 + 24, 22, 5)
        lanterne(t, cx - 15, y0 + 2, etat, echelle=3)
        couleur = OR[4] if etat == 'actuelle' else (AUBE[2] if etat == 'gardien' else OR[3])
        texte(t, cx + 1, y0 + 52, str(k + 1), TITRE, couleur, contour=CONTOUR, ancre='c')
        if etat == 'gardien':
            texte(t, cx + 1, y0 + 70, 'gardien', PETIT, AUBE[2], contour=CONTOUR, ancre='c')

    # l'étape choisie
    panneau(t, 196, 112, 252, 66)
    cartouche(t, 321, 105, 'ÉTAPE 4')
    texte(t, 321, 123, 'Le vieux lampadaire', TITRE, BRAISE[4], contour=CONTOUR, ancre='c')
    texte(t, 321, 143, 'Écaillon, Tisonnet, Aiglot · Flamme 10', PETIT, PARCH[1], ancre='c')
    lv = largeur_texte('Victoire : +80 Lueur', PETIT)
    t.coller(ico['monnaie-lueur'], 321 - (lv + 22) // 2, 153)
    texte(t, 321 - (lv + 22) // 2 + 22, 159, 'Victoire : +80 Lueur', PETIT, OR[4])

    # la Lueur et la Flamme
    panneau(t, 8, 18, 150, 66)
    t.coller(ico['monnaie-lueur'], 18, 26)
    texte(t, 42, 25, '182', TITRE, BRAISE[4], contour=CONTOUR)
    texte(t, 148, 30, '+13/min', PETIT, PARCH[1], ancre='d')
    t.hline(16, 50, 134, OR[0]); t.hline(16, 51, 134, CONTOUR)
    t.coller(ico['monnaie-flamme'], 18, 56)
    texte(t, 42, 55, 'Flamme 4', TITRE, BRAISE[3], contour=CONTOUR)
    texte(t, 148, 60, '×1,16', PETIT, PARCH[1], ancre='d')

    # actions
    bouton(t, 8, 332, 104, 20, '   Enchaîner')
    lanterne(t, 16, 336, 'allumee', echelle=1)
    bouton(t, 384, 320, 136, 34, 'Raviver la Flamme', sous='49 LUEUR · +5%')
    bouton(t, 526, 322, 106, 32, 'COMBATTRE', etat='survol', police=TITRE)
    return im


if __name__ == '__main__':
    os.makedirs('/tmp/lanterne', exist_ok=True)
    c = combat(); r = route()
    c.save('/tmp/lanterne/combat-1x.png'); r.save('/tmp/lanterne/route-1x.png')
    c.resize((1280, 720), 0).save('/tmp/lanterne/combat-2x.png')
    r.resize((1280, 720), 0).save('/tmp/lanterne/route-2x.png')
