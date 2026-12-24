// b97: where a kart can leave the road for the ceiling and land again without passing through a prop, and with the chase
// camera clear too. For every globe, layout and route point: the game's own flight (shake_ride.js), three lines across the
// road, run through the prop grid (assets/camgrid.json). Writes sky_picks.js as runs (count and way: a straight, b.. out
// sideways first, . none) with the route's sample count; the game treats a stale list as all open and tests/shake_ride_test.mjs fails.
// Usage (from game/): node tools/sky_picks.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SKY_PICKS } from '../sky_picks.js';
import { createDomeRace } from '../dome_sim.js';
import { createFlight, setFlight, flightAt, ceilingTwin, WAYS } from '../shake_ride.js';
import { camBlocked } from '../cam_arm.js';
import { RACE as R, DOME as G } from '../race_config.js';
import { WALL } from '../track_geom.js';
import { TRACK_CONFIG as TC } from '../tracks.js';
SKY_PICKS.making = true;
const CG = JSON.parse(readFileSync(new URL('../assets/camgrid.json', import.meta.url))), out = {}, un = (t) => new Uint16Array(new Uint8Array(gunzipSync(Buffer.from(t, 'base64'))).buffer);
const p = [0, 0, 0], n = [0, 0, 0], f = [0, 0, 0], fl = createFlight(); let line = '';
for (const [id, v] of Object.entries(CG.globes)) {
  const C = { cell: CG.cell, n: CG.n, low: un(v.low), top: un(v.top) }; out[id] = {};
  for (const lay of ['A', 'B']) {
    const race = createDomeRace({ track: id, layout: lay, seed: 1, roster: [{ driver: 'santa', vehicle: 'sleigh', player: true }] }), rt = race.routes[lay], ce = ceilingTwin(rt), N = rt.n, ahead = (T, r) => Math.round(R.vMaxRef * T / r.step), res = {};
    for (const [key, m, T] of [['up', 1, G.shakeUp], ['down', 2, G.shakeDown]]) {
      const ok = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        const from = m === 1 ? rt : ce, to = m === 1 ? ce : rt, a = m === 1 ? i : (i - ahead(T, rt) + N) % N, b = m === 1 ? (i + ahead(T, rt)) % N : i, a3 = a * 3, P = [0, 1, 2].map((k) => from.pos[a3 + k]), Q = [0, 1, 2].map((k) => from.nrm[a3 + k]), F = [0, 1, 2].map((k) => from.tan[a3 + k]);
        const X = [Q[1] * F[2] - Q[2] * F[1], Q[2] * F[0] - Q[0] * F[2], Q[0] * F[1] - Q[1] * F[0]], glass = rt.s[i] > WALL.sFloor;
        for (let w = 1; w < (glass ? 2 : WAYS.length) && !ok[i]; w++) {
          let bad = 0;
          for (const lat of [-0.007, 0, 0.007]) {
            if (bad) break; setFlight(fl, m, T, P.map((x, k) => x + X[k] * lat), Q, F, to, b, lat, glass, w);
            for (let q = 1; q < 60 && !bad; q++) {
              flightAt(fl, q / 60, p, n, f); if (camBlocked(C, p[0], p[1], p[2])) bad = 1;
              // the camera, once the kart is clear of its own height over the road (close to the road the spring arm does its work)
              const c = [0, 1, 2].map((k) => p[k] - f[k] * R.camBack + n[k] * R.camUp); if (q > 8 && q < 52 && camBlocked(C, ...c)) bad = 1;
              if (Math.hypot(p[0], p[1] - TC.domeLift, p[2]) > TC.globeR + 0.0005) bad = 1;
            }
          }
          if (!bad) ok[i] = w;
        }
      }
      let runs = '', c = 0, worst = 0; for (let i = 0; i < N; i++) { c++; if (i === N - 1 || ok[i + 1] !== ok[i]) { runs += c + (ok[i] ? String.fromCharCode(96 + ok[i]) : '.'); c = 0; } }
      for (let i = 0, w = 0; i < 2 * N; i++) { w = ok[i % N] ? 0 : w + 1; worst = Math.max(worst, Math.min(w, N)); }
      res[key] = runs; line += `${id}/${lay} ${key}: open ${(ok.reduce((a, b) => a + (b ? 1 : 0), 0) / N * 100).toFixed(0)}%, longest shut ${(worst * rt.step / R.vMaxRef).toFixed(1)} s\n`;
    }
    out[id][lay] = { n: N, ...res };
  }
}
writeFileSync(new URL('../sky_picks.js', import.meta.url), '// b97: open sky over each route point, written by tools/sky_picks.mjs (runs: count and way, . = none; n = the route\'s\n// sample count). After any change to a route, a prop or the flight in shake_ride.js: node tools/sky_picks.mjs\nexport const SKY_PICKS = ' + JSON.stringify(out).replace(/\},"/g, '},\n  "') + ';\n');
console.log(line);
