// b119 (owner 2026-12-24 21:55 "go": New Year's figure eight): the road that runs over itself. No gate at the crossing, every
// kart keeps to its own road over it, nobody is stuck. Usage (from game/): node tests/cross_test.mjs [races=12] [--mutate]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { DOME as G } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const MUT = process.argv.includes('--mutate'), N = Number(process.argv.slice(2).find((a) => !a.startsWith('--'))) || 12, J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url))).nye;
if (MUT) G.crossGate = 0;
const RS = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], ok = [], check = (n, c, d) => { ok.push(!!c); console.log(`${c ? 'PASS' : 'FAIL'} ${n}  [${d}]`); };
let wrong = 0, passes = 0, stuck = 0, put = 0;
for (let s = 1; s <= N; s++) {
  const r = createDomeRace({ track: 'nye', layout: s % 2 ? 'A' : 'B', seed: s, playerSkill: s % 3 ? 'novice' : 'pro', roster: RS.map((q, i) => ({ driver: q.split(':')[0], vehicle: q.split(':')[1], player: i === s % 8 })) });
  if (s <= 2) {
    const rt = r.routes[r.layout], near = (a, b) => Math.min(Math.abs(a - b), rt.n - Math.abs(a - b)), gap = Math.min(...rt.cross2.map((c) => Math.min(...rt.gates.map((g) => near(g, c)))));
    check(`${r.layout}: two roads meet once`, rt.cross2.length === 2, rt.cross2.join()); check(`${r.layout}: no gate within 40 mm of it`, gap >= 20, `${gap * 2} mm`);
  }
  r.phys = createDomePhysics(J, r, BOXES); const was = r.karts.map((k) => k.ri);
  while (r.t < 200 && r.karts.some((k) => !k.finished)) {
    stepDome(r, { auto: true }); const rt = r.route; if (rt.ceiling || !rt.cross2) continue;
    r.karts.forEach((k, i) => {
      const d = Math.min(...rt.cross2.map((c) => Math.min(Math.abs(c - k.ri), rt.n - Math.abs(c - k.ri))));
      // over the crossing the route point moves on by a few points a step, never across to the other road
      if (d < 12 && !(k.putT > 0) && !k.air && !k.fl.m) { passes++; const j = Math.min(Math.abs(k.ri - was[i]), rt.n - Math.abs(k.ri - was[i])); if (j > 40) wrong++; }
      was[i] = k.ri;
    });
  }
  stuck += r.karts.filter((k) => !k.finished).length; put += r.putBacks || 0; r.phys.destroy();
}
check('every kart keeps to its own road over it', passes > 500 && wrong === 0, `${wrong} jumps in ${passes} steps`);
check('every kart finishes', stuck === 0, `${stuck} of ${N * 8} not`); check('put back at most twice a race', put <= 2 * N, `${(put / N).toFixed(2)} a race`);
const n = ok.filter(Boolean).length; console.log(`cross${MUT ? ' mutation' : ''}: ${n === ok.length ? 'PASS' : 'FAIL'} (${n} of ${ok.length})`); process.exit(MUT ? (n < ok.length ? 0 : 1) : n === ok.length ? 0 : 1);
