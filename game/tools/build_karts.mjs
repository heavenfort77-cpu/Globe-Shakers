// b48: packs the approved riders (seat pose baked, no skinning at run time) and the eight vehicles into assets/karts.json.
// Colours come from the one approved source, art/riders/index.html CONFIG (felt ramps, bead and paint colours).
// Per rider: one felt geometry (material index per vertex, AO in the vertex colour) and one "paint" part (beads, brass).
// Per vehicle: one paint geometry (linear colour, roughness, metalness per vertex). Positions int16, normals int8, gzip.
// Run from game/: node tools/build_karts.mjs
// b66: node tools/build_karts.mjs stand  -> assets/riders_stand.json: the riders in their approved select-screen pose
// (clip 'stand', art/riders/README.md batch 27), no vehicles, same format. karts.json is not touched in that mode.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import fs from 'fs';
import zlib from 'zlib';

const RIDERS = ['santa', 'elf', 'frost', 'time', 'lion', 'cupid', 'bunny', 'jack'];
// game vehicle id -> file in art/vehicles/out
const VEHICLES = { sleigh: 'sleigh', tincar: 'tincar', skate: 'skate', rocket: 'popper', dragon: 'dragonboat', choco: 'chocbox', egg: 'egg', cauldron: 'cauldron' };
const html = fs.readFileSync('../art/riders/index.html', 'utf8');
const cfgSrc = html.slice(html.indexOf('const CONFIG={') + 'const CONFIG='.length, html.indexOf('// cameras:'));
const CONFIG = Function('return ' + cfgSrc.trim().replace(/;$/, ''))();
// sleigh body: owner's choice 2026-12-12 ("red")
const BODY = 'red';
const STAND = process.argv[2] === 'stand', CLIP = STAND ? 'stand' : 'seat';

const load = (p) => new Promise((res, rej) => { const b = fs.readFileSync(p); new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej); });
const lin = (hex) => new THREE.Color(hex); // THREE.Color from hex is linear (colour management on)

const chunks = []; let off = 0;
function put(typed) { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength); chunks.push(b); const o = off; off += b.length; return o; }

// collect triangles of meshes as flat arrays in scene space (skinned meshes posed)
function gather(meshes, perVertex) {
  const P = [], N = [], X = [], I = []; const v = new THREE.Vector3(), w = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const m of meshes) {
    const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, base = P.length / 3;
    nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); w.fromBufferAttribute(nor, i);
      if (m.isSkinnedMesh) { const a = v.clone(); m.applyBoneTransform(i, v); const b = a.addScaledVector(w, 1e-3); m.applyBoneTransform(i, b); w.copy(b).sub(v); }
      v.applyMatrix4(m.matrixWorld); w.applyMatrix3(nm).normalize();
      P.push(v.x, v.y, v.z); N.push(w.x, w.y, w.z); X.push(perVertex(m, i));
    }
    const idx = g.index ? g.index.array : [...Array(pos.count).keys()];
    for (const k of idx) I.push(base + k);
  }
  return { P, N, X, I };
}
function pack({ P, N, I }, extra) {
  const n = P.length / 3, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], P[i * 3 + c]); mx[c] = Math.max(mx[c], P[i * 3 + c]); }
  const q = new Int16Array(n * 3), nn = new Int8Array(n * 3);
  for (let i = 0; i < n * 3; i++) { const c = i % 3, s = (mx[c] - mn[c]) || 1; q[i] = Math.round((P[i] - mn[c]) / s * 65535 - 32768); nn[i] = Math.round(N[i] * 127); }
  const idx = n > 65535 ? new Uint32Array(I) : new Uint16Array(I);
  const e = { n, tris: I.length / 3, min: mn.map((x) => +x.toFixed(5)), max: mx.map((x) => +x.toFixed(5)), pos: put(q), nrm: put(nn), idx: put(idx), idx32: n > 65535, ni: I.length };
  for (const k in extra) e[k] = put(extra[k]);
  return e;
}

const out = { version: 1, matNames: [], ramps: [], riders: {}, vehicles: {} };
const matId = (name) => { let i = out.matNames.indexOf(name); if (i < 0) { i = out.matNames.length; out.matNames.push(name); const r = CONFIG.ramps[name]; out.ramps.push({ c: r, knit: name.startsWith('wool') }); } return i; };
function paintOf(name) {
  name = name.replace(/\.\d+$/, ''); let c = CONFIG[name] || CONFIG.paints[name]; if (!c) throw new Error('no colour for material ' + name);
  if (!Array.isArray(c)) c = c[BODY];
  return { col: lin(c[0]), rough: c[1], metal: c[2] || 0 };
}
function paintPart(meshes) {
  const cols = [];
  const g = gather(meshes, (m) => m.material.name);
  const n = g.P.length / 3, col = new Uint8Array(n * 3), rm = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) { const p = paintOf(g.X[i]); col[i * 3] = Math.round(p.col.r * 255); col[i * 3 + 1] = Math.round(p.col.g * 255); col[i * 3 + 2] = Math.round(p.col.b * 255); rm[i * 2] = Math.round(p.rough * 255); rm[i * 2 + 1] = Math.round(p.metal * 255); }
  return pack(g, { col, rm });
}

for (const r of RIDERS) {
  const g = await load(`../art/riders/out/${r}.glb`);
  const mixer = new THREE.AnimationMixer(g.scene); mixer.clipAction(g.animations.find((a) => a.name === CLIP)).play(); mixer.update(0);
  g.scene.updateMatrixWorld(true);
  const felt = [], paint = [];
  g.scene.traverse((o) => { if (!o.isMesh) return; if (o.isSkinnedMesh) o.skeleton.update(); (CONFIG.ramps[o.material.name] ? felt : paint).push(o); });
  const fg = gather(felt, (m, i) => [matId(m.material.name), m.geometry.attributes.color ? m.geometry.attributes.color.getX(i) : 1]);
  const n = fg.P.length / 3, mat = new Uint8Array(n), ao = new Uint8Array(n);
  for (let i = 0; i < n; i++) { mat[i] = fg.X[i][0]; ao[i] = Math.round(Math.min(1, fg.X[i][1]) * 255); }
  out.riders[r] = { felt: pack(fg, { mat, ao }), paint: paint.length ? paintPart(paint) : null };
}
for (const [id, file] of Object.entries(STAND ? {} : VEHICLES)) {
  const g = await load(`../art/vehicles/out/${file}.glb`); g.scene.updateMatrixWorld(true);
  const ms = []; g.scene.traverse((o) => { if (o.isMesh) ms.push(o); });
  out.vehicles[id] = paintPart(ms);
}
const blob = zlib.gzipSync(Buffer.concat(chunks), { level: 9 });
out.buffer = 'data:application/gzip;base64,' + blob.toString('base64');
const FILE = STAND ? 'assets/riders_stand.json' : 'assets/karts.json';
fs.writeFileSync(FILE, JSON.stringify(out));
let t = 0; for (const r of RIDERS) { const x = out.riders[r]; t += x.felt.tris + (x.paint ? x.paint.tris : 0); }
console.log(FILE, fs.statSync(FILE).size, 'bytes; materials', out.matNames.length, '; rider tris', t, '; vehicle tris', Object.values(out.vehicles).reduce((a, v) => a + v.tris, 0));
for (const [id, v] of Object.entries(out.vehicles)) console.log(' ', id, 'tris', v.tris, 'min', v.min.join(','), 'max', v.max.join(','));
