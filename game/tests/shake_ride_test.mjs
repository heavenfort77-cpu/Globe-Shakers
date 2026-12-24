// b97 gate for the Globe Shake's ceiling ride (owner 2026-12-24 05:15 "yes": everyone carried up, races upside down about 5 s,
// drops onto the changed track). Real races, every globe, both layouts, N seeds, one forced shake each at 24-60 s (Jolt on).
// Every kart: on the ceiling (upper globe, y > 0.28) for at least 4 s; on the way down nobody a
// quarter of a gate or more behind comes out in front (closer than that is a tie); flights stay inside the globe and out of the props
// (camgrid; karts whose wait ran out may brush one: at most 6% of flights); nobody finishes in a shake; after it every kart
// races on (all 8 finish). --mutate: DOME.shakeRide off (the old weak pull) must fail.
// Usage (from game/): node tests/shake_ride_test.mjs [N=3] [--mutate]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DOME as G } from '../race_config.js';
import { TRACK_CONFIG as TC } from '../tracks.js';
import { camBlocked } from '../cam_arm.js';
import initJolt from 'jolt-physics/wasm';
if (process.argv.includes('--mutate')) G.shakeRide = false;
const { createDomeRace, stepDome, startShake, progOf } = await import('../dome_sim.js'), { createDomePhysics } = await import('../dome_phys.js'), { tooLate } = await import('../kid_play.js');
const J = await initJolt(), BX = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url))), CG = JSON.parse(readFileSync(new URL('../assets/camgrid.json', import.meta.url))), un = (t) => new Uint16Array(new Uint8Array(gunzipSync(Buffer.from(t, 'base64'))).buffer);
const RO = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'], N = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a))) || 3, fails = [];
const ok = (c, m, i = '') => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : `  [${i}]`)); if (!c) fails.push(m); };
let tot = 0;
for (const track of Object.keys(BX)) {
  const v = CG.globes[track], C = { cell: CG.cell, n: CG.n, low: un(v.low), top: un(v.top) }, a = { karts: 0, up: 0, least: 99, order: 0, jump: 0, flights: 0, prop: 0, propT: 0, out: 0, fin: 0, slow: 0, puts: 0, races: 0, gates: 0, stale: 0 };
  for (const layout of ['A', 'B']) for (let sd = 1; sd <= N; sd++) {
    const race = createDomeRace({ track, layout, seed: 40 + sd, roster: RO.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 3 })) }); race.phys = createDomePhysics(J, race, BX[track]); a.races++;
    if (G.shakeRide && (race.routes.A.sky.stale || race.routes.B.sky.stale)) a.stale++;
    const at = 24 + (sd * 11 + (layout === 'B' ? 5 : 0)) % 36, top = race.karts.map(() => 0), hit = race.karts.map(() => 0); let was = 0, done = false, pb = null;
    while (race.finishedN < 8 && race.t < 200) {
      if (!done && race.t >= at && !race.shake.phase) { if (!tooLate(race)) startShake(race, sd % 8); done = true; race.shake.used = 9; }
      const fin = race.finishedN, m0 = race.karts.map((k) => k.fl.m), ph0 = race.shake.phase; if (ph0 === 2) { pb = race.karts.map((k) => progOf(race, k)); }
      stepDome(race, { auto: true }); const ph = race.shake.phase;
      if (ph && race.finishedN > fin) a.fin++;
      if (ph0 === 2 && ph === 3) { const rt = race.route, q = race.karts.map((k) => progOf(race, k)); let bad = 0; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if (pb[i] - pb[j] > 0.25 && q[i] < q[j]) bad = 1; a.order += bad; }
      race.karts.forEach((k, i) => {
        if (ph === 2 && k.p[1] > 0.28) top[i] += 1 / 60;
        if (k.fl.m || m0[i]) { if (!m0[i]) { a.flights++; hit[i] = 0; } if (Math.hypot(k.p[0], k.p[1] - TC.domeLift, k.p[2]) > TC.globeR + 0.001) a.out++; if (k.fl.m && k.fl.t > 0.15 && k.fl.t < k.fl.T - 0.15 && camBlocked(C, k.p[0], k.p[1], k.p[2])) { a.propT++; if (!hit[i]) { hit[i] = 1; a.prop++; } } }
      });
      if (was && !ph) race.karts.forEach((k, i) => { a.karts++; if (top[i] >= 4) a.up++; a.least = Math.min(a.least, top[i]); });
      if (ph === 1 && was !== 1) top.fill(0); was = ph;
    }
    if (race.finishedN < 8) a.slow++; a.puts += race.putBacks; race.phys.destroy();
  }
  console.log(`INFO ${track}: ${a.karts} kart rides, on the ceiling at least ${a.least.toFixed(1)} s; ${a.prop} of ${a.flights} flights brush a prop (${(a.propT / 60).toFixed(1)} s in all); put-backs ${(a.puts / a.races).toFixed(1)} a race`); tot += a.karts;
  ok(a.karts >= a.races * 4 && a.up === a.karts, `${track}: every kart races on the ceiling for 4 s or more`, `${a.up} of ${a.karts}, least ${a.least.toFixed(1)} s`);
  ok(a.order === 0, `${track}: the running order is kept on the way down`, `${a.order} of ${a.races} changed`);
  ok(a.out === 0, `${track}: flights stay inside the globe`, a.out); ok(a.stale === 0, `${track}: sky_picks.js fits the routes`, a.stale);
  ok(a.prop <= a.flights * 0.06, `${track}: flights clear of props (at most 6% brush one)`, `${a.prop} of ${a.flights}`);
  ok(a.fin === 0 && a.slow === 0, `${track}: nobody finishes in a shake, all 8 finish after it`, `${a.fin} / ${a.slow}`);
}
console.log(`shake ride: ${fails.length ? 'FAIL' : 'PASS'} (${fails.length} failing, ${tot} kart rides)`); process.exit(fails.length ? 1 : 0);
