// b105 New Year's fireworks, the drawing: three rockets with spark tails, a light standing on each landing spot while they fly, and a
// palm of coloured sparks where each lands. Three draws, everything pooled. The sim part is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF } from './road_shape.js';
import { sideOf, burstIn } from './set_piece.js';

const W = SP.fireworks, S = {}, N = W.aim.length, UP = new THREE.Vector3(0, 1, 0);
// a toy rocket pointing up: body, nose, stick (vertex colours)
function rocketGeo(L) {
  const parts = [[new THREE.CylinderGeometry(L * 0.16, L * 0.16, L * 0.5, 8), 0, '#e8364f'], [new THREE.ConeGeometry(L * 0.23, L * 0.3, 8), L * 0.4, '#ffd24a'], [new THREE.CylinderGeometry(L * 0.035, L * 0.035, L * 0.75, 5), -L * 0.5, '#f4ead8']], p = [], c = [], q = new THREE.Color();
  for (const [g, y, col] of parts) { const f = g.toNonIndexed(), a = f.attributes.position, m = f.attributes.normal; q.set(col); for (let i = 0; i < a.count; i++) { p.push(a.getX(i), a.getY(i) + y, a.getZ(i)); const l = 0.72 + 0.28 * (0.6 * m.getX(i) + 0.8 * m.getY(i)); c.push(q.r * l, q.g * l, q.b * l); } g.dispose(); f.dispose(); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return o;
}
export function createWorksArt(scene, race) {
  const rt = race.routes.A, nS = W.sparks, nT = W.tail, per = nS + nT, M4 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), K = new THREE.Vector3(), V = new THREE.Vector3();
  // the middle of each landing spot, left (0) and right (1) of the road's middle
  const mid = (ROAD_HALF - W.past) / 2 + 0.0004, land = [];
  for (let j = 0; j < N; j++) for (const sd of [-1, 1]) {
    const i = rt.works[j] * 3, n = rt.nrm, t = rt.tan, bx = n[i + 1] * t[i + 2] - n[i + 2] * t[i + 1], by = n[i + 2] * t[i] - n[i] * t[i + 2], bz = n[i] * t[i + 1] - n[i + 1] * t[i];
    surfaceAt(rt.pos[i] + bx * sd * mid, rt.pos[i + 1] + by * sd * mid, rt.pos[i + 2] + bz * sd * mid, S); land.push(new THREE.Vector3(S.x, S.y + 0.0006, S.z));
  }
  const at = (fw, j) => land[j * 2 + (sideOf(fw, j) > 0 ? 1 : 0)];
  const from = W.aim.map((_, j) => new THREE.Vector3(W.from[0] + W.fromGap * (N / 2 - 0.5 - j), W.from[1], W.from[2]));
  // spark directions: an even dome, and the turn that points each spark outwards
  const dir = [], turn = [], white = new THREE.Color('#fff6dc'), tint = new THREE.Color();
  for (let k = 0; k < nS; k++) { const y = 0.12 + 0.88 * (k + 0.5) / nS, r = Math.sqrt(1 - y * y), a = k * 2.39996; dir.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a))); turn.push(new THREE.Quaternion().setFromUnitVectors(UP, dir[k])); }
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(W.r, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), N * per);
  for (let j = 0; j < N; j++) for (let k = 0; k < per; k++) { tint.set(W.colours[j % W.colours.length]); if (k % 4 === 0) tint.lerp(white, 0.8); sparks.setColorAt(j * per + k, tint); sparks.setMatrixAt(j * per + k, M4.makeScale(0, 0, 0)); }
  const rockets = new THREE.InstancedMesh(rocketGeo(W.rocket), new THREE.MeshBasicMaterial({ vertexColors: true }), N);
  // the standing light: brightest at its foot, nothing at the top
  const bg = new THREE.CylinderGeometry(W.beamR * 0.75, W.beamR, W.beamH, 14, 3, true); bg.translate(0, W.beamH / 2, 0);
  const bc = []; for (let i = 0; i < bg.attributes.position.count; i++) { const e = 1 - bg.attributes.position.getY(i) / W.beamH; bc.push(e * e, e * e, e * e); } bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  const beams = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), N); beams.renderOrder = 3;
  for (let j = 0; j < N; j++) { beams.setColorAt(j, tint.set(W.colours[j % W.colours.length])); beams.setMatrixAt(j, M4.makeScale(0, 0, 0)); rockets.setMatrixAt(j, M4); }
  // one bound round the whole show (three.js would take it from the first, hidden, places)
  const all = new THREE.Box3().setFromPoints([...land, ...from]); all.max.y += W.arc + 0.02; const ball = all.getBoundingSphere(new THREE.Sphere());
  const meshes = [sparks, rockets, beams]; for (const o of meshes) { o.boundingSphere = ball.clone(); o.matrixAutoUpdate = false; o.visible = false; scene.add(o); }
  let ph = 0, clock = 0, op = 0, lit = 0, flying = 0, burning = 0;
  const COL = W.colours.map((c) => new THREE.Color(c));
  // FRAME-START
  function see(v) { for (let i = 0; i < meshes.length; i++) if (meshes[i].visible !== v) meshes[i].visible = v; }
  // where rocket j is at share u of its flight
  function path(a, b, u, out) { const w = 1 - u; out.set(a.x * w + b.x * u, a.y * w + b.y * u + 4 * W.arc * u * w, a.z * w + b.z * u); }
  function update(fw, dt) {
    if (fw.ph !== ph) { ph = fw.ph; see(ph > 0); }
    if (!ph) { lit = flying = burning = 0; return; }
    clock += dt; lit = flying = burning = 0;
    for (let j = 0; j < N; j++) {
      const inT = burstIn(fw, j), L = at(fw, j), o = j * per, all0 = W.tell + W.gap * j, el = all0 - inT;
      if (inT > 0) {
        // in the air: rocket and tail; on the road: the light and small sparks jumping
        const u = el / all0, grow = Math.min(1, el * 8), F = from[j]; path(F, L, u, P); path(F, L, Math.min(1, u + 0.02), V); V.sub(P).normalize(); Q.setFromUnitVectors(UP, V); K.set(grow, grow, grow); M4.compose(P, Q, K); rockets.setMatrixAt(j, M4); flying++;
        for (let k = 0; k < nT; k++) { const b = u - 0.022 * (k + 0.8); if (b <= 0) M4.makeScale(0, 0, 0); else { const s = (1 - k / nT) * (1.5 + 0.5 * Math.sin(clock * 40 + k * 2)); path(F, L, b, P); M4.makeScale(s, s, s); M4.setPosition(P.x, P.y, P.z); } sparks.setMatrixAt(o + nS + k, M4); }
        op = W.beam * Math.min(1, el * 5) * (0.8 + 0.2 * Math.sin(clock * 22 + j)); M4.makeScale(1, 1, 1); M4.setPosition(L.x, L.y, L.z); beams.setMatrixAt(j, M4); tint.copy(COL[j % COL.length]).multiplyScalar(op); beams.setColorAt(j, tint); lit++;
        const g = Math.min(1, el * 4);
        for (let k = 0; k < nS; k++) { const q = (clock * 2.1 + k * 0.41421) % 1, s = k % 2 ? 0 : g * 0.8 * (1 - q * q), D = dir[k]; K.set(s, s * 1.7, s); P.set(L.x + D.x * W.wide * (0.35 + 0.35 * q), L.y + W.high * 0.4 * 4 * q * (1 - q) + 0.0006, L.z + D.z * W.wide * (0.35 + 0.35 * q)); M4.compose(P, turn[k], K); sparks.setMatrixAt(o + k, M4); }
        continue;
      }
      M4.makeScale(0, 0, 0); rockets.setMatrixAt(j, M4); beams.setMatrixAt(j, M4); for (let k = 0; k < nT; k++) sparks.setMatrixAt(o + nS + k, M4);
      const b = -inT, left = W.burn - b; if (left <= 0) { for (let k = 0; k < nS; k++) sparks.setMatrixAt(o + k, M4); continue; }
      // the burst: a ring of low sparks as wide as the part that slows, and over it a palm that spreads above the karts' heads. Each
      // spark points the way it flies; a flash of light at the foot
      burning++; const fade = Math.min(1, left / 0.3), flash = fade * (0.55 + 0.9 * Math.max(0, 1 - b * 5)) * (0.85 + 0.15 * Math.sin(clock * 30 + j));
      M4.makeScale(1.3, 0.4, 1.3); M4.setPosition(L.x, L.y, L.z); beams.setMatrixAt(j, M4); tint.copy(COL[j % COL.length]).multiplyScalar(flash); beams.setColorAt(j, tint);
      for (let k = 0; k < nS; k++) {
        const q = (b * 2.4 + k * 0.41421) % 1, first = b * 2.4 < 1 ? Math.min(1, b * 6) : 1, D = dir[k], r = Math.hypot(D.x, D.z), dx = D.x / r, dz = D.z / r, low = k % 3 === 0, up = low ? W.high * 0.35 : W.high * (0.75 + 0.25 * D.y), wide = low ? W.wide : W.palm * (0.55 + 0.45 * r), e = low ? q : q * q;
        P.set(L.x + dx * wide * e, L.y + up * (low ? 2.6 * q * (1 - q) + 0.1 : 1.9 * q - 0.95 * q * q), L.z + dz * wide * e);
        V.set(dx * wide * (low ? 1 : 2 * q), up * (low ? 2.6 - 5.2 * q : 1.9 - 1.9 * q), dz * wide * (low ? 1 : 2 * q)).normalize(); Q.setFromUnitVectors(UP, V);
        const z = fade * first * (low ? 0.9 : 1) * (1 - q * q * 0.75); K.set(z * 0.62, z * 4.2, z * 0.62); M4.compose(P, Q, K); sparks.setMatrixAt(o + k, M4);
      }
    }
    sparks.instanceMatrix.needsUpdate = true; rockets.instanceMatrix.needsUpdate = true; beams.instanceMatrix.needsUpdate = true; beams.instanceColor.needsUpdate = true;
  }
  // FRAME-END
  return { meshes, update, showAll() { see(true); ph = -1; }, info() { return { shown: sparks.visible, lit, flying, burning, op }; } };
}
