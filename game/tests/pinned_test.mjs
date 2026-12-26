// A kart held against a prop must be lifted back by the Kid soon, for a player on keys as for the rivals (playtest 2026-12-26: a
// key-tapping driver on Halloween stood still against a gravestone for up to 12 s). The driver here only taps left and right, sees the
// road 0.35 s late, changes its mind four times a second and never uses GRIP or BOOST (GRIP=1 BOOST=1 adds them). Pinned = the kart stays within PIN_R of one spot with nobody carrying it.
// Fails if any kart is pinned longer than PIN_MAX seconds. --mutate brings the old rule back and must fail; --why prints what
// set the old counter back to nothing. Usage (from game/): node tests/pinned_test.mjs [globes] [seeds] [--mutate] [--why]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const A = process.argv.slice(2).filter((a) => !a.startsWith('--')), WHY = process.argv.includes('--why');
if (process.argv.includes('--mutate')) G.stuckMove = 0;
// b125: the slide along the prop (needs lny and 5 seeds or more to show)
if (process.argv.includes('--mutate-keep')) G.stuckKeep = 0;
const PIN_R = 0.008, PIN_MAX = 4.5, DELAY = +(process.env.DELAY ?? 0.35), LOOK = 0.05, DEAD = 0.12, TAP = +(process.env.TAP ?? 15), GRIP = process.env.GRIP === '1', BOOST = process.env.BOOST === '1';
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (A[0] || 'village,workshop,easter,lny,halloween,valentine,ice,nye').split(','), SEEDS = +(A[1] || 4);
let bad = 0, n = 0;
for (const track of TR) for (const layout of ['A', 'B']) {
  let worstP = 0, worstR = 0, longP = 0, longR = 0, pinT = 0, put = 0, pl = 0; const why = { fast: 0, air: 0 }, ends = [];
  for (let s = 1; s <= SEEDS; s++) {
    const race = createDomeRace({ track, layout, seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 0 })), playerSkill: 'fair' });
    race.phys = createDomePhysics(J, race, BOXES[track]);
    const p = race.karts[race.player], hist = [], nD = Math.round(DELAY / R.step), pin = race.karts.map((k) => ({ x: k.p[0], y: k.p[1], z: k.p[2], t: 0, sl: 0 }));
    let steer = 0, i = 0;
    while (race.phase !== 'done' && !p.finished && race.t < 300) {
      const rt = race.route, sp = Math.hypot(p.vel[0], p.vel[1], p.vel[2]), t3 = ((p.ri + Math.max(1, Math.floor((LOOK + sp * G.aiLookSpeed) / rt.step))) % rt.n) * 3;
      const dx = rt.pos[t3] - p.p[0], dy = rt.pos[t3 + 1] - p.p[1], dz = rt.pos[t3 + 2] - p.p[2], N = p.n, f = p.f;
      const lx = N[1] * f[2] - N[2] * f[1], ly = N[2] * f[0] - N[0] * f[2], lz = N[0] * f[1] - N[1] * f[0];
      hist.push(Math.atan2(dx * lx + dy * ly + dz * lz, dx * f[0] + dy * f[1] + dz * f[2]));
      if (i % TAP === 0) { const a = hist[Math.max(0, hist.length - 1 - nD)]; steer = a > DEAD ? 1 : a < -DEAD ? -1 : 0; } i++;
      const sl0 = p.slowT; stepDome(race, { steer, go: 1, surf: BOOST && Math.floor(race.t / 1.5) !== Math.floor((race.t - R.step) / 1.5), grip: GRIP && (race.tilt.phase === 'hand' || race.tilt.phase === 'tilt') });
      race.karts.forEach((k, j) => {
        const q = pin[j], free = race.phase === 'race' && !race.shake.phase && !k.finished && !k.hop && !(k.putT > 0);
        if (!free || Math.hypot(k.p[0] - q.x, k.p[1] - q.y, k.p[2] - q.z) > PIN_R) { if (q.t > PIN_MAX) { if (j === race.player) { longP++; ends.push(`s${s} t${race.t.toFixed(0)} ${q.t.toFixed(1)}s`); } else longR++; } q.x = k.p[0]; q.y = k.p[1]; q.z = k.p[2]; q.t = 0; return; }
        q.t += R.step; if (j === race.player) { worstP = Math.max(worstP, q.t); if (q.t > 1) { pinT += R.step; if (sl0 > 0.1 && p.slowT === 0) p.air ? why.air++ : why.fast++; } } else worstR = Math.max(worstR, q.t);
      });
    }
    race.phys.destroy(); put += race.putBacks; pl += p.place;
  }
  n++; const ok = worstP <= PIN_MAX && worstR <= PIN_MAX; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${track} ${layout}: player pinned at most ${worstP.toFixed(1)} s, rivals ${worstR.toFixed(1)} s (over ${PIN_MAX}: ${longP} / ${longR}); player pinned ${(pinT / SEEDS).toFixed(1)} s a race, ${(put / SEEDS).toFixed(1)} put-backs, mean place ${(pl / SEEDS).toFixed(1)}` + (WHY ? ` | counter set back by speed ${why.fast}, by air ${why.air} | ${ends.slice(0, 6).join(', ')}` : ''));
}
console.log(`pinned: ${n - bad} of ${n} pass`); process.exit(bad ? 1 : 0);
