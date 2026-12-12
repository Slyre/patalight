"""La planche du kit Lanterne, avec les pièces étiquetées, et l'export des pièces seules."""
from kit import *
import os
OUT='/home/claude/patalight/ressources/propre/kit-lanterne'; os.makedirs(OUT,exist_ok=True)
def piece(nom,w,h,f):
    im=Image.new('RGBA',(w,h),(0,0,0,0)); f(Toile(im)); im.save(f'{OUT}/{nom}.png'); return im
piece('panneau',48,48,lambda t: panneau(t,2,2,44,44))
piece('panneau-sans-coins',44,44,lambda t: panneau(t,0,0,44,44,coins=False))
for e in ['repos','survol','enfonce','inactif']: piece(f'bouton-{e}',40,19,lambda t,e=e: bouton(t,0,0,40,18,'',e))
for e in ['allumee','actuelle','eteinte','gardien']: piece(f'lanterne-{e}',11,15,lambda t,e=e: lanterne(t,0,0,e,echelle=1))
piece('tube-vide',40,8,lambda t: tube(t,0,0,40,0))
piece('tube-plein',40,8,lambda t: tube(t,0,0,40,1))
piece('flamme-allumee',5,5,lambda t: flammes(t,0,0,1,1))
piece('flamme-eteinte',5,5,lambda t: flammes(t,0,0,0,1))

im=Image.new('RGBA',(640,360),rgba(NUIT[1])); t=Toile(im)
for j in range(0,360,4):
    for i in range(0,640,4):
        if (i+j)%8==0: t.px(i,j,NUIT[2])
texte(t,320,10,'Kit Lanterne',TITRE,OR[3],contour=CONTOUR,ancre='c')
texte(t,320,30,'laiton, verre et lueur · palette Veille 48 · échelle 1 (agrandie ×2 ici)',PETIT,PARCH[1],ancre='c')
def legende(x,y,s): texte(t,x,y,s,ETIQ,NUIT[5])
panneau(t,24,64,150,90); cartouche(t,99,57,'PANNEAU'); legende(24,160,'PANNEAU + CARTOUCHE')
tube(t,200,70,120,0.7); tube(t,200,84,120,0.3,'braise',trainee=0.5); tube(t,200,98,120,0.85,bouclier=0.25)
legende(200,112,'TUBES : VIE, TRAÎNÉE, BOUCLIER')
flammes(t,200,128,3); flammes(t,240,128,5,pret=True); legende(200,140,'ÉNERGIE / SPÉCIALE PRÊTE')
spr={n:Image.open(f'/home/claude/patalight/paquets/jeu/public/combat/creatures/{n}.png').convert('RGBA') for n in ['flammeche','givre','rempart','azur']}
medaillon(t,350,66,spr['flammeche'],BRAISE[1],actif=True); medaillon(t,386,66,spr['givre'],ONDE[0],flip=True); medaillon(t,418,66,spr['rempart'],SEVE[0],flip=True); medaillon(t,450,70,spr['azur'],ONDE[0],d=18)
legende(350,100,'MÉDAILLONS')
for k,e in enumerate(['repos','survol','enfonce','inactif']): bouton(t,24+k*84,190,76,20,'Bouton',e); legende(24+k*84,216,e.upper())
bouton(t,360,186,120,34,'Raviver la Flamme',sous='49 LUEUR · +5%'); bouton(t,490,186,112,34,'COMBATTRE','survol',police=TITRE)
for k,e in enumerate(['allumee','actuelle','eteinte','gardien']):
    if e=='actuelle': rayons(t,24+k*60+16,250+24,20,4)
    lanterne(t,24+k*60,250,e,echelle=3); legende(24+k*60,302,['GAGNÉE','EN COURS','FERMÉE','GARDIEN'][k])
texte(t,300,256,'Titres',TITRE,BRAISE[4],contour=CONTOUR); texte(t,370,260,'Noms des créatures',NOM,PARCH[2],contour=CONTOUR)
texte(t,300,282,'Texte courant, en Pixelify Sans',PETIT,PARCH[1]); texte(t,300,300,'ÉTIQUETTES EN SILKSCREEN',ETIQ,OR[3])
texte(t,540,252,'38!',GROS,BRAISE[3],contour=CONTOUR); texte(t,590,262,'+24',TITRE,SEVE[4],contour=CONTOUR)
im.save('/tmp/lanterne/kit-1x.png'); im.resize((1280,720),0).save('/tmp/lanterne/kit-2x.png')
