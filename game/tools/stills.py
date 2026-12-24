# stills of a race at phone size (800x305), each at the first frame where a condition holds; optional fixed camera.
# Conditions are JavaScript over s = __race.state(), t = __race.train(), f = __race.fire(), w = __race.works(), g = __race.ghosts(), i = __race.ice(), b = __race.belts(), p = __race.puddles(), e = __race.eggs(), c = __race.ceiling(), n = __race.snowNext().
# Usage (from game/, server on 8765): python3 -I tools/stills.py out.png <globe> <seed> "<cond>" ["<cond>" ...] [--cam=x,y,z,tx,ty,tz]
import os,sys,cv2,numpy as np
from playwright.sync_api import sync_playwright
A=[a for a in sys.argv[1:] if not a.startswith('--')]; cam=next((a[6:] for a in sys.argv if a.startswith('--cam=')),None)
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','race.js')).read(); a='    camera.up.copy(camUp); camera.lookAt(camLook);'; assert src.count(a)==1
if cam: v=cam.split(','); src=src.replace(a,a+f' camera.position.set({",".join(v[:3])}); camera.up.set(0,1,0); camera.lookAt({",".join(v[3:])});').replace('    if (CAMG) armCamera(dtDraw);','')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
    pg=b.new_context(viewport={'width':800,'height':305},has_touch=True,is_mobile=True).new_page(); pg.route('**/race.js*',lambda r:r.fulfill(body=src,content_type='text/javascript')); pg.on('pageerror',lambda e:print('ERR',e,flush=True))
    pg.goto(f'http://127.0.0.1:8765/race.html?track={A[1]}&driver=santa&vehicle=sleigh&seed={A[2]}&hints=0&teach=0&tier=lock&film=0&auto=1',timeout=120000); pg.wait_for_function('window.__race&&window.__race.state',timeout=300000); r=[]
    for q in A[3:]:
        pg.evaluate("(q)=>{window.__s=0;const f=()=>{const R=__race,s=R.state(),t=R.train(),f2=R.fire(),w=R.works(),g=R.ghosts(),i=R.ice(),b=R.belts(),p=R.puddles(),e=R.eggs(),c=R.ceiling(),n=R.snowNext();if(!window.__s&&new Function('s','t','f','c','n','w','g','i','b','p','e','return '+q)(s,t,f2,c,n,w,g,i,b,p,e)){window.__s=1;R.stopAt(s.t);return}requestAnimationFrame(f)};__race.stopAt(1e9);f()}",q)
        pg.wait_for_function('window.__s===1',timeout=600000); pg.wait_for_timeout(200); pg.screenshot(path='/tmp/_still.png'); r.append(cv2.imread('/tmp/_still.png'))
    if len(r)%2 and len(r)>1: r.append(np.zeros_like(r[0]))
    cv2.imwrite(A[0],np.vstack([np.hstack(r[k:k+2]) for k in range(0,len(r),2)]) if len(r)>1 else r[0]); b.close()
