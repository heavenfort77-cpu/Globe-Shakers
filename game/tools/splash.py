# b120: the title picture (assets/tex/splash.jpg), taken from the choosing screen as it is now: three picked globes with their real track
# shapes and the eight riders. Usage (from game/, server on 8765): python3 -I tools/splash.py
import cv2
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
    pg=b.new_context(viewport={'width':2672,'height':1183}).new_page()
    pg.goto('http://127.0.0.1:8765/index.html?speed=4&tier=medium',timeout=120000)
    pg.wait_for_function('window.__title&&__title.phase==="title"&&__title.ready',timeout=300000); pg.mouse.click(1300,900)
    pg.wait_for_function('window.__game&&__game.ready&&__title.phase==="done"&&!__game.busy',timeout=200000)
    idle=lambda st:pg.wait_for_function(f"__game.stage==='{st}'&&!__game.busy",timeout=300000)
    for k in (0,2,4): pg.evaluate(f'__game.select({k})'); idle('track')
    pg.evaluate('__game.go()'); idle('driver'); pg.wait_for_timeout(2500)
    pg.add_style_tag(content='#hud,#cap,#tray,#prev,#next,#tcard,#gcard,#title,#intro,.card{display:none!important}')
    pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/_splash.png'); b.close()

a=cv2.imread('/tmp/_splash.png'); k=a.shape[1]/960; x,y,w=int(135*k),int(8*k),int(690*k); c=a[y:y+int(w*850/1920),x:x+w]
cv2.imwrite('assets/tex/splash.jpg',cv2.resize(c,(1920,850),interpolation=cv2.INTER_AREA if w>1920 else cv2.INTER_CUBIC),[1,86]); print('splash.jpg from',c.shape)
