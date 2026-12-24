// b117 usage (from game/): node tests/offroad_pay_report.mjs [races=6] [globes] [road,cut,glass,lazy]
// how much ignoring the track pays: the same player drives (road) along the road or (cut) straight from gate to gate, or (glass) high on the glass wherever the road runs near it
import { readFileSync } from 'node:fs';
const G=new URL('../', import.meta.url).href;
const { createDomeRace, stepDome } = await import(G+'dome_sim.js'); const { createDomePhysics } = await import(G+'dome_phys.js'); const { ROAD_HALF, latAt } = await import(G+'road_shape.js'); const { WALL, meridian } = await import(G+'track_geom.js'); const RC = await import(G+'race_config.js'); const D=RC.DOME;
const initJolt=(await import('jolt-physics/wasm')).default; const J=await initJolt();
const B = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url))), RS=['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const N=+(process.argv[2]||6), only=process.argv[3], tot={};
export function steerTo(k,x,y,z){ let dx=x-k.p[0],dy=y-k.p[1],dz=z-k.p[2]; const n=k.n,f=k.f; const lx=n[1]*f[2]-n[2]*f[1],ly=n[2]*f[0]-n[0]*f[2],lz=n[0]*f[1]-n[1]*f[0]; return Math.atan2(dx*lx+dy*ly+dz*lz,dx*f[0]+dy*f[1]+dz*f[2]); }
for (const g of Object.keys(B)) { if(only&&!only.split(',').includes(g)) continue; const out=[];
 for (const pol of (process.argv[4]||'road,cut,glass,lazy').split(',')) { let time=0,wins=0,pl=0,off=0,offG=0,offF=0,tt=0,free=0,pb=0,n=0,sp=0;
  for (let s=1;s<=N;s++){ const r=createDomeRace({track:g,layout:s%2?'A':'B',seed:900+s,roster:RS.map((x,i)=>({driver:x.split(':')[0],vehicle:x.split(':')[1],player:i===4}))}); r.phys=createDomePhysics(J,r,B[g]); const k=r.karts[r.player]; const hist=[]; let pbs=0,was=0;
   while(!k.finished&&r.t<400){ const rt=r.route,L=rt.n; let ang; const v=Math.hypot(...k.vel);
    const ah=Math.floor((D.aiLook+v*D.aiLookSpeed+v*0.25)/rt.step);
    let i=(k.ri+ah)%L,t=i*3,X=rt.pos[t],Y=rt.pos[t+1],Z=rt.pos[t+2];
    if(pol==='cut'&&!rt.ceiling){ // the point 45 mm inside the gate disc toward the gate after it
      const a=rt.gates[k.gate]*3,b=rt.gates[(k.gate+1)%rt.gates.length]*3; const d=[rt.pos[b]-rt.pos[a],rt.pos[b+1]-rt.pos[a+1],rt.pos[b+2]-rt.pos[a+2]]; const T=[rt.tan[a],rt.tan[a+1],rt.tan[a+2]]; let q=0; const N3=rt.nrm; const bx=N3[a+1]*T[2]-N3[a+2]*T[1],by=N3[a+2]*T[0]-N3[a]*T[2],bz=N3[a]*T[1]-N3[a+1]*T[0]; const p2=rt.gates[(k.gate+1)%rt.gates.length]*3; 
      // side of the gate on the straight line from here to the next gate
      const ex=rt.pos[p2]-k.p[0],ey=rt.pos[p2+1]-k.p[1],ez=rt.pos[p2+2]-k.p[2]; const l1=(k.p[0]-rt.pos[a])*T[0]+(k.p[1]-rt.pos[a+1])*T[1]+(k.p[2]-rt.pos[a+2])*T[2],l2=ex*T[0]+ey*T[1]+ez*T[2]; const u=l2?Math.max(0,Math.min(1,-l1/l2)):0; q=(k.p[0]+ex*u-rt.pos[a])*bx+(k.p[1]+ey*u-rt.pos[a+1])*by+(k.p[2]+ez*u-rt.pos[a+2])*bz; q=Math.max(-0.045,Math.min(0.045,q)); X=rt.pos[a]+bx*q;Y=rt.pos[a+1]+by*q;Z=rt.pos[a+2]+bz*q; }
    if(pol==='glass'&&!rt.ceiling){ const s0=rt.s[i], want=WALL.sFillet+0.02; if(s0>WALL.sFloor-0.045&&s0<want){ const th=rt.th[i],m=meridian(want); X=m[0]*Math.cos(th);Y=m[1];Z=m[0]*Math.sin(th);} }
    if(pol==='lazy'&&!rt.ceiling){ const j=(k.ri+Math.round(0.12/rt.step))%L; if(k.s>WALL.sFloor-0.03||rt.s[j]>WALL.sFloor-0.03){ const q=j*3; X=rt.pos[q];Y=rt.pos[q+1];Z=rt.pos[q+2]; } }
    ang=steerTo(k,X,Y,Z); hist.push(ang); if(hist.length>15)hist.shift(); const st=Math.max(-1,Math.min(1,ang*2.5));
    stepDome(r,{auto:false,steer:st,go:1,surf:k.surf>0.6&&Math.abs(ang)<0.2,grip:false});
    if(k.putT>0&&!was)pbs++; was=k.putT>0; if(r.phase!=='race')continue; tt++; if(rt.ceiling||k.air||k.hop||k.fl.m||k.putT>0)continue; n++; sp+=v; const la=Math.abs(latAt(r.route,k.ri,k.p[0],k.p[1],k.p[2])); if(la>ROAD_HALF+0.0025){off++; if(k.s>WALL.sFloor)offG++; else offF++; if(k.snow>0.97)free++;} }
   time+=k.finished?k.finishT:400; if(k.place===1)wins++; pl+=k.place; pb+=pbs; r.phys.destroy(); }
  out.push(`${pol} ${(time/N).toFixed(1)} s, place ${(pl/N).toFixed(1)}, off the road ${(off/n*100).toFixed(0)}% (glass ${(offG/n*100).toFixed(0)}%), at no cost ${off?(free/off*100).toFixed(0):0}% of it, put back ${(pb/N).toFixed(1)}`); }
 console.log(g.padEnd(10)+out.join('\n          ')); }
