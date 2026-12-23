// b92 sparkle (owner 2026-12-20 21:24 "more sparkle ... lights, emissive"): no real lights and no post passes (owner rules 34,
// 38). Two draws, both moved on the GPU: soft halos on the globe's own lit parts (found from its glow mesh at load) and
// four-point star glints on the snow banks. Values: race_config.js SPARKLE.
import * as THREE from 'three';
import { SPARKLE as SK } from './race_config.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF, bankH, prepBanks } from './road_shape.js';

// lit parts: triangles of the glow meshes joined by shared corners, near ones merged; middle, radius and mean colour of each
function litParts(meshes) {
  const parts = [], v = new THREE.Vector3(), q = SK.halo.merge;
  for (const m of meshes) {
    const p = m.geometry.attributes.position, c = m.geometry.attributes.color, ix = m.geometry.index, n = p.count, up = new Int32Array(n), at = new Map(); if (!n) continue;
    for (let i = 0; i < n; i++) up[i] = i;
    const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, W = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; const k = `${Math.round(v.x / q)},${Math.round(v.y / q)},${Math.round(v.z / q)}`; if (at.has(k)) up[top(i)] = top(at.get(k)); else at.set(k, i); }
    for (let t = 0; t < (ix ? ix.count : n); t += 3) { const a = top(ix ? ix.getX(t) : t); up[top(ix ? ix.getX(t + 1) : t + 1)] = a; up[top(ix ? ix.getX(t + 2) : t + 2)] = a; }
    const G = new Map();
    for (let i = 0; i < n; i++) { const r = top(i); let g = G.get(r); if (!g) { g = { n: 0, lo: [9, 9, 9], hi: [-9, -9, -9], col: [0, 0, 0] }; G.set(r, g); } g.n++; for (let a = 0; a < 3; a++) { const x = W[i * 3 + a]; if (x < g.lo[a]) g.lo[a] = x; if (x > g.hi[a]) g.hi[a] = x; } if (c) { g.col[0] += c.getX(i); g.col[1] += c.getY(i); g.col[2] += c.getZ(i); } else { g.col[0]++; g.col[1]++; g.col[2]++; } }
    for (const g of G.values()) parts.push({ x: (g.lo[0] + g.hi[0]) / 2, y: (g.lo[1] + g.hi[1]) / 2, z: (g.lo[2] + g.hi[2]) / 2, r: Math.hypot(g.hi[0] - g.lo[0], g.hi[1] - g.lo[1], g.hi[2] - g.lo[2]) / 2, c: g.col.map((x) => x / g.n) });
  }
  parts.sort((a, b) => b.r - a.r); return parts.slice(0, SK.halo.max);
}
// a point cloud with one size and colour per point; `frag` shapes it
function cloud(pts, uni, frag, size) {
  const n = pts.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), dat = new Float32Array(n * 3), g = new THREE.BufferGeometry();
  pts.forEach((p, i) => { pos.set([p.x, p.y, p.z], i * 3); col.set(p.c, i * 3); dat.set([p.r, (i * 0.618034) % 1, p.lay || 0], i * 3); });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('col', new THREE.BufferAttribute(col, 3)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 3)); g.computeBoundingSphere(); g.boundingSphere.radius += 0.03;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uni,
    vertexShader: `attribute vec3 col, dat; uniform float t, vh, lay; varying vec3 vC; varying float vK;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(-mv.z, 0.002); ${size}
        vC = col; mv.z += min(dat.x, d * 0.4); gl_Position = projectionMatrix * mv; }`, fragmentShader: `uniform float op; varying vec3 vC; varying float vK; void main() { if (vK <= 0.0) discard; ${frag}
#include <colorspace_fragment>
 }` });
  const o = new THREE.Points(g, m); o.matrixAutoUpdate = false; o.renderOrder = 3; return o;
}

