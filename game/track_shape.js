// b118 (owner 2026-12-24 21:12 "track shown? how play er know"): the shape of a globe's road seen from above, as the race drives it, for the
// choosing screen (main.js) and the race's map (race.js). No three.js. x right, z toward the player's side of the shelf; the glass
// is unrolled outward, so a stretch up the glass lies outside the floor.
import { TRACKS } from './tracks.js';
import { buildLayout } from './track_geom.js';

// points [x, z] along a layout in driving order (start line first), about n of them
export function trackShape(id, layout, n = 90) {
  const b = buildLayout(TRACKS.find((t) => t.id === id), layout), out = [], m = Math.min(n, b.count);
  for (let j = 0; j < m; j++) { const i = Math.floor(j / m * b.count) * 3; out.push([b.uv[i], b.uv[i + 1]]); }
  return out;
}
// the middle and half size of a box round one or more shapes
export function shapeBox(...shapes) {
  let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const s of shapes) for (const [x, z] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2 };
}
// the still part of a map on a canvas of w x w pixels: the globe's floor as a disc (outside it the road runs up the glass), the road with a
// dark rim, the start line and an arrow the way round. Returns the scale: [px per unit, x of the middle, z of the middle]
export function drawShape(ctx, w, s, box, look) {
  const pad = w * look.pad, k = (w - 2 * pad) / 2 / Math.max(box.hw, box.hd), X = (x) => w / 2 + (x - box.x) * k, Y = (z) => w / 2 + (z - box.z) * k;
  ctx.clearRect(0, 0, w, w); ctx.save(); ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2, 0, 7); if (look.round) { ctx.fillStyle = look.back; ctx.fill(); ctx.clip(); }
  ctx.fillStyle = look.floor; ctx.beginPath(); ctx.arc(X(0), Y(0), 0.93 * k, 0, 7); ctx.fill();
  ctx.lineJoin = 'round'; for (const [c, lw] of [[look.rim, look.road + look.edge * 2], [look.colour, look.road]]) { ctx.strokeStyle = c; ctx.lineWidth = lw * w; ctx.beginPath(); s.forEach(([x, z], i) => { if (i) ctx.lineTo(X(x), Y(z)); else ctx.moveTo(X(x), Y(z)); }); ctx.closePath(); ctx.stroke(); }
  // the arrow just past the start line, and the line itself across the road
  const a = s[0], b = s[3], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, fx = (b[0] - a[0]) / l, fz = (b[1] - a[1]) / l, q = look.arrow * w, x = X(a[0]), y = Y(a[1]), r = look.road * w * 0.9;
  ctx.strokeStyle = look.start; ctx.lineWidth = Math.max(2, 0.018 * w); ctx.beginPath(); ctx.moveTo(x - fz * r, y + fx * r); ctx.lineTo(x + fz * r, y - fx * r); ctx.stroke();
  ctx.fillStyle = look.start; ctx.strokeStyle = look.rim; ctx.lineWidth = 0.008 * w; ctx.beginPath(); const o = q * 0.9; ctx.moveTo(x + fx * (o + q), y + fz * (o + q)); ctx.lineTo(x + fx * (o - q * 0.4) - fz * q * 0.8, y + fz * (o - q * 0.4) + fx * q * 0.8); ctx.lineTo(x + fx * (o - q * 0.4) + fz * q * 0.8, y + fz * (o - q * 0.4) - fx * q * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore(); return [k, box.x, box.z];
}
