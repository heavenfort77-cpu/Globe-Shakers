// b97 the ceiling track of a Globe Shake (shake_ride.js): the twin of the road, glowing on the dome, with arrows running the
// way to drive, a bar at every gate and a brighter one at the player's next gate. One strip per layout, one draw, built once,
// shown only in a Shake. Values: race_config.js CEIL_ROAD.
import * as THREE from 'three';
import { CEIL_ROAD as CR, ROAD_SNOW as RS } from './race_config.js';
import { ROAD_HALF } from './road_shape.js';
import { surfaceAt } from './track_geom.js';

export function createCeilRoad(scene, race, track) {
  if (!race.routes.A.up) return null;
  const look = RS.looks[track] || { road: '#8a7f74', edge: '#ffcf4a' }, u = { op: { value: 0 }, t: { value: 0 }, next: { value: 0 }, road: { value: new THREE.Color(look.road).lerp(new THREE.Color('#ffffff'), CR.lift) }, edge: { value: new THREE.Color(CR.edge) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 d; varying vec3 vD; void main() { vD = d; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // vD: x across (-1..1), y along (units from the start), z distance to the nearest gate
    fragmentShader: `uniform float op, t, next; uniform vec3 road, edge; varying vec3 vD;
      void main() { float s = abs(vD.x), rim = smoothstep(0.86, 0.92, s), a = fract((vD.y - s * 0.012) / ${CR.arrowGap.toFixed(4)} - t * ${CR.arrowRate.toFixed(2)});
        float arrow = smoothstep(0.0, 0.06, a) * (1.0 - smoothstep(0.22, 0.28, a)) * (1.0 - smoothstep(0.42, 0.5, s)), gate = 1.0 - smoothstep(0.0012, 0.0018, vD.z), mine = gate * (1.0 - step(0.004, abs(vD.y - next)));
        vec3 c = mix(road, edge, max(rim, arrow * 0.8)); c = mix(c, vec3(1.0), gate * 0.6 + mine * (0.3 + 0.1 * sin(t * 9.0)));
        gl_FragColor = vec4(c, op * mix(${CR.opacity.toFixed(2)}, 1.0, max(max(rim, arrow), gate)));
        #include <colorspace_fragment>
      }` });
  const lay = {}, S = {}, C = 7;
  for (const L of ['A', 'B']) {
    const rt = race.routes[L].up, every = Math.max(1, Math.round(CR.every / rt.step)), rows = Math.ceil(rt.n / every), P = new Float32Array((rows + 1) * C * 3), D = new Float32Array((rows + 1) * C * 3), idx = [];
    for (let r = 0; r <= rows; r++) {
      const i = r === rows ? 0 : r * every, i3 = i * 3, N = [rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]], T = [rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]], X = [N[1] * T[2] - N[2] * T[1], N[2] * T[0] - N[0] * T[2], N[0] * T[1] - N[1] * T[0]], along = (r === rows ? rt.n : i) * rt.step;
      let gd = 9; for (const g of rt.gates) { const q = Math.abs(i - g); gd = Math.min(gd, Math.min(q, rt.n - q) * rt.step); }
      for (let c = 0; c < C; c++) { const x = c / (C - 1) * 2 - 1, o = (r * C + c) * 3; surfaceAt(rt.pos[i3] + X[0] * x * ROAD_HALF, rt.pos[i3 + 1] + X[1] * x * ROAD_HALF, rt.pos[i3 + 2] + X[2] * x * ROAD_HALF, S);
        P[o] = S.x + S.nx * CR.off; P[o + 1] = S.y + S.ny * CR.off; P[o + 2] = S.z + S.nz * CR.off; D[o] = x; D[o + 1] = along; D[o + 2] = gd;
        if (r < rows && c < C - 1) { const v = r * C + c; idx.push(v, v + C, v + 1, v + 1, v + C, v + C + 1); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('d', new THREE.BufferAttribute(D, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 3; scene.add(m); lay[L] = m;
  }
  let a = 0, on = 'A';
  const api = { meshes: [lay.A, lay.B], info: () => ({ shown: lay.A.visible || lay.B.visible, amount: +a.toFixed(3) }), warm() { lay.A.visible = lay.B.visible = true; u.op.value = 0.5; }, reset() { a = 0; lay.A.visible = lay.B.visible = false; }, update: null };
  // FRAME-START
  api.update = function update(r, gate, dt) {
    const ph = r.shake.phase, up = ph === 1 || ph === 2; if (up && a === 0) on = r.layout;
    a = up ? Math.min(1, a + dt / CR.fade) : Math.max(0, a - dt / CR.fade); const v = a > 0;
    if (lay[on].visible !== v) lay[on].visible = v; const o = on === 'A' ? 'B' : 'A'; if (lay[o].visible) lay[o].visible = false;
    if (v) { u.t.value += dt; u.op.value = a; if (ph === 2) { const rt = r.route; u.next.value = rt.gates[gate] * rt.step; } }
  };
  // FRAME-END
  return api;
}
