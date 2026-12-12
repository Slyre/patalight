import sys
from playwright.sync_api import sync_playwright
FPS=30
graine=sys.argv[1] if len(sys.argv)>1 else '1'
vitesse=sys.argv[2] if len(sys.argv)>2 else '1'
dossier=sys.argv[3] if len(sys.argv)>3 else '/tmp/images'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':640,'height':360})
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.add_init_script("window.__t=0; Date.now=()=>1765000000000+window.__t; performance.now=()=>window.__t;")
    pg.goto(f'http://localhost:4173/?graine={graine}&vitesse={vitesse}&capture')
    pg.wait_for_function('!!window.patalight', timeout=20000)
    pg.evaluate('window.patalightJeu.loop.sleep()')
    c=pg.query_selector('canvas')
    n=0; fin_vue=None
    while n < FPS*80:
        st=pg.evaluate(f'(()=>{{window.__t+={1000/FPS}; window.patalightJeu.step(window.__t,{1000/FPS}); return window.patalight}})()')
        c.screenshot(path=f'{dossier}/{n:05d}.png')
        n+=1
        if st.get('fin') and fin_vue is None: fin_vue=n
        if fin_vue and n>fin_vue+FPS*3: break
    print('images',n,'etat',st,'erreurs',errs)
    b.close()
