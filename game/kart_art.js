// b48: the approved riders and vehicles in the race. Loads assets/karts.json (tools/build_karts.mjs) once.
// Riders: the approved felt shader (art/riders/index.html), one shared material for all eight riders; the colour ramp
// per felt material comes from a small table texture. Vehicles and beads: one shared standard material with colour,
// roughness and metalness per vertex. A kart is two draw calls; the player's rider gets the fuzz shells (two more).
import * as THREE from 'three';
import { SEE, SEE_GLSL } from './see_through.js';
import { KART_ART as K } from './race_config.js';

async function unpack(url) {
  const raw = atob(url.split(',')[1]); const bin = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
// b121: the same points with the short triangle list of tools/kart_lod.mjs
function farGeometry(buf, e, g) {
  const f = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) f.setAttribute(k, g.attributes[k]);
  f.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, e.lod, e.lodN), 1)); f.boundingSphere = g.boundingSphere; return f;
}
function geometry(buf, e, extra) {
  const g = new THREE.BufferGeometry(), q = new Int16Array(buf, e.pos, e.n * 3), p = new Float32Array(e.n * 3);
  for (let i = 0; i < e.n * 3; i++) { const c = i % 3; p[i] = e.min[c] + (q[i] + 32768) / 65535 * (e.max[c] - e.min[c]); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, e.nrm, e.n * 3), 3, true));
  for (const [name, size] of extra) g.setAttribute(name, new THREE.BufferAttribute(new Uint8Array(buf, e[name], e.n * size), size, true));
  g.setIndex(new THREE.BufferAttribute(e.idx32 ? new Uint32Array(buf, e.idx, e.ni) : new Uint16Array(buf, e.idx, e.ni), 1));
  g.computeBoundingSphere(); return g;
}
// two paint parts (vehicle, rider beads) joined into one geometry: one draw call
function joinPaint(a, b) {
  if (!b) return a;
  const g = new THREE.BufferGeometry(), na = a.attributes.position.count;
  for (const k of ['position', 'normal', 'col', 'rm']) {
    const A = a.attributes[k], Bt = b.attributes[k], arr = new A.array.constructor(A.array.length + Bt.array.length);
    arr.set(A.array); arr.set(Bt.array, A.array.length); g.setAttribute(k, new THREE.BufferAttribute(arr, A.itemSize, A.normalized));
  }
  const ia = a.index.array, ib = b.index.array, idx = new Uint32Array(ia.length + ib.length); idx.set(ia); for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + na;
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}

// the felt shader of the approved riders (art/riders/index.html), static (pose baked) and lit in view space so a kart
// on the glass or the ceiling is lit as the Kid sees it; ramp colours from the table texture by material index
const VS = `attribute float mat; attribute float ao; uniform float off; varying vec3 vN, vT, vM, vV; varying float vA, vMat;
void main() { vA = ao; vMat = mat; vM = normal; vT = position;
  vec3 p = position + normal * off; vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const FS = SEE_GLSL + `uniform vec3 key, back; uniform sampler2D tx, kx, ramp; uniform float off, lay, rows, fibre, knit;
