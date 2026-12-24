// b110 Valentine's chocolate puddles: a new pattern never comes up near a kart, half the road is always free, patterns change, most
// drivers weave through, some get stuck, and the balance holds (same seeds with and without).
// Usage (from game/): node tests/puddles_test.mjs [N=60] [--gate] [--mutate]   --mutate: puddles as wide as the road
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { SET_PIECE } from '../race_config.js';
import { ROAD_HALF } from '../road_shape.js';
import initJolt from 'jolt-physics/wasm';
const F = SET_PIECE.puddles, MUT = process.argv.includes('--mutate'), N = Number(process.argv[2]) || 60; if (MUT) F.r = 0.02;
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], out = {};
let lines = 0; const f = [], ok = (c, m, d = '') => { lines++; console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? '  [' + d + ']' : '')); if (!c) f.push(m); };
import { latAt as LA } from '../road_shape.js';
const s = { first: 99, near: 9, laid: 0, pats: new Set(), met: 0, stuck: 0, me: 0, meMet: 0, hits: 0, blown: 0, races: 0 };
for (const on of [true, false]) for (const skill of ['novice', 'pro']) {
  const a = out[skill + on] = { n: 0, top4: 0, win: 0, puts: 0, time: 0 };
  for (let sd = 1; sd <= N; sd++) {
    const r = createDomeRace({ track: 'valentine', layout: sd % 2 ? 'A' : 'B', seed: 1200 + sd, playerSkill: skill, setPiece: on, roster: ROSTER.map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 })) });
    r.phys = createDomePhysics(J, r, BOXES.valentine); const me = r.karts[r.player]; const P = r.karts.map(() => null);
    while (!me.finished && r.t < 300) { const q = r.puddles, p0 = on ? q.ph : 0; stepDome(r, { auto: true }); if (!on) continue;
      if (p0 !== 1 && q.ph === 1) { s.first = Math.min(s.first, r.t); s.pats.add(Array.from(q.lay).join()); for (const k of r.karts) { const rt = r.route, d = ((rt.puddles[0] - k.ri + rt.n) % rt.n) * rt.step, e = ((k.ri - rt.puddles[0] + rt.n) % rt.n) * rt.step, w = ((rt.puddles[F.at.length - 1] - rt.puddles[0] + rt.n) % rt.n) * rt.step; s.near = Math.min(s.near, d, e < w ? 0 : 9); } }
      if (q.up >= 0.5 && !r.route.ceiling) r.karts.forEach((k, i) => { for (let j = 0; j < F.at.length; j++) { let d = (k.ri - r.route.puddles[j] + r.route.n) % r.route.n; if (d > r.route.n / 2) d -= r.route.n; const on2 = Math.abs(d * r.route.step) <= F.r && !k.air && !k.hop && !k.fl.m; if (!on2) { if (P[i] && P[i].j === j) { s.met++; if (P[i].s) s.stuck++; if (i === r.player) { s.meMet++; if (P[i].s) s.me++; } P[i] = null; } continue; } if (!P[i] || P[i].j !== j) P[i] = { j, s: 0 }; const e = LA(r.route, k.ri, ...k.p) - q.lay[j] * F.side; if (Math.hypot(d * r.route.step, e) <= F.r) P[i].s = 1; } });
    }
    a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.puts += r.putBacks; a.time += r.t; if (on) { s.races++; s.hits += r.puddles.hits; s.blown += r.puddles.blown; s.laid += r.puddles.laid; } r.phys.destroy();
  }
  console.log(`valentine ${skill} puddles ${on ? 'ON ' : 'off'} top4 ${(a.top4 / a.n * 100).toFixed(0)}% win ${(a.win / a.n * 100).toFixed(0)}% race ${(a.time / a.n).toFixed(1)} s putbacks ${(a.puts / a.n).toFixed(2)}`);
}
const R = s.races; console.log(`INFO a race: ${(s.laid / R).toFixed(1)} patterns, ${(s.met / R).toFixed(1)} puddles passed by all karts, ${(s.stuck / s.met * 100).toFixed(0)}% driven into; the player ${(s.meMet / R).toFixed(1)}, into ${(s.me / R).toFixed(2)}`);
ok(s.first >= 6, 'not in the first 6 s', s.first.toFixed(1) + ' s'); ok(s.near >= 0.15, 'a new pattern never wells up within 0.15 u (3 s) of a kart', s.near.toFixed(2) + ' u');
ok(ROAD_HALF + F.side - F.r >= 0.008, 'at least 8 mm beside every puddle is free', ((ROAD_HALF + F.side - F.r) * 1000).toFixed(1) + ' mm'); ok(s.laid / R >= 2 && s.pats.size >= Math.min(6, 2 ** F.at.length), 'patterns change', `${(s.laid / R).toFixed(1)} a race, ${s.pats.size} different`);
ok(s.met / R >= 20, 'it matters: at least 20 puddles passed a race', (s.met / R).toFixed(0)); ok(s.stuck / s.met >= 0.05 && s.stuck / s.met <= 0.4, 'most get round, some drive in', (s.stuck / s.met * 100).toFixed(0) + '%');
for (const sk of ['novice', 'pro']) { const a = out[sk + true], b = out[sk + false]; ok(Math.abs(a.top4 / a.n - b.top4 / b.n) <= 0.15, `${sk}: top 4 within 15 points of the same races without it`); ok(a.puts <= b.puts + 0.3 * N, `${sk}: no more put-backs`); }
console.log(`puddles: ${f.length ? 'FAIL' : 'PASS'} (${lines - f.length} of ${lines})`); process.exit(process.argv.includes('--gate') && f.length ? 1 : 0);
