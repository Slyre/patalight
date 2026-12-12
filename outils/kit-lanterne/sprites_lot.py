"""Extrait un stade d'une lignée, retrouve sa grille de pixels, le ramène sur Veille 48 et le pose sur une toile 128x128 (sol à la ligne 111)."""
import sys, os
from PIL import Image
import numpy as np
from scipy import ndimage
H48="#0e0d1c #1a1a31 #292d4e #3d4870 #586b95 #7f97bb #ab9476 #d6c5a7 #f3ebd5 #484e55 #7d848c #b8bfc5 #3d241e #66402e #916343 #b98f67 #dac09d #5b161f #a51f1e #df500c #f8962d #fdd990 #162c55 #085491 #028cbc #46c7df #baf0f3 #013a2a #03663b #2b9c3f #85cf4c #d7f296 #5e4205 #937706 #c9b200 #eae142 #f7f7b0 #382551 #5f4193 #8b6ed0 #b8abf5 #e3e1ff #652139 #aa3458 #e1627c #faa29f #ffdccd #ffffff".split()
P=np.array([[int(h[i:i+2],16) for i in (1,3,5)] for h in H48])
def stades(im):
    a=np.array(im)[...,3]>128
    lab,n=ndimage.label(ndimage.binary_dilation(a,iterations=25))
    objs=[(s[1].start,s) for s in ndimage.find_objects(lab)]
    objs=[o for o in objs if (o[1][0].stop-o[1][0].start)*(o[1][1].stop-o[1][1].start)>20000]
    objs.sort(key=lambda o:o[0])
    return [im.crop((s[1].start,s[0].start,s[1].stop,s[0].stop)) for _,s in objs]
def pas(src):
    src=src.astype(int); Hh,W=src.shape[:2]; best=None
    for p in np.arange(6.0,24.0,0.1):
        for o in np.arange(0,p,p/5):
            c=(o+(np.arange(int((W-o)/p))+0.5)*p).astype(int); r=(o+(np.arange(int((Hh-o)/p))+0.5)*p).astype(int)
            cA=(o+(np.arange(len(c))+0.2)*p).astype(int); rA=(o+(np.arange(len(r))+0.2)*p).astype(int)
            g=src[r][:,c]; gA=src[rA][:,cA]; m=(g[...,3]>128)&(gA[...,3]>128)
            if m.sum()<50: continue
            e=np.abs(g-gA)[...,:3].max(-1)[m].mean()
            if best is None or e<best[0]: best=(e,p,o)
    return best
def sprite(path, stade):
    im=Image.open(path).convert("RGBA"); st=stades(im); c=st[stade]
    src=np.array(c).astype(int); e,p,o=pas(src); Hh,W=src.shape[:2]
    cx=(o+(np.arange(int((W-o)/p))+0.5)*p).astype(int); cy=(o+(np.arange(int((Hh-o)/p))+0.5)*p).astype(int)
    g=src[cy][:,cx]; d=((g[...,None,:3]-P)**2).sum(-1)
    out=np.zeros(g.shape,np.uint8); out[...,:3]=P[d.argmin(-1)]; out[...,3]=np.where(g[...,3]>128,255,0)
    s=Image.fromarray(out,"RGBA"); s=s.crop(s.getbbox())
    return s, p, len(st)
if __name__=="__main__":
    L="/home/claude/patalight/ressources/lignees/"; O="/home/claude/patalight/ressources/propre/lot1/"; os.makedirs(O,exist_ok=True)
    for n in ["follets-flammeche","ombres-braise","follets-givre","ombres-azur","ombres-rempart","mechas-aigle"]:
        s,p,ns=sprite(L+n+".png",0)
        if s.width>120 or s.height>104: s.thumbnail((120,104),Image.NEAREST)
        t=Image.new("RGBA",(128,128)); t.alpha_composite(s,((128-s.width)//2,111-s.height))
        t.save(O+n.split("-")[1]+"-1.png"); print(n, "stades", ns, "pixel", round(p,1), "taille", s.size)