varying vec3 vN, vT, vM, vV; varying float vA, vMat;
vec3 rc(float c) { return texture2D(ramp, vec2((c + 0.5) / 5.0, (vMat + 0.5) / rows)).rgb; }
float tri(sampler2D t, vec3 p, vec3 b) { return texture2D(t, p.xy).r * b.z + texture2D(t, p.zy).r * b.x + texture2D(t, p.xz).r * b.y; }
void main() {
  seeThrough();
  float isKnit = texture2D(ramp, vec2(4.5 / 5.0, (vMat + 0.5) / rows)).r;
  vec3 N = normalize(vN), b = pow(abs(normalize(vM)), vec3(5.0)); b /= b.x + b.y + b.z;
  vec3 p = vT * mix(fibre, knit, isKnit);
  float h = isKnit > 0.5 ? tri(kx, p, b) : tri(tx, p, b);
  if (lay > 0.0 && h < 0.40 + lay * 0.26) discard;
  float bump = mix(0.068, 0.1, isKnit), e = 0.004;
  vec3 g = isKnit > 0.5 ? vec3(tri(kx, p + vec3(e, 0, 0), b), tri(kx, p + vec3(0, e, 0), b), tri(kx, p + vec3(0, 0, e), b)) : vec3(tri(tx, p + vec3(e, 0, 0), b), tri(tx, p + vec3(0, e, 0), b), tri(tx, p + vec3(0, 0, e), b));
  g = (g - h) / e; g -= N * dot(g, N); vec3 n = normalize(N - g * bump);
  vec3 V = normalize(vV); float d = dot(n, key) * 0.5 + 0.5; float bk = max(0.0, dot(n, back));
  float t = d * mix(0.30, 1.0, smoothstep(0.25, 0.95, vA)) + (h - 0.46) * 0.32 + lay * 0.05;
  vec3 c = mix(rc(3.0), rc(2.0), smoothstep(0.06, 0.30, t)); c = mix(c, rc(1.0), smoothstep(0.34, 0.62, t)); c = mix(c, rc(0.0), smoothstep(0.70, 0.96, t));
  float rim = pow(1.0 - max(0.0, dot(N, V)), 3.0); c = mix(c, rc(0.0), rim * 0.45 * (0.5 + h)); c += vec3(1.0, 0.52, 0.22) * bk * (0.12 + rim * 0.35) * vA;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

// b66: opts.stand also loads assets/riders_stand.json (tools/build_karts.mjs stand): the riders in their approved
// select-screen pose, for the select scene's makeStand/makeVehicle/makeSeated. The race calls it without opts.
export async function loadKartArt(renderer, opts = {}) {
  // b66 (owner 01:28 "loading was slow"): every file of the kart art is fetched at once, not one after another
  const TL = new THREE.TextureLoader(), tex = async (u) => { const t = await TL.loadAsync(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const json = async (u) => { const d = await (await fetch(u)).json(); return [d, await unpack(d.buffer)]; };
  const [[data, buf], st, felt, knit] = await Promise.all([json('assets/karts.json'), opts.stand ? json('assets/riders_stand.json') : null, tex('assets/tex/felt.png'), tex('assets/tex/knit.png')]);
  const [sd, sbuf] = st || [null, null];
  // one ramp table serves both files only if both list the felt materials in the same order
  if (sd && sd.matNames.join() !== data.matNames.join()) throw new Error('riders_stand.json felt materials differ from karts.json: rebuild both');
  // ramp table: one row per felt material, columns highlight, base, shadow, deep (linear), then the knit flag
  const rows = data.matNames.length, rt = new Float32Array(rows * 5 * 4), col = new THREE.Color();
  data.ramps.forEach((r, i) => { for (let c = 0; c < 4; c++) { col.set(r.c[c]); rt.set([col.r, col.g, col.b, 1], (i * 5 + c) * 4); } rt.set([r.knit ? 1 : 0, 0, 0, 1], (i * 5 + 4) * 4); });
  const ramp = new THREE.DataTexture(rt, 5, rows, THREE.RGBAFormat, THREE.FloatType); ramp.magFilter = ramp.minFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const keyV = new THREE.Vector3(...K.key).normalize(), backV = new THREE.Vector3(...K.back).normalize();
  const feltMat = (off, lay) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: {
    key: { value: keyV }, back: { value: backV }, tx: { value: felt }, kx: { value: knit }, ramp: { value: ramp }, rows: { value: rows },
    fibre: { value: K.fibre }, knit: { value: K.knit }, off: { value: off }, lay: { value: lay }, uYou: SEE.uYou, uRes: SEE.uRes } });
  const felts = [feltMat(0, 0)]; for (let i = 1; i <= K.fuzzLayers; i++) felts.push(feltMat(K.fuzz * i, i / K.fuzzLayers));
  // painted toys: colour, roughness and metalness per vertex; a small room reflection for the gold and chrome
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: K.envIntensity });
  paint.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 col; attribute vec2 rm; varying vec2 vRM;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = col; vRM = rm;');
    s.uniforms.uYou = SEE.uYou; s.uniforms.uRes = SEE.uRes;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;\n' + SEE_GLSL).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  seeThrough();').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
  };
  {
    const e = new THREE.Scene(); e.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: K.envRoom, side: THREE.BackSide })));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ color: K.envLamp })); p.position.set(-2.5, 3, 4); p.lookAt(0, 0, 0); e.add(p);
    const pm = new THREE.PMREMGenerator(renderer); paint.envMap = pm.fromScene(e, 0.02).texture; pm.dispose();
  }
  const G = { riders: {}, vehicles: {} };
  for (const [r, x] of Object.entries(data.riders)) G.riders[r] = { felt: geometry(buf, x.felt, [['mat', 1], ['ao', 1]]), paint: x.paint ? geometry(buf, x.paint, [['col', 3], ['rm', 2]]) : null };
  for (const [v, x] of Object.entries(data.vehicles)) G.vehicles[v] = { g: geometry(buf, x, [['col', 3], ['rm', 2]]), min: x.min, max: x.max };
  for (const [r, x] of Object.entries(data.riders)) { const q = G.riders[r]; q.feltFar = farGeometry(buf, x.felt, q.felt); q.paintFar = q.paint ? farGeometry(buf, x.paint, q.paint) : null; }
  for (const [v, x] of Object.entries(data.vehicles)) G.vehicles[v].far = farGeometry(buf, x, G.vehicles[v].g);
  // the felt geometry's mat attribute is a plain number (index), not normalised
  if (sd) { G.stand = {}; for (const [r, x] of Object.entries(sd.riders)) G.stand[r] = { felt: geometry(sbuf, x.felt, [['mat', 1], ['ao', 1]]), paint: x.paint ? geometry(sbuf, x.paint, [['col', 3], ['rm', 2]]) : null, min: x.felt.min }; }
  for (const r of [...Object.values(G.riders), ...Object.values(G.stand || {})]) { const a = r.felt.attributes.mat; a.normalized = false; }
  // b66 select scene: parts as static meshes under one group, model metres scaled by s
  // position and scale set from the matrix too, so a caller's freeze (updateMatrix) keeps it
  const part = (geo, m, at) => { const o = new THREE.Mesh(geo, m); at.decompose(o.position, o.quaternion, o.scale); o.matrixAutoUpdate = false; o.updateMatrix(); return o; };
  const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const paints = new Map();
  return {
    materials: [...felts, paint],
    warm(r) { for (const t of [felt, knit, ramp, shadowTex, paint.envMap]) r.initTexture(t); },
    // one kart: x left, y up (surface normal), z forward; the vehicle's floor sits on the surface, centred on the collider
    makeKart(driver, vehicle, isPlayer) {
      const v = G.vehicles[vehicle] || G.vehicles.sleigh, r = G.riders[driver] || G.riders.santa, s = K.scale;
      const key = driver + '|' + vehicle; if (!paints.has(key)) paints.set(key, [joinPaint(v.g, r.paint), joinPaint(v.far, r.paintFar)]);
      const g = new THREE.Group(); g.matrixAutoUpdate = false;
      const at = new THREE.Matrix4().makeScale(s, s, s).setPosition(0, -v.min[1] * s + K.lift, -(v.min[2] + v.max[2]) / 2 * s);
      const parts = [new THREE.Mesh(paints.get(key)[0], paint), new THREE.Mesh(r.felt, felts[0])];
      if (isPlayer) for (let i = 1; i < felts.length; i++) parts.push(new THREE.Mesh(r.felt, felts[i]));
      // both versions are in the kart until the first setFar, so the load warm-up sends both to the graphics chip
      if (!isPlayer) { g.userData.near = parts.slice(); g.userData.far = [new THREE.Mesh(paints.get(key)[1], paint), new THREE.Mesh(r.feltFar, felts[0])]; parts.push(...g.userData.far); }
      for (const m of parts) { m.matrixAutoUpdate = false; m.matrix.copy(at); g.add(m); }
      return g;
    },
    setFar(g, far) { const u = g.userData; if (!u.far) return; for (let i = 0; i < u.near.length; i++) u.near[i].visible = !far; for (let i = 0; i < u.far.length; i++) u.far[i].visible = far; },
    // standing rider, soles on y = 0, facing +z
    makeStand(driver, s) {
      const r = G.stand[driver] || G.stand.santa, g = new THREE.Group(), at = new THREE.Matrix4().makeScale(s, s, s).setPosition(0, -r.min[1] * s, 0);
      g.add(part(r.felt, felts[0], at)); if (r.paint) g.add(part(r.paint, paint, at)); return g;
    },
    // vehicle alone, floor on y = 0, centred along z; seated() adds the rider in his race seat (same space as makeKart)
    makeVehicle(vehicle, s) {
      const v = G.vehicles[vehicle] || G.vehicles.sleigh, g = new THREE.Group(), at = new THREE.Matrix4().makeScale(s, s, s).setPosition(0, -v.min[1] * s, -(v.min[2] + v.max[2]) / 2 * s);
      g.add(part(v.g, paint, at)); g.userData.at = at; return g;
    },
    makeSeated(driver, vehicleGroup) {
      const r = G.riders[driver] || G.riders.santa, g = new THREE.Group(), at = vehicleGroup.userData.at;
      g.add(part(r.felt, felts[0], at)); if (r.paint) g.add(part(r.paint, paint, at)); return g;
    },
    shadowMat: new THREE.MeshBasicMaterial({ map: shadowTex, color: '#000000', transparent: true, opacity: K.shadowOpacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
}
