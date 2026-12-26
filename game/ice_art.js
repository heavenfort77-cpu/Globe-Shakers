// b108 the ice palace's bare ice, the drawing: a glossy blue sheet over the road with pale cracks and a ragged snowy rim, and blue
// ice spikes along both edges. One mesh per layout, never moves. The sim part is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF } from './road_shape.js';

const I = SP.ice, S = {};
const rnd = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
// smooth noise and thin crack lines over (along, across)
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b; };
function build(rt) {
  const p = [], c = [], ix = [], C = I.cols, sub = 4, col = new THREE.Color(), ice = new THREE.Color(I.colour), deep = new THREE.Color(I.deep), crack = new THREE.Color(I.crack), rim = new THREE.Color(I.rim), sp = new THREE.Color(I.spike.colour);
  const put = (f, lat, up) => { const n = rt.n, i = Math.floor(f), u = f - i, a = ((i % n) + n) % n * 3, b = (((i + 1) % n) + n) % n * 3, N = rt.nrm, T = rt.tan, P = rt.pos, m = (A, k) => A[a + k] * (1 - u) + A[b + k] * u; const nx = m(N, 0), ny = m(N, 1), nz = m(N, 2), tx = m(T, 0), ty = m(T, 1), tz = m(T, 2), bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; surfaceAt(m(P, 0) + bx * lat, m(P, 1) + by * lat, m(P, 2) + bz * lat, S); p.push(S.x + S.nx * up, S.y + S.ny * up, S.z + S.nz * up); };
  rt.iceAt.forEach((i0, q) => {
    const rows = rt.iceN * sub, first = p.length / 3;
    for (let r = 0; r <= rows; r++) for (let k = 0; k < C; k++) {
      // the ends are ragged: each column starts and stops a little earlier or later (b123: its last four points are squeezed; moving only its
      // last row put it behind its neighbours, and those folded triangles faced down and drew a black line at both ends)
      const v = k / (C - 1) * 2 - 1, jag = (noise(k * 0.9 + q * 7, 3) - 0.5) * 5, f0 = Math.max(0, jag), f1 = rt.iceN + Math.min(0, jag), E = 4, u = r / sub, f = i0 + (u < E ? f0 + (E - f0) * u / E : u > rt.iceN - E ? rt.iceN - E + (f1 - rt.iceN + E) * (u - rt.iceN + E) / E : u);
      put(f, v * (ROAD_HALF - 0.0004), I.lift);
      const x = (f - i0) * 0.35 + q * 40, y = v * 3, n1 = noise(x, y + 9), ln = Math.abs(noise(x * 0.8 + 3, y * 0.9 + 20) - 0.5), ln2 = Math.abs(noise(x * 0.5 + 60, y * 1.4) - 0.5), edge = Math.min((1 - Math.abs(v)) * 7, (f - i0 - f0) / 2.2, (i0 + f1 - f) / 2.2);
      col.copy(ice).lerp(deep, n1 * 0.9); const cr = Math.max(0, 1 - ln / 0.03, 1 - ln2 / 0.02); if (cr > 0) col.lerp(crack, Math.min(1, cr * 1.3)); if (edge < 1) col.lerp(rim, (1 - edge) * 0.85); c.push(col.r, col.g, col.b);
    }
    for (let r = 0; r < rows; r++) for (let k = 0; k < C - 1; k++) { const a = first + r * C + k, b = a + C; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    // spikes: four-sided, pale at the tip, leaning a little, taller and shorter in turn
    const K = I.spike, n = Math.floor(I.len / K.every);
    for (let s = 0; s <= n; s++) for (const sd of [-1, 1]) { const f = i0 + s * K.every / rt.step, h = K.h * (0.65 + 0.6 * rnd(s, sd + q)), lat = sd * (ROAD_HALF + K.out), w = K.w, o = p.length / 3, d = w / rt.step; put(f - d, lat, 0); put(f, lat - w, 0); put(f + d, lat, 0); put(f, lat + w, 0); put(f + (rnd(s, 5) - 0.5) * 2, lat + sd * 0.0012, h);
      for (let e = 0; e < 4; e++) { const l = [0.95, 1.3, 1.05, 1.4][e]; c.push(deep.r * l, deep.g * l, deep.b * l); ix.push(o + e, o + 4, o + (e + 1) % 4, o + e, o + (e + 1) % 4, o + 4); } c.push(sp.r, sp.g, sp.b); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
export function createIceArt(scene, race) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: I.rough, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const meshes = ['A', 'B'].map((L) => { const m = new THREE.Mesh(build(race.routes[L]), mat); m.matrixAutoUpdate = false; m.visible = false; scene.add(m); return m; });
  // FRAME-START
  function update(layout) { const a = layout === 'A'; if (meshes[0].visible !== a) meshes[0].visible = a; if (meshes[1].visible === a) meshes[1].visible = !a; }
  // FRAME-END
  return { meshes, update, showAll() { for (const m of meshes) m.visible = true; }, info() { return { shown: meshes[0].visible ? 'A' : meshes[1].visible ? 'B' : '' }; } };
}
