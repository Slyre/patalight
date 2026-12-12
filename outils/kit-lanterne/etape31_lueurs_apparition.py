import numpy as np
from PIL import Image
R='/home/claude/patalight/ressources/brut/etape-31-appel/recu/'
FX='/home/claude/patalight/paquets/jeu/public/combat/effets-animes/'
im=Image.open(R+'2-lueurs.jpg').convert('RGB'); cw,ch=im.width/8,im.height/4
W,H=80,90
bande=Image.new('RGB',(W*8,H*4))
for r in range(4):
    for k in range(8):
        case=im.crop((round(k*cw),round(r*ch),round((k+1)*cw),round((r+1)*ch))).resize((W,H),Image.LANCZOS)
        a=np.asarray(case).astype(int)
        # l'eau sombre de la planche disparaît : en mode additif, elle laisserait un rectangle
        a[a.max(-1)<48]=0
        a=(a-np.where(a.max(-1,keepdims=True)>0,30,0)).clip(0,255)
        yy,xx=np.mgrid[0:H,0:W]; d=np.minimum.reduce([xx,yy,W-1-xx,H-1-yy]); a=(a*np.clip(d/8,0,1)[...,None]).astype(int)
        bande.paste(Image.fromarray(a.astype(np.uint8)),(k*W,r*H))
bande.save(FX+'lueurs.png'); bande.resize((W*8*2,H*4*2),Image.NEAREST).save('/tmp/y/lueurs.png')
# l'apparition : comme les effets, 8 images 160×180
im=Image.open(R+'3-apparition.jpg').convert('RGB'); cw,ch=im.width/4,im.height/2
b=Image.new('RGB',(160*8,180))
for k in range(8):
    case=im.crop((round((k%4)*cw),round((k//4)*ch),round((k%4+1)*cw),round((k//4+1)*ch))).resize((160,180),Image.LANCZOS)
    a=np.asarray(case).astype(int); a[a.max(-1)<14]=0
    yy,xx=np.mgrid[0:180,0:160]; d=np.minimum.reduce([xx,yy,159-xx,179-yy]); a=(a*np.clip(d/10,0,1)[...,None]).astype(int)
    b.paste(Image.fromarray(a.astype(np.uint8)),(k*160,0))
b.save(FX+'apparition.png')
