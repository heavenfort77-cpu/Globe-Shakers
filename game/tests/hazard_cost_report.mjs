// what each hazard costs a hand-steering player (0.25 s late, does not dodge): meetings, hits, time under speed, whole race with and without
import { readFileSync } from 'node:fs';
const { createDomeRace, stepDome } = await import('../dome_sim.js'); const { createDomePhysics } = await import('../dome_phys.js'); const RC = await import('../race_config.js'); const D=RC.DOME;
import initJolt from 'jolt-physics/wasm'; const J=await initJolt();
const B = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url))), RS=['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const N=+(process.argv[2]||10), only=process.argv[3];
const steerTo=(k,x,y,z)=>{ const dx=x-k.p[0],dy=y-k.p[1],dz=z-k.p[2],n=k.n,f=k.f; const lx=n[1]*f[2]-n[2]*f[1],ly=n[2]*f[0]-n[0]*f[2],lz=n[0]*f[1]-n[1]*f[0]; return Math.atan2(dx*lx+dy*ly+dz*lz,dx*f[0]+dy*f[1]+dz*f[2]); };
for (const g of Object.keys(B)) { if(only&&!only.split(',').includes(g)) continue;
 for (const mode of ['all','nopiece','noroll']) { let time=0,pl=0,ev={},stop=0,stopN=0,slow=0,n=0,prop=0,min=[];
  for (let s=1;s<=N;s++){ const r=createDomeRace({track:g,layout:s%2?'A':'B',seed:500+s,setPiece:mode!=='nopiece',roster:RS.map((x,i)=>({driver:x.split(':')[0],vehicle:x.split(':')[1],player:i===4}))});
   const RL=RC.ROLL; r.phys=createDomePhysics(J,r,B[g],mode!=='noroll'&&RL.on&&RL.sets[g]?{cfg:RL,set:RL.sets[g]}:null); const k=r.karts[r.player],hist=[]; let st=0,mins=9,t0=-9;
   while(!k.finished&&r.t<400){ const rt=r.route,v=Math.hypot(...k.vel),t=((k.ri+Math.floor((D.aiLook+v*D.aiLookSpeed+v*0.25)/rt.step))%rt.n)*3; hist.push(steerTo(k,rt.pos[t],rt.pos[t+1],rt.pos[t+2])); if(hist.length>15)hist.shift(); const a=hist[0];
    stepDome(r,{auto:false,steer:Math.max(-1,Math.min(1,a*2.5)),go:1,surf:k.surf>0.6&&Math.abs(a)<0.2,grip:false});
    for(let e=0;e<r.evN;e++){const y=r.events[e]; if(y.kart===r.player&&['burn','splat','trainHit','fireBlown'].includes(y.type)){ev[y.type]=(ev[y.type]||0)+1; if(y.type==='burn'||y.type==='trainHit'){t0=r.t;mins=9;}} }
    const w=Math.hypot(...k.vel)/RC.RACE.vMaxRef;
    if(t0>0){ mins=Math.min(mins,w); if(r.t-t0>1.5){min.push(mins);t0=-9;} }
    if(r.phase!=='race'||k.air||k.hop||k.fl.m||k.putT>0){st=0;continue;} n++; if(w<0.8)slow++; if(w<0.45&&r.t>3){ if(!st){stopN++;st=1;} stop+=RC.RACE.step;} else if(w>0.6)st=0;
   }
   time+=k.finishT||400; pl+=k.place; prop+=k.propHits; r.phys.destroy(); }
  console.log(`${g.padEnd(10)} ${mode.padEnd(8)} ${(time/N).toFixed(1)} s place ${(pl/N).toFixed(1)} | ${Object.entries(ev).map(([a,b])=>a+' '+(b/N).toFixed(2)).join(', ')||'-'} | under 45%: ${(stopN/N).toFixed(1)}x ${(stop/N).toFixed(1)} s | under 80%: ${(slow/n*100).toFixed(0)}% | bumps ${(prop/N).toFixed(1)} | slowest after hit ${min.length?(min.reduce((a,b)=>a+b)/min.length*100).toFixed(0)+'%':'-'}`); } }
