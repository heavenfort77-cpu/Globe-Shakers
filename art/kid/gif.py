import sys,subprocess,time,math,os,shutil,base64
from playwright.sync_api import sync_playwright
# ---------------- CONFIG: the performance, as (second, value) keys
FPS=16
KEYS=dict(
 gx=[(0,0),(.45,0),(.53,-19),(1.0,-19),(1.95,20),(2.25,20),(2.33,3),(5.6,3),(5.75,0),(6.4,0)],
 gy=[(0,2),(.45,2),(.53,9),(1.0,9),(1.5,6),(1.95,9),(2.25,9),(2.33,1),(6.4,2)],
 lid=[(0,0),(1.40,0),(1.47,101),(1.51,101),(1.64,0),(2.33,0),(2.42,-9),(2.95,-9),(3.1,10),(4.6,10),(4.75,0),(5.35,0),(5.42,101),(5.46,101),(5.6,0),(6.4,0)],
 low=[(0,0),(2.95,0),(3.1,14),(4.6,14),(4.8,0),(6.4,0)],
 reach=[(0,0),(2.45,0),(2.95,1),(4.7,1),(5.2,0),(6.4,0)],
 grip=[(0,0),(2.85,0),(3.05,1),(4.6,1),(4.75,0),(6.4,0)])
SHAKE=(3.2,4.55); END=6.1
def at(k,t):
    K=KEYS[k]
    for (a,x),(b,y) in zip(K,K[1:]):
        if a<=t<=b:
            u=0 if b==a else (t-a)/(b-a)
            if k=='reach': u=1-(1-u)**3 if y>x else u**2
            elif not(k=='gx' and b-a>.5): u=u*u*(3-2*u)
            return x+(y-x)*u
    return K[-1][1]
def pose(t):
    q={k:round(at(k,t),3) for k in KEYS}
    a,b=SHAKE
    if a<t<b: e=min(1,(t-a)/.2,(b-t)/.3); w=(t-a)*2*math.pi*2.6; q.update(roll=.15*e*math.sin(w),sx=.5*e*math.sin(w+.5),sy=.22*e*math.sin(2*w))
    return q
if __name__=='__main__':
    srv=subprocess.Popen([sys.executable,'-m','http.server','8123','-d','.'],stdout=-3,stderr=-3); time.sleep(.8); shutil.rmtree('/tmp/fr',ignore_errors=True); os.makedirs('/tmp/fr')
    try:
      with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']); pg=b.new_page(viewport={'width':768,'height':432}); pg.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        pg.goto('http://localhost:8123/index.html?eye=kid&fuzz=1'); pg.wait_for_function("document.title=='done'",timeout=90000); n=int(END*FPS)
        for i in range(n):
            d=pg.evaluate("q=>{__pose(q);return document.querySelector('canvas').toDataURL('image/jpeg',.92)}",pose(i/FPS)); open(f'/tmp/fr/{i:03}.jpg','wb').write(base64.b64decode(d.split(',')[1]))
    finally: srv.kill()
    subprocess.run(f'ffmpeg -y -v error -framerate {FPS} -i /tmp/fr/%03d.jpg -vf "scale=600:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=144:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" out/kid_grab.gif',shell=True,check=True)
    subprocess.run(f'ffmpeg -y -v error -framerate {FPS} -i /tmp/fr/%03d.jpg -c:v libx264 -crf 20 -pix_fmt yuv420p -movflags +faststart out/kid_grab.mp4',shell=True,check=True)
    print(n,'frames',os.path.getsize('out/kid_grab.gif')//1024,'KB gif',os.path.getsize('out/kid_grab.mp4')//1024,'KB mp4')
    subprocess.run("ffmpeg -y -v error -i /tmp/fr/%03d.jpg -vf \"select='eq(n,2)+eq(n,12)+eq(n,23)+eq(n,30)+eq(n,42)+eq(n,45)+eq(n,50)+eq(n,56)+eq(n,60)+eq(n,66)+eq(n,78)+eq(n,87)',scale=426:-1,tile=3x4\" -frames:v 1 -vsync 0 out/contact.png",shell=True)
