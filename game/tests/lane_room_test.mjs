// b117 (owner 2026-12-24 19:48 "the lane is not wide to have so much obstacle", 19:44 "going on glass i can just ignore track", 19:53 the
// tubes): on every globe and both layouts the lane has room, hazards come one at a time, one tube a lap that flies over no hazard, and
// being off the road is slow everywhere. Usage (from game/): node tests/lane_room_test.mjs [--mutate]   --mutate: the values before b117
import { readFileSync } from 'node:fs';
import { SET_PIECE as SP, SNOW_ROAD as SR, ROAD_SNOW as RS, DOME as G } from '../race_config.js';
const MUT = process.argv.includes('--mutate');
if (MUT) { G.curMax = 2; SP.ghosts.peek = 0; SP.train.reach = 0.054; SP.fire.past = SP.fireworks.past = 0.0012; SP.fireworks.aim = [[-0.015, 0.172], [-0.059, 0.175], [-0.1, 0.163]]; SP.ghosts.aim = [[-0.162, 0.09], [-0.151, 0.045], [-0.138, 0.0]]; Object.assign(SP.puddles, { at: [[0, -0.068], [0, -0.108], [0, -0.146], [-0.012, -0.183]], side: 0.0053, r: 0.0047 }); Object.assign(SP.eggs, { n: 2, side: 0.0062, r: 0.0078 }); Object.assign(SR, { lineHalf: 0.005 }); for (const g in SR.globes) SR.globes[g] = 2; RS.far.on = false; }
const { createDomeRace, stepDome } = await import('../dome_sim.js'), { ROAD_HALF, stretchAt } = await import('../road_shape.js'), { mound, surfaceAt, WALL } = await import('../track_geom.js');
// bars: free width beside a hazard and beside a solid prop (a kart is 4.6 mm wide), least way between two hazards (world units; about 0.6 s)
const FREE = 0.0125, PROP = 0.0155, APART = 0.06, W = 2 * ROAD_HALF;
const BOX = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url))), ROS = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'].map((x, i) => ({ driver: x.split(':')[0], vehicle: x.split(':')[1], player: i === 7 }));
let lines = 0, bad = 0; const ok = (c, m, d) => { lines++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${m}  [${d}]`); }, mm = (v) => (v * 1000).toFixed(1) + ' mm';
// the free width beside something that covers the road from a to b (across, world units)
const beside = (a, b) => Math.max(0, Math.max(a, -ROAD_HALF) + ROAD_HALF, ROAD_HALF - Math.min(b, ROAD_HALF));
for (const g of Object.keys(BOX)) for (const L of ['A', 'B']) {
  const r = createDomeRace({ track: g, layout: L, seed: 1, roster: ROS }), rt = r.routes[L], n = rt.n, id = g + '/' + L; let prop = W;
  const side = (i) => { const a = i * 3, N = rt.nrm, T = rt.tan; return [N[a + 1] * T[a + 2] - N[a + 2] * T[a + 1], N[a + 2] * T[a] - N[a] * T[a + 2], N[a] * T[a + 1] - N[a + 1] * T[a]]; };
  for (let i = 0; i < n; i++) { const b = side(i), a = i * 3; let run = 0, best = 0; for (let o = -ROAD_HALF; o <= ROAD_HALF; o += 0.0005) { const x = rt.pos[a] + b[0] * o, y = rt.pos[a + 1] + b[1] * o + 0.002, z = rt.pos[a + 2] + b[2] * o, hit = BOX[g].some((c) => Math.abs(x - c[0]) <= c[2] && Math.abs(z - c[1]) <= c[3] && y < mound(Math.hypot(c[0], c[1])) + c[4]) && !(r.train && Math.abs(z - SP.train.z) < 0.02 && x < SP.train.railTo && x > SP.train.x0); run = hit ? 0 : run + 0.0005; best = Math.max(best, run); } prop = Math.min(prop, best); }
  ok(prop >= PROP, `${id}: solid props leave at least ${mm(PROP)} of the road`, mm(prop));
  // hazards that have to be driven round: [where, free width]
  const H = [];
  if (rt.fire !== undefined) H.push(['fire', rt.fire, beside(-SP.fire.past, ROAD_HALF)]);
  if (rt.works) for (const i of rt.works) H.push(['firework', i, beside(-SP.fireworks.past, ROAD_HALF)]);
  if (rt.ghosts) for (const i of rt.ghosts) H.push(['ghost', i, beside(SP.ghosts.peek - SP.ghosts.touch, ROAD_HALF)]);
  if (rt.puddles) for (const i of rt.puddles) H.push(['puddle', i, beside(SP.puddles.side - SP.puddles.r, SP.puddles.side + SP.puddles.r)]);
  if (rt.eggs) for (let j = 0; j < SP.eggs.n; j++) H.push(['egg', (rt.eggs[0] - Math.round(j * SP.eggs.later * SP.eggs.speed / rt.step) + n) % n, beside(SP.eggs.side - SP.eggs.r * SP.eggs.long, SP.eggs.side + SP.eggs.r * SP.eggs.long)]);
  if (rt.cross !== undefined) { const a = rt.cross * 3, b = side(rt.cross), nose = SP.train.x1 + SP.train.reach - rt.pos[a], lat = nose / b[0]; H.push(['train', rt.cross, b[0] > 0 ? beside(-ROAD_HALF, lat) : beside(lat, ROAD_HALF)]); }
  if (H.length) ok(H.every((h) => h[2] >= FREE), `${id}: at least ${mm(FREE)} of ${mm(W)} free beside every hazard`, H.map((h) => h[0] + ' ' + mm(h[2])).join(', '));
  let gap = 9; for (let i = 0; i < H.length; i++) for (let j = 0; j < i; j++) { const d = Math.abs(H[i][1] - H[j][1]); gap = Math.min(gap, Math.min(d, n - d) * rt.step); }
  if (H.length > 1) ok(gap >= APART, `${id}: one hazard at a time (at least ${mm(APART)} apart)`, mm(gap));
  // the road's own deep snow
  let lane = W, near = 9; for (const at of rt.sdAt || []) { for (let j = 0; j < SR.len / rt.step; j++) { let c = 0; for (let o = -ROAD_HALF; o <= ROAD_HALF; o += 0.0005) if (stretchAt(rt, (at + j) % n, o) < SR.h * 0.5) c += 0.0005; lane = Math.min(lane, c); } for (const [a, l] of rt.busy || []) { const d1 = ((a - at - SR.len / rt.step + 2 * n) % n) * rt.step, d2 = ((at - a - l + 2 * n) % n) * rt.step; near = Math.min(near, d1, d2); } }
  ok((rt.sdAt || []).length <= 1 && lane >= FREE, `${id}: at most one deep-snow stretch, its clear line at least ${mm(FREE)}`, `${(rt.sdAt || []).length}, ${mm(lane)}`);
  if ((rt.busy || []).length) ok(near >= APART, `${id}: the deep snow keeps clear of the set-piece`, mm(near));
  const over = rt.currents.filter((c) => H.some((h) => ((h[1] - c.i + n) % n) < ((c.k - c.i + n) % n)));
  ok(rt.currents.length === 1 && !over.length, `${id}: one tube a lap, over no hazard`, `${rt.currents.length} tubes, ${over.length} over a hazard`);
  // off the road: a kart set down on the glass and on the floor, well away from every road, is slowed; one on the road is not
  r.phase = 'race'; r.t = 5; const k = r.karts[r.player], S = {}, put = (x, y, z) => { surfaceAt(x, y, z, S); k.p = [S.x, S.y, S.z]; k.n = [S.nx, S.ny, S.nz]; k.s = S.s; k.vel = [0, 0, 0]; let b = 9; for (let i = 0; i < n; i++) { const d = Math.hypot(rt.pos[i * 3] - S.x, rt.pos[i * 3 + 1] - S.y, rt.pos[i * 3 + 2] - S.z); if (d < b) { b = d; k.ri = i; } } return b; };
  const far = { glass: 0, floor: 0 }, slow = { glass: 1, floor: 1 }; let onRoad = 1; const snow = () => { const p = [...k.p]; k.putT = 0; k.air = false; k.hop = false; stepDome(r, { auto: false, steer: 0, go: 0, surf: false, grip: false }); k.p = p; return k.snow; };
  for (let s = 0; s < 40; s++) { const th = s / 40 * 6.283; for (const [w, q] of [['glass', WALL.sFillet + 0.03], ['floor', 0.05 + 0.15 * ((s * 0.618) % 1)]]) { const rho = w === 'glass' ? 0.27 : q, d = put(rho * Math.cos(th), w === 'glass' ? 0.12 : 0.01, rho * Math.sin(th)); if (d > ROAD_HALF + 0.02) { far[w]++; slow[w] = Math.min(slow[w], 1 - snow()); } } }
  for (let s = 0; s < 20; s++) { const i = Math.floor(s / 20 * n); if (rt.sdK && rt.sdK[i] > 0) continue; put(rt.pos[i * 3], rt.pos[i * 3 + 1], rt.pos[i * 3 + 2]); onRoad = Math.min(onRoad, snow()); }
  ok((!far.glass || slow.glass >= 0.15) && (!far.floor || slow.floor >= 0.15) && onRoad > 0.99, `${id}: off the road is slow on the glass and the floor, the road is not`, `glass ${(slow.glass * 100).toFixed(0)}% slower at ${far.glass} spots, floor ${(slow.floor * 100).toFixed(0)}% at ${far.floor}, road ${((1 - onRoad) * 100).toFixed(0)}%`);
}
console.log(`lane room: ${bad ? 'FAIL' : 'PASS'} (${lines - bad} of ${lines})`); if (MUT) { console.log(bad >= 30 ? 'mutation caught' : 'mutation MISSED'); process.exit(bad >= 30 ? 0 : 1); } process.exit(bad ? 1 : 0);
