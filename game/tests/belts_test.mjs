// b109 the workshop's conveyor belts: fair warning, drivers find the good belt, being on it pays and the other costs but is no trap,
// they swap, and the balance holds (same seeds with and without).
// Usage (from game/): node tests/belts_test.mjs [N=60] [--gate] [--mutate]   --mutate: both belts stand still (must fail)
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { SET_PIECE } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const F = SET_PIECE.belts, MUT = process.argv.includes('--mutate'), N = Number(process.argv[2]) || 60; if (MUT) F.fwd = F.back = 0;
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], out = {};
let lines = 0; const f = [], ok = (c, m, d = '') => { lines++; console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? '  [' + d + ']' : '')); if (!c) f.push(m); };
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
let tell = 9, swaps = 0, good = 0, bad = 0;
for (const on of [true, false]) for (const skill of ['novice', 'pro']) {
  const a = out[skill + on] = { n: 0, top4: 0, win: 0, puts: 0, time: 0, dur: [], durGood: [], durBad: [] };
  for (let sd = 1; sd <= N; sd++) {
    const r = createDomeRace({ track: 'workshop', layout: sd % 2 ? 'A' : 'B', seed: 1100 + sd, playerSkill: skill, setPiece: on, roster: ROSTER.map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 })) });
    r.phys = createDomePhysics(J, r, BOXES.workshop); const me = r.karts[r.player], P = r.karts.map(() => null); let w0 = false, wt = 0;
    const at = Object.fromEntries(['A', 'B'].map((L) => [L, F.at.map((q) => { const rt = r.routes[L]; let b = 0, bd = 9; for (let i = 0; i < rt.n; i++) { const d = Math.hypot(rt.pos[i * 3] - q[0], rt.pos[i * 3 + 2] - q[1]); if (d < bd) { bd = d; b = i; } } return b; })]));
    while (!me.finished && r.t < 300) {
      stepDome(r, { auto: true }); const rt = r.route, w = Math.round(F.len / rt.step);
      if (on) { if (r.belts.warn && !w0) wt = r.t; if (!r.belts.warn && w0) tell = Math.min(tell, r.t - wt); w0 = r.belts.warn; }
      r.karts.forEach((k, i) => {
        const q = rt.ceiling || k.air || k.hop || k.fl.m || k.putT > 0 ? -2 : at[r.layout].findIndex((s) => (k.ri - s + rt.n) % rt.n <= w);
        if (P[i] && q !== P[i].q) { if (q === -1 && P[i].n > 20) { const d = r.t - P[i].t0; a.dur.push(d); if (on) { if (P[i].g > 0.8 * P[i].n) a.durGood.push(d); else if (P[i].b > 0.8 * P[i].n) a.durBad.push(d); } } P[i] = null; }
        if (q < 0) return; if (!P[i]) { if ((k.ri - at[r.layout][q] + rt.n) % rt.n > 6) return; P[i] = { q, t0: r.t, n: 0, g: 0, b: 0 }; }
        P[i].n++; if (k.belt > 0) P[i].g++; else if (k.belt < 0) P[i].b++;
      });
    }
    a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.puts += r.putBacks; a.time += r.t; if (on) { swaps += r.belts.swaps; good += r.belts.good; bad += r.belts.bad; } r.phys.destroy();
  }
  console.log(`workshop ${skill} ${on ? 'BELTS' : 'road '} top4 ${(a.top4 / a.n * 100).toFixed(0)}% win ${(a.win / a.n * 100).toFixed(0)}% race ${(a.time / a.n).toFixed(1)} s putbacks ${(a.puts / a.n).toFixed(2)} | a stretch takes ${mean(a.dur).toFixed(2)} s (${a.dur.length} passes)${on ? `, on the good belt ${mean(a.durGood).toFixed(2)} (${a.durGood.length}), on the bad one ${mean(a.durBad).toFixed(2)} (${a.durBad.length})` : ''}`);
}
const X = out.novicetrue, Y = out.protrue, G = [...X.durGood, ...Y.durGood], B = [...X.durBad, ...Y.durBad], road = mean([...out.novicefalse.dur, ...out.profalse.dur]);
ok(tell >= 0.4, 'the lamps blink at least 0.4 s before a swap', tell.toFixed(2) + ' s'); ok(swaps / (2 * N) >= 3, 'the belts swap at least 3 times a race', (swaps / (2 * N)).toFixed(1));
ok(good / (good + bad) >= 0.6, 'drivers spend most of their time on the good belt', (good / (good + bad) * 100).toFixed(0) + '%');
ok(mean(G) <= 0.93 * road, 'the good belt pays: at least 7% quicker than plain road', `${mean(G).toFixed(2)} s against ${road.toFixed(2)} s`);
ok(mean(B) >= 1.07 * road && mean(B) <= 1.7 * road, 'the bad belt costs, but is no trap', `${mean(B).toFixed(2)} s`);
for (const sk of ['novice', 'pro']) { const a = out[sk + true], b = out[sk + false]; ok(Math.abs(a.top4 / a.n - b.top4 / b.n) <= 0.15, `${sk}: top 4 within 15 points of the same races without them`); ok(a.puts <= b.puts + 0.3 * N, `${sk}: no more put-backs`); }
console.log(`belts: ${f.length ? 'FAIL' : 'PASS'} (${lines - f.length} of ${lines})`); process.exit(process.argv.includes('--gate') && f.length ? 1 : 0);
