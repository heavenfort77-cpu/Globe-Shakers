// b110 Valentine's chocolate puddles, the drawing: glossy domed blobs with bubbles that well up out of the road, each marked by a
// heart on a stick that can be seen from behind other karts. Three draws, pooled. The sim part is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF } from './road_shape.js';

const U = SP.puddles, S = {}, N = U.at.length, UP = new THREE.Vector3(0, 1, 0);
// a domed blob with a wavy rim (radius 1, height 1; vertex colours: a light ring where it catches the light)
function blobGeo() {
  const p = [0, 1, 0], c = [], ix = [], dark = new THREE.Color(U.colour), lit = new THREE.Color(U.light), seg = 30, rings = [[0.3, 0.97], [0.58, 0.86], [0.8, 0.62], [0.94, 0.3], [1, 0]], q = new THREE.Color();
  c.push(dark.r, dark.g, dark.b);
  rings.forEach(([r, y], k) => { for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2, w = 1 + (k > 1 ? 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5) : 0); p.push(Math.cos(a) * r * w, y, Math.sin(a) * r * w); q.copy(dark).lerp(lit, k === 2 ? 0.75 + 0.25 * Math.sin(a) : k === 3 ? 0.45 : k === 1 ? 0.2 : 0.05); c.push(q.r, q.g, q.b); } });
  for (let s = 0; s < seg; s++) ix.push(0, 1 + (s + 1) % seg, 1 + s);
  for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < seg; s++) { const a = 1 + k * seg + s, b = 1 + k * seg + (s + 1) % seg; ix.push(a, b, a + seg, b, b + seg, a + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// a flat heart on a stick, front and back alike (vertex colours, foot at 0)
function heartGeo() {
  const H = U.heart, sh = new THREE.Shape(), r = H.r; sh.moveTo(0, -r); sh.bezierCurveTo(-r * 1.9, r * 0.25, -r * 0.95, r * 1.45, 0, r * 0.55); sh.bezierCurveTo(r * 0.95, r * 1.45, r * 1.9, r * 0.25, 0, -r);
  const h = new THREE.ExtrudeGeometry(sh, { depth: r * 0.45, bevelEnabled: false, curveSegments: 10 }).toNonIndexed(); h.translate(0, H.h, -r * 0.22);
  const st = new THREE.CylinderGeometry(r * 0.13, r * 0.13, H.h, 6).toNonIndexed(); st.translate(0, H.h / 2 - r * 0.5, 0); const p = [], c = [], a = new THREE.Color(H.colour), b = new THREE.Color(H.stick);
  for (const [g, q] of [[h, a], [st, b]]) { const P = g.attributes.position, M = g.attributes.normal; for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); const l = 0.72 + 0.28 * Math.abs(M.getZ(i)); c.push(q.r * l, q.g * l, q.b * l); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
export function createPuddleArt(scene, race) {
  const rt = race.routes.A, nB = U.bubbles, M4 = new THREE.Matrix4(), P = new THREE.Vector3(), K = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3();
  // each spot on the left and right half: place, tilt of the road, and the way the heart faces (back along the road)
  const spots = []; for (let j = 0; j < N; j++) for (const sd of [-1, 1]) { const i = rt.puddles[j] * 3, n = rt.nrm, t = rt.tan, bx = n[i + 1] * t[i + 2] - n[i + 2] * t[i + 1], by = n[i + 2] * t[i] - n[i] * t[i + 2], bz = n[i] * t[i + 1] - n[i + 1] * t[i]; surfaceAt(rt.pos[i] + bx * sd * U.side, rt.pos[i + 1] + by * sd * U.side, rt.pos[i + 2] + bz * sd * U.side, S);
    const p0 = new THREE.Vector3(S.x + S.nx * 0.0004, S.y + S.ny * 0.0004, S.z + S.nz * 0.0004), N0 = new THREE.Vector3(S.nx, S.ny, S.nz), hl = sd * (ROAD_HALF + U.heart.out); surfaceAt(rt.pos[i] + bx * hl, rt.pos[i + 1] + by * hl, rt.pos[i + 2] + bz * hl, S); const m0 = new THREE.Vector3(S.x, S.y, S.z), F = new THREE.Vector3(t[i], t[i + 1], t[i + 2]); spots.push({ p: p0, m: m0, q: new THREE.Quaternion().setFromUnitVectors(UP, N0), h: new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(X.crossVectors(UP, F).normalize(), UP, Z.crossVectors(X, UP).normalize())) }); }
  const blobs = new THREE.InstancedMesh(blobGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0 }), N), hearts = new THREE.InstancedMesh(heartGeo(), new THREE.MeshBasicMaterial({ vertexColors: true }), N);
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: U.light, roughness: 0.2, metalness: 0 }), N * nB), meshes = [blobs, hearts, bub];
  const ball = new THREE.Box3().setFromPoints(spots.map((s) => s.p)).expandByScalar(0.02).getBoundingSphere(new THREE.Sphere());
  for (const m of meshes) { for (let i = 0; i < m.count; i++) m.setMatrixAt(i, M4.makeScale(0, 0, 0)); m.boundingSphere = ball.clone(); m.matrixAutoUpdate = false; m.visible = false; scene.add(m); }
  let clock = 0, shown = false, last = -1;
  // FRAME-START
  function update(q, dt) {
    const on = q.up > 0; if (on !== shown) { shown = on; for (let i = 0; i < 3; i++) meshes[i].visible = on; } if (!on) { last = -1; return; }
    clock += dt; const up = q.up, e = up * up * (3 - 2 * up), wob = up < 1 ? 1 + 0.12 * Math.sin(up * 14) * (1 - up) : 1;
    // the blobs and hearts are written only while they rise or sink; the bubbles always
    if (up !== last) {
      last = up;
      for (let j = 0; j < N; j++) { const s = spots[j * 2 + (q.lay[j] > 0 ? 1 : 0)], r = U.r * e * wob; K.set(r, U.h * (0.3 + 0.7 * e), r); M4.compose(s.p, s.q, K); blobs.setMatrixAt(j, M4); K.set(e, e, e); M4.compose(s.m, s.h, K); hearts.setMatrixAt(j, M4); }
      blobs.instanceMatrix.needsUpdate = true; hearts.instanceMatrix.needsUpdate = true;
    }
    for (let j = 0; j < N; j++) { const s = spots[j * 2 + (q.lay[j] > 0 ? 1 : 0)]; for (let k = 0; k < nB; k++) { const u = (clock * 0.7 + k * 0.41 + j * 0.23) % 1, a = k * 2.4 + j, d = U.r * (0.35 + 0.35 * ((k * 0.37) % 1)), r = U.r * 0.16 * e * (u < 0.85 ? Math.sin(u / 0.85 * Math.PI * 0.5) : 0); P.set(s.p.x + Math.cos(a) * d, s.p.y + U.h * 0.75, s.p.z + Math.sin(a) * d); K.set(r, r, r); M4.compose(P, s.q, K); bub.setMatrixAt(j * nB + k, M4); } }
    bub.instanceMatrix.needsUpdate = true;
  }
  // FRAME-END
  return { meshes, update, showAll() { for (const m of meshes) m.visible = true; shown = true; last = -1; }, info() { return { shown }; } };
}
