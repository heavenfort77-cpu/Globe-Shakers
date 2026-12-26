// b65b gate rule check (owner 2026-12-13 20:47: 8th at 2:44.0, winner 1:22.6; cause: a gate missed by a few mm cost
// ~27 s with no tell, and after a Globe Shake the gate could lie behind the kart). Full races, Jolt, all 8 karts.
// Gates: (1) bot races (6 globes x 3 seeds), all karts: no 25 s gate-timeout put-backs; (2) no missed-gate pick-up of a
// kart within 30 mm of the route line (pick-ups of karts off the route, e.g. landing far off after a Shake, are reported);
// (3) hand-steering player (0.4 s reaction, tests/hand_steer_probe model) over the same 18 races: no 25 s gate-timeout
// put-backs; (4) no gate counted while the kart is more than gateIdxNear route points from it (b65c: a section passing
// close by counted a gate half a lap away). --mutate runs with the old rule (gatePassR 0.03, no pick-up, proportional gate after a Shake; with MUT=near, no route-point nearness; with MUT=passr, a 5 mm counting radius) and must fail.
// Usage (from game/): node tests/gate_rule_test.mjs [--mutate]
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const MUT = process.argv.includes('--mutate');
// the shipped counting radius, taken before any mutation (the on-line pick-up check measures against it)
const PASS_R0 = G.gatePassR;
// b66b: MUT=passr: gates count only within 5 mm, pick-up on: karts that drive through a gate get picked up on the line
if (MUT && process.env.MUT === 'passr') G.gatePassR = 0.005;
else if (MUT && process.env.MUT === 'near') G.gateIdxNear = 1e9;
else if (MUT) { G.gatePassR = 0.03; G.gateMissPast = 1e9; }
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = ['village', 'workshop', 'lny', 'nye', 'ice', 'halloween'], fails = [];
let timeouts = 0, picks = 0, onLine = 0, far = 0, offPass = 0;
// b66b: where each kart was when its route point went past its next gate (distance to the gate's centre). A pick-up is the
// rule's fault only if the kart went past the gate within gatePassR of its centre (it drove through it and was not
// counted). A kart that went past it far off the route (after a Shake landing) and rejoined the line beyond it missed the
// gate: reported, not failed. Seen in b66b: workshop s1, two karts landed 160 mm off, rejoined 36 mm past gate 7.
for (const track of TR) for (let s = 1; s <= 3; s++) {
  const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'pro' });
  race.phys = createDomePhysics(J, race, BOXES[track]);
  const passD = new Float64Array(8).fill(-1);
  while (race.phase !== 'done' && race.t < 300) {
    const lg = race.karts.map((k) => race.t - k.lastGateT), pb = race.putBacks, pm = race.karts.map((k) => k.putMiss), g0 = race.karts.map((k) => k.gate), rg = race.karts.map((k) => k.riG), hop = race.karts.map((k) => k.hop), fix = race.karts.map((k) => k.shakeFix), lay = race.layout;
    const ri0 = race.karts.map((k) => k.ri);
    stepDome(race, { auto: true });
    for (const k of race.karts) { const rt = race.route, L = rt.n, gi = rt.gates[k.gate], mv = (k.ri - ri0[k.i] + L) % L, tg = (gi - ri0[k.i] + L) % L;
      if (k.gate !== g0[k.i]) passD[k.i] = -1; else if (mv > 0 && mv <= 30 && tg > 0 && tg <= mv) passD[k.i] = Math.hypot(k.p[0] - rt.pos[gi * 3], k.p[1] - rt.pos[gi * 3 + 1], k.p[2] - rt.pos[gi * 3 + 2]); }
    for (const k of race.karts) if (k.putMiss && !pm[k.i]) { const rt = race.route, gi = rt.gates[g0[k.i]] * 3, r3 = k.ri * 3; if (Math.hypot(k.p[0] - rt.pos[r3], k.p[1] - rt.pos[r3 + 1], k.p[2] - rt.pos[r3 + 2]) < 0.03) { if (passD[k.i] >= 0 && passD[k.i] <= PASS_R0) onLine++; else offPass++; } if (process.env.V) console.log(`  pick-up ${track} s${s} kart ${k.i} t ${race.t.toFixed(1)} gate ${g0[k.i]}@${rt.gates[g0[k.i]]} riG ${rg[k.i]} ri ${k.ri} gate dist ${(Math.hypot(k.p[0] - rt.pos[gi], k.p[1] - rt.pos[gi + 1], k.p[2] - rt.pos[gi + 2]) * 1000).toFixed(0)} mm, from route ${(Math.hypot(k.p[0] - rt.pos[r3], k.p[1] - rt.pos[r3 + 1], k.p[2] - rt.pos[r3 + 2]) * 1000).toFixed(0)} mm, hop before ${hop[k.i]} n ${rt.n}`); }
    // b101 changed the game on purpose: on the ceiling a gate counts once the kart is past it, however far, so that case is not a fault here
    // (4) a gate counted on the ground in this step (not a ride landing, a Shake switch or the gate set at its landing): the kart must be beside it
    if (race.layout === lay) for (const k of race.karts) if (k.gate !== g0[k.i] && !hop[k.i] && !fix[k.i] && !k.finished) { const rt = race.route, gi = rt.gates[g0[k.i]], L = rt.n, dI = Math.min((k.ri - gi + L) % L, (gi - k.ri + L) % L); if (dI > 40 && !(rt.ceiling && dI === (k.ri - gi + L) % L)) { far++; if (process.env.V) console.log(`  far gate ${track} s${s} kart ${k.i} gate ${g0[k.i]}@${gi} ri ${k.ri}`); } }
    if (race.putBacks > pb) for (const k of race.karts) if (k.putT >= R.putBackTime - 1e-9 && lg[k.i] + R.step > G.gateTimeout) { timeouts++; if (process.env.V) { const rt = race.route, r3 = k.ri * 3, gi = rt.gates[k.gate]; console.log(`  timeout ${track} s${s} kart ${k.i} t ${race.t.toFixed(1)} gate ${k.gate}@${gi} ri ${k.ri} riG ${k.riG} from route ${(Math.hypot(k.p[0] - rt.pos[r3], k.p[1] - rt.pos[r3 + 1], k.p[2] - rt.pos[r3 + 2]) * 1000).toFixed(0)} mm air ${k.air} layout ${race.layout} react ${k.react}`); } }
  }
  picks += race.gateMisses; race.phys.destroy();
}
console.log(`bots: gates counted from more than 40 route points away ${far}`);
console.log(`bots: gate-timeout put-backs ${timeouts}, missed-gate pick-ups ${picks} (on the route line after driving through the gate: ${onLine}; on the line after passing it off the route: ${offPass}) (18 races, all karts)`);
if (timeouts) fails.push(`bots had ${timeouts} gate-timeout put-backs`);
if (onLine) fails.push(`${onLine} pick-ups of karts that drove through their gate on the route line`);
if (far) fails.push(`${far} gates counted from another part of the track`);
// the hand-steering player, run in its own process so its config matches this one
const env = { ...process.env, DELAY: '0.4' }; if (MUT) env.MUTATE_GATES = '1';
const out = execFileSync('node', [new URL('./hand_steer_probe.mjs', import.meta.url).pathname], { env, encoding: 'utf8' });
const last = out.trim().split('\n').at(-1); console.log('hand steer:', last);
const m = /25 s timeout put-backs (\d+)/.exec(last); const hto = m ? +m[1] : -1;
if (hto !== 0) fails.push(`hand-steering player had ${hto} gate-timeout put-backs`);
// b126: the same rules asked directly, one kart set beside a gate and stepped once, on every gate of the six globes, both layouts. The races above
// showed the old rule only through one hand-steered kart that lay stuck for 25 s, and since b125 the Kid lifts such a kart sooner.
let wideN = 0, wideBad = 0, otherN = 0, otherBad = 0, missN = 0, missBad = 0;
for (const track of TR) for (const layout of ['A', 'B']) {
  const race = createDomeRace({ track, layout, seed: 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'pro' });
  race.phys = createDomePhysics(J, race, BOXES[track]);
  while (race.phase !== 'race') stepDome(race, { auto: true });
  const k = race.karts[0], rt = race.route, L = rt.n, V = 0.05;
  // sets the kart at point a of the road, off metres to the side and back metres before it, its place on the route read as ri, driving on
  const put = (g, a, ri, off, back) => {
    const i3 = a * 3, T = [rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]], N = [rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]];
    const S = [N[1] * T[2] - N[2] * T[1], N[2] * T[0] - N[0] * T[2], N[0] * T[1] - N[1] * T[0]];
    for (let c = 0; c < 3; c++) { k.p[c] = k.p0[c] = rt.pos[i3 + c] + S[c] * off - T[c] * back; k.f[c] = T[c]; k.n[c] = N[c]; k.vel[c] = T[c] * V; }
    k.gate = g; k.ri = k.riG = ri; k.putT = 0; k.putMiss = false; k.hop = false; k.air = false; k.slowT = k.stT = 0; k.lastGateT = race.t; race.phys.warp?.(k); k.warp = true;
  };
  for (let g = 1; g < rt.gates.length; g++) {
    const gi = rt.gates[g];
    // (5) crossing the gate 45 mm to the side counts (the old 30 mm rule missed it)
    put(g, gi, (gi - 1 + L) % L, 0.045, 0.0002); stepDome(race, { auto: true });
    // (only where the kart did cross: before the gate's plane at the start of the step, past it after the step, on the ground, within the rule's 60 mm, its place on the
    // road beside the gate; a prop can push it back, and inside a bend the nearest road is a stretch before the gate)
    const q = gi * 3, gx = k.p[0] - rt.pos[q], gy = k.p[1] - rt.pos[q + 1], gz = k.p[2] - rt.pos[q + 2], past = gx * rt.tan[q] + gy * rt.tan[q + 1] + gz * rt.tan[q + 2];
    const from = (k.p0[0] - rt.pos[q]) * rt.tan[q] + (k.p0[1] - rt.pos[q + 1]) * rt.tan[q + 1] + (k.p0[2] - rt.pos[q + 2]) * rt.tan[q + 2];
    const beside = Math.min((k.ri - gi + L) % L, (gi - k.ri + L) % L) <= 40;
    if (process.env.V && k.gate === g) console.log(`  wide ${track} ${layout} g${g}: ${(Math.hypot(gx, gy, gz) * 1000).toFixed(0)} mm, past the plane from ${(from * 1000).toFixed(2)} to ${(past * 1000).toFixed(2)} mm, air ${k.air}, ri-gi ${k.ri - gi}`);
    if (!k.air && from < 0 && past >= 0 && beside && Math.hypot(gx, gy, gz) < PASS_R0 - 0.002) { wideN++; if (k.gate !== (g + 1) % rt.gates.length) wideBad++; }
    // (6) a kart on another part of the road that comes past the gate's spot must not get it
    // (it drives its own road there and crosses the gate's plane the right way; every such spot is taken)
    const at = (i) => { const j = ((i % L) + L) % L * 3, q = gi * 3; return [rt.pos[j] - rt.pos[q], rt.pos[j + 1] - rt.pos[q + 1], rt.pos[j + 2] - rt.pos[q + 2]]; };
    const pl = (v) => v[0] * rt.tan[gi * 3] + v[1] * rt.tan[gi * 3 + 1] + v[2] * rt.tan[gi * 3 + 2];
    for (let i = 0; i < L; i++) {
      const d = Math.min((i - gi + L) % L, (gi - i + L) % L), v = at(i); if (d <= 80 || Math.hypot(v[0], v[1], v[2]) > PASS_R0 - 0.004 || pl(v) >= 0 || pl(at(i + 1)) < 0) continue;
      put(g, i, i, 0, 0); let got = false; for (let n = 0; n < 40 && !got; n++) { stepDome(race, { auto: true }); got = k.gate !== g; }
      otherN++; if (got) otherBad++; if (process.env.V) console.log(`  other road ${track} ${layout} g${g}: ${(Math.hypot(v[0], v[1], v[2]) * 1000).toFixed(0)} mm, given ${got}`);
    }
    // (7) a kart that went by too wide is picked up by the Kid 30 mm on, not after 25 s
    const pa = (gi + Math.ceil(0.04 / rt.step)) % L; put(g, pa, pa, 0, 0); stepDome(race, { auto: true });
    if (!k.air) { missN++; if (!k.putMiss) missBad++; }
  }
  race.phys.destroy();
}
console.log(`direct: gate crossed 45 mm off centre not counted ${wideBad} of ${wideN}; gate counted from another part of the road ${otherBad} of ${otherN}; missed gate not picked up ${missBad} of ${missN}`);
if (wideBad || wideN < 80) fails.push(`${wideBad} of ${wideN} gates crossed 45 mm off centre did not count`);
if (otherBad || otherN < 1) fails.push(`${otherBad} of ${otherN} gates were given to a kart on another part of the road`);
if (missBad || missN < 40) fails.push(`${missBad} of ${missN} missed gates were not picked up`);
for (const f of fails) console.log('FAIL', f);
console.log(`gate rule${MUT ? ' mutation (old rule)' : ''}: ${fails.length ? (MUT ? 'CAUGHT' : 'FAIL') : (MUT ? 'NOT CAUGHT' : 'PASS')} (${7 - fails.length} of 7 pass)`);
process.exitCode = !!fails.length === MUT ? 0 : 1;
