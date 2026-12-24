// b104 Lunar New Year's dragon fire, the drawing: cotton-ball flames from the dance dragon's own mouth to the road, the glow that
// shows which side will burn, red eyes, smoke from the nostrils. Five draws. The sim part is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF } from './road_shape.js';

const F = SP.fire, S = {};
// the dragon's head as built (tools/interiors.py dragon_dance): middle, ahead, sideways
const HB = [0.106, 0.0917, 0.0258], HF = [0.8192, 0.5736], HS = [0.5736, -0.8192];
const at = (f, s, y) => [HB[0] + HF[0] * f + HS[0] * s, HB[1] + y, HB[2] + HF[1] * f + HS[1] * s];
export function createFireArt(scene, race) {
  const rt = race.routes.A, i0 = rt.fire, hw = ROAD_HALF, span = Math.round(F.len / 2 / rt.step), spot = (di, lat, up, out) => {
    const i = ((i0 + di + rt.n) % rt.n) * 3, N = rt.nrm, T = rt.tan, bx = N[i + 1] * T[i + 2] - N[i + 2] * T[i + 1], by = N[i + 2] * T[i] - N[i] * T[i + 2], bz = N[i] * T[i + 1] - N[i + 1] * T[i];
    surfaceAt(rt.pos[i] + bx * lat, rt.pos[i + 1] + by * lat, rt.pos[i + 2] + bz * lat, S); out[0] = S.x + S.nx * up; out[1] = S.y + S.ny * up; out[2] = S.z + S.nz * up; return out; };
  const nJ = F.jet, nP = F.patch, n = nJ + nP, col = F.colours.map((c) => new THREE.Color(c)), geo = new THREE.IcosahedronGeometry(F.r, 1), flames = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), n);
  // per side: where the jet lands, and the places of the flames on the road (x, y, z each)
  const land = [new Float32Array(3), new Float32Array(3)], P = [new Float32Array(nP * 3), new Float32Array(nP * 3)], tmp = [0, 0, 0];
  for (const b of [0, 1]) { const sd = b ? 1 : -1; land[b].set(spot(0, sd * (hw - F.past) / 2, 0.002, tmp));
    for (let k = 0; k < nP; k++) { const u = ((k * 0.618) % 1) * 2 - 1, v = (k + 0.5) / nP; P[b].set(spot(Math.round(u * span * 0.92), sd * (-F.past + 0.002 + (hw + F.past - 0.003) * v), 0.0012, tmp), k * 3); } }
  for (let k = 0; k < n; k++) flames.setColorAt(k, col[k < nJ ? Math.min(3, Math.floor(k / nJ * 4)) : k % 4]);
  const M4 = new THREE.Matrix4(); for (let k = 0; k < n; k++) flames.setMatrixAt(k, M4.makeScale(0, 0, 0));
  flames.boundingSphere = new THREE.Sphere(new THREE.Vector3((F.mouth[0] + F.aim[0]) / 2, 0.045, (F.mouth[2] + F.aim[1]) / 2), 0.07); flames.matrixAutoUpdate = false; flames.visible = false; scene.add(flames);
  // the glow: one patch per side, brightest in the middle, nothing at its rim
  const glowMat = new THREE.MeshBasicMaterial({ color: F.glow, transparent: true, opacity: 0, vertexColors: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  const glow = [-1, 1].map((sd) => {
    const p = [], c = [], ix = [], R = 2 * span + 1, W = 7; for (let r = 0; r < R; r++) for (let w = 0; w < W; w++) { const v = w / (W - 1), u = r / (R - 1); p.push(...spot(r - span, sd * (-F.past + (hw + F.past) * v), 0.0007, tmp)); const e = Math.min(1, 6 * Math.min(u, 1 - u)) * (w === 0 ? 0.55 : 1); c.push(e, e, e); }
    for (let r = 0; r < R - 1; r++) for (let w = 0; w < W - 1; w++) { const a = r * W + w, b = a + W; if (sd > 0) ix.push(a, b, a + 1, a + 1, b, b + 1); else ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, glowMat); m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 3; scene.add(m); return m; });
  const eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0037, 10, 8), new THREE.MeshBasicMaterial({ color: F.eye }), 2); for (const k of [0, 1]) { const q = at(0.0125, (k ? 1 : -1) * 0.0155, 0.0195); eyes.setMatrixAt(k, M4.makeTranslation(q[0], q[1], q[2])); } eyes.computeBoundingSphere(); eyes.matrixAutoUpdate = false; eyes.visible = false; scene.add(eyes);
  const SM = F.smoke, smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(SM.r, 1), new THREE.MeshStandardMaterial({ color: '#e9e4dc', roughness: 1 }), SM.n), nose = [at(0.0515, -0.006, 0.0105), at(0.0515, 0.006, 0.0105)];
  smoke.boundingSphere = new THREE.Sphere(new THREE.Vector3(nose[0][0], nose[0][1], nose[0][2]), 0.04); smoke.matrixAutoUpdate = false; smoke.visible = false; scene.add(smoke); for (let k = 0; k < SM.n; k++) smoke.setMatrixAt(k, M4.makeScale(0, 0, 0));
  const D = [F.wait, F.tell, F.burn], m = F.mouth; let ph = 0, clock = 0, op = 0;
  const see = (o, v) => { if (o.visible !== v) o.visible = v; };
  return {
    meshes: [flames, glow[0], glow[1], eyes, smoke], showAll() { for (const o of [flames, glow[0], glow[1], eyes, smoke]) o.visible = true; ph = -1; }, info() { return { flames: flames.visible, glow: glow[0].visible ? -1 : glow[1].visible ? 1 : 0, op, eyes: eyes.visible }; },
    // FRAME-START
    update(fi, dt) {
      const b = fi.side > 0 ? 1 : 0;
      if (fi.ph !== ph) { ph = fi.ph; see(flames, ph > 0); see(eyes, ph > 0); see(smoke, ph === 1); see(glow[b], ph > 0); see(glow[1 - b], false); }
      if (!ph) return; clock += dt; const el = D[ph] - fi.t, left = fi.t;
      op = ph === 1 ? (0.65 + 0.3 * Math.sin(el * 26)) * Math.min(1, el * 5) : 0.9 * Math.min(1, left * 5); glowMat.opacity = op;
      if (ph === 1) {
        for (let k = 0; k < SM.n; k++) { const u = (el / SM.life + k / SM.n) % 1, s = el * 3 < k / SM.n ? 0 : (0.3 + 0.7 * u) * (1 - u * u), q = nose[k & 1]; M4.makeScale(s, s, s); M4.setPosition(q[0] + HF[0] * 0.012 * u, q[1] + 0.014 * u, q[2] + HF[1] * 0.012 * u); smoke.setMatrixAt(k, M4); }
        smoke.instanceMatrix.needsUpdate = true;
        const E = P[b], g = F.ember * Math.min(1, el * 3);
        for (let k = 0; k < nJ; k++) flames.setMatrixAt(k, M4.makeScale(0, 0, 0));
        for (let k = 0; k < nP; k++) { const f = 0.5 + 0.5 * Math.sin(clock * (14 + k % 5) + k * 1.9), s = k % 2 ? 0 : g * (0.45 + 0.3 * f), h = s * (1.6 + f); M4.makeScale(s, h, s); M4.setPosition(E[k * 3], E[k * 3 + 1] + F.r * 0.6 * h, E[k * 3 + 2]); flames.setMatrixAt(nJ + k, M4); }
        flames.instanceMatrix.needsUpdate = true; return;
      }
      // the jet reaches the road in 0.18 s and dies out over the last 0.25 s; the flames on the road stand up behind it
      const L = land[b], reach = Math.min(1, el / 0.18), fade = Math.min(1, left / 0.25);
      for (let k = 0; k < nJ; k++) { const u = (clock * 2.6 + k / nJ) % 1, on = u < reach ? fade : 0, s = on * (0.45 + 0.95 * u) * (0.85 + 0.15 * Math.sin(clock * 31 + k * 2.1)), w = 1 - u, j = 0.0028 * u;
        M4.makeScale(s, s, s); M4.setPosition(m[0] * w + L[0] * u + j * Math.sin(k * 2.4 + clock * 9), m[1] * w + L[1] * u + 0.012 * u * w, m[2] * w + L[2] * u + j * Math.cos(k * 1.7 + clock * 8)); flames.setMatrixAt(k, M4); }
      const up = Math.min(1, Math.max(0, (el - 0.12) / 0.2)) * fade, Q = P[b];
      for (let k = 0; k < nP; k++) { const f = 0.5 + 0.5 * Math.sin(clock * (11 + k % 5) + k * 1.9), s = up * (0.45 + 0.4 * f), h = up * (0.7 + 0.9 * f); M4.makeScale(s, h, s); M4.setPosition(Q[k * 3], Q[k * 3 + 1] + F.r * 0.6 * h, Q[k * 3 + 2]); flames.setMatrixAt(nJ + k, M4); }
      flames.instanceMatrix.needsUpdate = true;
    },
    // FRAME-END
  };
}
