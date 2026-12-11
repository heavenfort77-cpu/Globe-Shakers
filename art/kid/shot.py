import sys,subprocess,time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen([sys.executable,'-m','http.server','8123','-d','/home/claude/gs-work/kid'],stdout=-3,stderr=-3); time.sleep(.8)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
    for a in sys.argv[1:]:
        n,w,h,q=a.split(',',3); pg=b.new_page(viewport={'width':int(w),'height':int(h)}); pg.on('console',lambda m:print('LOG',m.text[:400]) if m.type=='error' else 0); pg.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        pg.goto('http://localhost:8123/index.html?'+q); pg.wait_for_function("document.title=='done'",timeout=90000); print(n,pg.evaluate('JSON.stringify(window.__info)')); pg.screenshot(path=f'out/{n}.png',timeout=90000); pg.close()
finally: srv.kill()
