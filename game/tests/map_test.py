# b118 (owner 2026-12-24 21:12 "track shown? how play er know"): the choosing screen shows every globe's own track (eight different pictures, not one
# oval) with what to look out for; the race's map keeps up with every kart (dot within 7% of the map of its place on the road), changes
# with the layout after a Globe Shake, covers no other HUD part, and is gone with map=0. Server on 8765 (from game/). Usage: python3 -I tests/map_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT='--mutate' in sys.argv; ok=[]
def check(n,c,d=''): ok.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(f'  [{d}]' if d!='' else ''),flush=True)
B='http://127.0.0.1:8765/'; R=B+'race.html?driver=santa&vehicle=sleigh&seed=3&hints=0&teach=0&tier=lock&film=0&auto=1&fast=4'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']); err=[]
    pg=b.new_context(viewport={'width':800,'height':305},has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:err.append(str(e)))
    # the mutation: every globe gets the village's road, and the map's dots stand still
    if MUT:
        src=open('track_shape.js').read(); pg.route('**/track_shape.js*',lambda r:r.fulfill(body=src.replace('t.id === id',"t.id === 'village'"),content_type='text/javascript')); m=open('race_map.js').read(); pg.route('**/race_map.js*',lambda r:r.fulfill(body=m.replace('pos[0] = W / 2 + (x - X0) * K;','pos[0] = 5;'),content_type='text/javascript'))
    pg.goto(B+'index.html?skipintro=1&norace=1&speed=8&tier=medium',timeout=120000); pg.wait_for_function('window.__game&&window.__game.ready',timeout=120000); pics,words=set(),set()
    for i in range(8):
        pg.wait_for_function(f'window.__game.focus==={i}&&!window.__game.busy',timeout=60000); pg.wait_for_timeout(300); pics.add(pg.evaluate("document.getElementById('tmap').toDataURL()")); words.add(pg.evaluate("document.getElementById('tv').textContent"))
        if i==0:
            hit=pg.evaluate("(()=>{const r=e=>document.getElementById(e).getBoundingClientRect(),t=r('tcard'),o=[];for(const i of ['prev','next','gcard','cup','grab','name']){const q=r(i);if(q.width&&q.left<t.right&&q.right>t.left&&q.top<t.bottom&&q.bottom>t.top)o.push(i)}if(t.left<0||t.top<0||t.bottom>innerHeight)o.push('screen');return o})()"); check('the track card covers nothing and fits a phone',not hit,hit)
        if i<7: pg.keyboard.press('ArrowRight')
    check('eight globes, eight different tracks',len(pics)==8,len(pics)); check('each says what to look out for',len(words)==8 and '' not in words,', '.join(sorted(words)))
    pg.goto(R+'&track=lny&shake=8',timeout=120000); pg.wait_for_function("window.__race&&window.__race.state&&window.__race.state().t>4",timeout=300000,polling=200)
    box=pg.evaluate("(()=>{const r=e=>document.getElementById(e).getBoundingClientRect(),t=r('map'),o=[];for(const i of ['place','lap','clock','item','gate','kp','btnPause','btnItem','btnGrip','tiltG']){const q=r(i);if(q.width&&q.left<t.right&&q.right>t.left&&q.top<t.bottom&&q.bottom>t.top)o.push(i)}return o})()"); check('the map covers no other HUD part (phone)',not box,box)
    pg.evaluate("()=>{const S=window.__S={n:0,far:0,worst:0,lay:{},flash:0};const f=()=>{const R=window.__race;for(let i=0;i<8;i++){const m=R.map(i);S.n++;const d=Math.hypot(m.at[0]-m.road[0],m.at[1]-m.road[1])/m.px;if(d>S.worst)S.worst=d;if(d>0.07)S.far++;S.lay[m.layout]=1;if(m.flash)S.flash++;}requestAnimationFrame(f)};f()}")
    pg.wait_for_function("(window.__S.lay.A&&window.__S.lay.B&&window.__S.n>800)||window.__race.state().t>40",timeout=400000,polling=200); S=pg.evaluate('window.__S')
    check('every dot stays on its road (tube rides aside, at most 8% of samples off)',S['far']<=0.08*S['n'],f"{S['far']} of {S['n']}, worst {S['worst']:.2f}"); check('the map changes with the layout and flashes',S['lay'].get('B') and S['flash']>0,str(S['lay']))
    n0=pg.evaluate('__race.map().n'); t0=pg.evaluate('__race.state().t'); pg.wait_for_function(f'__race.state().t>{t0+4}',timeout=120000); check('it is redrawn, at most 12 times a second',0<pg.evaluate('__race.map().n')-n0<=60)
    pg.goto(R+'&track=lny&map=0',timeout=120000); pg.wait_for_function("window.__race&&window.__race.state",timeout=300000,polling=200); check('off with map=0',pg.evaluate('window.__race.map()') is None)
    check('no page errors',not err,'; '.join(err)[:200]); b.close()
n=sum(ok); print(f"map{' mutation' if MUT else ''}: {'PASS' if n==len(ok) else 'FAIL'} ({n} of {len(ok)})"); sys.exit((0 if n<=len(ok)-2 else 1) if MUT else (0 if n==len(ok) else 1))
