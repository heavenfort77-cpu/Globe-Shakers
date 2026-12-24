// b108 the ice palace's bare ice: karts slide on it, GRIP bites, most stay on the road, it is no trap (time, put-backs), and the
// balance holds (same seeds with and without).
// Usage (from game/): node tests/ice_test.mjs [N=60] [--gate] [--mutate]   --mutate: the ice holds like road (must fail)
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { SET_PIECE } from '../race_config.js';
import { ROAD_HALF, latAt } from '../road_shape.js';
import initJolt from 'jolt-physics/wasm';
const F = SET_PIECE.ice, MUT = process.argv.includes('--mutate'), N = Number(process.argv[2]) || 60; if (MUT) F.hold = 1;
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], out = {};
let lines = 0; const f = [], ok = (c, m, d = '') => { lines++; console.log((c ? 'PASS ' : 'FAIL ') + m + (d ? '  [' + d + ']' : '')); if (!c) f.push(m); };
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
for (const on of [true, false]) for (const skill of ['novice', 'pro']) {
  const a = out[skill + on] = { n: 0, top4: 0, win: 0, puts: 0, time: 0, slide: [[], []], off: [[], []], dur: [[], []], grip: [] };
  for (let sd = 1; sd <= N; sd++) {
    const r = createDomeRace({ track: 'ice', layout: sd % 2 ? 'A' : 'B', seed: 1000 + sd, playerSkill: skill, setPiece: on, roster: ROSTER.map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 })) });
    r.phys = createDomePhysics(J, r, BOXES.ice); const me = r.karts[r.player], P = r.karts.map(() => null);
    // the same stretches of road with and without the ice
    const at = Object.fromEntries(['A', 'B'].map((L) => [L, F.at.map((q) => { const rt = r.routes[L]; let b = 0, bd = 9; for (let i = 0; i < rt.n; i++) { const d = Math.hypot(rt.pos[i * 3] - q[0], rt.pos[i * 3 + 2] - q[1]); if (d < bd) { bd = d; b = i; } } return b; })]));
    while (!me.finished && r.t < 300) {
      stepDome(r, { auto: true }); const rt = r.route, w = Math.round(F.len / rt.step);
      r.karts.forEach((k, i) => {
        const q = rt.ceiling || k.air || k.hop || k.fl.m || k.putT > 0 ? -2 : at[r.layout].findIndex((s) => (k.ri - s + rt.n) % rt.n <= w), who = i === r.player ? 0 : 1;
        if (P[i] && (q !== P[i].q)) { if (q === -1 && P[i].t0 < r.t - 0.5) { a.slide[who].push(P[i].v); a.off[who].push(P[i].lat > ROAD_HALF + 0.002 ? 1 : 0); a.dur[who].push(r.t - P[i].t0); if (who) a.grip.push(P[i].g / P[i].n); } P[i] = null; }
        if (q < 0) return; if (!P[i]) { if ((k.ri - at[r.layout][q] + rt.n) % rt.n > 6) return; P[i] = { q, t0: r.t, v: 0, lat: 0, g: 0, n: 0 }; }
        const p = P[i], l = [k.n[1] * k.f[2] - k.n[2] * k.f[1], k.n[2] * k.f[0] - k.n[0] * k.f[2], k.n[0] * k.f[1] - k.n[1] * k.f[0]];
        p.v = Math.max(p.v, Math.abs(k.vel[0] * l[0] + k.vel[1] * l[1] + k.vel[2] * l[2]) / Math.hypot(...k.vel)); p.lat = Math.max(p.lat, Math.abs(latAt(rt, k.ri, ...k.p))); p.n++; if (k.gripIn) p.g++;
      });
    }
    a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.puts += r.putBacks; a.time += r.t; r.phys.destroy();
  }
  console.log(`ice ${skill} ${on ? 'ICE ' : 'road'} top4 ${(a.top4 / a.n * 100).toFixed(0)}% win ${(a.win / a.n * 100).toFixed(0)}% race ${(a.time / a.n).toFixed(1)} s putbacks ${(a.puts / a.n).toFixed(2)} | on the sheets, player / rivals: slide ${a.slide.map((x) => mean(x).toFixed(2)).join(' / ')}, left the road ${a.off.map((x) => (mean(x) * 100).toFixed(0) + '%').join(' / ')}, ${a.dur.map((x) => mean(x).toFixed(2)).join(' / ')} s, rivals GRIP ${(mean(a.grip) * 100).toFixed(0)}% of it (${a.dur[0].length + a.dur[1].length} passes)`);
}
const no = out.novicetrue, nr = out.novicefalse, pr = out.protrue;
ok(mean(no.slide[0]) >= 1.5 * mean(nr.slide[0]), 'without GRIP a kart slides clearly more than on the road', `${mean(no.slide[0]).toFixed(2)} against ${mean(nr.slide[0]).toFixed(2)} of its speed`);
ok(mean(pr.off[0]) <= mean(no.off[0]), 'a player who uses GRIP leaves the road no more often than one who does not', `${(mean(pr.off[0]) * 100).toFixed(0)}% against ${(mean(no.off[0]) * 100).toFixed(0)}%`);
ok(mean(no.off[0]) <= 0.6, 'without GRIP at least 4 passes in 10 stay on the road', `${(100 - mean(no.off[0]) * 100).toFixed(0)}%`);
ok(mean(pr.off[1]) <= 0.4, 'rivals stay on the road in at least 6 passes of 10', `${(100 - mean(pr.off[1]) * 100).toFixed(0)}%`);
ok(mean(no.dur[0]) <= 1.25 * mean(nr.dur[0]), 'no trap: a pass takes at most a quarter longer than on the road', `${mean(no.dur[0]).toFixed(2)} s against ${mean(nr.dur[0]).toFixed(2)} s`);
for (const sk of ['novice', 'pro']) { const a = out[sk + true], b = out[sk + false]; ok(Math.abs(a.top4 / a.n - b.top4 / b.n) <= 0.15, `${sk}: top 4 within 15 points of the same races without it`); ok(a.puts <= b.puts + 0.3 * N, `${sk}: no more put-backs`); }
console.log(`ice: ${f.length ? 'FAIL' : 'PASS'} (${lines - f.length} of ${lines})`); process.exit(process.argv.includes('--gate') && f.length ? 1 : 0);
