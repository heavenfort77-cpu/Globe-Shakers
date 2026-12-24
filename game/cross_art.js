// b119 (owner 2026-12-24 21:55 "go": New Year's figure eight): where the road runs over itself. A checkered square on the crossing, so it
// shows from afar, and a pair of lamps before it on both roads: amber when it is free, blinking red while a kart is coming on the other
// road. Three draws. Which karts are coming is worked out here from the race (read only); it changes nothing in the race.
import * as THREE from 'three';
import { CROSSING as X } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF } from './road_shape.js';

const S = {};
export function createCrossArt(scene, race) {
  const sets = {}, post = new THREE.CylinderGeometry(X.post / 2, X.post / 2, X.h, 6).translate(0, X.h / 2, 0), ball = new THREE.SphereGeometry(X.lamp, 10, 8).translate(0, X.h + X.lamp * 0.6, 0), postMat = new THREE.MeshStandardMaterial({ color: X.postColour, roughness: 0.6 }), lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff' }), tileMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const amber = new THREE.Color(X.free), red = new THREE.Color(X.coming), dark = new THREE.Color(X.off), white = new THREE.Color(X.tileA), gold = new THREE.Color(X.tileB), M4 = new THREE.Matrix4(), P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), meshes = [];
  const at = (rt, i) => { const a = ((i % rt.n) + rt.n) % rt.n * 3; P.set(rt.pos[a], rt.pos[a + 1], rt.pos[a + 2]); N.set(rt.nrm[a], rt.nrm[a + 1], rt.nrm[a + 2]); T.set(rt.tan[a], rt.tan[a + 1], rt.tan[a + 2]); B.crossVectors(N, T).normalize(); };
  for (const L of ['A', 'B']) {
    const rt = race.routes[L], c = rt.cross2; if (c.length < 2) continue;
    // the square: tiles along both roads' directions, so it fits the angle they meet at
    at(rt, c[0]); const o = P.clone(), t0 = T.clone(); at(rt, c[1]); const t1 = T.clone(), p = [], col = [], n = [], k = X.tiles, up = t0.x * t1.z - t0.z * t1.x > 0, sin = o.clone().set(0, 0, 0).crossVectors(t0, t1).length(), r = ROAD_HALF * X.share / sin;
    for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) {
      const q = (a, b) => { surfaceAt(o.x + t0.x * a + t1.x * b, o.y, o.z + t0.z * a + t1.z * b, S); return [S.x + S.nx * X.lift, S.y + S.ny * X.lift, S.z + S.nz * X.lift]; }, e = (w) => (w / k * 2 - 1) * r, c0 = q(e(u), e(v)), c1 = q(e(u + 1), e(v)), c2 = q(e(u + 1), e(v + 1)), c3 = q(e(u), e(v + 1)), h = (u + v) % 2 ? white : gold;
      for (const w of up ? [c0, c2, c1, c0, c3, c2] : [c0, c1, c2, c0, c2, c3]) { p.push(...w); n.push(0, 1, 0); col.push(h.r, h.g, h.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere();
    const tiles = new THREE.Mesh(g, tileMat), posts = new THREE.InstancedMesh(post, postMat, 4), lamps = new THREE.InstancedMesh(ball, lampMat, 4);
    for (let j = 0; j < 2; j++) { at(rt, c[j] - Math.round(X.before / rt.step)); for (const sd of [0, 1]) { const w = (sd ? 1 : -1) * (ROAD_HALF + X.out); surfaceAt(P.x + B.x * w, P.y + B.y * w, P.z + B.z * w, S); M4.makeTranslation(S.x, S.y, S.z); posts.setMatrixAt(j * 2 + sd, M4); lamps.setMatrixAt(j * 2 + sd, M4); lamps.setColorAt(j * 2 + sd, amber); } }
    for (const m of [tiles, posts, lamps]) { if (m.computeBoundingSphere) m.computeBoundingSphere(); m.matrixAutoUpdate = false; m.visible = L === race.layout; scene.add(m); meshes.push(m); }
    sets[L] = { tiles, posts, lamps, c, n: rt.n, look: X.look / rt.step, past: X.past / rt.step, state: [-1, -1], busy: [false, false] };
  }
  let shown = race.layout, clock = 0;
  const see = (L, v) => { const q = sets[L]; if (q) { q.tiles.visible = v; q.posts.visible = v; q.lamps.visible = v; } };
  // FRAME-START
  function update(rc, dt) {
    if (rc.layout !== shown) { see('A', rc.layout === 'A'); see('B', rc.layout === 'B'); shown = rc.layout; }
    const q = sets[rc.layout]; if (!q) return; clock += dt; q.busy[0] = q.busy[1] = false;
    // a kart on road j on its way to the crossing (or just on it) turns the lamps of the other road red
    if (!rc.route.ceiling) for (let i = 0; i < rc.karts.length; i++) { const k = rc.karts[i]; if (k.air || k.hop || k.fl.m || k.putT > 0) continue; for (let j = 0; j < 2; j++) { let d = (q.c[j] - k.ri + q.n) % q.n; if (d > q.n / 2) d -= q.n; if (d <= q.look && d >= -q.past) q.busy[1 - j] = true; } }
    let dirty = false; for (let j = 0; j < 2; j++) { const s = !q.busy[j] ? 0 : Math.floor(clock * X.blink * 2) % 2 ? 1 : 2; if (s === q.state[j]) continue; q.state[j] = s; const h = s === 0 ? amber : s === 1 ? red : dark; q.lamps.setColorAt(j * 2, h); q.lamps.setColorAt(j * 2 + 1, h); dirty = true; }
    if (dirty) q.lamps.instanceColor.needsUpdate = true;
  }
  // FRAME-END
  return { meshes, update, showAll() { see('A', true); see('B', true); shown = ''; }, info(rc) { const q = sets[rc.layout]; return q ? { at: q.c, n: q.n, look: q.look, past: q.past, busy: [...q.busy], shown: q.tiles.visible, karts: rc.karts.map((k) => (k.air || k.hop || k.fl.m || k.putT > 0 || rc.route.ceiling ? -1 : k.ri)), blink: q.state.join() } : null; } };
}