export function createSparkle(parent, glowMeshes, race, vh, white) {
  if (!SK.on) return null;
  const u = { t: { value: 0 }, vh: { value: vh }, lay: { value: 0 } }, out = [], parts = SK.halo.on ? litParts(glowMeshes) : [];
  for (const p of parts) { const m = Math.max(...p.c, 0.05); p.c = p.c.map((x) => x / m); p.r = Math.min(SK.halo.sizeMax, Math.max(SK.halo.sizeMin, p.r)); }
  if (parts.length) out.push(cloud(parts, { ...u, op: { value: SK.halo.opacity } },
    'float e = length(gl_PointCoord - 0.5) * 2.0; if (e > 1.0) discard; float s = 1.0 - e; gl_FragColor = vec4(vC * (s * s * 0.8 + 0.5 * pow(s, 6.0)) * vK * op, 1.0);',
    `vK = (1.0 - ${SK.halo.twinkle.toFixed(3)} * (0.5 + 0.5 * sin(t * ${(SK.halo.rate * 6.2832).toFixed(3)} * (0.6 + dat.y) + dat.y * 40.0))) * smoothstep(0.004, 0.02, d); gl_PointSize = min(dat.x * ${(2 * SK.halo.spread).toFixed(3)} * projectionMatrix[1][1] * vh * 0.5 / d, ${SK.halo.pxMax.toFixed(1)});`));
  const glints = [], S = {};
  if (SK.glint.on) ['A', 'B'].forEach((L, li) => {
    const rt = race.routes[L], K = prepBanks(rt), cols = K.length / rt.n / 2; let sd = 77 + li; const r1 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let j = 0; j < SK.glint.count; j++) {
      const i = Math.floor(r1() * rt.n), i3 = i * 3, s = r1() < 0.5 ? 0 : 1, f = 0.15 + 0.7 * r1(), d = f * SK.glint.reach, nx = rt.nrm[i3], ny = rt.nrm[i3 + 1], nz = rt.nrm[i3 + 2], tx = rt.tan[i3], ty = rt.tan[i3 + 1], tz = rt.tan[i3 + 2];
      let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; const l = Math.hypot(bx, by, bz) || 1, o = (s ? 1 : -1) * (ROAD_HALF + d) / l;
      surfaceAt(rt.pos[i3] + bx * o, rt.pos[i3 + 1] + by * o, rt.pos[i3 + 2] + bz * o, S); const h = bankH(d) * K[(i * 2 + s) * cols + Math.min(cols - 1, Math.round(f * (cols - 1)))] + 0.0006;
      glints.push({ x: S.x + S.nx * h, y: S.y + S.ny * h, z: S.z + S.nz * h, r: SK.glint.size * (0.6 + 0.8 * r1()), c: white, lay: li });
    }
  });
  if (glints.length) out.push(cloud(glints, { ...u, op: { value: SK.glint.opacity } },
    'vec2 q = abs(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - q.x) * max(0.0, 1.0 - q.y * 9.0) + max(0.0, 1.0 - q.y) * max(0.0, 1.0 - q.x * 9.0), e = max(0.0, 1.0 - length(q) * 2.2); gl_FragColor = vec4(vC * (a + e) * vK * op, 1.0);',
    `float b = sin(t * ${(SK.glint.rate * 6.2832).toFixed(3)} * (0.6 + 0.8 * dat.y) + dat.y * 90.0); vK = smoothstep(${SK.glint.dark.toFixed(3)}, 1.0, b) * step(abs(dat.z - lay), 0.5) * (1.0 - smoothstep(0.25, 0.45, d)) * smoothstep(0.004, 0.02, d); gl_PointSize = vK <= 0.0 ? 0.0 : clamp(dat.x * 2.0 * projectionMatrix[1][1] * vh * 0.5 / d, 5.0, ${SK.glint.pxMax.toFixed(1)});`));
  for (const o of out) parent.add(o);
  const api = { objs: out, halos: parts.length, glints: glints.length, vh: u.vh, update: null };
  // FRAME-START
  api.update = function update(dt, layout) { u.t.value += dt; const l = layout === 'B' ? 1 : 0; if (u.lay.value !== l) u.lay.value = l; };
  // FRAME-END
  return api;
}
