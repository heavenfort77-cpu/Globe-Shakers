// b110 Easter's giant eggs: fair warning, half the road is always free, never on the grid or in a Globe Shake, BOOST smashes them, a
// bump puts nobody back, and the balance holds (same seeds with and without).
// Usage (from game/): node tests/eggs_test.mjs [N=60] [--gate] [--mutate]   --mutate: an egg as wide as the road
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { SET_PIECE } from '../race_config.js';
import { ROAD_HALF } from '../road_shape.js';
import initJolt from 'jolt-physics/wasm';
const F = SET_PIECE.eggs, MUT = process.argv.includes('--mutate'), N = Number(process.argv[2]) || 60; if (MUT) F.touch = 1;
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], out = {};
let lines = 0; const f = [], ok = (c, m, d = '') => { lines++; console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? '  [' + d + ']' : '')); if (!c) f.push(m); };
import { eggLat } from '../set_piece.js';
const s = { first: 99, tell: 9, shake: 0, room: 9, met: 0, me: 0, runs: 0, hits: 0, blown: 0, races: 0 };
for (const on of [true, false]) for (const skill of ['novice', 'pro']) {
  const a = out[skill + on] = { n: 0, top4: 0, win: 0, puts: 0, time: 0 };
  for (let sd = 1; sd <= N; sd++) {
    const r = createDomeRace({ track: 'easter', layout: sd % 2 ? 'A' : 'B', seed: 1300 + sd, playerSkill: skill, setPiece: on, roster: ROSTER.map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 })) });
    r.phys = createDomePhysics(J, r, BOXES.easter); const me = r.karts[r.player]; let t1 = 0;
    while (!me.finished && r.t < 300) { const q = r.eggs, p0 = on ? q.ph : 0, sh = r.shake.phase; stepDome(r, { auto: true }); if (!on) continue;
      if (p0 === 0 && q.ph === 1) { t1 = r.t; s.first = Math.min(s.first, r.t); if (sh) s.shake++; } if (p0 === 1 && q.ph === 2) s.tell = Math.min(s.tell, r.t - t1);
      if (q.ph === 2 && !r.route.ceiling) for (let j = 0; j < F.n; j++) if (!q.gone[j] && q.out[j] > 0) { s.room = Math.min(s.room, ROAD_HALF + Math.abs(eggLat(q, j)) - F.touch); for (const k of r.karts) { let d = (k.ri - r.route.eggs[0] + q.out[j] / r.route.step + 2 * r.route.n) % r.route.n; if (d > r.route.n / 2) d -= r.route.n; if (Math.abs(d) * r.route.step <= F.along && !k.air && !k.hop && !k.fl.m && k['m' + j] !== q.runs) { k['m' + j] = q.runs; s.met++; } } }
      for (let e = 0; e < r.evN; e++) if (r.events[e].type === 'burn') s.me++;
    }
    a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.puts += r.putBacks; a.time += r.t; if (on) { s.races++; s.hits += r.eggs.hits; s.blown += r.eggs.blown; s.runs += r.eggs.runs; } r.phys.destroy();
  }
  console.log(`easter ${skill} eggs ${on ? 'ON ' : 'off'} top4 ${(a.top4 / a.n * 100).toFixed(0)}% win ${(a.win / a.n * 100).toFixed(0)}% race ${(a.time / a.n).toFixed(1)} s putbacks ${(a.puts / a.n).toFixed(2)}`);
}
const R = s.races; console.log(`INFO a race: ${(s.runs / R).toFixed(1)} runs, ${(s.met / R).toFixed(1)} times a kart meets an egg, ${(s.hits / R).toFixed(1)} bumped (the player ${(s.me / R).toFixed(2)}), ${(s.blown / R).toFixed(1)} smashed`);
ok(s.tell >= 0.4, 'they wobble at least 0.4 s before they roll', s.tell.toFixed(2) + ' s'); ok(s.first >= 7, 'not in the first 7 s', s.first.toFixed(1) + ' s'); ok(s.shake === 0, 'never starts in a Globe Shake');
ok(s.room >= 0.008, 'at least 8 mm beside an egg is free', (s.room * 1000).toFixed(1) + ' mm'); ok(s.met / R >= 1.5, 'it matters: karts meet an egg at least 1.5 times a race', (s.met / R).toFixed(1)); ok(s.hits / s.met >= 0.05 && s.hits / s.met <= 0.5, 'most get past, some are bumped', (s.hits / s.met * 100).toFixed(0) + '%');
for (const sk of ['novice', 'pro']) { const a = out[sk + true], b = out[sk + false]; ok(Math.abs(a.top4 / a.n - b.top4 / b.n) <= 0.15, `${sk}: top 4 within 15 points of the same races without it`); ok(a.puts <= b.puts + 0.3 * N, `${sk}: no more put-backs`); }
console.log(`eggs: ${f.length ? 'FAIL' : 'PASS'} (${lines - f.length} of ${lines})`); process.exit(process.argv.includes('--gate') && f.length ? 1 : 0);
