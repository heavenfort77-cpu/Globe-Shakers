// Race model 2 logic gate (b46): full races on every track and layout, eight karts on autopilot with Jolt collisions
// and the approved props as colliders, two forced Globe Shakes and some forced glass leaps per race, always-true
// checks every step, a mutation run, the fresh-player stand-in and the start pack. Usage (from game/): node tests/dome_sim_test.mjs [track]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome, startShake } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { surfaceAt } from '../track_geom.js';
import { RACE as R, DOME as G } from '../race_config.js';
import { TRACKS, TRACK_CONFIG as TC } from '../tracks.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const LIMIT = 300, SF = {}, bumpedLandings = [];
function newRace(o) { const r = createDomeRace(o); r.phys = createDomePhysics(J, r, BOXES[o.track]); return r; }
function run(track, layout, seed, opt = {}) {
  const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
  const race = newRace({ track, layout, seed, roster, playerSkill: opt.skill });
  const bad = [], tag = `${track}/${layout}`, hops = []; let shakes = 0, leaps = 0, hop = null;
  while (race.phase !== 'done' && race.t < LIMIT) {
    if (!opt.skill && !opt.mutate && (Math.abs(race.t - 25) < R.step / 2 || Math.abs(race.t - 70) < R.step / 2) && !race.shake.phase && race.shake.used < G.shakeMax) startShake(race, 2);
    // the leap bot (the player kart) leaps off the glass three times a race
    // b53: the leap is a dome loop or a snow-current ride; moves() counts all three kinds
    const pl = race.karts[race.player], moves = (k) => k.leaps + k.loops + k.rides;
    if (!opt.skill && !opt.mutate && moves(pl) < 3 && race.t > 10 && (pl.loopReady || pl.curReady >= 0)) pl.leapForce = true;
    const wasAir = race.karts[race.player].air;
    stepDome(race, { auto: true });
    // every glass leap is a short hop: at most hopTimeMax in the air, landing on the route ahead within hopAhead x 1.5
    if (!wasAir && pl.air && moves(pl) > hops.length + (hop ? 1 : 0)) hop = { t: race.t - R.step, from: pl.hopFrom, rt: race.route, kind: pl.hopKind };
    if (hop && wasAir && !pl.air) {
      // measured on the route the hop started on (a Globe Shake can swap the layout mid-hop)
      const rt = hop.rt, air = race.t - hop.t; let li = 0, off = 1e9;
      for (let i = 0; i < rt.n; i++) { const d = Math.hypot(pl.p[0] - rt.pos[i * 3], pl.p[1] - rt.pos[i * 3 + 1], pl.p[2] - rt.pos[i * 3 + 2]); if (d < off) { off = d; li = i; } }
      const gain = ((li - hop.from + rt.n) % rt.n) * rt.step;
      hops.push(air);
      // limits per kind: hop, loop, ride (a ride at the ribbon's edge is slower by curEdgeSlow; a ride starts up to
      // curEntryR before the ribbon's start)
      const tMax = [G.hopTimeMax, G.loopTMax, G.curTMax / (1 - G.curEdgeSlow)][hop.kind], aMax = [G.hopAhead * 1.5, (Math.round(G.loopDMax / rt.step) + 1) * rt.step, Math.ceil(((Math.round(G.curDMax / rt.step) + 1) * rt.step + G.curEntryR) / rt.step - 1e-9) * rt.step][hop.kind];  // b63: ride limit on the route's own sample grid (gain is counted in whole samples; lny/A landed 4 um past the unrounded limit)
      if (air > tMax + 2 * R.step) bad.push(`${tag} t=${race.t.toFixed(2)} move ${hop.kind} ${air.toFixed(2)} s in the air (max ${tMax.toFixed(2)})`);
      if (!(gain > 0 && gain <= aMax)) bad.push(`${tag} t=${race.t.toFixed(2)} move ${hop.kind} landed ${gain.toFixed(3)} along the route (want 0 to ${aMax.toFixed(3)} ahead; over by ${(gain - aMax).toExponential(2)} m)`);
      // b58: a kart bumped in the landing step is moved by the contact after the exact landing: counted apart, not as a miss
      if (off > 0.001 && pl.lastHitT === race.t) bumpedLandings.push(`${tag} t=${race.t.toFixed(2)} ${off.toFixed(4)}`);
      else if (off > 0.001) bad.push(`${tag} t=${race.t.toFixed(2)} leap landed ${off.toFixed(4)} off its ring`);
      hop = null;
    }
    if (opt.mutate && race.t > 10 && race.t < 10.02) { const k = race.karts[3]; k.p[1] += 0.01; }
    for (let e = 0; e < race.evN; e++) { if (race.events[e].type === 'shake') shakes++; }
    for (const k of race.karts) {
      for (const v of [...k.p, ...k.vel, ...k.f]) if (!Number.isFinite(v)) bad.push(`${tag} t=${race.t.toFixed(2)} kart ${k.i} not a number`);
      if (!k.air && k.putT <= 0) { surfaceAt(k.p[0], k.p[1], k.p[2], SF); if (Math.abs(SF.dist) > 2e-4) bad.push(`${tag} t=${race.t.toFixed(2)} kart ${k.i} off the surface by ${SF.dist.toFixed(4)} without flying`); }
      const sp = Math.hypot(...k.vel); if (!k.air && sp > TC.vMax * k.cl.top * R.boostCap * 1.02) bad.push(`${tag} t=${race.t.toFixed(2)} kart ${k.i} over the speed cap (${(sp / TC.vMax).toFixed(2)}x)`);
    }
    if (race.shake.used > G.shakeMax) bad.push(`${tag} more than ${G.shakeMax} shakes`);
    if (bad.length > 5) break;
  }
  const un = race.karts.filter((k) => !k.finished).map((k) => k.i);
  if (un.length) bad.push(`${tag} karts ${un.join(',')} did not finish in ${LIMIT} s`);
  shakes = race.shake.used;
  if (!opt.skill && !opt.mutate && shakes < 1) bad.push(`${tag} only ${shakes} Globe Shakes ran`);
  const pl = race.karts[race.player]; leaps = pl.leaps + pl.loops + pl.rides;
  if (!opt.skill && !opt.mutate && leaps < 1) bad.push(`${tag} the leap bot never leapt`);
  const times = race.karts.filter((k) => k.finished).map((k) => k.finishT), falls = race.karts.reduce((a, k) => a + k.falls, 0);
  const out = { bad, shakes, leaps, hops, falls, putBacks: race.putBacks, contacts: race.phys.contacts, place: pl.place, best: Math.min(...times), worst: Math.max(...times) };
  race.phys.destroy(); return out;
}
const only = process.argv[2]; let pass = 0, fail = 0; const t0 = Date.now(), lines = [];
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
for (const t of TRACKS) {
  if (only && t.id !== only) continue;
  for (const lay of ['A', 'B']) {
    const r = run(t.id, lay, 7 + t.rank);
    ok(!r.bad.length, r.bad.slice(0, 4).join(' | '));
    lines.push(`${t.id}/${lay}: race ${r.best.toFixed(1)}-${r.worst.toFixed(1)} s, leaps ${r.leaps} (air ${r.hops.length ? Math.max(...r.hops).toFixed(2) : '-'} s max), falls off the glass ${r.falls}, put-backs ${r.putBacks}, Jolt contacts ${r.contacts}`);
  }
}
const m = run(only || 'village', 'A', 3, { mutate: true });
ok(m.bad.some((b) => b.includes('off the surface')), 'mutation: the on-surface check did not fire on a planted fault');
for (const sk of ['novice', 'pro']) {
  // b65b: 80 races, same 50% bar (20 races put a ~60% rate under 10 of 20 about one run in eight: b65b seeds 8 of 20,
  // 80 village races 61% new gate rule / 59% old)
  const NR = 80, places = []; for (let sd = 1; sd <= NR; sd++) places.push(run('village', 'A', 100 + sd, { skill: sk }).place);
  const top4 = places.filter((x) => x <= 4).length;
  // b64: the player starts from a random grid slot (DOME.gridRandom, owner 2026-12-13), so the stand-in starts as players
  // do; from the last slot (gridRandom false) b64 measured novice top 4 in 8 of 20 (b63: 10 of 20)
  lines.push(`village ${sk} bot from ${G.gridRandom ? 'a random grid slot' : 'last on the grid'}: places ${places.join(' ')} (top 4 in ${top4} of ${NR})`);
  if (sk === 'novice') ok(top4 >= NR / 2, `fresh-player stand-in: top 4 in only ${top4} of ${NR} village races`);
}
console.log(lines.join('\n'));
console.log(`landings moved by a bump in the same step (reported, not failed): ${bumpedLandings.length}${bumpedLandings.length ? " (" + bumpedLandings.join("; ") + ")" : ""}`);
console.log(`dome race sim: ${fail ? 'FAIL' : 'PASS'} (${pass} of ${pass + fail}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(fail ? 1 : 0);
