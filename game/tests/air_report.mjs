// b85 air-time report (owner 2026-12-20 "too much mid air time"; chose option C: shorter rides + longer ring shut).
// Player kart on autopilot, layout A, 3 seeds per globe, Jolt with the prop colliders.
// Prints per globe: share of race time in the air, share on rides, rides per race, mean and longest ride, race time.
// Usage (from game/): node tests/air_report.mjs [MAX]   MAX = fail if the all-globe air share is above MAX %.
// Env overrides for comparing options in one session: CUR=min,max (ride time s), SHUT=s / OPEN=s (ring timer), FIRST=1 (ringFirstOpen).
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { DOME as G, RACE as R } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const SEEDS = [3, 5, 17], LIMIT = 300;
if (process.env.CUR) { const [a, b] = process.env.CUR.split(',').map(Number); G.curTMin = a; G.curTMax = b; }
if (process.env.SHUT) G.ringShutT = Number(process.env.SHUT);
if (process.env.OPEN) G.ringOpenT = Number(process.env.OPEN);
if (process.env.FIRST) G.ringFirstOpen = process.env.FIRST === '1';
const MAX = process.argv[2] ? Number(process.argv[2]) : null;
console.log(`rides ${G.curTMin}-${G.curTMax} s, ring ${G.ringOpenT} s open / ${G.ringShutT} s shut`);
let all = { air: 0, ride: 0, t: 0, rides: 0, races: 0, rideT: 0, longest: 0, falls: 0 };
for (const track of Object.keys(BOXES)) {
  const g = { air: 0, ride: 0, t: 0, rides: 0, races: 0, rideT: 0, longest: 0, falls: 0 };
  for (const seed of SEEDS) {
    const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
    const race = createDomeRace({ track, layout: 'A', seed, roster, playerSkill: 'pro' });
    race.phys = createDomePhysics(J, race, BOXES[track]);
    const me = race.karts[race.player]; let rideStart = -1;
    while (race.phase !== 'done' && race.t < LIMIT && !me.finished) {
      stepDome(race, { auto: true });
      if (race.phase !== 'race') continue;
      const dt = R.step;
      if (me.air) g.air += dt;
      if (me.hop) { g.ride += dt; if (rideStart < 0) rideStart = race.t; }
      else if (rideStart >= 0) { const L = race.t - rideStart; g.rides++; g.rideT += L; g.longest = Math.max(g.longest, L); rideStart = -1; }
      g.t += dt;
    }
    g.falls += me.falls; race.phys.destroy(); g.races++;
  }
  for (const k in all) all[k] = k === 'longest' ? Math.max(all[k], g[k]) : all[k] + g[k];
  const p = (v) => (v / g.t * 100).toFixed(1);
  console.log(`${track.padEnd(10)} air ${p(g.air)}%  rides ${p(g.ride)}%  falls ${(g.falls / g.races).toFixed(1)}/race  ${(g.rides / g.races).toFixed(1)}/race  mean ${(g.rideT / Math.max(1, g.rides)).toFixed(2)} s  longest ${g.longest.toFixed(2)} s  race ${(g.t / g.races).toFixed(1)} s`);
}
const airAll = all.air / all.t * 100;
console.log(`ALL        air ${airAll.toFixed(1)}%  rides ${(all.ride / all.t * 100).toFixed(1)}%  falls ${(all.falls / all.races).toFixed(1)}/race  ${(all.rides / all.races).toFixed(1)}/race  mean ${(all.rideT / Math.max(1, all.rides)).toFixed(2)} s  longest ${all.longest.toFixed(2)} s  race ${(all.t / all.races).toFixed(1)} s`);
if (MAX !== null) { const ok = airAll <= MAX; console.log(`${ok ? 'PASS' : 'FAIL'} all-globe air ${airAll.toFixed(1)}% <= ${MAX}%`); process.exit(ok ? 0 : 1); }
