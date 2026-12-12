// Race logic gate: full races on every track and layout with all eight karts on autopilot, at top logic speed,
// with always-true checks every step. A mutation run proves the checks fire. Usage (from game/): node tests/race_sim_test.mjs [track]
import { createRace, step, frame } from '../race_sim.js';
import { createPhysics } from '../physics.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
// every race here runs with Jolt collisions, as in the page
function newRace(o) { const r = createRace(o); r.phys = createPhysics(J, r); return r; }
let contactsAll = 0, railCatchAll = 0;
import { RACE as R } from '../race_config.js';
import { TRACKS, TRACK_CONFIG as TC } from '../tracks.js';
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const LIMIT = 240;
function run(track, layout, seed, mutate, playerSkill) {
  const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
  const race = newRace({ track, layout, seed, roster, playerSkill });
  const inp = { auto: true }, bad = [], lastProg = race.karts.map(() => -2), lastT = race.karts.map(() => 0);
  let falls = 0, hits = 0, shakes = 0;
  while (race.phase !== 'done' && race.t < LIMIT) {
    step(race, inp);
    if (mutate && race.t > 10 && race.t < 10.1) race.karts[3].d = 1;
    // every race gets one Globe Shake at 25 s and one at 70 s (given to a rival, who uses it at once), so the ceiling run is always tested
    if (!mutate && !playerSkill && (Math.abs(race.t - 25) < R.step / 2 || Math.abs(race.t - 70) < R.step / 2)) race.karts[2].item = 'shake';
    for (let e = 0; e < race.evN; e++) { const t = race.events[e].type; if (t === 'shake') shakes++; }
    for (const k of race.karts) {
      if (k.putT > 0 && k.putT > R.putBackTime - R.step * 1.5) falls++;
      if (k.spinT > 0 && k.spinT > R.hitSpin * (k.ve.recover || 1) - R.step * 1.5) hits++;
      for (const v of [k.s, k.d, k.v, k.psi, k.hz]) if (!Number.isFinite(v)) bad.push(`${track}/${layout} t=${race.t.toFixed(2)} kart ${k.i} not a number`);
      if (Math.abs(k.d) > race.tr.H + R.edgeMargin + 1e-6 && k.putT <= 0 && !k.air) bad.push(`${track}/${layout} t=${race.t.toFixed(2)} kart ${k.i} off the road without a put-back (d ${k.d.toFixed(4)})`);
      if (k.v > TC.vMax * k.cl.top * R.boostCap + 1e-6) bad.push(`${track}/${layout} kart ${k.i} over the speed cap`);
      const p = k.lap + k.s / race.tr.L;
      if (race.phase === 'race' && race.shake.phase !== 2 && !k.finished) { if (p > lastProg[k.i] + 0.02) { lastProg[k.i] = p; lastT[k.i] = race.t; } else if (race.t - lastT[k.i] > 12) { bad.push(`${track}/${layout} kart ${k.i} stuck from t=${lastT[k.i].toFixed(1)}`); lastT[k.i] = race.t; } }
    }
    if (race.shake.used > R.shakeMax) bad.push(`${track}/${layout} more than ${R.shakeMax} shakes`);
    if (bad.length > 5) break;
  }
  const unfinished = race.karts.filter((k) => !k.finished).map((k) => k.i);
  if (unfinished.length) bad.push(`${track}/${layout} karts ${unfinished.join(',')} did not finish in ${LIMIT} s`);
  const times = race.karts.filter((k) => k.finished).map((k) => k.finishT);
  contactsAll += race.phys.contacts; railCatchAll += race.railCatch; race.phys.destroy();
  if (!mutate && !playerSkill && shakes < 2) bad.push(`${track}/${layout} only ${shakes} Globe Shakes ran`);
  return { bad, falls, hits, shakes, place: race.karts[race.player].place, best: Math.min(...times), worst: Math.max(...times), steps: race.stepN };
}
const only = process.argv[2];
let pass = 0, fail = 0; const t0 = Date.now(), lines = [];
for (const t of TRACKS) {
  if (only && t.id !== only) continue;
  for (const lay of ['A', 'B']) {
    const r = run(t.id, lay, 7 + t.rank);
    if (r.bad.length) { fail++; r.bad.slice(0, 5).forEach((b) => console.log('FAIL ' + b)); } else pass++;
    lines.push(`${t.id}/${lay}: race ${r.best.toFixed(1)}-${r.worst.toFixed(1)} s (${(r.best / R.laps).toFixed(1)} s a lap), falls ${r.falls}, hits ${r.hits}, shakes ${r.shakes}`);
  }
}
const m = run(only || 'village', 'A', 3, true);
// fresh-player stand-in (GDD 14: a fresh player can finish top 4 in the village): a wobbling, non-drifting, item-less bot
// starting last, twenty races; the gate wants a top-4 finish in at least half of them. A 'fair' bot sweep is reported.
for (const sk of ['novice', 'fair', 'pro']) {
  const places = []; for (let sd = 1; sd <= 20; sd++) places.push(run('village', 'A', 100 + sd, false, sk).place);
  const top4 = places.filter((x) => x <= 4).length;
  lines.push(`village ${sk} bot from last on the grid: places ${places.join(' ')} (top 4 in ${top4} of 20)`);
  if (sk === 'novice') { if (top4 >= 10) pass++; else { fail++; console.log(`FAIL fresh-player stand-in: top 4 in only ${top4} of 20 village races`); } }
}
if (m.bad.some((b) => b.includes('without a put-back'))) pass++; else { fail++; console.log('FAIL mutation: the off-road check did not fire on a planted fault'); }
// start pack (batch 44, owner: "they bundle and jam themselves at the start"): over the first 20 s after GO, kart boxes
// (4.6 x 6.4 mm) must not be drawn inside each other, and the pack must not queue in one lane (before the fix: 7.4-8.0
// nose-to-tail pairs and 0.30-0.43 overlapping pairs per step; after: 4.2-4.7 and 0.00-0.01)
const BOX_HW = 0.0046 / 2, BOX_HL = 0.0064 / 2; // the kart boxes race.js draws (bodyGeo), independent of the sim's own values
// overlap is measured on the real 3D boxes: each kart's rectangle on the road plane (left and forward axes from its
// heading), separating-axis test with a 0.1 mm tolerance. Queueing is still counted in track terms (same lane, close behind).
const fr = { P: { x: 0, y: 0, z: 0 }, N: { x: 0, y: 0, z: 0 }, T: { x: 0, y: 0, z: 0 } };
function box(race, k) {
  frame(race.tr, k.s, k.d, k.hz, fr.P, fr.N, fr.T); const { P, N, T } = fr, c = Math.cos(k.psi), sn = Math.sin(k.psi);
  const B = [N.y * T.z - N.z * T.y, N.z * T.x - N.x * T.z, N.x * T.y - N.y * T.x], F = [T.x * c + B[0] * sn, T.y * c + B[1] * sn, T.z * c + B[2] * sn];
  const L = [N.y * F[2] - N.z * F[1], N.z * F[0] - N.x * F[2], N.x * F[1] - N.y * F[0]];
  return { c: [P.x, P.y, P.z], L, F };
}
function overlap3d(a, b) {
  const d = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  for (const ax of [a.L, a.F, b.L, b.F]) {
    const ra = BOX_HW * Math.abs(dot(a.L, ax)) + BOX_HL * Math.abs(dot(a.F, ax)), rb = BOX_HW * Math.abs(dot(b.L, ax)) + BOX_HL * Math.abs(dot(b.F, ax));
    if (Math.abs(dot(d, ax)) > ra + rb - 1e-4) return false;
  }
  return Math.abs(d[0] * 0 + 1) > 0 && Math.hypot(...d) < 0.02;
}
for (const seed of [1, 2, 3]) {
  const race = newRace({ track: 'village', seed, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })) });
  let overlap = 0, queue = 0, n = 0;
  while (race.t < 20) { step(race, { auto: true }); if (race.t <= 0) continue; n++;
    const bx = race.karts.map((k) => box(race, k));
    for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { const A = race.karts[a], B = race.karts[b], g = Math.abs(A.s - B.s), dd = Math.abs(A.d - B.d);
      if (A.putT <= 0 && B.putT <= 0 && A.air === B.air && overlap3d(bx[a], bx[b])) overlap++; else if (g < 6 * BOX_HL && dd < 2 * BOX_HW) queue++; } }
  const ov = overlap / n, qu = queue / n;
  race.phys.destroy();
  lines.push(`start pack seed ${seed}: overlapping ${ov.toFixed(2)}, nose-to-tail ${qu.toFixed(2)} pairs per step`);
  if (ov <= 0.05 && qu <= 6) pass++; else { fail++; console.log(`FAIL start pack seed ${seed}: overlapping ${ov.toFixed(2)} (max 0.05), nose-to-tail ${qu.toFixed(2)} (max 6)`); }
}
// Jolt must actually be solving contacts, and its rails must hold karts nearly always (the edge backstop is rare)
lines.push(`jolt: ${contactsAll} kart contact-steps, rail backstop caught ${railCatchAll}`);
if (contactsAll > 1000) pass++; else { fail++; console.log(`FAIL jolt solved only ${contactsAll} contact-steps`); }
if (railCatchAll <= contactsAll * 0.02) pass++; else { fail++; console.log(`FAIL rail backstop caught ${railCatchAll} (Jolt rails should hold)`); }
console.log(lines.join('\n'));
console.log(`race sim: ${fail ? 'FAIL' : 'PASS'} (${pass} of ${pass + fail}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(fail ? 1 : 0);
