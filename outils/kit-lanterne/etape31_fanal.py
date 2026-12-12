import sys, numpy as np
from PIL import Image
sys.path.insert(0,'/home/claude/patalight/outils/calques')
from extraire_calques import magenta, palette
R='/home/claude/patalight/ressources/brut/etape-31-appel/recu/'
O='/home/claude/patalight/paquets/jeu/public/combat/lanterne/'
FX='/home/claude/patalight/paquets/jeu/public/combat/effets-animes/'
D='/home/claude/patalight/paquets/jeu/public/combat/decor-marais/'
# la lanterne du décor (calque de premier plan), la référence des tailles
dec=np.asarray(Image.open(D+'5-premier-plan.png').convert('RGBA'))
ref=dec[126:184,562:596]   # 58×34, comme 4-lanterne.png
ma=ref[...,3]>0; ys,xs=np.nonzero(ma); print('réf', xs.min(),xs.max(),ys.min(),ys.max())
im=np.asarray(Image.open(R+'1-fanal.jpg').convert('RGB')).astype(int)
H,W=im.shape[:2]; cw,ch=W/4,H/2
# l'échelle : la largeur de la lanterne (corps) dans la case 1 contre celle du décor
c0=im[0:int(ch),0:int(cw)]; m0=~magenta(c0)
# ignorer la poutre : on mesure sur les lignes du corps (la moitié basse de la lanterne)
ys0,xs0=np.nonzero(m0)
# corps : lignes sous 40 % de la hauteur
h0=ys0.max()-ys0.min()
print('case', cw, ch, 'boîte', xs0.min(), xs0.max(), ys0.min(), ys0.max())
frames=[]
for k in range(8):
    c=im[int((k//4)*ch):int((k//4+1)*ch), int((k%4)*cw):int((k%4+1)*cw)]
    m=~magenta(c); ys,xs=np.nonzero(m)
    x0,x1,y0,y1=xs.min(),xs.max(),ys.min(),ys.max()
    sx=(x1-x0+1)/29; sy=(y1-y0+1)/56
    out=np.zeros((58,34,4),np.uint8)
    for j in range(56):
        for i in range(29):
            yy=int(y0+(j+0.5)*sy); xx=int(x0+(i+0.5)*sx)
            blk=c[max(0,yy-2):yy+3, max(0,xx-2):xx+3].reshape(-1,3)
            px=np.median(blk,axis=0)
            if magenta(px[None,None])[0,0]: continue
            out[j,i+5,:3]=palette(px[None,None])[0,0]; out[j,i+5,3]=255
    frames.append(out); print(k, 'boîte', x0,x1,y0,y1, round(sx,1), round(sy,1))
bande=np.concatenate(frames,axis=1)
Image.fromarray(bande,'RGBA').save(O+'fanal.png')
Image.fromarray(bande,'RGBA').resize((34*8*6,58*6),Image.NEAREST).save('/tmp/y/fanal.png')
# la case 1 contre la lanterne du décor : écart de pixels
diff=(np.abs(frames[0].astype(int)-ref.astype(int)).max(-1)>40)&(ref[...,3]>0); print('écart case 1 / décor', diff.sum(), '/', ma.sum())
# on ne garde que la silhouette de la lanterne du décor ; la poutre reste celle du décor ; aucun rose (frange du fond)
roses=np.array([[0x65,0x21,0x39],[0xaa,0x34,0x58],[0xe1,0x62,0x7c],[0xfa,0xa2,0x9f],[0xff,0xdc,0xcd],[0x5b,0x16,0x1f],[0x38,0x25,0x51],[0x5f,0x41,0x93]])
r=ref.astype(int)
poutre=np.zeros(ma.shape,bool); poutre[:16]=(r[:16,:,0]>r[:16,:,2]+10)&ma[:16]
propres=[]
for f in frames:
    g=f.copy().astype(int)
    rose=((g[...,None,:3]-roses)**2).sum(-1).min(-1)==0
    garde=ma & (g[...,3]>0) & ~rose & ~poutre
    out=np.zeros_like(ref); out[ma]=ref[ma]
    out[garde]=g[garde].astype(np.uint8)
    propres.append(out)
bande=np.concatenate(propres,axis=1)
Image.fromarray(bande,'RGBA').save(O+'fanal.png')
Image.fromarray(bande,'RGBA').resize((34*8*6,58*6),Image.NEAREST).save('/tmp/y/fanal.png')
