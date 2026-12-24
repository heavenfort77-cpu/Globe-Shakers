// b103 Snow Village's toy train, the drawing: the approved train cut out of the globe's own mesh so it can move (same shapes, same
// colours), rails and boards over the road, two crossing lamps, cotton steam puffs. Six draws. The sim part is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { surfaceAt, mound } from './track_geom.js';
import { ROAD_HALF } from './road_shape.js';

const T = SP.train, S = {};
// the triangles wholly inside the train's box (wheels up, rails and floor stay) move to a mesh of their own
function cut(mesh) {
  const g = mesh.geometry, p = g.attributes.position, ix = g.index, v = new THREE.Vector3(), inn = new Uint8Array(p.count), a = [], b = [], box = new THREE.Box3();
  mesh.updateMatrix();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix); if (v.x > T.x0 - 0.002 && v.x < T.x1 + 0.002 && Math.abs(v.z - T.z) < T.halfZ + 0.003 && v.y > 0.0162 && v.y < 0.08) inn[i] = 1; }
  for (let i = 0; i < ix.count; i += 3) { const x = ix.getX(i), y = ix.getX(i + 1), z = ix.getX(i + 2), t = inn[x] && inn[y] && inn[z]; (t ? a : b).push(x, y, z); if (t) for (const q of [x, y, z]) box.expandByPoint(v.fromBufferAttribute(p, q)); }
  if (!a.length) return null;
  const m = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) m.setAttribute(k, g.attributes[k]); m.setIndex(a); m.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); m.boundingBox = box;
  g.setIndex(b);
  const o = new THREE.Mesh(m, mesh.material); o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale); o.updateMatrix(); o.matrixAutoUpdate = false; return o;
}
function put(P, C, I, quad, col) { const n = P.length / 3; for (const q of quad) { P.push(...q); C.push(col.r, col.g, col.b); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); }
function boxAt(P, C, I, o, ax, ay, az, hx, h0, h1, hz, col) {
  const c = (x, y, z) => [o[0] + ax[0] * x + ay[0] * y + az[0] * z, o[1] + ax[1] * x + ay[1] * y + az[1] * z, o[2] + ax[2] * x + ay[2] * y + az[2] * z];
  put(P, C, I, [c(-hx, h1, hz), c(hx, h1, hz), c(hx, h1, -hz), c(-hx, h1, -hz)], col);
  for (const [x0, z0, x1, z1] of [[-hx, hz, hx, hz], [hx, hz, hx, -hz], [hx, -hz, -hx, -hz], [-hx, -hz, -hx, hz]]) put(P, C, I, [c(x0, h0, z0), c(x1, h0, z1), c(x1, h1, z1), c(x0, h1, z0)], col);
}
// globe: the race's globe group (interior meshes already in it)
export function createTrainArt(scene, globe, race, mats) {
  const parts = []; for (const m of globe.children.slice()) if (m.isMesh && mats.includes(m.material)) { const o = cut(m); if (o) { globe.add(o); parts.push({ o, x: o.position.x, y: o.position.y }); } }
  if (!parts.length) return null;
  const P = [], C = [], I = [], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], rail = new THREE.Color(T.rail), board = new THREE.Color(T.board), L = T.lamp;
  // over the road: short pieces that follow the snow; two rails, a board every other piece
  const from = 0.105, n = 12, step = (T.railTo - from) / n;
  for (let i = 0; i < n; i++) { const x = from + step * (i + 0.5), y = (z) => { surfaceAt(x, 0.01, z, S); return S.y; };
    for (const s of [-1, 1]) boxAt(P, C, I, [x, y(T.z + s * 0.009), T.z + s * 0.009], X, Y, Z, step * 0.52, -0.001, T.railH, 0.0011, rail);
    // the snow falls away toward the glass: each board in short pieces, so no end stands up
    if (i % 2 === 0) for (let c = -3; c <= 3; c++) boxAt(P, C, I, [x, y(T.z + c * 0.0038), T.z + c * 0.0038], X, Y, Z, step * 0.42, -0.0012, T.railH * 0.45, 0.00195, board); }
  // lamp posts before the rails, one each side of the road; heads: left and right lamp of each post flash in turn
  const rt = race.routes.A, at = (rt.cross - Math.round(L.before / rt.step) + rt.n) % rt.n * 3, N = rt.nrm, G = rt.tan, B = [N[at + 1] * G[at + 2] - N[at + 2] * G[at + 1], 0, N[at] * G[at + 1] - N[at + 1] * G[at]], F = [G[at], 0, G[at + 2]], pole = new THREE.Color(L.pole), stripe = new THREE.Color(L.stripe), heads = [[], []];
  for (const s of [-1, 1]) { const o = ROAD_HALF + L.out, x = rt.pos[at] + B[0] * s * o, z = rt.pos[at + 2] + B[2] * s * o; surfaceAt(x, 0.01, z, S); const b = [S.x, S.y, S.z];
    for (let k = 0; k < 4; k++) boxAt(P, C, I, b, B, Y, F, 0.0006, L.h * k / 4, L.h * (k + 1) / 4, 0.0006, k % 2 ? stripe : pole);
    boxAt(P, C, I, b, B, Y, F, 0.0042, L.h, L.h + 0.0009, 0.0006, stripe);
    for (const e of [0, 1]) heads[e].push([b[0] + B[0] * (e ? 1 : -1) * 0.0031, b[1] + L.h + 0.0026, b[2] + B[2] * (e ? 1 : -1) * 0.0031]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
  const still = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); still.matrixAutoUpdate = false; scene.add(still);
  const ball = new THREE.SphereGeometry(L.r, 10, 8), on = new THREE.Color(L.on), off = new THREE.Color(L.off), lamps = heads.map((h) => { const im = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: off }), h.length); const M = new THREE.Matrix4(); h.forEach((q, i) => im.setMatrixAt(i, M.makeTranslation(q[0], q[1], q[2]))); im.computeBoundingSphere(); im.matrixAutoUpdate = false; scene.add(im); return im; });
  const PF = T.puff, puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(PF.r, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), PF.n), age = new Float32Array(PF.n).fill(9), px = new Float32Array(PF.n), py = new Float32Array(PF.n), M4 = new THREE.Matrix4();
  puffs.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.1, 0.08, T.z), 0.09); puffs.matrixAutoUpdate = false; puffs.visible = false; scene.add(puffs); for (let i = 0; i < PF.n; i++) puffs.setMatrixAt(i, M4.makeScale(0, 0, 0));
  const y0 = mound(Math.hypot((T.x0 + T.x1) / 2, T.z)); let shown = 0, lit = -1, puffT = 0, next = 0, live = false;
  // the chimney, at rest (world units)
  const CX = 0.077, CY = 0.0645;
  return {
    meshes: [still, ...lamps, puffs, ...parts.map((q) => q.o)],
    showAll() { puffs.visible = true; }, off() { return shown; }, lit() { return lit; },
    // FRAME-START
    update(tr, dt) {
      if (tr.off !== shown) { shown = tr.off; const dy = mound(Math.hypot((T.x0 + T.x1) / 2 + shown, T.z)) - y0; for (let i = 0; i < parts.length; i++) { const q = parts[i]; q.o.position.x = q.x + shown; q.o.position.y = q.y + dy; q.o.updateMatrix(); q.o.matrixWorldNeedsUpdate = true; } }
      const f = tr.ph ? Math.floor(tr.t * L.rate) & 1 : 2; if (f !== lit) { lit = f; lamps[0].material.color.copy(f === 0 ? on : off); lamps[1].material.color.copy(f === 1 ? on : off); }
      if (tr.ph && tr.ph !== 3) { puffT -= dt; if (puffT <= 0) { puffT = 1 / PF.rate; age[next] = 0; px[next] = CX + shown; py[next] = CY; next = (next + 1) % PF.n; live = true; } }
      if (!live) return; let any = false;
      for (let i = 0; i < PF.n; i++) { if (age[i] > PF.life) continue; age[i] += dt; const u = Math.min(1, age[i] / PF.life), s = u >= 1 ? 0 : (0.35 + 0.65 * u) * (1 - u * u); any = any || u < 1; M4.makeScale(s, s, s); M4.setPosition(px[i] - 0.012 * u, py[i] + 0.022 * u, T.z + 0.003 * Math.sin(i * 2.4)); puffs.setMatrixAt(i, M4); }
      puffs.instanceMatrix.needsUpdate = true; live = any; if (puffs.visible !== any) puffs.visible = any;
    },
    // FRAME-END
  };
}
