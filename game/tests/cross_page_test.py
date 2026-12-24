# b119 (owner 2026-12-24 21:55 "go": New Year's figure eight): the crossing on the page. The lamps before it are red exactly while a kart comes on the
# other road, the player is told once, and the other globes have no crossing. Server on 8765 (from game/). Usage: python3 -I tests/cross_page_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT='--mutate' in sys.argv; ok=[]
def check(n,c,d=''): ok.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(f'  [{d}]' if d!='' else ''),flush=True)
R='http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=3&hints=0&teach=0&tier=lock&film=0&auto=1&fast=4'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']); err=[]
    pg=b.new_context(viewport={'width':800,'height':305},has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:err.append(str(e)))
    # the mutation: the lamps show the player's own road, not the other one
    if MUT: src=open('cross_art.js').read(); assert 'q.busy[1 - j] = true' in src; pg.route('**/cross_art.js*',lambda r:r.fulfill(body=src.replace('q.busy[1 - j] = true','q.busy[j] = true'),content_type='text/javascript'))
    pg.goto(R+'&track=nye',timeout=120000); pg.wait_for_function("window.__race&&window.__race.state&&window.__race.state().t>3",timeout=300000,polling=200)
    pg.evaluate("""()=>{const S=window.__S={n:0,bad:0,red:[0,0],free:[0,0],worst:''};const f=()=>{const c=window.__race.crossing(),want=[false,false];
      for(const ri of c.karts){if(ri<0)continue;for(let j=0;j<2;j++){let d=(c.at[j]-ri+c.n)%c.n;if(d>c.n/2)d-=c.n;if(d<=c.look&&d>=-c.past)want[1-j]=true;}}
      S.n++;for(let j=0;j<2;j++){S[c.busy[j]?'red':'free'][j]++;if(c.busy[j]!==want[j]){S.bad++;S.worst=JSON.stringify([c.busy,want]);}}requestAnimationFrame(f);};requestAnimationFrame(f);}""")
    pg.wait_for_function("window.__race.state().t>45",timeout=400000,polling=200); S=pg.evaluate('window.__S'); c=pg.evaluate('__race.crossing()')
    # the page is read between frames: a kart may have crossed the line since the lamps were set, so one sample in a hundred may differ
    check('red exactly while a kart comes on the other road',S['n']>60 and S['bad']<=0.02*S['n']*2,f"{S['bad']} of {S['n']*2} {S['worst']}")
    check('both roads get red and free',min(S['red']+S['free'])>0,f"{S['red']} {S['free']}"); check('the player is told',c['told'])
    pg.goto(R+'&track=village',timeout=120000); pg.wait_for_function("window.__race&&window.__race.state",timeout=300000,polling=200); check('no crossing on the village',pg.evaluate('window.__race.crossing()') is None)
    check('no page errors',not err,'; '.join(err)[:200]); b.close()
n=sum(ok); print(f"cross page{' mutation' if MUT else ''}: {'PASS' if n==len(ok) else 'FAIL'} ({n} of {len(ok)})"); sys.exit((0 if n<len(ok) else 1) if MUT else (0 if n==len(ok) else 1))
