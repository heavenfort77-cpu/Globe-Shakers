# b117 mouse on laptop and desktop: left button held = GRIP, right button = BOOST, both together, released, a click on a card is not GRIP,
# no browser menu on right-click, keys still work, off on touch. Server on 8765 (from game/). Usage: python3 -I tests/mouse_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT='--mutate' in sys.argv; ok=[]
def check(n,c,d=''): ok.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(f'  [{d}]' if d else ''),flush=True)
U='http://127.0.0.1:8765/race.html?track=village&seed=5&hints=0&teach=0&tier=lock&film=0'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
    pg=b.new_page(viewport={'width':640,'height':360}); err=[]; pg.on('pageerror',lambda e:err.append(str(e)))
    if MUT: pg.route('**/race_config.js*',lambda r:r.fulfill(body=open('race_config.js').read().replace('  mouse: true,','  mouse: false,'),content_type='text/javascript'))
    pg.goto(U,timeout=120000); pg.wait_for_function("window.__race&&window.__race.input&&window.__race.state().phase==='race'",timeout=300000,polling=200)
    pg.evaluate("()=>{window.__m=0;addEventListener('contextmenu',e=>{if(!e.defaultPrevented)window.__m++})}")
    I=lambda:pg.evaluate('(()=>{const q=__race.input();return [!!q.grip,!!q.surf]})()')
    def st(): t=pg.evaluate('__race.state().t'); pg.wait_for_function(f'__race.state().t>{t+0.05}',timeout=60000); return I()
    pg.mouse.move(320,200); pg.mouse.down(button='left'); x=st(); check('left button held: GRIP, no BOOST',x==[True,False],str(x))
    pg.mouse.down(button='right'); x=st(); check('right button too: GRIP and BOOST',x==[True,True],str(x))
    pg.mouse.up(button='left'); x=st(); check('left let go: BOOST only',x==[False,True],str(x)); pg.mouse.up(button='right'); x=st(); check('both let go: neither',x==[False,False],str(x))
    check('right-click opens no browser menu',pg.evaluate('window.__m')==0)
    pg.keyboard.down('KeyS'); x=st(); check('S still grips',x[0]); pg.keyboard.up('KeyS'); st(); pg.keyboard.press('KeyP'); pg.wait_for_timeout(200); r=pg.evaluate("(()=>{const q=document.querySelector('#pausecard .card').getBoundingClientRect();return [q.left+20,q.top+20,q.top,q.bottom]})()")
    check('the pause card fits',r[2]>=0 and r[3]<=360,f'{r[2]:.0f}-{r[3]:.0f} of 360'); pg.mouse.move(r[0],r[1]); pg.mouse.down(); g=pg.evaluate('__race.input().grip'); pg.mouse.up(); pg.click('#btnResume'); x=st(); check('a click on a card is not GRIP',not x[0] and not g)
    check('no page errors',not err,'; '.join(err)[:200]); b.close()
print(f"mouse{' mutation' if MUT else ''}: {'PASS' if all(ok) else 'FAIL'} ({sum(ok)} of {len(ok)})"); sys.exit(0 if all(ok) else 1)
