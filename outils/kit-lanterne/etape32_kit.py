import sys, os, numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0,'/home/claude/patalight/outils/calques'); sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from extraire_calques import magenta, palette
import sprites_lot as S
im=np.asarray(Image.open('/home/claude/patalight/ressources/brut/etape-32-kit-appel/recu/kit.jpg').convert('RGB')).astype(int)
m=~magenta(im)
lab,n=ndimage.label(ndimage.binary_dilation(m,iterations=6))
objs=ndimage.find_objects(lab)
for i,s in enumerate(objs):
    h=s[0].stop-s[0].start; w=s[1].stop-s[1].start
    if h*w<2000: continue
    c=im[s]; rgba=np.dstack([c, np.where(magenta(c),0,255)])
    e,p,o=S.pas(rgba)
    print(i, s[1].start, s[0].start, w, h, 'pas', round(p,2), round(o,2), 'pixels', round(w/p,1), round(h/p,1))
NOMS={0:'etoile-pleine-grande',1:'etoile-vide-grande',2:'etoile-pleine',3:'etoile-vide',4:'parchemin',5:'icone-appel',6:'ruban'}
O='/home/claude/patalight/ressources/brut/etape-32-kit-appel/extraits/'
for i,s in enumerate(objs):
    if i not in NOMS: continue
    c=im[s]; p=9.1
    H,W=c.shape[:2]; nh,nw=int(round(H/p)),int(round(W/p))
    out=np.zeros((nh,nw,4),np.uint8)
    for j in range(nh):
        for k in range(nw):
            y=int((j+0.5)*p); x=int((k+0.5)*p)
            blk=c[max(0,y-2):y+3,max(0,x-2):x+3].reshape(-1,3); px=np.median(blk,axis=0)
            if magenta(px[None,None])[0,0] or (px[0]>150 and px[2]>140 and px[1]<min(px[0],px[2])-50): continue
            out[j,k,:3]=palette(px[None,None])[0,0]; out[j,k,3]=255
    im2=Image.fromarray(out,'RGBA'); im2=im2.crop(im2.getbbox()); im2.save(O+NOMS[i]+'.png'); print(NOMS[i], im2.size)
W=Image.new('RGBA',(700,300),(40,40,60,255)); x=0
for nm in NOMS.values():
    t=Image.open(O+nm+'.png'); t=t.resize((t.width*3,t.height*3),Image.NEAREST)
    if x+t.width>700: break
    W.alpha_composite(t,(x,0)); x+=t.width+6
W.save('/tmp/y/kit-l3.png')

# Ramené sur la grille du jeu (640 × 360) : Gemini a dessiné ces pièces deux à trois fois trop grandes ;
# on les réduit par moyenne de surface, on retombe sur Veille 48, et elles s'affichent à l'échelle 1.
def reduire(nom, l, h, sortie):
    src = Image.open(O + nom + '.png').convert('RGBA')
    a = np.asarray(src.resize((l, h), Image.BOX)).astype(int)
    out = np.zeros((h, l, 4), np.uint8)
    m = a[..., 3] > 110
    rgb = (a[..., :3] * 255 / np.maximum(a[..., 3:], 1)).clip(0, 255)
    out[m, :3] = palette(rgb[m][None])[0]
    out[m, 3] = 255
    Image.fromarray(out, 'RGBA').save('/home/claude/patalight/paquets/jeu/public/combat/kit/' + sortie + '.png')
# les étoiles ne survivent pas à une réduction en 9 × 9 : le jeu les dessine au pixel (commun.ts, etoiles), dans ces ors
reduire('ruban', 24, 8, 'ruban-24')
