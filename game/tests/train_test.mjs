// b103 Snow Village's toy train: fair warning, never on the grid or in a Globe Shake, blocks the road and leaves it, nobody ends
// inside it, a player who does nothing about it is bumped and not put back, and the balance holds (same seeds with and without).
// Usage (from game/): node tests/train_test.mjs [N=60] [--gate] [--mutate]   --mutate: karts pass through it (must fail)
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { SET_PIECE } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const T = SET_PIECE.train, MUT = process.argv.includes('--mutate'), N = Number(process.argv[2]) || 60; if (MUT) T.pad = -1;
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], out = {};
let lines = 0; const f = [], ok = (c, m, d = '') => { lines++; console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? '  [' + d + ']' : '')); if (!c) f.push(m); };
const s = { tell: 9, firstRun: 99, inside: 0, moving: 0, met: 0, hitP: 0, hitA: 0, runs: 0, races: 0, inShake: 0, block: 0, clear: 0 };
for (const on of [true, false]) for (const skill of ['novice', 'pro']) {
  const a = out[skill + on] = { n: 0, top4: 0, win: 0, puts: 0, time: 0 };
  for (let sd = 1; sd <= N; sd++) {
    const r = createDomeRace({ track: 'village', layout: sd % 2 ? 'A' : 'B', seed: 600 + sd, playerSkill: skill, setPiece: on, roster: ROSTER.map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 })) });
    r.phys = createDomePhysics(J, r, BOXES.village); const me = r.karts[r.player]; let t1 = -1;
    while (!me.finished && r.t < 300) {
      const ph0 = on ? r.train.ph : 0; stepDome(r, { auto: true }); if (!on) continue; const tr = r.train;
      if (ph0 === 0 && tr.ph === 1) { t1 = r.t; s.firstRun = Math.min(s.firstRun, r.t); if (r.shake.phase) s.inShake++; }
      if (ph0 === 1 && tr.ph === 2) s.tell = Math.min(s.tell, r.t - t1);
      if (tr.ph === 3) s.block = Math.max(s.block, T.x1 + tr.off); if (tr.ph === 0) s.clear = Math.max(s.clear, T.x1 + tr.off);
      for (const k of r.karts) if (tr.ph && !k.hop && !k.fl.m && k.putT <= 0 && k.p[1] < T.h && k.p[0] > T.x0 + tr.off + 0.001 && k.p[0] < T.x1 + tr.off - 0.001 && Math.abs(k.p[2] - T.z) < T.halfZ - 0.001) s.inside++;
      if (tr.ph) r.karts.forEach((k) => { if (k.trainSeen !== tr.runs && Math.abs(k.p[0] - T.crossX) < 0.03 && Math.abs(k.p[2] - T.z) < 0.03) { k.trainSeen = tr.runs; s.met++; } });
      for (let e = 0; e < r.evN; e++) if (r.events[e].type === 'trainHit') s.hitP++;
    }
    a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.puts += r.putBacks; a.time += r.t; if (on) { s.races++; s.runs += r.train.runs; s.hitA += r.train.hits; } r.phys.destroy();
  }
  console.log(`village ${skill} train ${on ? 'ON ' : 'off'} top4 ${(a.top4 / a.n * 100).toFixed(0)}% win ${(a.win / a.n * 100).toFixed(0)}% race ${(a.time / a.n).toFixed(1)} s putbacks ${(a.puts / a.n).toFixed(2)}`);
}
console.log(`INFO a race: ${(s.runs / s.races).toFixed(1)} runs, ${(s.met / s.races).toFixed(1)} karts meet it, ${(s.hitA / s.races).toFixed(1)} bumps in all, the player ${(s.hitP / s.races).toFixed(2)}`);
ok(s.tell >= 0.4, 'the warning comes at least 0.4 s before it moves', s.tell.toFixed(2) + ' s'); ok(s.firstRun >= 8, 'never in the first 8 s (karts on the grid)', s.firstRun.toFixed(1) + ' s');
ok(s.inShake === 0, 'never starts in a Globe Shake'); // b117 (owner 2026-12-24 19:48 'the lane is not wide to have so much obstacle'): it no longer closes the road; its nose comes 3-6 mm into it (edge at 113 mm)
ok(s.block >= 0.116 && s.block <= 0.12 && s.clear <= 0.0845, 'noses into the road when out, leaves it clear when parked', `nose at ${(s.block * 1000).toFixed(0)} / ${(s.clear * 1000).toFixed(0)} mm`);
ok(s.inside === 0, 'no kart is ever inside it', s.inside + ' steps'); ok(s.met / s.races >= 1, 'it matters: at least one kart a race meets it', (s.met / s.races).toFixed(1));
ok(s.hitP / s.races >= 0.03 && s.hitP / s.races <= 1.2, 'the player is bumped now and then, not all the time', (s.hitP / s.races).toFixed(2));
for (const sk of ['novice', 'pro']) { const a = out[sk + true], b = out[sk + false]; ok(Math.abs(a.top4 / a.n - b.top4 / b.n) <= 0.15, `${sk}: top 4 within 15 points of the same races without it`); ok(a.puts <= b.puts + 0.3 * N, `${sk}: no more put-backs`); }
console.log(`train: ${f.length ? 'FAIL' : 'PASS'} (${lines - f.length} of ${lines})`); process.exit(process.argv.includes('--gate') && f.length ? 1 : 0);
