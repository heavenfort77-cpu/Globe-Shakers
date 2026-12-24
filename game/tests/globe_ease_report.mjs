// b101 how a new player (no moves at all) and a skilled one do on one globe, over three rider and vehicle pairs and both
// layouts. Usage (from game/): node tests/globe_ease_report.mjs [globe=halloween] [N=20] [--gate]   EASE=0.98 tries a value
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { DOME as G } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const R0 = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const A = process.argv.slice(2).filter((a) => !a.startsWith('--')), track = A[0] || 'halloween', N = Number(A[1]) || 20, res = {};
if (process.env.EASE) G.rivalEase[track] = Number(process.env.EASE);
if (process.env.SLING) G.aiSlingChance = Number(process.env.SLING);
for (const skill of ['novice', 'pro']) for (const me of (process.env.ME || '7,0,5').split(',').map(Number)) {
  const a = res[`${skill} ${R0[me].split(':')[0]}`] = { n: 0, top4: 0, win: 0, behind: 0 };
  for (const layout of ['A', 'B']) for (let s = 1; s <= N; s++) {
    const r = createDomeRace({ track, layout, seed: 500 + s, playerSkill: skill, roster: R0.map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === me })) });
    r.phys = createDomePhysics(J, r, BOXES[track]); const k = r.karts[r.player]; while (!k.finished && r.t < 300) stepDome(r, { auto: true });
    let w = 1e9; for (const q of r.karts) if (q.finished) w = Math.min(w, q.finishT); a.n++; if (k.place <= 4) a.top4++; if (k.place === 1) a.win++; a.behind += r.t - w; r.phys.destroy();
  }
}
const pc = (x, n) => (x / n * 100).toFixed(0) + '%'; let sum = 0, m = 0, far = 0;
for (const [k, a] of Object.entries(res)) { console.log(`${track} ${k.padEnd(13)} top4 ${pc(a.top4, a.n)} win ${pc(a.win, a.n)} behind ${(a.behind / a.n).toFixed(1)} s`); if (k.startsWith('novice')) { sum += a.top4 / a.n; m++; far = Math.max(far, a.behind / a.n); } }
// bars from 2026-12-24 (before the easing: 22% and 4.7 s; after: 43% and 1.9 s)
const ok = sum / m >= 0.33 && far <= 2.6; console.log(`${ok ? 'PASS' : 'FAIL'} ${track}: a player who uses no moves makes top 4 in ${(sum / m * 100).toFixed(0)}% (at least 33%) and is at most ${far.toFixed(1)} s behind the winner (2.6)`);
process.exit(process.argv.includes('--gate') && !ok ? 1 : 0);
