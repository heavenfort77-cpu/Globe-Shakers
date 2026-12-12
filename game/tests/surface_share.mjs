// b52 surface share (owner 2026-12-12: "they are riding in globe but all on glass?"). Same races as
// tests/obstacle_report.mjs (seeds 3 and 17, layouts A and B, novice and pro player bot, Jolt with the prop colliders).
// Per track: share of the route's length on floor / fillet / glass / ceiling, and share of race time each kart spends
// there (rivals and the player bot apart). Ceiling = glass whose road normal points down (ny < 0).
// Usage (from game/): node tests/surface_share.mjs [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { surfaceAt, WALL } from '../track_geom.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const SEEDS = [3, 17], LIMIT = 300, S = {};
// 0 floor, 1 fillet, 2 glass (side), 3 ceiling
function zone(x, y, z) { surfaceAt(x, y, z, S); return S.s <= WALL.sFloor ? 0 : S.s <= WALL.sFillet ? 1 : S.ny < 0 ? 3 : 2; }
const pct = (a) => { const t = a.reduce((p, v) => p + v, 0) || 1; return a.map((v) => +(v / t * 100).toFixed(1)); };
const out = {};
for (const track of Object.keys(BOXES)) {
  const res = { routeA: [0, 0, 0, 0], routeB: [0, 0, 0, 0], rivals: [0, 0, 0, 0], novice: [0, 0, 0, 0], pro: [0, 0, 0, 0], air: { rivals: 0, player: 0 } };
  for (const layout of ['A', 'B']) for (const seed of SEEDS) for (const skill of ['novice', 'pro']) {
    const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
    const race = createDomeRace({ track, layout, seed, roster, playerSkill: skill }); race.phys = createDomePhysics(J, race, BOXES[track]);
    if (seed === SEEDS[0] && skill === 'novice') { const rt = race.route, acc = res['route' + layout]; for (let i = 0; i < rt.n; i++) acc[zone(rt.pos[i * 3], rt.pos[i * 3 + 1], rt.pos[i * 3 + 2])]++; }
    while (race.phase !== 'done' && race.t < LIMIT) {
      stepDome(race, { auto: true });
      if (race.phase !== 'race' || race.stepN % 6) continue;
      race.karts.forEach((k, i) => {
        if (k.finished) return;
        const who = i === race.player ? skill : 'rivals';
        if (k.air) { res.air[i === race.player ? 'player' : 'rivals']++; return; }
        res[who][zone(k.p[0], k.p[1], k.p[2])]++;
      });
    }
    race.phys.destroy();
  }
  out[track] = { routeA: pct(res.routeA), routeB: pct(res.routeB), rivals: pct(res.rivals), novice: pct(res.novice), pro: pct(res.pro) };
  console.log(track.padEnd(10), 'route A', out[track].routeA.join('/'), '| B', out[track].routeB.join('/'), '| rivals', out[track].rivals.join('/'), '| novice', out[track].novice.join('/'), '| pro', out[track].pro.join('/'));
}
console.log('columns: floor/fillet/glass/ceiling %');
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
