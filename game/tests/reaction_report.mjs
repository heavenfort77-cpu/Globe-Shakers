// b118 (owner 2026-12-24 21:25 "also having bank on track avoidable by human reaction?"): a hand-steering driver who knows nothing in
// advance. They hold a random line across the road; only `react` seconds after a thing comes into view (deep snow: SEE ahead; a hazard:
// its warning has started and it is within SEE) do they steer for the clear side, and all their steering lags by the same time.
// Usage (from game/): node tests/reaction_report.mjs [passes=40] [--gate] [--globes=a,b]
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G, SET_PIECE as SP, SNOW_ROAD as SR, KID_PLAY } from '../race_config.js';
import { latAt, stretchAt, ROAD_HALF } from '../road_shape.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(), BOX = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url))), N = Number(process.argv[2]) || 40, SEE = SR.tellAhead;
const ROS = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'].map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 4 }));
const HZ = { lny: ['fire', (r) => r.fire.ph ? [r.route.fire, -r.fire.side * 0.0055] : null], nye: ['firework', (r, i) => { const f = r.fireworks; if (!f.ph) return null; const j = ((r.route.works[0] - i + r.route.n) % r.route.n) < r.route.n / 2 ? 0 : 1; return [r.route.works[j], (j ? f.side : -f.side) * 0.0055]; }], valentine: ['puddle', (r, i) => { const q = r.puddles, rt = r.route; if (q.up < 0.5) return null; const j = ((rt.puddles[0] - i + rt.n) % rt.n) < rt.n / 2 ? 0 : 1; return [rt.puddles[j], -q.lay[j] * 0.005]; }], easter: ['egg', (r) => r.eggs.ph && !r.eggs.gone[0] ? [Math.round(r.route.eggs[0] - Math.max(0, r.eggs.out[0]) / r.route.step + r.route.n) % r.route.n, -r.eggs.side * 0.0055] : null], halloween: ['ghost', (r, i) => { const g = r.ghosts; if (!g.ph) return null; const j = ((r.route.ghosts[0] - i + r.route.n) % r.route.n) < r.route.n / 2 ? 0 : 1; return [r.route.ghosts[j], -(j ? -g.side : g.side) * 0.0055]; }] };
let bad = 0; const row = {};
const ONLY = (process.argv.find((a) => a.startsWith('--globes=')) || '').slice(9).split(',').filter(Boolean);
for (const g of Object.keys(BOX).filter((q) => !ONLY.length || ONLY.includes(q))) for (const react of [0.3, 0.5, 0.7]) {
  let pass = 0, inS = 0, tot = 0, deep = 0, met = 0, hit = 0, laps = 0;
  for (let s = 1; laps < N; s++) {
    const r = createDomeRace({ track: g, layout: s % 2 ? 'A' : 'B', seed: 70 + s, roster: ROS, kidPlay: false }); r.phys = createDomePhysics(J, r, BOX[g]); const k = r.karts[r.player], nD = Math.round(react / R.step), buf = new Float32Array(nD + 1); let bi = 0, line = 0, seenS = -9, seenH = -9, hz = null, on = 0, here = 0, slow = 0, rnd = s * 7919;
    const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }; line = (rand() * 2 - 1) * 0.0075; for (let q = 0; q < r.karts.length; q++) if (q !== r.player) r.karts[q].finished = true;
    while (!k.finished && r.t < 260) {
      r.shake.used = 99; const rt = r.route, n = rt.n, v = Math.hypot(...k.vel); let want = line;
      // deep snow in view?
      let ds = 9; for (const a of rt.sdAt || []) { const d = ((a - k.ri + n) % n) * rt.step, inn = ((k.ri - a + n) % n) * rt.step <= SR.len; ds = Math.min(ds, inn ? 0 : d); }
      if (ds > SEE) seenS = -9; else if (seenS < 0) seenS = r.t; const ahead = Math.floor((G.aiLook + v * (G.aiLookSpeed + react)) / rt.step), ti = (k.ri + ahead) % n;
      if (seenS > 0 && r.t - seenS > react) want = rt.sdL[ti] || (rt.sdAim[ti] ? rt.sdL[ti] : rt.sdL[(rt.sdAt[0] + 1) % n]);
      const H = HZ[g] ? HZ[g][1](r, k.ri) : null; let dh = 9; if (H) { dh = ((H[0] - k.ri + n) % n) * rt.step; if (dh > n * rt.step / 2) dh -= n * rt.step; } if (H && dh > -0.01 && dh < SEE) { if (seenH < 0) { seenH = r.t; met++; } if (r.t - seenH > react) want = H[1]; } else seenH = -9;
      const a = ti * 3, Nn = rt.nrm, T = rt.tan, bx = Nn[a + 1] * T[a + 2] - Nn[a + 2] * T[a + 1], by = Nn[a + 2] * T[a] - Nn[a] * T[a + 2], bz = Nn[a] * T[a + 1] - Nn[a + 1] * T[a], dx = rt.pos[a] + bx * want - k.p[0], dy = rt.pos[a + 1] + by * want - k.p[1], dz = rt.pos[a + 2] + bz * want - k.p[2], f = k.f, m = k.n, lx = m[1] * f[2] - m[2] * f[1], ly = m[2] * f[0] - m[0] * f[2], lz = m[0] * f[1] - m[1] * f[0];
      const ang = Math.atan2(dx * lx + dy * ly + dz * lz, dx * f[0] + dy * f[1] + dz * f[2]); k.yaw += 0; buf[bi % (nD + 1)] = ang; bi++; const seen = bi > nD ? buf[bi % (nD + 1)] : ang;
      // a driver feels their own turning, so only the view is late (as the rivals' steering in dome_sim.js)
      stepDome(r, { auto: false, steer: Math.max(-1, Math.min(1, (seen * 0.5 + ang * 0.5) * 2.2)), go: 1, surf: false, grip: false });
      if (ds === 0 && !k.air && !k.hop) { if (!on) { on = 1; here = slow = 0; } here++; if (k.snowR > SR.h * 0.35) slow++; } else if (on) { on = 0; pass++; tot += here; inS += slow; if (slow > here * 0.35) deep++; line = (rand() * 2 - 1) * 0.0075; }
      for (let e = 0; e < r.evN; e++) if (r.events[e].kart === r.player && ((r.events[e].type === 'burn') || (r.events[e].type === 'splat' && r.events[e].other))) hit++;
    }
    laps += 3; r.phys.destroy();
  }
  const o = row[g] = row[g] || []; o.push(`${react} s: snow ${(inS / Math.max(1, tot) * 100).toFixed(0)}% of the way, stuck in it ${(deep / Math.max(1, pass) * 100).toFixed(0)}% of ${pass}` + (HZ[g] ? `, ${HZ[g][0]} hits ${(hit / Math.max(1, met) * 100).toFixed(0)}% of ${met}` : '')); if (react <= 0.5 && (deep / Math.max(1, pass) > 0.1 || HZ[g] && hit / Math.max(1, met) > 0.2)) { bad++; o[o.length - 1] += ' <-- too late'; }
}
for (const [g, o] of Object.entries(row)) console.log(g + '\n   ' + o.join('\n   '));
console.log(`reaction: ${bad ? 'FAIL' : 'PASS'} (a driver 0.3-0.5 s late: at most 10% of snow passes stuck in it, at most 20% of hazards hit)`); process.exit(process.argv.includes('--gate') && bad ? 1 : 0);
