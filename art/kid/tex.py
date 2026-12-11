import numpy as np, colorsys, json, sys
from PIL import Image, ImageDraw, ImageFilter
rng=np.random.default_rng(3)
# felt: short random fibres, tileable
N=512; a=Image.new('L',(N,N),118); d=ImageDraw.Draw(a)
for _ in range(9000):
    x,y=rng.random(2)*N; t=rng.random()*6.283; l=8+rng.random()*22; c=rng.normal(0,.5); g=int(70+rng.random()*150)
    pts=[(x+np.cos(t+c*k/5)*l*k/5,y+np.sin(t+c*k/5)*l*k/5) for k in range(6)]
    for ox in(-N,0,N):
        for oy in(-N,0,N):
            if -40<x+ox<N+40 and -40<y+oy<N+40: d.line([(p[0]+ox,p[1]+oy) for p in pts],fill=g,width=1)
f=np.asarray(a,np.float32); f=np.asarray(Image.fromarray(np.tile(f,(3,3)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)))[N:2*N,N:2*N]
Image.fromarray(f).save('out/felt.png')
# knit: rows of V stitches, 8 x 10 per tile
W=512; nx,ny=8,10; yy,xx=np.mgrid[0:W,0:W].astype(np.float32); u=xx/W*nx; v=yy/W*ny
fu=u%1; side=np.where(fu<.5,fu*2,2-fu*2); vv=(v+side*.75)%1
h=np.sin(np.pi*np.clip(side,0,1)).clip(0,1)**.6*np.clip(np.sin(np.pi*vv),0,1)**.7
h=h*.8+.2*np.sin((side*3+vv)*9)*.5*h; k=np.clip(h,0,1)*200+30+(f.astype(np.float32)-118)*.35
Image.fromarray(np.clip(k,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)).save('out/knit.png')
# eye B: character01's recipe, kid proportions (bigger iris and pupil, warm brown)
E=512; yy,xx=np.mgrid[0:E,0:E]; u=(xx+.5)/E-.5; v=(yy+.5)/E-.5; rr=np.sqrt(u*u+v*v); ang=np.arctan2(v,u)
G=lambda d2,r: np.exp(-d2/(2*r*r))
e=np.zeros((E,E,3),np.float32)+np.array((250,247,243),np.float32); e-=np.clip((rr-.40)/.10,0,1)[...,None]*np.array((10,28,28))
ir,pr=.345,.175; s=rng.random(361); s=np.convolve(s,[.25,.5,.25],'same'); fib=np.interp((ang+np.pi)/(2*np.pi)*360,np.arange(361),s)
kk=np.clip((rr-pr)/(ir-pr),0,1); i=np.array((122,74,38),np.float32)[None,None]*(.75+.55*fib*(.4+.6*kk)+.35*np.clip(v*3,0,1))[...,None]; i*=(1-.75*np.clip((kk-.82)/.18,0,1))[...,None]
m=np.clip((ir-rr)/.006,0,1)[...,None]; e=e*(1-m)+i*m; m=np.clip((pr-rr)/.006,0,1)[...,None]; e=e*(1-m)+12*m
for(cx,cy,r,w)in((-.11,-.13,.042,1),(.10,.12,.022,.6)):
    hl=w*np.clip((r*1.25-np.sqrt((u-cx)**2+(v-cy)**2))/.02,0,1)[...,None]; e=e*(1-hl)+255*hl
Image.fromarray(np.clip(e,0,255).astype(np.uint8)).save('out/eye_kid.png')
