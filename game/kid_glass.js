// b94 the glass between the racers and the Kid (owner 2026-12-24 00:22 "the kid does not read as outside globe"). Two things
// inside the globe never had: a pane you can see (a cool haze on all that lies beyond it, slanted glare, a brighter edge near
// the camera, the Kid's breath on it) and the globe's rim standing outside the foot of the glass, which the Kid peeks over.
// One draw each. The pane replaces the old plain see-through sphere. Values: race_config.js KID_GLASS.
import * as THREE from 'three';
import { KID_GLASS as KG } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';

export function createKidGlass(parent, baseHex, track) {
  const u = { k: { value: 0 }, t: { value: 0 }, dir: { value: new THREE.Vector2(0, 1) }, c: { value: new THREE.Vector3(0, TC.domeLift, 0) }, haze: { value: new THREE.Color(KG.haze.colour) } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.BackSide,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float k, t; uniform vec2 dir; uniform vec3 c, haze; varying vec3 vW;
      float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
      void main() {
        vec3 n = normalize(vW - c), v = normalize(vW - cameraPosition); float graze = pow(1.0 - abs(dot(n, v)), 3.0);
        vec2 h = normalize(n.xz + vec2(1e-5)); float az = atan(h.x * dir.y - h.y * dir.x, dot(h, dir)), el = asin(clamp(n.y, -1.0, 1.0));
        float x = az + el * 0.55, high = smoothstep(-0.55, 0.1, el);
        float glare = (band(x, -0.50, -0.30, 0.015) + 0.75 * band(x, -0.24, -0.19, 0.012) + 0.6 * band(x, 0.55, 0.68, 0.015) + 0.4 * band(x, 0.73, 0.76, 0.010)) * high * smoothstep(1.5, 0.9, abs(az));
        // b120 (review "you hardly see the glass"): a bright foot where the dome meets the globe, and the room's windows mirrored on it
        float foot = 1.0 - smoothstep(${(Math.asin(-TC.domeLift / TC.globeR)).toFixed(4)}, ${(Math.asin(-TC.domeLift / TC.globeR) + KG.foot.high).toFixed(4)}, el), aw = atan(h.x, h.y), pane = 0.0;
        for (int i = 0; i < 3; i++) { float dx = aw - (${KG.window.at.toFixed(3)} + float(i) * 2.0944); dx = atan(sin(dx), cos(dx)); vec2 q = vec2(dx + (el - ${KG.window.high.toFixed(3)}) * 0.35, el - ${KG.window.high.toFixed(3)}) / vec2(${KG.window.w.toFixed(3)}, ${KG.window.h.toFixed(3)});
          vec2 e = smoothstep(vec2(1.0), vec2(0.93), abs(q)) , bar = smoothstep(vec2(0.05), vec2(0.09), abs(q)); pane += e.x * e.y * bar.x * bar.y * (0.65 + 0.35 * q.y); }
        float br = length(vec2(az * 1.0, (el + ${KG.breath.drop.toFixed(3)}) * 1.5)) / ${KG.breath.size.toFixed(3)};
        float fog = k * smoothstep(1.0, 0.15, br) * (0.45 + 0.55 * sin(t * ${(KG.breath.rate * 6.2832).toFixed(3)}));
        float a = mix(${KG.haze.rest.toFixed(3)}, ${KG.haze.kid.toFixed(3)}, k) + graze * ${KG.edge.toFixed(3)} + foot * foot * ${KG.foot.bright.toFixed(3)} + pane * ${KG.window.bright.toFixed(3)} + glare * mix(${KG.glare.rest.toFixed(3)}, ${KG.glare.kid.toFixed(3)}, k) + max(0.0, fog) * ${KG.breath.opacity.toFixed(3)};
        gl_FragColor = vec4(mix(haze, vec3(1.0), clamp(glare + fog + graze + foot + pane, 0.0, 1.0)), min(a, 0.85));
        #include <colorspace_fragment>
      }` });
  const pane = new THREE.Mesh(new THREE.SphereGeometry(TC.globeR + 0.0015, 64, 32), m); pane.position.y = TC.domeLift; pane.renderOrder = 2; pane.updateMatrix(); pane.matrixAutoUpdate = false; parent.add(pane);
  // the rim: a rounded ring just outside the foot of the glass
  const r0 = Math.sqrt(TC.globeR ** 2 - TC.domeLift ** 2) + KG.rim.gap, R = KG.rim, pts = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; pts.push(new THREE.Vector2(r0 + R.width / 2 - Math.cos(a) * R.width / 2, R.height - R.width / 2 * (1 - Math.sin(a)))); }
  pts.unshift(new THREE.Vector2(r0, -0.01)); pts.push(new THREE.Vector2(r0 + R.width, -0.01));
  const col = new THREE.Color(R.colours[track] || baseHex);
  const rim = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0, side: THREE.DoubleSide, emissive: col, emissiveIntensity: R.glow })); rim.updateMatrix(); rim.matrixAutoUpdate = false; parent.add(rim);
  const api = { pane, rim, info: () => ({ k: +u.k.value.toFixed(3), rim: R.height }), update: null };
  // FRAME-START
  // e: how far the Kid is in (0-1); dx, dz: the way he stands from the globe's middle, flat: the glare lies on the glass
  // in front of him and stays there
  api.update = function update(dt, e, dx, dz) { u.t.value += dt; u.k.value = e; const l = Math.hypot(dx, dz); if (l > 1e-4) u.dir.value.set(dx / l, dz / l); };
  // FRAME-END
  return api;
}
