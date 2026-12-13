// b65a knock kick report (owner 2026-12-13 16:42 "feel weak"). Full bot races, all 8 karts, Jolt. For each floor kart
// kicked halfway through a tip: sideways speed right after the kick (share of top), how far it drifts sideways (lateral speed toward the tip,
// summed) in the next 0.6 s (mm, kart 4.6 mm wide), and whether it held GRIP within 0.6 s (rivals grip when they slide). Falls as in
// knock_report. Usage (from game/): node tests/knock_kick.mjs [tracks] [seeds]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import { WALL } from '../track_geom.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (process.argv[2] || 'village,workshop,lny,nye,ice,halloween').split(','), SEEDS = +(process.argv[3] || 3);
const v0 = [], dist = { grip: [], free: [] }; let tipFalls = 0, races = 0, kicks = 0;
const lat = (k) => { const n = k.n, f = k.f; return [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]]; };
for (const track of TR) for (let s = 1; s <= SEEDS; s++) {
  const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'pro' });
  race.phys = createDomePhysics(J, race, BOXES[track]); races++;
  const track8 = race.karts.map(() => null), falls0 = race.karts.map((k) => k.falls);
  while (race.phase !== 'done' && race.t < 300) {
    const tk = race.tilt, pre = race.karts.map((k) => ({ ok: !k.air && !k.hop && k.s <= WALL.sFloor && !k.gripIn && !k.finished, p: [...k.p] }));
    stepDome(race, { auto: true }); if (race.phase !== 'race') continue;
    const kickStep = tk.phase === 'tilt' && tk.e >= 0.5 && tk.e - tk.de < 0.5 && !race.shake.phase;
    for (const k of race.karts) {
      const i = k.i;
      if (k.falls > falls0[i]) { if (track8[i] || kickStep) tipFalls += k.falls - falls0[i]; falls0[i] = k.falls; }
      if (kickStep && pre[i].ok && !k.air && Math.abs(tk.lookX) + Math.abs(tk.lookZ) > 0) {
        const l = lat(k), side = tk.lookX * l[0] + tk.lookZ * l[2];
        if (Math.abs(side) * tk.knockS < 0.2) continue;
        kicks++; const vl = k.vel[0] * l[0] + k.vel[1] * l[1] + k.vel[2] * l[2]; v0.push(Math.abs(vl) / (R.vMaxRef * k.cl.top));
        track8[i] = { t: 0, m: 0, sg: Math.sign(side), grip: false };
      } else if (track8[i]) {
        const o = track8[i], l = lat(k); o.t += R.step; o.grip ||= k.gripIn; o.m += o.sg * (k.vel[0] * l[0] + k.vel[1] * l[1] + k.vel[2] * l[2]) * R.step;
        if (o.t >= 0.6) { (o.grip ? dist.grip : dist.free).push(o.m * 1000); track8[i] = null; }
      }
    }
  }
  race.phys.destroy();
}
const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length * p)] : 0; };
console.log(`knock ${G.knockOn ? G.knockSpeed + ' x top' : 'off'}: ${kicks} kicks in ${races} races; sideways speed after the kick median ${(100 * q(v0, 0.5)).toFixed(0)}% of top, p90 ${(100 * q(v0, 0.9)).toFixed(0)}%`);
console.log(`sideways drift the way the globe tips in 0.6 s: no GRIP (${dist.free.length}) median ${q(dist.free, 0.5).toFixed(1)} mm, p90 ${q(dist.free, 0.9).toFixed(1)}; gripped after (${dist.grip.length}) median ${q(dist.grip, 0.5).toFixed(1)} mm`);
console.log(`falls starting within 0.6 s of a kick: ${(tipFalls / races).toFixed(2)} a race`);
