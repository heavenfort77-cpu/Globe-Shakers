// b91 the watched stretch of road (kid_play.js "show"): one gold strip over the road, one draw. Its buffers are made once;
// the points are written again only when the Kid picks a new stretch (or the layout changes).
import * as THREE from 'three';
import { KID_PLAY as KP } from './race_config.js';
import { ROAD_HALF } from './road_shape.js';

export function createKidGlow(scene, race) {
  if (!race.kp.show) return null;
  const SEG = 48, pos = new Float32Array((SEG + 1) * 6), uv = new Float32Array((SEG + 1) * 4), idx = [];
  for (let i = 0; i <= SEG; i++) { uv[i * 4] = i / SEG; uv[i * 4 + 1] = 0; uv[i * 4 + 2] = i / SEG; uv[i * 4 + 3] = 1; if (i < SEG) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
  const g = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pa); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const u = { col: { value: new THREE.Color(KP.look.colour) }, op: { value: 0 }, t: { value: 0 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 col; uniform float op, t; varying vec2 vU;
      void main() { float e = smoothstep(0.0, 0.1, vU.x) * smoothstep(1.0, 0.9, vU.x), s = abs(vU.y * 2.0 - 1.0);
        float rim = smoothstep(0.8, 0.9, s), run = 0.5 + 0.5 * sin(vU.x * 90.0 + s * 3.0 - t * 5.0);
        gl_FragColor = vec4(mix(col, vec3(1.0, 0.93, 0.6), max(rim, run * run * 0.8)), op * e * (0.45 + 0.55 * max(rim, run)));
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 1; scene.add(mesh);
  let spot = -1, lay = '', a = 0, writes = 0;
  const api = {
    mesh, info: () => ({ spot, shown: mesh.visible, amount: +a.toFixed(3), writes }), reset() { spot = -1; a = 0; mesh.visible = false; }, warm() { mesh.visible = true; u.op.value = 0.5; }, update: null };
  // FRAME-START
  function place(rt) {
    const span = Math.min(rt.n - 1, 2 * KP.show.half / rt.step); writes++;
    for (let j = 0; j <= SEG; j++) {
      const i3 = ((Math.round(spot - span / 2 + span * j / SEG) % rt.n + rt.n) % rt.n) * 3, nx = rt.nrm[i3], ny = rt.nrm[i3 + 1], nz = rt.nrm[i3 + 2], tx = rt.tan[i3], ty = rt.tan[i3 + 1], tz = rt.tan[i3 + 2];
      let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; const l = Math.hypot(bx, by, bz) || 1, h = KP.look.lift; bx *= ROAD_HALF / l; by *= ROAD_HALF / l; bz *= ROAD_HALF / l;
      const o = j * 6; pos[o] = rt.pos[i3] - bx + nx * h; pos[o + 1] = rt.pos[i3 + 1] - by + ny * h; pos[o + 2] = rt.pos[i3 + 2] - bz + nz * h; pos[o + 3] = rt.pos[i3] + bx + nx * h; pos[o + 4] = rt.pos[i3 + 1] + by + ny * h; pos[o + 5] = rt.pos[i3 + 2] + bz + nz * h;
    }
    pa.needsUpdate = true;
  }
  function update(r, dt) {
    const on = r.kp.spot >= 0 && r.shake.phase === 0;
    if (on && (r.kp.spot !== spot || r.layout !== lay)) { spot = r.kp.spot; lay = r.layout; a = 0; place(r.route); }
    a = on ? Math.min(1, a + dt * 3) : Math.max(0, a - dt * 4);
    if (mesh.visible !== a > 0) mesh.visible = a > 0;
    if (a > 0) { u.t.value += dt; u.op.value = KP.look.opacity * a * (0.85 + 0.15 * Math.sin(u.t.value * KP.look.pulse * 6.2832)); }
  }
  // FRAME-END
  api.update = update; return api;
}
