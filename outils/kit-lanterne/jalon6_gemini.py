"""
Les conversations Gemini du jalon 6 (étapes 33 à 48), en « giga prompts » :
une conversation = un zip = un seul message à coller (prompt.txt) avec ses
images jointes, qui demande toutes les images d'un coup.

Usage : python3 jalon6_gemini.py <racine du dépôt>
Écrit ressources/brut/etape-<n>/ (une étape), puis les 6 conversations
(ressources/brut/conversation-*/) et un zip par conversation dans <racine>/..
"""
import sys, os, json, shutil, zipfile
from PIL import Image

RACINE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/patalight'
BRUT = f'{RACINE}/ressources/brut/'
STADES = f'{RACINE}/ressources/propre/stades/'
JEU = f'{RACINE}/paquets/jeu/public/combat/'
SORTIE_ZIP = os.path.dirname(RACINE)
BIBLE = BRUT + 'etape-28-calques-lot3/1-bible.png'
SIGNATURES = BRUT + 'etape-30-signatures-lot3/2-signatures.png'
COMBAT = BRUT + 'etape-30-signatures-lot3/3-combat.png'
LANTERNE = BRUT + 'etape-31-appel/4-lanterne.png'
MAGENTA = (255, 0, 255, 255)
FOND = (14, 13, 28, 255)

FAMILLE = {'flammeche': 'follets', 'givre': 'follets', 'maree': 'follets', 'orage': 'follets', 'spectre': 'follets',
           'aigle': 'mechas', 'cobra': 'mechas', 'loup': 'mechas', 'paladin': 'mechas', 'prisme': 'mechas',
           'azur': 'ombres', 'braise': 'ombres', 'lames': 'ombres', 'mante': 'ombres', 'rempart': 'ombres', 'rubis': 'ombres'}


def sprite(nom):
    """Le sprite d'un stade : celui du jeu pour un stade 1 en jeu, sinon celui de ressources/propre/stades."""
    id_, k = nom.rsplit('-', 1)
    p = JEU + f'creatures/{id_}.png' if k == '1' and os.path.exists(JEU + f'creatures/{id_}.png') else STADES + f'{nom}.png'
    return Image.open(p).convert('RGBA')


