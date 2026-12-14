// Samples every track layout with the game's own geometry (track_geom.js) and writes JSON for tests/track_check.py.
// Usage (from game/): node tests/track_sample.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { TRACKS, TRACK_CONFIG } from '../tracks.js';
import { CONFIG } from '../config.js';
import { buildLayout, WALL } from '../track_geom.js';
const out = { config: TRACK_CONFIG, wall: WALL, tracks: [] };
for (const t of TRACKS) {
  const L = {};
  for (const lay of ['A', 'B']) {
    const b = buildLayout(t, lay);
    L[lay] = { count: b.count, step: b.step, length: b.length, width: b.width, uv: Array.from(b.uv), pos: Array.from(b.pos), nrm: Array.from(b.nrm) };
  }
  const { A, B, ...meta } = t;
  out.tracks.push({ ...meta, ctrlA: A, ctrlB: B, layouts: L });
}
// b74: the select screen's difficulty labels, checked against the measured DI by tests/track_check.py
out.labelDI = CONFIG.difficulty.measured;
writeFileSync(process.argv[2], JSON.stringify(out));
console.log('sampled', out.tracks.length, 'tracks');
