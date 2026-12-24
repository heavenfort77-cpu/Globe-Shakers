// b107 Halloween's ghosts, the drawing: three soft sheets that rise beside the road, float across and sink again, each with a glow;
// and the scene's lights, turned down while they are out and nearly off for a player who touched one. Two draws. The sim part
// is set_piece.js.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { ghostU, ghostLat } from './set_piece.js';

const H = SP.ghosts, S = {}, N = H.aim.length;
// a sheet with a wavy hem, two eyes and a mouth (vertex colours, its front towards +z)
function ghostGeo(h) {
  const prof = [[0.34, 0], [0.35, 0.12], [0.31, 0.4], [0.29, 0.62], [0.25, 0.8], [0.15, 0.94], [0.0001, 1]], seg = 18, p = [], c = [], ix = [], q = new THREE.Color(H.colour), foot = new THREE.Color(H.glow);
  for (let r = 0; r < prof.length; r++) for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, wave = r < 2 ? Math.sin(a * 6) : 0, R = prof[r][0] * (1 + 0.12 * wave) * h, y = (prof[r][1] + (r === 0 ? 0.07 * wave : 0)) * h; p.push(Math.sin(a) * R, y, Math.cos(a) * R); const m = Math.min(1, prof[r][1] * 1.6), l = 0.82 + 0.18 * Math.cos(a); c.push((foot.r + (q.r - foot.r) * m) * l, (foot.g + (q.g - foot.g) * m) * l, (foot.b + (q.b - foot.b) * m) * l); }
  for (let r = 0; r < prof.length - 1; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  // eyes and mouth: dark flat ovals just proud of the sheet, front and back, so it looks at you from both ends of the road
  for (const f of [1, -1]) for (const [x, y, rx, ry] of [[-0.1, 0.7, 0.05, 0.085], [0.1, 0.7, 0.05, 0.085], [0, 0.5, 0.055, 0.075]]) { const o = p.length / 3, z = (y > 0.6 ? 0.275 : 0.315) * f; p.push(x * h, y * h, z * h); c.push(0.012, 0.01, 0.03); for (let s = 0; s <= 10; s++) { const a = s / 10 * Math.PI * 2 * f; p.push((x + Math.cos(a) * rx) * h, (y + Math.sin(a) * ry) * h, z * h); c.push(0.012, 0.01, 0.03); if (s) ix.push(o, o + s, o + s + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
}
export function createGhostArt(scene, race, lights) {
  const rt = race.routes.A, M4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), full = lights.map((l) => l.intensity);
  // per ghost: the road's middle there, the direction across it and along it
  const mid = [], across = [], along = [];
  for (let j = 0; j < N; j++) { const i = rt.ghosts[j] * 3, n = rt.nrm, t = rt.tan; mid.push(new THREE.Vector3(rt.pos[i], rt.pos[i + 1], rt.pos[i + 2])); across.push(new THREE.Vector3(n[i + 1] * t[i + 2] - n[i + 2] * t[i + 1], n[i + 2] * t[i] - n[i] * t[i + 2], n[i] * t[i + 1] - n[i + 1] * t[i]).normalize()); along.push(new THREE.Vector3(t[i], 0, t[i + 2]).normalize()); }
  const sheets = new THREE.InstancedMesh(ghostGeo(H.h), new THREE.MeshBasicMaterial({ vertexColors: true }), N);
  // the glow: a soft disc standing behind each sheet, seen along the road, brightest in the middle
  const gp = [0, 0, 0], gc = [1, 1, 1], gi = []; for (let s = 0; s <= 24; s++) { const a = s / 24 * Math.PI * 2; gp.push(Math.cos(a) * H.glowR * 0.5, Math.sin(a) * H.glowR * 0.5, 0, Math.cos(a) * H.glowR, Math.sin(a) * H.glowR, 0); gc.push(0.45, 0.45, 0.45, 0, 0, 0); if (s) { const o = 1 + s * 2; gi.push(0, o - 2, o, o - 2, o - 1, o, o - 1, o + 1, o); } }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); gg.setIndex(gi);
  const glow = new THREE.InstancedMesh(gg, new THREE.MeshBasicMaterial({ color: H.glow, vertexColors: true, transparent: true, opacity: H.glowOp, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), N); glow.renderOrder = 3;
  const ball = new THREE.Box3().setFromPoints(mid).expandByScalar(H.reach + H.h * 2).getBoundingSphere(new THREE.Sphere()), meshes = [sheets, glow];
  for (const o of meshes) { for (let j = 0; j < N; j++) o.setMatrixAt(j, M4.makeScale(0, 0, 0)); o.boundingSphere = ball.clone(); o.matrixAutoUpdate = false; o.visible = false; scene.add(o); }
  let ph = 0, clock = 0, share = 1, up = 0;
  // FRAME-START
  function see(v) { for (let i = 0; i < meshes.length; i++) if (meshes[i].visible !== v) meshes[i].visible = v; }
  function update(gh, dt, off) {
    // the lights go to where they should be, and stay untouched once there
    const want = off ? 1 : gh.dark > 0 ? H.dark : gh.ph ? H.dip : 1;
    if (share !== want) { share += (want - share) * Math.min(1, dt * H.ease); if (Math.abs(share - want) < 0.004) share = want; for (let i = 0; i < lights.length; i++) lights[i].intensity = full[i] * share; }
    if (gh.ph !== ph) { ph = gh.ph; see(ph > 0); }
    if (!ph) { up = 0; return; }
    clock += dt; up = 0;
    for (let j = 0; j < N; j++) {
      // rises over the last second of the warning; sinks once across
      const u = ghostU(gh, j, 0), lat = ghostLat(gh, j, 0), rise = ph === 1 ? Math.min(1, (H.tell - gh.t) / (H.tell * 0.7)) : 1, past = u >= 1 ? 0 : Math.min(1, (1 - u) * 6), s = rise * rise * (3 - 2 * rise) * past;
      if (s > 0) up++;
      const m = mid[j], a = across[j], y = H.lift + H.bob * Math.sin(clock * 3.1 + j * 2.2) - (1 - s) * H.h * 0.6;
      surfaceAt(m.x + a.x * lat, m.y + a.y * lat, m.z + a.z * lat, S);
      Z.copy(along[j]); X.crossVectors(Y, Z); M4.makeBasis(X, Y, Z); const w = Math.max(0.0001, s) * (1 + 0.05 * Math.sin(clock * 5 + j)); M4.scale(X.set(w, Math.max(0.0001, s), w)); M4.setPosition(S.x, S.y + y, S.z); sheets.setMatrixAt(j, M4);
      M4.setPosition(S.x, S.y + y + H.h * 0.55, S.z); glow.setMatrixAt(j, M4);
    }
    sheets.instanceMatrix.needsUpdate = true; glow.instanceMatrix.needsUpdate = true;
  }
  // FRAME-END
  return { meshes, update, showAll() { see(true); ph = -1; }, info() { return { shown: sheets.visible, up, share: +share.toFixed(3) }; } };
}