def planche(noms, colonnes, agrandi, fond):
    """Les toiles de 128 côte à côte, agrandies au plus proche voisin, sur un fond uni."""
    rangees = (len(noms) + colonnes - 1) // colonnes
    c = 128 * agrandi
    im = Image.new('RGBA', (colonnes * c, rangees * c), fond)
    for i, n in enumerate(noms):
        s = sprite(n).resize((c, c), Image.NEAREST)
        im.alpha_composite(s, ((i % colonnes) * c, (i // colonnes) * c))
    return im


def ecrire(dossier, fichiers, prompt, lisezmoi, manifeste):
    d = BRUT + dossier + '/'
    if os.path.exists(d):
        for f in os.listdir(d):
            if f != 'recu' and os.path.isfile(d + f): os.remove(d + f)
    os.makedirs(d + 'recu', exist_ok=True)
    for nom, src in fichiers:
        if isinstance(src, Image.Image): src.save(d + nom)
        else: shutil.copy(src, d + nom)
    open(d + 'prompt.txt', 'w').write(prompt.strip() + '\n')
    open(d + 'LISEZMOI.txt', 'w').write(lisezmoi.strip() + '\n\n' + DEPOT.strip() + '\n')
    json.dump({'etape': dossier, **manifeste}, open(d + 'manifeste.json', 'w'), ensure_ascii=False, indent=1)
    return d


DEPOT = """
Les rendus : enregistre-les sous 1.png, 2.png, 3.png… dans l'ordre de la réponse de Gemini, dans le dossier recu/ (ou envoie-les moi dans cet ordre). manifeste.json dit à quoi correspond chaque numéro : je m'en sers pour tout intégrer sans revenir vers toi.
"""

RAPPEL = """
If you have to stop before the last image, I will answer "continue": then go on with the next image, without redoing the previous ones.
"""

# ————————————————————————— étapes 33 et 35 : calques et poses

CALQUES = {
    'orage-1': ('small hooded spark of white metal, a round golden core instead of a face, violet electric arcs (living: no eyes)',
                ['the violet arc and small hand on the right', 'the trailing violet sparks at the bottom', 'the white metal cloak body', 'the violet arc and small hand on the left', 'the hood with its golden core'],
                'leaning toward the left, both arcs thrown forward, sparks streaming back'),
    'lames-1': ('small smoky shadow with pointed shoulder plates and two pink claw-blades (living: no eyes)',
                ['the far pink claw-blade (right)', 'the smoky lower body', 'the torso with its pointed shoulder plates', 'the near pink claw-blade (left)', 'the hooded head'],
                'crouched, both claw-blades raised toward the left, smoke trailing back'),
    'flammeche-2': ('walking golem of living flame (living: no eyes; the glowing slit in the head is fire, not eyes)',
                    ['the far arm (right)', 'the flame legs and the flame trail', 'the burning torso', 'the near arm (left)', 'the head with its glowing slit'],
                    'lunging toward the left, near fist forward, flames blown back'),
    'givre-2': ('spectral ice knight bristling with crystal blades, smooth ice mask, pink ribbons, mist trail (living: no eyes)',
                ['the big crystal blades fanning out behind', 'the pink ribbons and the mist trail', 'the armored ice torso', 'the near arm with its blade', 'the smooth ice mask'],
                'leaning toward the left, blade arm thrust forward, ribbons streaming back'),
    'maree-2': ('water spirit with a shell hood and a glowing core, flowing water body (living: no eyes)',
                ['the far arm (right)', 'the flowing water trail', 'the water body', 'the near arm (left)', 'the shell hood with its glowing core'],
                'reaching toward the left with both arms open, water swirling'),
    'orage-2': ('floating spirit with a pointed coil head, a golden core at the neck, arms of lightning blades (living: no eyes)',
                ['the far lightning blade arm', 'the trailing lower body', 'the body with the golden core', 'the near lightning blade arm', 'the pointed coil head'],
                'leaning toward the left, both blade arms pointed forward, crackling'),
    'spectre-2': ('dark hooded shroud with green flames for hands, an empty hood (living: no eyes)',
                  ['the far green flame and the small floating flame (right)', 'the green flame trail at the bottom', 'the dark shroud body', 'the near green flame hand (left)', 'the empty hood'],
                  'swept toward the left, flame hands reaching forward, shroud flowing back'),
    'aigle-2': ('robot eagle with spread metal wings, sand and white plates (robot: keep its eyes)',
                ['the far wing (up, right)', 'the tail feathers and the legs with talons', 'the body', 'the near wing', 'the head with beak and eyes'],
                'diving toward the left, wings raised high, talons forward'),
    'cobra-2': ('white robot cobra raised with an open hood, red lines (robot: keep its red eyes)',
                ['the tail tip with its spike', 'the coiled lower body', 'the raised neck', 'the hood plates', 'the head with its red eyes'],
                'neck drawn back then striking toward the left, hood flared'),
    'loup-2': ('white robot wolf with blue lights (robot: keep its blue eyes)',
               ['the two far legs', 'the tail with its blue light', 'the body', 'the two near legs', 'the head with its blue eyes'],
               'crouched low, head lowered toward the left, ready to pounce'),
    'paladin-2': ('sand and gold robot knight with a lance (left) and a kite shield (right of the image) (robot: keep its visor)',
                  ['the legs', 'the torso', 'the arm with the lance', 'the kite shield with the arm holding it', 'the helmet with its visor'],
                  'lance thrust toward the left, body leaning forward, shield raised'),
    'prisme-2': ('crystal robot lancer with violet crystal wings and a crystal lance (robot: keep its eyes)',
                 ['the crystal wings behind', 'the legs', 'the torso', 'the arms with the crystal lance', 'the head'],
                 'lance thrust toward the left, crystal wings swept back'),
    'azur-2': ('dark shadow knight covered with blue crystal shards (living: no eyes)',
               ['the far arm with its crystals (right)', 'the legs', 'the torso with the shoulder crystals', 'the near arm with its crystals (left)', 'the helmet'],
               'leaning toward the left, near arm raised, crystals glowing'),
    'braise-2': ('dark serpent of fire, coiled, with a flame crest (living: no eyes)',
                 ['the burning tail tip', 'the back coil', 'the front coil', 'the raised neck', 'the head with its flame crest'],
                 'neck drawn back then striking toward the left, flames flaring'),
    'lames-2': ('four-armed shadow warrior with four pink blades and a pointed helmet (living: no eyes)',
                ['the two far arms with their blades', 'the legs', 'the torso', 'the two near arms with their blades', 'the pointed helmet'],
                'four blades raised and crossed toward the left, leaning forward'),
    'mante-2': ('shadow mantis with a golden outline and scythe arms (living: no eyes)',
                ['the far wings and the far scythe arm', 'the legs', 'the body and the abdomen', 'the near scythe arm', 'the head with its antennae'],
                'reared up, both scythes raised toward the left'),
    'rempart-2': ('dark shadow lizard with a green glowing outline and green spines (living: no eyes)',
                  ['the two far legs', 'the tail', 'the body with its spines', 'the two near legs', 'the head'],
                  'crouched low toward the left, spines raised'),
    'rubis-2': ('dark rock golem with ruby crystal spikes (living: no eyes)',
                ['the far arm (right)', 'the legs', 'the torso with its ruby spikes', 'the near arm (left)', 'the head'],
                'stepping toward the left, near fist raised, spikes glowing'),
    'flammeche-3': ('huge golem of living flame and molten rock (living: no eyes; the glowing slit is fire)',
                    ['the far arm (right)', 'the legs', 'the torso', 'the near arm (left)', 'the head with its glowing slit'],
                    'stepping toward the left, near fist raised high, flames blown back'),
    'givre-3': ('ice lord with floating crystal shards, pink ribbons, crystal armor with a golden heart (living: no eyes)',
                ['the floating crystal shards behind', 'the pink ribbons and the lower robe', 'the armored torso', 'the arms', 'the smooth ice mask'],
                'leaning toward the left, one arm thrust forward, shards swept back'),
    'maree-3': ('tall water spirit in a flowing robe of water, shell hood with a glowing core (living: no eyes)',
                ['the far arm and the far side of the water robe', 'the lower water robe', 'the torso', 'the near arm', 'the shell hood with its glowing core'],
                'both arms raised toward the left, the water robe swirling'),
    'orage-3': ('very tall thin construct of energy with a coil head and huge violet lightning blades in the back (living: no eyes)',
                ['the lightning blades in the back', 'the lower body', 'the torso', 'the arms', 'the coil head'],
                'leaning toward the left, arms forward, blades flared'),
    'spectre-3': ('hooded wraith with a green flame crown and four green swords of light around it (living: no eyes)',
                  ['the two far swords', 'the cloak and the lower body', 'the torso', 'the two near swords', 'the hood with its green flame'],
                  'swept toward the left, the four swords pointing forward'),
    'aigle-3': ('great robot eagle with wide metal wings (robot: keep its eyes)',
                ['the far wing', 'the tail and the legs with talons', 'the body', 'the near wing', 'the head with beak and eyes'],
                'diving toward the left, wings raised, talons forward'),
    'cobra-3': ('huge white robot cobra with spikes on its hood and open steel jaws (robot: keep its eyes)',
                ['the tail', 'the coils', 'the neck', 'the hood with its spikes', 'the head with open jaws and eyes'],
                'striking toward the left, jaws wide, hood flared'),
    'loup-3': ('great white robot wolf with blue crystal spikes on its back and a crystal flame tail (robot: keep its eyes)',
               ['the two far legs', 'the tail with its crystal flame', 'the body with the crystals', 'the two near legs', 'the head with its blue eyes'],
               'crouched low, head lowered toward the left, ready to pounce'),
    'paladin-3': ('tall golden robot knight with golden wing plates, a sword (left) and a big shield (right of the image) (robot: keep its visor)',
                  ['the golden wing plates behind', 'the legs', 'the torso', 'the arm with the sword and the arm with the shield', 'the helmet with its visor'],
                  'sword raised toward the left, shield forward, leaning in'),
    'prisme-3': ('tall crystal robot lancer with pink and violet crystal wings and a crystal lance (robot: keep its eyes)',
                 ['the crystal wings', 'the legs and the cape', 'the torso', 'the arms with the crystal lance', 'the head'],
                 'lance thrust toward the left, wings swept back'),
    'azur-3': ('dark shadow knight with great wings of blue light shards (living: no eyes)',
               ['the wings of blue light shards', 'the legs', 'the torso', 'the arms', 'the helmet'],
               'leaning toward the left, wings flared, one arm raised'),
    'braise-3': ('great dark fire serpent-dragon with a flame mane (living: no eyes)',
                 ['the burning tail tip', 'the back coils', 'the front coils', 'the neck', 'the dragon head with its flame mane'],
                 'head thrust toward the left, flames roaring back'),
    'lames-3': ('armored shadow colossus with a pointed helmet and four long pink blades (living: no eyes)',
                ['the two far long blades', 'the legs', 'the armored torso', 'the two near long blades', 'the pointed helmet'],
                'four blades crossed toward the left, leaning forward'),
    'mante-3': ('tall shadow mantis queen with four golden-veined wings and two golden blades (living: no eyes)',
                ['the four wings', 'the lower body and the robe', 'the torso', 'the arms with the two golden blades', 'the head with its crest'],
                'reared up, both golden blades raised toward the left'),
    'rempart-3': ('massive shadow lizard with big green crystal spines on its back (living: no eyes)',
                  ['the two far legs', 'the tail', 'the body with the green crystal spines', 'the two near legs', 'the head'],
                  'lowered toward the left, spines raised, ready to charge'),
    'rubis-3': ('great dark dragon of rock with ruby crystal wings (living: no eyes)',
                ['the ruby crystal wings', 'the tail and the far legs', 'the body', 'the arms and the near legs', 'the head'],
                'rearing toward the left, wings spread, claws forward'),
}


def zip_calques(etape, titre, noms, colonnes):
    n = len(noms)
    cellules = '\n'.join(f'{i + 1}. {CALQUES[c][0][0].upper() + CALQUES[c][0][1:]}: ' + ', '.join(f'({k + 1}) {p}' for k, p in enumerate(CALQUES[c][1])) + '.' for i, c in enumerate(noms))
    rangees = (n + colonnes - 1) // colonnes
    prompt = f"""
I attach 2 files:
- 1-bible.png: the art bible of the game (palette, pixel density, hard pixel edges).
- 2-planche.png: a sheet of {n} pixel art creatures on a flat magenta background (#FF00FF), in {rangees} rows of {colonnes} square cells. Cells are numbered 1 to {n}, left to right, top row first.

TASK: split every creature into separate layers, so each piece can later be moved by a few pixels for an idle animation. Return 5 IMAGES, one after the other in this same answer, one per depth: image 1 holds the backmost layer of every creature, image 5 the frontmost.

RULES FOR THE 5 IMAGES:
- Exactly the same size, the same {n} cells and the same flat magenta background (#FF00FF) as 2-planche.png.
- Every piece stays at exactly the same position, size and orientation as in 2-planche.png. Do not move, redraw, restyle, recolor or improve anything visible.
- Complete the hidden part of each piece (the part covered by a piece in front of it) in the same style, so nothing leaves a hole when a piece moves by 2 pixels.
- Same pixel grid, same palette, hard pixel edges, no blur, no anti-aliasing, no shadows, no glow added.
- No text, no numbers, no grid lines.
- Living creatures (Follets and Shadows) have NO EYES: never add any. Robots keep their eyes or visor exactly as they are.

THE LAYERS OF EACH CELL, FROM BACK (1) TO FRONT (5):
{cellules}
{RAPPEL}
"""
    lisez = f"""
Étape {etape} : {titre}. Nouvelle conversation Gemini, un seul message.

1-bible.png    la bible graphique
2-planche.png  les {n} créatures sur fond magenta, une par case (de gauche à droite, rangée du haut d'abord)
prompt.txt     le message à coller, avec les deux images jointes

Ce que Gemini doit rendre : 5 images de calques dans la même réponse. S'il s'arrête avant la 5e, écris « continue ».
Les poses de combat ne sont plus demandées : je les fabrique depuis les calques (celles de Gemini dérivaient).

Les cases : {', '.join(noms)}.
"""
    manifeste = {'type': 'calques', 'images': [f'{k}.png : calque {k} (de l’arrière vers l’avant)' for k in range(1, 6)],
                 'grille': {'colonnes': colonnes, 'rangees': rangees, 'case': 768, 'agrandi': 6, 'fond': '#FF00FF'},
                 'cases': [{'case': i + 1, 'id': c.rsplit('-', 1)[0], 'stade': int(c.rsplit('-', 1)[1]), 'calques': CALQUES[c][1], 'pose': CALQUES[c][2]} for i, c in enumerate(noms)]}
    return ecrire(f'etape-{etape}', [('1-bible.png', BIBLE), ('2-planche.png', planche(noms, colonnes, 6, MAGENTA))], prompt, lisez, manifeste)


# ————————————————————————— étapes 34 et 36 : yeux des Méchas

YEUX = {
    'aigle': 'a robot eagle with two small glowing eyes', 'cobra': 'a robot cobra with red eyes', 'loup': 'a robot wolf with blue eyes',
    'paladin': 'a robot knight with a visor', 'prisme': 'a crystal robot with a visor or eye slits',
}


def zip_yeux():
    mechas = list(YEUX)
    def liste(k):
        return '\n'.join(f'{i + 1}. {YEUX[m]}' for i, m in enumerate(mechas))
    prompt = f"""
Return FOUR images. Each one is an exact copy of one of the attached sheets where ONLY THE EYES change.

ATTACHED FILES:
- 1-bible.png: the art bible (palette, pixel density, hard pixel edges).
- 2-mechas-stade2.png and 3-mechas-stade3.png: five robot creatures each, on a flat magenta background (#FF00FF), in 2 rows of square cells (3 on top, 2 below, the last cell empty), numbered left to right, top row first:
{liste(2)}
  (3-mechas-stade3.png shows the same five robots, bigger and more evolved, in the same order.)

THE FOUR IMAGES, in this order:
1. 2-mechas-stade2.png with the eyes CLOSED.
2. 2-mechas-stade2.png with the eyes HIT.
3. 3-mechas-stade3.png with the eyes CLOSED.
4. 3-mechas-stade3.png with the eyes HIT.

RULES FOR EVERY IMAGE:
- Same size, same magenta background, same creatures at exactly the same place, scale and pose as the sheet it copies, pixel for pixel.
- Change ONLY the pixels of the eyes or visor. Do not touch the body, the outline, the colors, the weapons or anything else.
- Pixel art: hard pixel edges, no blur, no anti-aliasing, no glow added outside the eyes.
- No text, no numbers, no grid lines, no new parts.

"Eyes closed" (used for a blink): each eye or visor is switched off: replace the lit eye with a thin dark horizontal line, 1 to 2 pixels high, in the darkest color of the creature, as if a metal shutter closed. Same width as the open eye.

"Eyes hit" (used when the robot takes a blow): each eye is squeezed shut in pain the robot way: a small bright chevron or flattened slit, pointing inward, in a whiter and hotter version of the eye's own color (blue turns pale cyan-white, red turns pale pink-white). A visor becomes a narrow bright slit. The eyes stay mechanical and hard-looking, never round, never cute, never human.
{RAPPEL}
"""
    lisez = f"""
Étapes 34 et 36 : les yeux des cinq Méchas aux stades 2 et 3. Nouvelle conversation Gemini, un seul message.

1-bible.png            la bible graphique
2-mechas-stade2.png    les cinq Méchas au stade 2 (3 en haut, 2 en bas)
3-mechas-stade3.png    les mêmes au stade 3
prompt.txt             le message à coller, avec les trois images jointes

Ce que Gemini doit rendre : 4 images (stade 2 fermés, stade 2 touchés, stade 3 fermés, stade 3 touchés). S'il s'arrête, écris « continue ».
Les cases, dans les deux planches : {', '.join(mechas)}.
"""
    manifeste = {'type': 'yeux', 'images': ['1.png : stade 2, yeux fermés', '2.png : stade 2, yeux touchés', '3.png : stade 3, yeux fermés', '4.png : stade 3, yeux touchés'],
                 'grille': {'colonnes': 3, 'rangees': 2, 'case': 768, 'agrandi': 6, 'fond': '#FF00FF'},
                 'cases': [{'case': i + 1, 'id': m} for i, m in enumerate(mechas)], 'calque_des_yeux': 5}
    return ecrire('etape-34-36', [('1-bible.png', BIBLE), ('2-mechas-stade2.png', planche([f'{m}-2' for m in mechas], 3, 6, MAGENTA)), ('3-mechas-stade3.png', planche([f'{m}-3' for m in mechas], 3, 6, MAGENTA))], prompt, lisez, manifeste)


# ————————————————————————— étapes 37 à 45 : effets animés

REGLES_EFFETS = """
RULES FOR EVERY SHEET:
- Pure black background (#000000) everywhere: the effects will be added on screen as light.
- The effect stays at the same anchor point and the same scale from frame to frame, so the frames line up when played. Leave a margin: nothing touches the cell edges.
- No grid lines, no borders, no frame numbers, no text, no creatures: only light and energy.
- Pixel art: hard pixel edges, no blur, no smooth gradients, no anti-aliasing. Glow is drawn with pixel dithering and bright pixel clusters.
- No eyes, no faces, no skulls, no demons, no angels, no feathered wings, no holy or heavenly beams, no symbols, no runes, no letters, no dice, no coins, no cards, no wheels, no chests, no slot reels, no rust.
"""

STADE1_LOT4 = [
    ('Surcharge', 'lightning, a support spirit, cast on itself', 'violet and gold electric sparks gather toward an invisible creature at the center, crackle into a bright knot, then burst outward as a flat ring of yellow energy with small sparks flying to both sides'),
    ('Double entaille', 'lightning and shadow, a blade warrior, on the target', 'two fast crossing pink blade slashes cut the target, a bright pink X flashes at the peak, then two small pink sparks fly off from the target, as if bouncing toward other enemies, with no fixed direction'),
]

STADE2 = {
    'givre': ('Éclats de verglas', 'water and ice, on the target', 'a burst of sharp ice shards flies in from the right and shatters on the target, freezing at the peak into a crown of jagged blue-white crystals, with a thin pink ribbon of light; then the crystals crack and melt away into frost sparkles'),
    'spectre': ('Linceul vert', 'nature and spirit, on the target', 'a veil of pale green ghostly light drops over the target from above, wraps it in a spiral of thin ribbons, flashes bright green-white at the peak and leaves a floating green ring mark that fades last'),
    'orage': ('Bobine relais', 'lightning, a support spirit, cast on itself', 'a coil of violet and gold electricity winds up around an invisible creature, then four zigzag arcs leap outward at the peak and a ring of yellow lightning pulses on the ground; sparks fade last'),
    'maree': ('Chant de la conque', 'water, a healer, on each ally', 'a spiral of turquoise water rises from the ground like the inside of a shell, a soft wave of light rolls up over the invisible creature, then small glowing bubbles rise and pop gently; calm and soothing'),
    'flammeche': ('Gueule du brasero', 'fire, a protector, cast on itself', 'the ground cracks into a ring of glowing coals around an invisible creature, a protective circle of orange flames rises tall at the peak with embers, then sinks back to glowing cinders'),
    'prisme': ('Lance réfractée', 'lightning and crystal, on the target', 'a long thin crystal lance of violet-white light thrusts in from the right, pierces through the center and splits behind it into prismatic rays of every colour, crystal shards fly, then fade'),
    'paladin': ('Charge du serment', 'fire, a robot knight, on the target', 'a plain kite-shaped shield of golden light (no emblem) slams into the target, a golden shockwave ring bursts out from the impact with small embers, then the light breaks into a few hexagonal golden plates that fade'),
    'loup': ('Traque', 'water and ice, a robot wolf, on the target', 'a lunging trail of three icy blue afterimages closes in from the right, three claw streaks rake the target, a sharp white impact star at the peak, then a spray of frost'),
    'aigle': ('Vol d\'escorte', 'lightning, a support robot eagle, on each ally', 'streamers of pale gold wind spiral upward around an invisible creature, a bright upward gust at the peak with two quick yellow sparks, then speed lines fade upward'),
    'cobra': ('Capuchon d\'alerte', 'nature, a robot cobra, on each enemy of the front column', 'a fan of dark violet and lime green energy flares open above the target like a hood, then sinks down onto it as a heavy dull mist with small downward chevrons of light (weakened), then fades'),
    'braise': ('Ruban de flammes', 'fire and shadow, on the target', 'a long ribbon of fire whips in a curve from the right, wraps once around the target and bursts at the peak into flames and embers, then the embers drift up'),
    'rubis': ('Hérisse-rubis', 'fire and shadow, on the target', 'sharp ruby-red crystal spikes burst out of the ground under the target, a bright red flash at the peak, then they crumble into glittering red shards'),
    'lames': ('Tourbillon', 'lightning and shadow, on the target', 'a whirlwind of four pink blade arcs spins flat around the target, cuts across it in a cross at the peak, then pink sparks scatter'),
    'azur': ('Flamme gardienne', 'water and shadow, a healer, on each ally', 'a calm blue flame of light descends onto an invisible creature, a soft blue-white aura washes over it and pushes away a few dark specks (cleansing), then small blue embers rise'),
    'mante': ('Double faux', 'nature and shadow, on the target', 'two golden scythe arcs slice in from both sides and cross at the center, a bright amber X flashes at the peak, then cut sparks fall'),
    'rempart': ('Dos d\'épines', 'nature and shadow, a protector, cast on itself', 'a ring of thick green crystal thorns grows out of the ground around an invisible creature, bristles and pulses at the peak, then retracts into the ground with green motes'),
}

APOGEES = {
    'givre': ('Hiver souverain', 'a blizzard sweeps across the whole cell from right to left, snow and ice shards whirl, the ground frosts over into a wide sheet of ice and tall crystal spikes rise at the peak, then the storm calms into slowly falling snow'),
    'spectre': ('Ronde des quatre épées', 'four ghostly swords of green light appear around the center, spin in a wide circle, then dive one after the other into the center with four green-white flashes, leaving a green ring that fades last'),
    'orage': ('Grand circuit', 'a huge web of violet and gold lightning arcs crackles across the cell, linking points in a wide circle, peaks in a blinding net, then fizzles into drifting sparks'),
    'maree': ('Grande marée', 'a great wave of turquoise water rises from the right, curls over the whole cell and crashes down in shimmering spray, then leaves a calm glowing tide with rising bubbles of light'),
    'flammeche': ('Forge vivante', 'a towering column of white-hot fire erupts from the ground, molten droplets and sparks spray outward, a wide ring of flames spreads on the ground, then everything cools to glowing embers'),
    'prisme': ('Sept éclats', 'seven crystal shards of violet, white and rainbow light strike the center one after another from different angles, each with its own flash, then a final big prismatic burst and drifting facets'),
    'paladin': ('Égide d\'or', 'a huge dome of golden hexagonal light plates assembles over the whole width of the cell, its plates lock and glow bright at the peak, then it settles into a faint golden shimmer; protective, never aggressive, never holy'),
    'loup': ('Hallali', 'a giant ice-blue claw slash lunges across the cell from right to left, followed by three chained leaps of blue afterimages, each ending in a frosty impact burst, then a cold mist'),
    'aigle': ('Ciel ouvert', 'golden streamers of wind rise from the ground and spiral up into a wide whirl of warm air over the whole cell, bright gusts and speed lines at the peak, then motes drift away; a gust, never a holy beam'),
    'cobra': ('Crochets d\'acier', 'two huge curved spikes of steel-white light (only two spikes, no mouth, no head) snap down on the center, venom-green and violet energy splashes outward, then chains of small sparks fall'),
    'braise': ('Crinière ardente', 'a serpent-shaped trail of flame circles the cell and spirals into the center, then explodes upward into a tall mane of flames, embers rain down'),
    'rubis': ('Cœur de rubis', 'a raw ruby crystal core (a rough natural crystal cluster, not a cut gemstone, not a heart symbol) grows at the center, cracks with red light, then explodes into crystal spikes flying outward and glittering red shards'),
    'lames': ('Lames en cascade', 'a cascade of pink blade arcs rains diagonally across the cell, bouncing from point to point, crossing slashes everywhere at the peak, then pink sparks drift'),
    'azur': ('Veille éternelle', 'a tall calm blue flame rises at the center inside a ring of soft light, the glow pulses three times like a slow heartbeat, small blue embers orbit, then it dims to a steady soft glow'),
    'mante': ('Embuscade', 'two giant golden scythe arcs sweep in from the dark edges and cross in an X, a sudden bright amber flash at the center, then falling golden shards and a slow fade'),
    'rempart': ('Bastion vivant', 'a wall of huge green crystal thorns erupts across the bottom of the cell, layered like a fortress, swirling motes of green light, then the thorns retract into a soft glowing moss light'),
}



SECONDAIRES = {
    'orage': 'l’arc qui frappe la colonne avant ennemie rejoue l’impact de foudre des coups ordinaires (étape 18) sur chaque ennemi touché',
    'paladin': 'après la frappe, Rempart doré (étape 30) se rejoue sur Chevalor pour la Provocation et le Bouclier',
    'lames': 'chaque rebond rejoue l’impact de foudre des coups ordinaires sur l’ennemi touché',
    'rubis': 'la Riposte que Carmagol se donne passe par l’animation du statut (étape 37, image 4), teintée onde',
}
SECONDAIRES_APOGEE = {
    'aigle': 'la frappe sur l’ennemi qui a la plus haute ATQ rejoue l’impact de foudre des coups ordinaires',
    'orage': 'la perte d’énergie de chaque ennemi rejoue l’effet « énergie » des statuts, en baisse',
}
ALLIES = {'maree', 'azur', 'aigle', 'paladin', 'orage', 'flammeche', 'rempart'}


def lecture(cible):
    """Les réglages de lecture d'un effet en jeu (comme SPECIALES dans jeu/src/mesures.ts)."""
    if 'on the target' in cible or 'enemy' in cible:
        return {'ou': 'cibles', 'origine': [0.5, 0.55], 'echelle': 0.55, 'sol': False, 'miroir': True}
    return {'ou': 'soi' if 'itself' in cible else 'allies', 'origine': [0.5, 0.9], 'echelle': 0.6, 'sol': True}


def creatures_image(noms):
    return planche(noms, len(noms), 3, FOND)


def zip_stade2(etape, ids):
    noms_sprites = [f'{i}-2' for i in ids]
    feuilles = '\n'.join(f'{k + 1}. "{STADE2[i][0]}" ({STADE2[i][1]}): {STADE2[i][2]}.' for k, i in enumerate(ids))
    prompt = f"""
Generate {len(ids)} separate 16:9 images. Each image is an animation sprite sheet for ONE special attack effect of a pixel art game: 8 frames laid out in a 4×2 grid (4 columns, 2 rows), read left to right, top row then bottom row.

ATTACHED FILES:
- 1-bible.png: the art bible. Match its palette, pixel density and hard pixel edges.
- 2-signatures.png: special effects already made for this game (one frame of each). The new ones are the SAME family, made of LIGHT and energy with no dark outline, but a little BIGGER and RICHER: these are the attacks of the evolved forms.
- 3-combat.png: a screenshot of the battle, to show the scale and the night mood.
- 4-creatures.png: the {len(ids)} evolved creatures that use these attacks, in the order of the sheets below.
{REGLES_EFFETS}
- 8 frames of ONE continuous animation: anticipation, build-up, peak (frames 4-5, the biggest and brightest), then dissipation to almost nothing in frame 8.
- An effect "on the target" is centered on an invisible creature of about half the cell height; an effect "cast on itself" or "on each ally" wraps that invisible creature and leaves it readable.

THE {len(ids)} SHEETS:
{feuilles}
{RAPPEL}
"""
    lisez = f"""
Étape {etape} : les spéciales du stade 2 de {', '.join(STADE2[i][0] for i in ids)}. Nouvelle conversation Gemini, un seul message.

1-bible.png        la bible graphique
2-signatures.png   les effets déjà faits, comme modèle de style
3-combat.png       une capture du combat, pour l'échelle et l'ambiance
4-creatures.png    les {len(ids)} créatures au stade 2, dans l'ordre des planches
prompt.txt         le message à coller, avec les quatre images jointes

Ce que Gemini doit rendre : {len(ids)} planches de 8 images, dans l'ordre. S'il s'arrête, écris « continue ».
"""
    manifeste = {'type': 'speciales-stade-2', 'grille': {'colonnes': 4, 'rangees': 2, 'images_par_planche': 8, 'fond': '#000000'},
                 'images': [{'fichier': f'{k + 1}.png', 'id': i, 'stade': 2, 'nom': STADE2[i][0], 'lecture': lecture(STADE2[i][1]), **({'secondaire': SECONDAIRES[i]} if i in SECONDAIRES else {})} for k, i in enumerate(ids)]}
    return ecrire(f'etape-{etape}', [('1-bible.png', BIBLE), ('2-signatures.png', SIGNATURES), ('3-combat.png', COMBAT), ('4-creatures.png', creatures_image(noms_sprites))], prompt, lisez, manifeste)


def zip_apogees(etape, ids):
    noms_sprites = [f'{i}-3' for i in ids]
    feuilles = '\n'.join(f'{k + 1}. "{APOGEES[i][0]}": {APOGEES[i][1]}.' for k, i in enumerate(ids))
    prompt = f"""
Generate {len(ids)} separate 16:9 images. Each image is an animation sprite sheet for ONE ultimate attack ("Apogée") of a pixel art game: 12 frames laid out in a 4×3 grid (4 columns, 3 rows), read left to right, top row first.

ATTACHED FILES:
- 1-bible.png: the art bible. Match its palette, pixel density and hard pixel edges.
- 2-signatures.png: special effects already made for this game (one frame of each). The Apogées are the same family of LIGHT and energy with no dark outline, but much BIGGER: each one fills most of its cell, because it covers a good part of the battle screen.
- 3-combat.png: a screenshot of the battle, to show the scale and the night mood.
- 4-creatures.png: the {len(ids)} final forms that unleash these Apogées, in the order of the sheets below.
{REGLES_EFFETS}
- 12 frames of ONE continuous animation: frames 1-3 anticipation (light gathers), 4-6 build-up, 7-8 peak (the biggest and brightest), 9-12 dissipation to almost nothing in frame 12.
- Each effect is centered in its cell and may use up to 90 % of the cell width.

THE {len(ids)} SHEETS:
{feuilles}
{RAPPEL}
"""
    lisez = f"""
Étape {etape} : les Apogées du stade 3 de {', '.join(APOGEES[i][0] for i in ids)}. Nouvelle conversation Gemini, un seul message.

1-bible.png        la bible graphique
2-signatures.png   les effets déjà faits, comme modèle de style
3-combat.png       une capture du combat, pour l'échelle et l'ambiance
4-creatures.png    les {len(ids)} créatures au stade 3, dans l'ordre des planches
prompt.txt         le message à coller, avec les quatre images jointes

Ce que Gemini doit rendre : {len(ids)} planches de 12 images (grille 4 × 3), dans l'ordre. S'il s'arrête, écris « continue ».
"""
    manifeste = {'type': 'apogees', 'grille': {'colonnes': 4, 'rangees': 3, 'images_par_planche': 12, 'fond': '#000000'},
                 'images': [{'fichier': f'{k + 1}.png', 'id': i, 'stade': 3, 'nom': APOGEES[i][0],
                             'lecture': {'ou': 'camp-allie' if i in ALLIES else 'camp-ennemi', 'origine': [0.5, 0.6], 'echelle': 1.0, 'sol': False},
                             **({'secondaire': SECONDAIRES_APOGEE[i]} if i in SECONDAIRES_APOGEE else {})} for k, i in enumerate(ids)]}
    return ecrire(f'etape-{etape}', [('1-bible.png', BIBLE), ('2-signatures.png', SIGNATURES), ('3-combat.png', COMBAT), ('4-creatures.png', creatures_image(noms_sprites))], prompt, lisez, manifeste)


def icones_statuts():
    noms = ['brulure', 'ralentissement', 'etourdissement', 'marque', 'provocation', 'regeneration', 'bouclier']
    ims = [Image.open(JEU + f'icones/statut-{n}.png').convert('RGBA') for n in noms]
    c = 22 * 8
    p = Image.new('RGBA', (c * len(ims), c), FOND)
    for i, im in enumerate(ims):
        g = im.resize((im.width * 8, im.height * 8), Image.NEAREST)
        p.alpha_composite(g, (i * c + (c - g.width) // 2, (c - g.height) // 2))
    return p


def zip_37():
    prompt = f"""
Generate 7 separate images for a pixel art battle game, in this order.

ATTACHED FILES:
- 1-bible.png: the art bible. Match its palette, pixel density and hard pixel edges.
- 2-signatures.png: special effects already made for this game (one frame of each): the same family of LIGHT and energy with no dark outline.
- 3-combat.png: a screenshot of the battle, to show the scale and the night mood.
- 4-creatures.png: two new creatures, left to right: a small hooded spark of white metal with violet arcs, a small smoky shadow with two pink claw-blades.
- 5-icones.png: the existing status icons of the game, enlarged 8 times (burn, slow, stun, mark, taunt, regeneration, shield).
{REGLES_EFFETS}

IMAGES 1 TO 6 are 16:9 animation sprite sheets: 8 frames in a 4×2 grid (4 columns, 2 rows), read left to right, top row then bottom row; one continuous animation that appears, peaks around frames 4-5, then fades to almost nothing in frame 8. Each effect is centered on an invisible creature of about half the cell height and leaves it readable.
1. "{STADE1_LOT4[0][0]}" ({STADE1_LOT4[0][1]}): {STADE1_LOT4[0][2]}.
2. "{STADE1_LOT4[1][0]}" ({STADE1_LOT4[1][1]}): {STADE1_LOT4[1][2]}.
3. "Renvoi" (status: thorns that send back part of the damage): a ring of short green thorns of light forms around the creature, at the peak it flashes as if struck and shoots small green sparks back outward, then the ring stays faint.
4. "Riposte" (status: punishes whoever strikes the creature): a ring of small sharp shards of pale silver-white light circles the creature, at the peak they all flash and shoot outward like a counter-strike in every direction, then calm to a few circling glints. Pale white only: the game tints it (fire or ice).
5. "Sursis" (status: saved once from a knockout): a thin ribbon of pale gold light wraps around the body in a spiral, tightens and glows bright at the peak, then stays as a faint golden thread. Never a halo, never wings.
6. "Réduction" (status: takes less damage): plates of pale steel-blue light slide in and overlap in front of the creature like armor scales, glint at the peak, then fade to a faint outline.

IMAGE 7 is NOT animated: one sheet of 4 small status icons, side by side, on pure black, each the same size and in the same style as the icons of 5-icones.png (small, chunky, readable at 20 pixels, dark outline allowed here):
- "Renvoi": a small ring of green thorns pointing outward.
- "Riposte": a small pale silver-white shard curving back on itself like a returning spark.
- "Sursis": a small loop of pale gold ribbon.
- "Réduction": two overlapping small steel-blue plates.
{RAPPEL}
"""
    lisez = """
Étapes 37 et 37 bis : les spéciales signatures du lot 4 au stade 1 (Surcharge de Crépitin, Double entaille de Lamille) et les nouveaux statuts des stades 2 et 3 (Renvoi, Riposte, Sursis, Réduction des dégâts). Nouvelle conversation Gemini, un seul message.

1-bible.png        la bible graphique
2-signatures.png   les effets déjà faits, comme modèle de style
3-combat.png       une capture du combat
4-creatures.png    Crépitin et Lamille
5-icones.png       les icônes de statut existantes, agrandies 8 fois
prompt.txt         le message à coller, avec les cinq images jointes

Ce que Gemini doit rendre : 7 images dans l'ordre (2 spéciales, 4 statuts animés, 1 planche de 4 icônes). S'il s'arrête, écris « continue ».
"""
    manifeste = {'type': 'speciales-lot-4-et-statuts', 'grille': {'colonnes': 4, 'rangees': 2, 'images_par_planche': 8, 'fond': '#000000'},
                 'images': [{'fichier': '1.png', 'id': 'orage', 'stade': 1, 'nom': 'Surcharge', 'lecture': lecture('cast on itself')},
                            {'fichier': '2.png', 'id': 'lames', 'stade': 1, 'nom': 'Double entaille', 'lecture': lecture('on the target'), 'secondaire': SECONDAIRES['lames']},
                            {'fichier': '3.png', 'statut': 'renvoi'}, {'fichier': '4.png', 'statut': 'riposte', 'teinte': 'braise pour Forge vivante, onde pour Hérisse-rubis'},
                            {'fichier': '5.png', 'statut': 'sursis'}, {'fichier': '6.png', 'statut': 'reduction'},
                            {'fichier': '7.png', 'icones': ['statut-renvoi', 'statut-riposte', 'statut-sursis', 'statut-reduction'], 'fond': '#000000', 'fixe': True}]}
    return ecrire('etape-37', [('1-bible.png', BIBLE), ('2-signatures.png', SIGNATURES), ('3-combat.png', COMBAT), ('4-creatures.png', creatures_image(['orage-1', 'lames-1'])), ('5-icones.png', icones_statuts())], prompt, lisez, manifeste)


def zip_46_48():
    prompt = f"""
Generate 3 separate images for a pixel art game about small creatures of light, in this order.

ATTACHED FILES:
- 1-bible.png: the art bible. Match its palette, pixel density and hard pixel edges.
- 2-signatures.png: effects already made for this game (light on black, no dark outline).
- 3-lanterne.png: the hanging lantern of the game, cut out on flat magenta (#FF00FF), enlarged 8 times.
- 4-evolution.png: one creature at its three stages, left to right, to show what an evolution looks like.

RULES FOR EVERY IMAGE:
- Pixel art: hard pixel edges, no blur, no smooth gradients, no anti-aliasing. Glow is drawn with pixel dithering and bright pixel clusters.
- No text, no letters, no numbers, no grid lines, no borders.
- No eyes, no faces, no skulls, no symbols, no runes, no dice, no coins, no cards, no wheels, no chests, no slot reels, no rust, no angels, no demons, no holy or heavenly beams.

IMAGE 1, "evolution", a 16:9 animation sprite sheet on pure black (#000000): 12 frames in a 4×3 grid (4 columns, 3 rows), read left to right, top row first. Light only, no creature: it plays over the creature that evolves (an invisible creature of about one third of the cell height, standing on the bottom third).
- Frames 1-3: warm golden motes drift in and spiral around the creature. Frames 4-6: the spiral tightens and the light turns from gold to pure white, a vertical column of white light grows from the ground. Frames 7-8: the column widens and grows taller (the new, bigger form), a bright white flash. Frames 9-12: rays and white motes scatter outward and fade, leaving a few golden sparkles.
- Same anchor point in every frame (the foot of the column), nothing touches the cell edges.

IMAGE 2, "the four element beacons", a 16:9 image on flat magenta (#FF00FF), split into 4 columns and 2 rows of equal cells (the cells are wider than tall: keep each lantern centered in its cell, the same size in every cell). Each column is a variant of the lantern of 3-lanterne.png, same size, same pixel density, same iron frame and glass, with a small ornament that tells its element:
- column 1, Ember: small iron flame finials on the cap, warm orange glass;
- column 2, Wave: a cap shaped like a little seashell, clear blue glass;
- column 3, Sap: a thin green vine with two leaves wrapped around the frame, green glass;
- column 4, Spark: a tiny copper coil on the cap, pale yellow glass.
- Row 1: unlit (the glass dark and tinted). Row 2: the same lantern lit, a flame of its colour inside and a few light pixels around the glass.
- Keep the small piece of wooden beam at the top, as in 3-lanterne.png. Same position and scale in every cell.

IMAGE 3, "app icon", a square image (1:1): the lantern of 3-lanterne.png, lit with a warm golden flame, large and centered on a deep night-blue background (#1a1a31) with a few soft pixel stars and small golden motes. Simple, bold, readable at 48 pixels. Keep the lantern and its glow inside the central 80 % circle (the phone may crop the corners into a circle). No text.
{RAPPEL}
"""
    lisez = """
Étapes 46, 47 et 48 : l'évolution (la lueur passe au blanc, la silhouette grandit), les quatre Phares d'élément pour l'Appel, et l'icône de l'application installable. L'icône du Cœur de lueur existe déjà : on ne la redemande pas. Nouvelle conversation Gemini, un seul message.

1-bible.png        la bible graphique
2-signatures.png   les effets déjà faits, comme modèle de style
3-lanterne.png     la lanterne du ponton, agrandie 8 fois
4-evolution.png    Flammèche, Braséro et Fournaise, pour montrer une évolution
prompt.txt         le message à coller, avec les quatre images jointes

Ce que Gemini doit rendre : 3 images dans l'ordre (l'évolution en 12 images, les 4 Phares éteints puis allumés, l'icône). S'il s'arrête, écris « continue ».
"""
    manifeste = {'type': 'evolution-phares-icone',
                 'images': [{'fichier': '1.png', 'quoi': 'evolution', 'grille': {'colonnes': 4, 'rangees': 3, 'images_par_planche': 12, 'fond': '#000000'}, 'lecture': {'ou': 'soi', 'origine': [0.5, 0.9], 'sol': True}},
                            {'fichier': '2.png', 'quoi': 'phares', 'grille': {'colonnes': 4, 'rangees': 2, 'fond': '#FF00FF'}, 'colonnes': ['braise', 'onde', 'seve', 'foudre'], 'rangees': ['eteint', 'allume'], 'nettoyage': 'franges roses du halo, comme fanal.png'},
                            {'fichier': '3.png', 'quoi': 'icone', 'tailles': [192, 512], 'zone_sure': 0.8}]}
    return ecrire('etape-46-48', [('1-bible.png', BIBLE), ('2-signatures.png', SIGNATURES), ('3-lanterne.png', LANTERNE), ('4-evolution.png', creatures_image(['flammeche-1', 'flammeche-2', 'flammeche-3']))], prompt, lisez, manifeste)


if __name__ == '__main__':
    zips = []
    zips.append(zip_calques('33a', 'calques et poses du lot 4 au stade 1 et de quatre lignées au stade 2', ['orage-1', 'lames-1', 'flammeche-2', 'givre-2', 'maree-2', 'orage-2'], 3))
    zips.append(zip_calques('33b', 'calques et poses de six lignées au stade 2', ['spectre-2', 'aigle-2', 'cobra-2', 'loup-2', 'paladin-2', 'prisme-2'], 3))
    zips.append(zip_calques('33c', 'calques et poses de six lignées au stade 2', ['azur-2', 'braise-2', 'lames-2', 'mante-2', 'rempart-2', 'rubis-2'], 3))
    zips.append(zip_calques('35a', 'calques et poses de six lignées au stade 3', ['flammeche-3', 'givre-3', 'maree-3', 'orage-3', 'spectre-3', 'aigle-3'], 3))
    zips.append(zip_calques('35b', 'calques et poses de six lignées au stade 3', ['cobra-3', 'loup-3', 'paladin-3', 'prisme-3', 'azur-3', 'braise-3'], 3))
    zips.append(zip_calques('35c', 'calques et poses de quatre lignées au stade 3', ['lames-3', 'mante-3', 'rempart-3', 'rubis-3'], 2))
    zips.append(zip_yeux())
    zips.append(zip_37())
    groupes = [['givre', 'spectre', 'orage', 'maree'], ['flammeche', 'prisme', 'paladin', 'loup'], ['aigle', 'cobra', 'braise', 'rubis'], ['lames', 'azur', 'mante', 'rempart']]
    for n, g in zip((38, 39, 40, 41), groupes): zips.append(zip_stade2(n, g))
    for n, g in zip((42, 43, 44, 45), groupes): zips.append(zip_apogees(n, g))
    zips.append(zip_46_48())
    print(len(zips), 'étapes')


# ————————————————————————— regroupement en 6 conversations (décidé le 12 décembre)

CONVERSATIONS = [
    ('A-calques-stade-2', 'les calques du lot 4 au stade 1 et des 16 lignées au stade 2', ['etape-33a', 'etape-33b', 'etape-33c']),
    ('B-calques-stade-3', 'les calques des 16 lignées au stade 3', ['etape-35a', 'etape-35b', 'etape-35c']),
    ('C-yeux', 'les yeux des cinq Méchas aux stades 2 et 3', ['etape-34-36']),
    ('D-speciales-stade-2', 'les 16 spéciales du stade 2', ['etape-38', 'etape-39', 'etape-40', 'etape-41']),
    ('E-apogees', 'les 16 Apogées du stade 3', ['etape-42', 'etape-43', 'etape-44', 'etape-45']),
    ('F-statuts-evolution-phares', 'les spéciales de Crépitin et Lamille, les nouveaux statuts, l’évolution, les quatre Phares et l’icône', ['etape-37', 'etape-46-48']),
]

SUITE = """NEW REQUEST IN THE SAME CONVERSATION. Work only from the files attached to THIS message: forget the creatures and sheets of the previous messages, never mix their pieces in.

"""


def nombre_de_rendus(manifeste):
    if manifeste['type'] in ('calques',): return 5
    return len(manifeste['images'])


def regrouper():
    """Une conversation = un zip : un sous-dossier par message (prompt.txt et ses images), à coller l'un après l'autre."""
    zips = []
    for code, titre, etapes in CONVERSATIONS:
        d = BRUT + f'conversation-{code}/'
        if os.path.exists(d): shutil.rmtree(d)
        os.makedirs(d + 'recu')
        messages, n = [], 0
        for k, e in enumerate(etapes, 1):
            src = BRUT + e + '/'
            m = d + f'message-{k}/'
            os.makedirs(m)
            for f in os.listdir(src):
                if f.endswith('.png'): shutil.copy(src + f, m + f)
            prompt = open(src + 'prompt.txt').read()
            open(m + 'prompt.txt', 'w').write((SUITE if k > 1 else '') + prompt)
            man = json.load(open(src + 'manifeste.json'))
            total = nombre_de_rendus(man)
            rendus = [f'{n + i + 1}.png' for i in range(total)]
            # les noms locaux (1.png…) du manifeste d'étape deviennent les numéros de la conversation
            for img in man.get('images', []):
                if isinstance(img, dict) and 'fichier' in img:
                    img['fichier'] = rendus[int(img['fichier'].split('.')[0]) - 1]
            messages.append({'message': k, 'dossier': f'message-{k}', 'rendus': rendus, **man})
            n += total
        json.dump({'conversation': code, 'titre': titre, 'rendus': n, 'messages': messages}, open(d + 'manifeste.json', 'w'), ensure_ascii=False, indent=1)
        lignes = '\n'.join(f'  message-{x["message"]}/  ({x["etape"]}) : colle prompt.txt avec toutes les images du dossier ; Gemini rend {len(x["rendus"])} images ({x["rendus"][0]} à {x["rendus"][-1]})' for x in messages)
        open(d + 'LISEZMOI.txt', 'w').write(f"""Conversation {code} : {titre}.

Une seule conversation Gemini, neuve. Colle les messages l'un après l'autre, dans l'ordre, chacun avec les images de son dossier :
{lignes}

Attends que Gemini ait rendu toutes les images d'un message avant de coller le suivant. S'il s'arrête au milieu, écris « continue ».

Les rendus : enregistre-les sous 1.png, 2.png, 3.png… en continuant la numérotation d'un message à l'autre ({n} images en tout), dans recu/ (ou envoie-les moi dans cet ordre). manifeste.json dit à quoi correspond chaque numéro : je m'en sers pour tout intégrer sans revenir vers toi.
""")
        z = f'{SORTIE_ZIP}/patalight-gemini-{code}.zip'
        with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as f:
            for racine, _, fichiers in os.walk(d):
                for nom in sorted(fichiers):
                    chemin = os.path.join(racine, nom)
                    f.write(chemin, os.path.join(f'conversation-{code}', os.path.relpath(chemin, d)))
        print(z, n, 'images')
        zips.append(z)
    return zips


if __name__ == '__main__':
    regrouper()
