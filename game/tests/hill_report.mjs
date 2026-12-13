// b64 hill report (owner 2026-12-13 11:25 "Downhill is fast"): full bot races; per race, for all karts, the seconds spent
// above 1.1x top speed while no boost runs (no slingshot, SURF, landing boost, ride or flight), i.e. speed from the
// tilt (b64: on the floor only); also the seconds under 0.9x top while driving at full throttle on the floor (uphill cost). Also ring rides and
// rides refused because the ring was shut. Compare with HILL=0 (hill speed off) in the same session.
// Usage (from game/): [HILL=0] [RING=0] node tests/hill_report.mjs [tracks] [seeds]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import { WALL } from '../track_geom.js';
import initJolt from 'jolt-physics/wasm';
if (process.env.HILL === '0') G.hillOn = false;
if (process.env.RING === '0') G.ringTimerOn = false;
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (process.argv[2] || 'village,workshop,lny,nye,ice,halloween').split(','), SEEDS = +(process.argv[3] || 3);
let all = { over: 0, under: 0, rides: 0, laps: 0, n: 0 };
for (const track of TR) {
  let floorT = 0, hUp = 0, hDn = 0, over = 0, under = 0, rides = 0, lapT = 0, n = 0;
  for (let s = 1; s <= SEEDS; s++) {
    const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'fair' });
    race.phys = createDomePhysics(J, race, BOXES[track]);
    while (race.phase !== 'done' && race.t < 300) {
      stepDome(race, { auto: true });
      if (race.phase !== 'race') continue;
      for (const k of race.karts) {
        if (k.finished || k.air || k.hop || k.putT > 0) continue;
        const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]) / (R.vMaxRef * k.cl.top);
        if (k.s <= WALL.sFloor) { floorT += R.step; if (k.hm > 1.1) hUp += R.step; if (k.hm < 0.9) hDn += R.step; }
        if (k.s <= WALL.sFloor && sp > 1.1 && k.flingT <= 0 && k.surfT <= 0 && k.boostT <= 0) over += R.step;
        if (sp < 0.9 && k.go > 0.9 && k.s <= WALL.sFloor && race.t > 3) under += R.step;
      }
    }
    for (const k of race.karts) { rides += k.rides; if (k.finished) { lapT += k.finishT; n++; } }
    race.phys.destroy();
  }
  const per = SEEDS * 8;
  console.log(`${track.padEnd(10)} floor time with hill share >1.1 ${(100 * hUp / floorT).toFixed(0)}%, <0.9 ${(100 * hDn / floorT).toFixed(0)}%; floor over 1.1x from tilt ${(over / per).toFixed(1)} s/kart/race; under 0.9x at full throttle ${(under / per).toFixed(1)} s; rides ${(rides / per).toFixed(2)} per kart; finish ${(lapT / Math.max(1, n)).toFixed(1)} s (${n}/${per})`);
  all.over += over / per; all.under += under / per; all.rides += rides / per; all.n++;
}
console.log(`ALL hill ${G.hillOn ? 'on' : 'off'} ring timer ${G.ringTimerOn ? 'on' : 'off'}: over 1.1x ${(all.over / all.n).toFixed(1)} s, under 0.9x ${(all.under / all.n).toFixed(1)} s, rides ${(all.rides / all.n).toFixed(2)} per kart per race`);
