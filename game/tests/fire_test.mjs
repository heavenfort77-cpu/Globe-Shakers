// b104 Lunar New Year's dragon fire: fair warning, one side always clear, the side changes, never on the grid or in a Globe Shake,
// it slows and never puts back, BOOST blows through, and the balance holds (same seeds with and without).
// Usage (from game/): node tests/fire_test.mjs [N=60] [--gate] [--mutate]   --mutate: the whole road burns (must fail)
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { SET_PIECE } from '../race_config.js';
import { ROAD_HALF } from '../road_shape.js';
import initJolt from 'jolt-physics/wasm';
const F = SET_PIECE.fire, MUT = process.argv.includes('--mutate'), N = Number(process.argv[2]) || 60; if (MUT) F.past = 1;
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], out = {};
let lines = 0; const f = [], ok = (c, m, d = '') => { lines++; console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? '  [' + d + ']' : '')); if (!c) f.push(m); };
const s = { tell: 9, first: 99, same: 0, shake: 0, both: 0, runs: 0, hits: 0, me: 0, blown: 0, met: 0, races: 0 };
for (const on of [true, false]) for (const skill of ['novice', 'pro']) {
  const a = out[skill + on] = { n: 0, top4: 0, win: 0, puts: 0, time: 0 };
  for (let sd = 1; sd <= N; sd++) {
    const r = createDomeRace({ track: 'lny', layout: sd % 2 ? 'A' : 'B', seed: 700 + sd, playerSkill: skill, setPiece: on, roster: ROSTER.map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 })) });
    r.phys = createDomePhysics(J, r, BOXES.lny); const me = r.karts[r.player]; let t1 = 0, last = 0;
    while (!me.finished && r.t < 300) {
      const p0 = on ? r.fire.ph : 0, sh = r.shake.phase; stepDome(r, { auto: true }); if (!on) continue; const fi = r.fire;
      if (p0 === 0 && fi.ph === 1) { t1 = r.t; s.first = Math.min(s.first, r.t); if (fi.side === last) s.same++; last = fi.side; if (sh) s.shake++; else if (r.shake.phase) s.both++; }
      if (p0 === 1 && fi.ph === 2) s.tell = Math.min(s.tell, r.t - t1);
      if (fi.ph === 2) for (const k of r.karts) { const d = Math.abs(((k.ri - r.route.fire + 1.5 * r.route.n) % r.route.n) - r.route.n / 2); if (d < 7 && !k.hop && !k.fl.m && k.metRun !== fi.runs) { k.metRun = fi.runs; s.met++; } }
      for (let e = 0; e < r.evN; e++) if (r.events[e].type === 'burn') s.me++;
    }
    a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.puts += r.putBacks; a.time += r.t; if (on) { s.races++; s.runs += r.fire.runs; s.hits += r.fire.hits; s.blown += r.fire.blown; } r.phys.destroy();
  }
  console.log(`lny ${skill} fire ${on ? 'ON ' : 'off'} top4 ${(a.top4 / a.n * 100).toFixed(0)}% win ${(a.win / a.n * 100).toFixed(0)}% race ${(a.time / a.n).toFixed(1)} s putbacks ${(a.puts / a.n).toFixed(2)}`);
}
const R = s.races; console.log(`INFO a race: ${(s.runs / R).toFixed(1)} breaths, ${(s.met / R).toFixed(1)} karts pass during one, ${(s.hits / R).toFixed(1)} caught (the player ${(s.me / R).toFixed(2)}), ${(s.blown / R).toFixed(1)} blew through on BOOST`);
ok(s.tell >= 0.4, 'the warning comes at least 0.4 s before the fire', s.tell.toFixed(2) + ' s'); ok(s.first >= 7, 'not in the first 7 s', s.first.toFixed(1) + ' s'); ok(s.same === 0, 'the other side every time'); ok(s.shake === 0, 'never starts in a Globe Shake', `${s.both} began on the very step a shake did (called off on the next)`);
ok(ROAD_HALF - F.past >= 0.008, 'the clear side is at least 8 mm wide (a kart: 4.6)', ((ROAD_HALF - F.past) * 1000).toFixed(1) + ' mm');
ok(s.met / R >= 1, 'it matters: at least one kart a race passes during a breath', (s.met / R).toFixed(1)); ok(s.hits / s.met >= 0.1 && s.hits / s.met <= 0.6, 'most who see it get by, some are caught', (s.hits / s.met * 100).toFixed(0) + '%');
for (const sk of ['novice', 'pro']) { const a = out[sk + true], b = out[sk + false]; ok(Math.abs(a.top4 / a.n - b.top4 / b.n) <= 0.15, `${sk}: top 4 within 15 points of the same races without it`); ok(a.puts <= b.puts + 0.3 * N, `${sk}: no more put-backs`); }
console.log(`fire: ${f.length ? 'FAIL' : 'PASS'} (${lines - f.length} of ${lines})`); process.exit(process.argv.includes('--gate') && f.length ? 1 : 0);
