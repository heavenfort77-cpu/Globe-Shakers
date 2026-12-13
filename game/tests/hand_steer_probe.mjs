// b65b probe (owner 2026-12-13 20:47: 8th, 2:44.0 vs winner 1:22.6). A hand-steering player model: aims at the route
// LOOK m (+ speed x aiLookSpeed, as the rivals) ahead, steers from what it saw DELAY s ago, no GRIP or BOOST. Logs missed gates (crossed the gate's plane more
// than the gate radius away), put-backs from the 25 s no-gate timeout, and time behind the winner.
// Usage (from game/): [KNOCK=0] [SIGN=-1] DELAY=0.25 LOOK=0.05 node tests/hand_steer_probe.mjs [tracks] [seeds]
import { readFileSync, writeFileSync } from 'node:fs';
const HITLOG = [];
process.on('exit', () => { if (process.env.HITS) writeFileSync(process.env.HITS, JSON.stringify(HITLOG)); });
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
if (process.env.KNOCK === '0') G.knockOn = false;
if (process.env.MUTATE_GATES) { G.gatePassR = 0.03; G.gateMissPast = 1e9; G.gateShakeFix = false; }
const DELAY = +(process.env.DELAY ?? 0.25), LOOK = +(process.env.LOOK ?? G.aiLook), SIGN = +(process.env.SIGN ?? 1), GAIN = +(process.env.GAIN ?? 2.5);
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (process.argv[2] || 'village,workshop,lny,nye,ice,halloween').split(','), SEEDS = +(process.argv[3] || 3);
let misses = 0, gatePB = 0, races = 0, rescues = 0; const behind = [], missDist = [];
for (const track of TR) for (let s = 1; s <= SEEDS; s++) {
  const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 0 })), playerSkill: 'fair' });
  race.phys = createDomePhysics(J, race, BOXES[track]); races++;
  const p = race.karts[race.player], hist = [], trace = [], nD = Math.round(DELAY / R.step);
  let myMiss = 0;
  while (race.phase !== 'done' && race.t < 400) {
    const rt = race.route;
    // what the player sees now: the route point LOOK ahead of the nearest point, as an angle off the heading
    const sp = Math.hypot(p.vel[0], p.vel[1], p.vel[2]), ahead = Math.max(1, Math.floor((LOOK + sp * G.aiLookSpeed) / rt.step)), t3 = ((p.ri + ahead) % rt.n) * 3;
    const dx = rt.pos[t3] - p.p[0], dy = rt.pos[t3 + 1] - p.p[1], dz = rt.pos[t3 + 2] - p.p[2], n = p.n, f = p.f;
    const lx = n[1] * f[2] - n[2] * f[1], ly = n[2] * f[0] - n[0] * f[2], lz = n[0] * f[1] - n[1] * f[0];
    const ang = Math.atan2(dx * lx + dy * ly + dz * lz, dx * f[0] + dy * f[1] + dz * f[2]);
    hist.push(Math.max(-1, Math.min(1, SIGN * ang * GAIN)));
    const steer = hist.length > nD ? hist[hist.length - 1 - nD] : 0;
    const miss0 = p.putMiss, g0 = p.gate, hop0 = p.hop, put0 = p.putT, gi = rt.gates[p.gate] * 3, pb = race.putBacks, since = race.t - p.lastGateT;
    const a = (p.p[0] - rt.pos[gi]) * rt.tan[gi] + (p.p[1] - rt.pos[gi + 1]) * rt.tan[gi + 1] + (p.p[2] - rt.pos[gi + 2]) * rt.tan[gi + 2];
    if (process.env.V === '2') { trace.push(`${race.t.toFixed(2)} ri ${p.ri} riG ${p.riG} gate ${p.gate}@${rt.gates[p.gate]} hop ${p.hop} air ${p.air} put ${p.putT.toFixed(2)} d ${(Math.hypot(p.p[0] - rt.pos[rt.gates[p.gate] * 3], p.p[1] - rt.pos[rt.gates[p.gate] * 3 + 1], p.p[2] - rt.pos[rt.gates[p.gate] * 3 + 2]) * 1000).toFixed(0)} n ${rt.n} lay ${race.layout} sh ${race.shake.phase}`); if (trace.length > +(process.env.TL || 14)) trace.shift(); }
    const ph0 = p.propHits;
    stepDome(race, { auto: false, steer, go: 1, surf: false, leap: false, grip: false });
    // b68: HITS=file writes every prop hit of the player (track, layout, route point, x, z) for hit maps
    if (process.env.HITS && p.propHits > ph0) HITLOG.push([track, race.layout, p.propHitRi, +p.propHitX.toFixed(4), +p.propHitZ.toFixed(4)]);
    const b = (p.p[0] - rt.pos[gi]) * rt.tan[gi] + (p.p[1] - rt.pos[gi + 1]) * rt.tan[gi + 1] + (p.p[2] - rt.pos[gi + 2]) * rt.tan[gi + 2];
    const d = Math.hypot(p.p[0] - rt.pos[gi], p.p[1] - rt.pos[gi + 1], p.p[2] - rt.pos[gi + 2]);
    if (p.gate === g0 && !p.finished && !p.hop && p.putT <= 0 && a < 0 && b >= 0 && d < 0.15) { myMiss++; missDist.push(d * 1000); if (process.env.V) console.log(`  miss t ${race.t.toFixed(1)} gate ${g0} d ${(d * 1000).toFixed(0)} mm hop0 ${hop0} put0 ${put0.toFixed(2)} shake ${race.shake.phase} layout ${race.layout} air ${p.air}`); }
    if (p.putMiss && !miss0 && process.env.V === '2') { console.log(`== ${track} s${s}`); console.log(trace.join('\n')); }
    if (p.putMiss && !miss0) { rescues++; if (process.env.V) { const r3 = p.ri * 3; console.log(`  rescue t ${race.t.toFixed(1)} gate ${g0} gate dist ${(d * 1000).toFixed(0)} mm, from route ${(Math.hypot(p.p[0] - rt.pos[r3], p.p[1] - rt.pos[r3 + 1], p.p[2] - rt.pos[r3 + 2]) * 1000).toFixed(0)} mm, air ${p.air} riG-gate ${((rt.gates[g0] - p.riG + rt.n) % rt.n)} ri-gate ${((p.ri - rt.gates[g0] + rt.n) % rt.n)}`); } }
    if (race.putBacks > pb && p.putT > 0 && since + R.step > G.gateTimeout) { gatePB++; if (process.env.V) console.log(`  timeout t ${race.t.toFixed(1)} gate ${p.gate} shake ${race.shake.phase}`); }
  }
  misses += myMiss;
  const win = Math.min(...race.karts.filter((k) => k.finished).map((k) => k.finishT));
  behind.push((p.finished ? p.finishT : race.t) - win);
  console.log(`${track} s${s}: place ${p.place}${p.finished ? '' : ' (not finished)'}, behind winner ${behind.at(-1).toFixed(1)} s, gate misses ${myMiss}, falls ${p.falls}, prop hits ${p.propHits}`);
  race.phys.destroy();
}
const q = (a, x) => [...a].sort((u, v) => u - v)[Math.floor(a.length * x)] ?? 0;
console.log(`gate rescues (Kid set the player down before a missed gate): ${rescues}`);
console.log(`delay ${DELAY} s look ${LOOK} knock ${G.knockOn}: gate misses ${misses} in ${races} races (crossed ${q(missDist, 0.5).toFixed(0)} mm from centre median, gate counts within ${(G.gatePassR * 1000).toFixed(0)} mm); 25 s timeout put-backs ${gatePB}; behind winner median ${q(behind, 0.5).toFixed(1)} s, worst ${q(behind, 0.99).toFixed(1)} s`);
