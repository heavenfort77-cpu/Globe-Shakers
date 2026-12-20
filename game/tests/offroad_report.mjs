// b86 offroad report: share of floor time each kart has its centre in deep snow and the mean snow slow, player bot vs rivals. Usage (from game/): node tests/offroad_report.mjs
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { WALL } from '../track_geom.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
let tot = { me: [0, 0, 0], ai: [0, 0, 0] }, tT = 0, n = 0;
for (const track of Object.keys(BOXES)) {
  const st = { me: [0, 0, 0], ai: [0, 0, 0] }; let rt = 0;
  for (const seed of [3, 5]) {
    const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
    const race = createDomeRace({ track, layout: 'A', seed, roster }); race.phys = createDomePhysics(J, race, BOXES[track]);
    while (!race.karts[race.player].finished && race.t < 300) {
      stepDome(race, { auto: true }); if (race.phase !== 'race' || race.stepN % 6) continue;
      race.karts.forEach((k, i) => { if (k.finished || k.air || k.s > WALL.sFloor) return; const a = i === race.player ? st.me : st.ai; a[0]++; if (k.snowH > 0.0005) a[1]++; a[2] += 1 - k.snow; });
    }
    rt += race.t; race.phys.destroy();
  }
  const f = (a) => `in snow ${(a[1] / a[0] * 100).toFixed(1)}%, mean slow ${(a[2] / a[0] * 100).toFixed(1)}%`;
  console.log(track.padEnd(10), 'player', f(st.me), '| rivals', f(st.ai), `| race ${(rt / 2).toFixed(1)} s`);
  for (const k of ['me', 'ai']) for (let j = 0; j < 3; j++) tot[k][j] += st[k][j]; tT += rt; n += 2;
}
const f = (a) => `in snow ${(a[1] / a[0] * 100).toFixed(1)}%, mean slow ${(a[2] / a[0] * 100).toFixed(1)}%`;
console.log('ALL       ', 'player', f(tot.me), '| rivals', f(tot.ai), `| race ${(tT / n).toFixed(1)} s`);
