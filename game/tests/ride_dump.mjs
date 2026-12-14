// b72: every built ride (snow-current arc) of the given globes, both layouts, as JSON lines for tools/ride_picks.py:
// [globe, layout, ride index, key 'i:k:try', [[x, y, z], ...], picks used, n0, n1] in race units (y above the base top).
// Usage (from game/): node tests/ride_dump.mjs <globe[,globe]>
import { createDomeRace } from '../dome_sim.js';
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const out = [];
for (const track of process.argv[2].split(',')) for (const layout of ['A', 'B']) {
  const race = createDomeRace({ track, layout, seed: 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: 'fair' });
  race.route.currents.forEach((c, k) => { const p = []; for (let q = 0; q < c.pts.length; q += 3) p.push([c.pts[q], c.pts[q + 1], c.pts[q + 2]]); out.push([track, layout, k, c.i + ':' + c.k + ':' + c.tr, p, !!(race.route.picks && race.route.picks.n === race.route.n), c.n0, c.n1]); });
}
console.log(JSON.stringify(out));
