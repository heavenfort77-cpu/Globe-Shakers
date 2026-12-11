from PIL import Image, ImageDraw, ImageFont
import numpy as np
F=lambda z:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',z)
A,B=[Image.open(f'out/{k}.png').convert('RGB') for k in('kid_A_char01_eyes','kid_B_kid_eyes')]
W=1280; o=Image.new('RGB',(W,835),'#241a20'); d=ImageDraw.Draw(o)
for i,(im,t) in enumerate(((A,"A. Your character's eyes, unchanged"),(B,'B. Same eye, kid-sized and brown'))):
    o.paste(im.crop((130,50,1150,680)).resize((632,390),3),(4+i*640,44)); d.text((14+i*640,10),t,fill='#fff',font=F(22))
d.text((14,452),'Where each part came from',fill='#fff',font=F(22))
R='/home/claude/heavenfort77-cpu/prismatic-rancher/art/felt-plush-chibi/out/plush_unicorn_1x.png'; C='/home/claude/ref/lessons/character01/'
u=Image.open(R).convert('RGBA'); u=u.resize((u.width*5,u.height*5),0)
cell=[('Felt: your unicorn',u,A.crop((500,80,800,330))),('Eye: your character',Image.open(C+'sheet05_ref2.png').convert('RGBA').crop((455,180,705,245)),A.crop((440,340,850,540)))]
x=14
for t,l,r in cell:
    d.text((x,490),t,fill='#e9dfe6',font=F(18)); l=l.copy(); l.thumbnail((300,320)); 
    if l.width<300 and t[0]=='E': l=l.resize((300,int(l.height*300/l.width)),3)
    o.paste(l,(x,525),l if l.mode=='RGBA' else None); r=r.resize((310,int(310*r.height/r.width)),3); o.paste(r,(x+315,525)); x+=640
d.text((654,745),"Mittens: rebuilt from your character's left hand.\nAll drawn in three.js, the game's engine.",fill='#e9dfe6',font=F(16))
o.save('out/kid_sample_sheet.png')
hat=np.asarray(A.crop((560,200,740,245))).reshape(-1,3); m=np.median(hat,0).astype(int); print('hat median #%02X%02X%02X (reference lit #CFABCC, base #B481AF)'%tuple(m))
