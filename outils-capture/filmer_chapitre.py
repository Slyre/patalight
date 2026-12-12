import sys
from playwright.sync_api import sync_playwright
FPS=30
vitesse=sys.argv[1]; dossier=sys.argv[2]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':640,'height':360})
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.add_init_script("window.__t=0; Date.now=()=>1765000000000+window.__t; performance.now=()=>window.__t;")
    pg.goto(f'http://localhost:4173/?demo&capture&muet&vitesse={vitesse}')
    pg.wait_for_function('!!window.patalight', timeout=20000)
    pg.evaluate('window.patalightJeu.loop.sleep()')
    c=pg.query_selector('canvas')
    n=0; fini=None; journal=[]; avant=None
    while n < FPS*600:
        st=pg.evaluate(f'(()=>{{window.__t+={1000/FPS}; window.patalightJeu.step(window.__t,{1000/FPS}); return window.patalight}})()')
        c.screenshot(path=f'{dossier}/{n:05d}.png', type='png')
        n+=1
        cle=(st['scene'],st['combats'],st.get('fin'))
        if cle!=avant:
            avant=cle; journal.append((n, st['scene'], st['etape']+1, st['flamme'], st['lueur'], st.get('vainqueur')))
        if st['scene']=='route' and st['franchies']==5 and fini is None: fini=n
        if fini and n>fini+FPS*4: break
    for j in journal: print(j)
    print('images',n,'erreurs',errs)
    b.close()
