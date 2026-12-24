// b109 the workshop's conveyor belts, the drawing: two dark belts side by side with arrows that run the way the belt runs (green with
// you, red against you), steel rails, and a lamp on a striped post beside each belt. Four draws. The sim part is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF } from './road_shape.js';
import { goodSide } from './set_piece.js';

const C = SP.belts, S = {};
function arrowTex() {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 128; c.height = 128; x.fillStyle = C.dark; x.fillRect(0, 0, 128, 128);
  // slats across the belt, then one broad chevron pointing up (+v)
  x.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 0; i < 4; i++) x.fillRect(0, i * 32, 128, 4);
  x.strokeStyle = '#ffffff'; x.lineWidth = 24; x.lineJoin = 'miter'; x.beginPath(); x.moveTo(22, 92); x.lineTo(64, 42); x.lineTo(106, 92); x.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// one layout's belts, steel and lamps
function build(rt, mats) {
  const n = rt.n, rows = Math.round(C.len / rt.step), L = C.lamp;
  const place = (i, lat, up, out) => { const a = ((i % n) + n) % n * 3, N = rt.nrm, T = rt.tan, P = rt.pos, bx = N[a + 1] * T[a + 2] - N[a + 2] * T[a + 1], by = N[a + 2] * T[a] - N[a] * T[a + 2], bz = N[a] * T[a + 1] - N[a + 1] * T[a]; surfaceAt(P[a] + bx * lat, P[a + 1] + by * lat, P[a + 2] + bz * lat, S); out.push(S.x + S.nx * up, S.y + S.ny * up, S.z + S.nz * up); };
  const geo = (p, c, uv, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeBoundingSphere(); return g; };
  // the belts: one mesh per side of the road, both stretches in it
  const belt = [-1, 1].map((sd) => {
    const p = [], uv = [], ix = [], W = 5, a = C.seam + C.rail.w, b = ROAD_HALF - C.rail.w;
    for (const i0 of rt.belts) { const o = p.length / 3; for (let r = 0; r <= rows; r++) for (let w = 0; w < W; w++) { const u = w / (W - 1); place(i0 + r, sd * (a + (b - a) * u), C.lift, p); uv.push(u, r * rt.step / C.arrow); }
      for (let r = 0; r < rows; r++) for (let w = 0; w < W - 1; w++) { const q = o + r * W + w, t = q + W; if (sd > 0) ix.push(q, t, q + 1, q + 1, t, t + 1); else ix.push(q, q + 1, t, q + 1, t + 1, t); } }
    const m = new THREE.Mesh(geo(p, null, uv, ix), mats[sd > 0 ? 1 : 0]); return m; });
  // steel: rails, end rollers, lamp posts (vertex colours)
  const p = [], c = [], ix = [], steel = new THREE.Color(C.rail.colour), ca = new THREE.Color(L.a), cb = new THREE.Color(L.b), lamps = [];
  const quad = (o) => ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3), shade = (q, l) => c.push(q.r * l, q.g * l, q.b * l);
  for (const i0 of rt.belts) {
    for (const lat of [-ROAD_HALF, 0, ROAD_HALF]) for (let r = 0; r <= rows; r++) { const o = p.length / 3, w = C.rail.w; place(i0 + r, lat - w, C.lift * 0.5, p); place(i0 + r, lat - w * 0.6, C.lift + C.rail.h, p); place(i0 + r, lat + w * 0.6, C.lift + C.rail.h, p); place(i0 + r, lat + w, C.lift * 0.5, p); shade(steel, 0.6); shade(steel, 1.05); shade(steel, 1); shade(steel, 0.55); if (r) for (let e = 0; e < 3; e++) { const a = o - 4 + e, b = o + e; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
    for (const r of [0, rows]) { const o = p.length / 3; for (const [d, up, l] of [[-0.8, 0.0002, 0.5], [-0.3, C.lift + 0.0008, 1.1], [0.3, C.lift + 0.0008, 0.95], [0.8, 0.0002, 0.5]]) for (let w = 0; w <= 4; w++) { const f = i0 + r, lat = (w / 2 - 1) * ROAD_HALF, q = []; place(f, lat, up, q); const a = ((f % n) + n) % n * 3; p.push(q[0] + rt.tan[a] * d * rt.step, q[1] + rt.tan[a + 1] * d * rt.step, q[2] + rt.tan[a + 2] * d * rt.step); shade(steel, l); }
      for (let e = 0; e < 3; e++) for (let w = 0; w < 4; w++) { const a = o + e * 5 + w, b = a + 5; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
    for (const sd of [-1, 1]) { const q = [], bands = 6, rr = 0.0008; place(i0 - 1, sd * (ROAD_HALF + L.out), 0, q); for (let e = 0; e < bands; e++) for (let s = 0; s < 6; s++) { const o = p.length / 3, a0 = s / 6 * Math.PI * 2, a1 = (s + 1) / 6 * Math.PI * 2, y0 = e / bands * L.h, y1 = (e + 1) / bands * L.h, l = 0.75 + 0.25 * Math.cos(a0 + 0.8); p.push(q[0] + Math.cos(a0) * rr, q[1] + y0, q[2] + Math.sin(a0) * rr, q[0] + Math.cos(a1) * rr, q[1] + y0, q[2] + Math.sin(a1) * rr, q[0] + Math.cos(a0) * rr, q[1] + y1, q[2] + Math.sin(a0) * rr, q[0] + Math.cos(a1) * rr, q[1] + y1, q[2] + Math.sin(a1) * rr); for (let v = 0; v < 4; v++) shade(e % 2 ? cb : ca, l); quad(o); } lamps.push([q[0], q[1] + L.h + L.r * 0.8, q[2], sd]); }
  }
  const frame = new THREE.Mesh(geo(p, c, null, ix), mats[2]);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(L.r, 12, 8), mats[3], lamps.length), M4 = new THREE.Matrix4(), go = new THREE.Color(C.go);
  lamps.forEach((q, i) => { bulbs.setMatrixAt(i, M4.makeTranslation(q[0], q[1], q[2])); bulbs.setColorAt(i, go); }); bulbs.computeBoundingSphere();
  return { meshes: [belt[0], belt[1], frame, bulbs], bulbs, sides: lamps.map((q) => q[3]) };
}
export function createBeltArt(scene, race) {
  const strip = () => new THREE.MeshBasicMaterial({ map: arrowTex(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mats = [strip(), strip(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: '#ffffff' })], sets = [build(race.routes.A, mats), build(race.routes.B, mats)];
  const go = new THREE.Color(C.go), stop = new THREE.Color(C.stop), off = new THREE.Color('#3a3a44'), tint = new THREE.Color(); let shown = 0, roll = 0, cur = -1;
  for (const q of sets) for (const m of q.meshes) { m.matrixAutoUpdate = false; m.visible = false; scene.add(m); }
  // FRAME-START
  function update(b, dt, layout) {
    const now = layout === 'A' ? 0 : 1; if (now !== cur) { cur = now; shown = 0; for (let q = 0; q < 2; q++) for (let i = 0; i < 4; i++) sets[q].meshes[i].visible = q === now; }
    // the arrows move as fast as the belt carries a kart
    roll = (roll + b.m * dt * TC.vMax / C.arrow) % 1000;
    const lit = !b.warn || Math.floor(b.t * C.lamp.rate * 2) % 2 === 0, key = b.side * (b.warn ? 2 : 1) * (lit ? 1 : 3);
    for (let s = 0; s < 2; s++) { const sd = s ? 1 : -1, on = sd === b.side, t = mats[s].map, r = on ? 1 : -1; if (t.repeat.y !== r) t.repeat.y = r; t.offset.y = on ? -((roll * C.fwd) % 1) : -((roll * C.back) % 1); }
    if (key === shown) return; shown = key;
    for (let s = 0; s < 2; s++) { const sd = s ? 1 : -1; tint.copy(sd === b.side ? go : stop); if (!lit) tint.multiplyScalar(0.45); mats[s].color.copy(tint); }
    // in the warning the lamps blink in the colour each belt is about to have
    const g = goodSide(b), D = sets[cur]; for (let i = 0; i < D.sides.length; i++) D.bulbs.setColorAt(i, !lit ? off : D.sides[i] === g ? go : stop); D.bulbs.instanceColor.needsUpdate = true;
  }
  // FRAME-END
  return { meshes: sets[0].meshes, update, showAll() { for (const q of sets) for (const m of q.meshes) m.visible = true; cur = -1; }, info() { return { layout: cur === 0 ? 'A' : cur === 1 ? 'B' : '', green: mats[1].map.repeat.y > 0 ? 1 : -1, roll: +roll.toFixed(2) }; } };
}
