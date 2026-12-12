import numpy as np, sys
from PIL import Image, ImageFilter
R='/home/claude/patalight/ressources/brut/etape-30-signatures-lot3/recu/'
O='/home/claude/patalight/paquets/jeu/public/combat/effets-animes/'
W,H=160,180
def decouper(src, nom, decalages=None):
    im=Image.open(src).convert('RGB'); cw,ch=im.width/4,im.height/2
    bande=Image.new('RGB',(W*8,H))
    for k in range(8):
        c,r=k%4,k//4
        case=im.crop((round(c*cw),round(r*ch),round((c+1)*cw),round((r+1)*ch))).resize((W,H),Image.LANCZOS)
        a=np.asarray(case).astype(int)
        if decalages: a=np.roll(np.roll(a,decalages[k][1],0),decalages[k][0],1)
        a[a.max(-1)<14]=0
        # bords adoucis sur 10 px : aucune lumière coupée net au bord de la case
        yy,xx=np.mgrid[0:H,0:W]; d=np.minimum.reduce([xx,yy,W-1-xx,H-1-yy]); f=np.clip(d/10,0,1)[...,None]
        a=(a*f).astype(int)
        bande.paste(Image.fromarray(a.clip(0,255).astype(np.uint8)),(k*W,0))
    bande.save(O+nom+'.png'); return bande
def centres(nom):
    a=np.asarray(Image.open(O+nom+'.png').convert('L')).astype(float)
    out=[]
    for k in range(8):
        f=a[:,k*W:(k+1)*W]; m=f>40
        if m.sum()==0: out.append(None); continue
        ys,xs=np.nonzero(m); out.append((int(xs.mean()),int(ys.mean()),int(ys.max()),int(xs.min()),int(xs.max())))
    return out
for f,n in [('1-curee.jpg','curee'),('2-rempart-dore.jpg','rempart-dore'),('3-ballet-des-lames.jpg','ballet-des-lames')]:
    decouper(R+f,n); print(n, centres(n))
