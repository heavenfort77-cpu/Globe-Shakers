// b110 Easter's giant eggs, the drawing: painted eggs that roll down the road on their side, and the shell that flies when BOOST
// smashes one. Three draws (one per egg painting, one for the bits), pooled. The sim part is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { eggLat } from './set_piece.js';

const E = SP.eggs, S = {}, N = E.n, UP = new THREE.Vector3(0, 1, 0);
// an egg lying across the road (long axis x), painted: zigzag band round the middle, dotted rings, stripes at the ends
function eggGeo(cols) {
  const seg = 40, rows = 30, p = [], c = [], nn = [], ix = [], C = cols.map((q) => new THREE.Color(q)), v = new THREE.Vector3();
  for (let r = 0; r <= rows; r++) for (let s = 0; s <= seg; s++) {
    const u = r / rows * 2 - 1, a = s / seg * Math.PI * 2, t = Math.acos(-u), prof = Math.sin(t) * (1 - 0.13 * u), x = -Math.cos(t) * E.long; p.push(x * E.r, Math.cos(a) * prof * E.r, Math.sin(a) * prof * E.r); v.set(x / (E.long * E.long), Math.cos(a) * prof, Math.sin(a) * prof).normalize(); nn.push(v.x, v.y, v.z);
    const zig = Math.abs(((a / (Math.PI * 2) * 10) % 1) * 2 - 1) * 0.16 - 0.08, dot = Math.hypot((((a / (Math.PI * 2) * 9) % 1) - 0.5) * 1.5, (Math.abs(u) - 0.52) / 0.16) < 0.42, q = Math.abs(u + zig) < 0.13 ? C[1] : dot ? C[2] : Math.abs(Math.abs(u) - 0.8) < 0.055 ? C[1] : C[0]; c.push(q.r, q.g, q.b); }
  for (let r = 0; r < rows; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}
export function createEggArt(scene, race) {
  const M4 = new THREE.Matrix4(), R4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), Q = new THREE.Quaternion(), K = new THREE.Vector3(), P = new THREE.Vector3(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0, side: THREE.DoubleSide });
  const eggs = []; for (let j = 0; j < N; j++) { const m = new THREE.Mesh(eggGeo(E.colours[j % E.colours.length]), mat); m.matrixAutoUpdate = false; m.visible = false; scene.add(m); eggs.push(m); }
  const bits = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(E.r * 0.3, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, flatShading: true }), N * E.bits), col = new THREE.Color(), dir = [], at = [];
  for (let j = 0; j < N; j++) { at.push(new THREE.Vector3()); for (let k = 0; k < E.bits; k++) { col.set(E.colours[j % E.colours.length][k % 3]); bits.setColorAt(j * E.bits + k, col); bits.setMatrixAt(j * E.bits + k, M4.makeScale(0, 0, 0)); } }
  for (let k = 0; k < E.bits; k++) { const y = 0.25 + 0.75 * ((k * 0.618) % 1), a = k * 2.4, r = Math.sqrt(1 - y * y); dir.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a))); }
  bits.boundingSphere = new THREE.Sphere(new THREE.Vector3(E.from[0], 0.01, E.from[1]), E.roll + 0.05); bits.matrixAutoUpdate = false; bits.visible = false; scene.add(bits);
  const meshes = [...eggs, bits]; let clock = 0, flying = false;
  // FRAME-START
  function update(g, dt, rt) {
    clock += dt; let fly = false;
    for (let j = 0; j < N; j++) {
      const m = eggs[j], out = g.out[j], show = g.ph > 0 && out >= 0 && !g.gone[j] && !rt.ceiling; if (m.visible !== show) m.visible = show;
      if (show) {
        // place on the road, turned by the distance rolled; at the top it pops up and wobbles; it shrinks away at the end
        const f = rt.eggs[0] - out / rt.step, i = Math.floor(f), w = f - i, a = ((i % rt.n) + rt.n) % rt.n * 3, b = ((i + 1) % rt.n + rt.n) % rt.n * 3, T = rt.tan, O = rt.pos, D = rt.nrm, lat = eggLat(g, j);
        Z.set(T[a], T[a + 1], T[a + 2]); Y.set(D[a], D[a + 1], D[a + 2]); X.crossVectors(Y, Z).normalize(); surfaceAt(O[a] * (1 - w) + O[b] * w + X.x * lat, O[a + 1] * (1 - w) + O[b + 1] * w + X.y * lat, O[a + 2] * (1 - w) + O[b + 2] * w + X.z * lat, S);
        const born = g.ph === 1 ? Math.min(1, (E.tell - g.t) * 4) : 1, end = Math.min(1, (E.roll - out) / 0.012), s = born * end * (g.ph === 1 && born < 1 ? 1 + 0.25 * Math.sin(born * Math.PI) : 1), turn = -out / E.r + (out === 0 ? 0.22 * Math.sin(clock * 16 + j * 2) : 0);
        Y.set(S.nx, S.ny, S.nz); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); M4.makeBasis(X, Y, Z); M4.multiply(R4.makeRotationX(turn)); M4.scale(K.set(s, s, s)); const h = E.r * s; M4.setPosition(S.x + S.nx * h, S.y + S.ny * h, S.z + S.nz * h); m.matrix.copy(M4); m.matrixWorldNeedsUpdate = true; at[j].set(S.x + S.nx * E.r, S.y + S.ny * E.r, S.z + S.nz * E.r);
      }
      const u = g.smashT[j] / E.bitT, live = u >= 0 && u < 1; if (live) fly = true;
      if (live || flying) for (let k = 0; k < E.bits; k++) { const d = dir[k], r = live ? 0.022 * Math.sqrt(u) : 0, s = live ? 1 - u * u : 0; P.set(at[j].x + d.x * r, at[j].y + d.y * r - 0.02 * u * u, at[j].z + d.z * r); Q.setFromAxisAngle(d, u * 9 + k); K.set(s, s, s); M4.compose(P, Q, K); bits.setMatrixAt(j * E.bits + k, M4); }
    }
    if (fly || flying) bits.instanceMatrix.needsUpdate = true; if (bits.visible !== fly) bits.visible = fly; flying = fly;
  }
  // FRAME-END
  return { meshes, update, showAll() { for (const m of meshes) m.visible = true; }, info() { let n = 0; for (const m of eggs) if (m.visible) n++; return { drawn: n, bits: bits.visible }; } };
}
