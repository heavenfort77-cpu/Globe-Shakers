// Globe Shakers GP: select scene, plain shapes (GDD section 13, step 1).
// The camera is the Kid's eyes. The Kid's approved blue mitten grabs the globe, then the driver, then the vehicle.
// Per-frame and per-event code sits between FRAME/EVENT markers; tests/static_check.mjs scans those regions.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG as C, GLOBES, DRIVERS, VEHICLES, TEXT, CAPTIONS } from './config.js';
import { loadKartArt } from './kart_art.js';
import { trackShape, shapeBox, drawShape } from './track_shape.js';

const Q = new URLSearchParams(location.search);
// test speed multiplier (owner rule 12: logic tested once at the fastest speed)
const SPEED = Math.max(1, +(Q.get('speed') || 1));
const TIER_LOCKED = Q.has('tier');
let tier = Q.get('tier') || C.tier;
const errors = [];
addEventListener('error', (e) => { errors.push(String(e.message)); showError(); });
addEventListener('unhandledrejection', (e) => { errors.push(String(e.reason)); showError(); });

// ---------------- DOM ----------------
const $ = (id) => document.getElementById(id);
const ui = {
  load: $('load'), err: $('err'), cap: $('cap'), stage: $('stage'), name: $('name'), detail: $('detail'), hint: $('hint'),
  bars: $('bars'), diff: $('diff'), cup: $('cup'), go: $('go'), tray: $('tray'), chips: [$('c0'), $('c1'), $('c2')], b: [$('b0'), $('b1'), $('b2')], bl: [$('bl0'), $('bl1'), $('bl2')], back: $('back'), grab: $('grab'), prev: $('prev'), next: $('next'), gcard: $('gcard'), tcard: $('tcard'), gk: [$('gk0'), $('gk1')], gv: [$('gv0'), $('gv1')],
  done: $('done'), doneMsg: $('doneMsg'), again: $('again'),
};
const shown = new Map();
function setText(el, s) { if (shown.get(el) !== s) { shown.set(el, s); el.textContent = s; } }
function setShow(el, on) { const k = on ? '' : 'none'; if (shown.get(el.style) !== k) { shown.set(el.style, k); el.style.display = k; } }
function setWidth(el, w) { const k = w + '%'; if (shown.get(el) !== k) { shown.set(el, k); el.style.width = k; } }
// the card shows the first error in small text so a phone screenshot tells the cause
function showError() { ui.err.textContent = TEXT.error + '\n\n' + (errors[0] || '').slice(0, 160); ui.err.style.display = 'flex'; }
ui.bl[0].textContent = TEXT.barSpeed; ui.bl[1].textContent = TEXT.barTurn; ui.bl[2].textContent = TEXT.barAccel;
ui.back.textContent = TEXT.back; ui.grab.textContent = TEXT.grabBtn; ui.again.textContent = TEXT.again; ui.doneMsg.textContent = TEXT.raceNext;
const touch = matchMedia('(pointer: coarse)').matches;
ui.hint.textContent = touch ? TEXT.hintTouch + ' · ' + TEXT.hintSwipe : TEXT.hintDesktop;

// ---------------- renderer, camera, light ----------------
const renderer = new THREE.WebGLRenderer({ antialias: tier !== 'low', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, tier === 'low' ? 1 : C.maxPixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// counts cover every render call of a frame (the blurred background is a separate call on desktop)
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(C.room.fog);
scene.fog = new THREE.Fog(C.room.fog, 3.2, 7.5);
scene.matrixAutoUpdate = false;
const camera = new THREE.PerspectiveCamera(C.fov, innerWidth / innerHeight, 0.05, 8);
scene.add(new THREE.HemisphereLight(C.hemi[0], C.hemi[1], C.hemi[2]));
const keyLight = new THREE.DirectionalLight(C.key[0], C.key[1]);
keyLight.position.fromArray(C.key[2]);
scene.add(keyLight);
// lights light both layers: the sharp scene (0) and the blurred background (1)
for (const l of scene.children) { l.matrixAutoUpdate = false; l.updateMatrix(); l.layers.enableAll(); }

// ---------------- shared geometry and materials (built once) ----------------
const mats = new Map();
function mat(c, extra) { const k = c + (extra ? 'x' : ''); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...extra })); return mats.get(k); }
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1), cone: new THREE.ConeGeometry(1, 1, 16), sphere: new THREE.SphereGeometry(1, 16, 12),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 20), base: new THREE.CylinderGeometry(C.baseR[1], C.baseR[0], C.baseH, 32),
  dome: new THREE.SphereGeometry(C.globeR, 36, 24),
};
const yc = C.baseH + C.domeLift; // dome centre height above the globe's foot
const floorR = Math.sqrt(C.globeR * C.globeR - C.domeLift * C.domeLift);
GEO.floor = new THREE.CylinderGeometry(floorR, floorR, 0.01, 32);
const glass = new THREE.MeshStandardMaterial({ color: '#dff0ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: C.glassOpacity, depthWrite: false });

function freeze(o) { o.traverse((c) => { c.matrixAutoUpdate = false; c.updateMatrix(); }); }
// a globe's shared parts are instanced (one draw call per part for all eight): moving a globe writes its instance matrix
const globeParts = [];
// globes with their own base (baked into their interior, game/tools/interiors.py OWN_BASE) hide the shared base, band and trim
const ownBase = [], ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
// globe alone: globeOn[i] false hides globe i (its group and its instanced shell parts); see syncShown()
const globeOn = [];
function place(o) {
  o.updateMatrix(); const gi = o.userData.gi;
  if (gi !== undefined) for (let k = 0; k < globeParts.length; k++) { const p = globeParts[k]; p.setMatrixAt(gi, (p.userData.shellBase && ownBase[gi]) || globeOn[gi] === false ? ZERO_M : o.matrix); p.instanceMatrix.needsUpdate = true; }
}

// ---------------- assets: glTF JSON files, loaded before anything is built ----------------
// The viewer blocks fetch of data: URIs (proven 2026-12-11), so the embedded buffer is decoded here and handed to the loader as a blob: URL.
// Each file is tried twice; null means the plain-shape stand-in is used, so a failed file never stops the game.
async function loadGltfJson(path) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const gj = await (await fetch(path)).json(), b64 = gj.buffers[0].uri.split(',')[1], raw = atob(b64);
      let bin = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
      // a gzip-packed buffer (tools/bake_ao.py) is unpacked by the browser itself: no WebAssembly, so no viewer policy can block it
      if (gj.buffers[0].uri.startsWith('data:application/gzip')) bin = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const url = URL.createObjectURL(new Blob([bin])); gj.buffers[0].uri = url;
      try { return await new GLTFLoader().parseAsync(JSON.stringify(gj), './'); } finally { URL.revokeObjectURL(url); }
    } catch (e) { if (attempt) { console.error(path + ' failed, using plain stand-in: ' + e.message); return null; } }
  }
}
// b66 (owner 01:28 "loading was slow", load_probe 12 Mbps: props, then kart art, then voices, one after another, 8.4 s to
// 'Tap to play'): props and kart art start together; the Kid's clips (0.86 MB) are fetched only once the shelf is ready, so they
// never share the line with it (decoded when sound unlocks)
const VRAW = {}, VBUF = {};
let startVoices = null;
const voicesIn = new Promise((r) => { startVoices = r; }).then(() => Promise.all(Object.keys(CAPTIONS).map((k) => fetch('assets/voice/sel_' + k + '.mp3').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => { VRAW[k] = b; }).catch((e) => console.error('voice sel_' + k + ' missing: ' + e.message)))));
// the approved riders (standing, their select-screen pose) and vehicles, as in the race (kart_art.js); plain stand-ins if it fails
const kartArtIn = loadKartArt(renderer, { stand: true }).catch((e) => { console.error('kart art failed, plain stand-ins: ' + e.message); return null; });
// b121: every globe's interior is its own file (the race then loads only the one it needs, already in the browser's cache); here all eight are
// put together in one scene, as the single file gave it
async function loadInteriors() {
  const all = (await Promise.all(GLOBES.map((g) => loadGltfJson('assets/interiors/' + g.id + '.json')))).filter(Boolean); if (!all.length) return null;
  const scene = all[0].scene; for (let i = 1; i < all.length; i++) for (const o of [...all[i].scene.children]) scene.add(o); return { scene };
}
const [MITTENS, PG, PS, PW, PI] = await Promise.all([...['assets/mittens.json', 'assets/globe.json', 'assets/shelf.json', 'assets/wall.json'].map(loadGltfJson), loadInteriors()]);
const KA = await kartArtIn;
// prop materials by the material name Forma wrote (colours measured from the approved reference, CONFIG.props)
const propMats = new Map();
function propMat(name) {
  if (!propMats.has(name)) { const m = C.props.mats[name] || C.props.mats.wood; propMats.set(name, new THREE.MeshStandardMaterial({ color: m.color, roughness: m.roughness ?? 0.6, metalness: m.metalness ?? 0,
    emissive: m.emissive || '#000000', emissiveIntensity: m.emissiveIntensity ?? 1, transparent: m.opacity !== undefined, opacity: m.opacity ?? 1, depthWrite: m.opacity === undefined })); }
  return propMats.get(name);
}
// clear glass with a bright edge: more opaque and lighter where the dome turns away from the camera (cheap Fresnel)
function glassRim(m) {
  const r = C.glassRim, col = new THREE.Color(r.colour);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rimCol = { value: col }; sh.uniforms.rimK = { value: new THREE.Vector3(r.strength, r.alpha, r.power) };
    sh.fragmentShader = 'uniform vec3 rimCol;\nuniform vec3 rimK;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      'float rimF = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), rimK.z);\noutgoingLight += rimCol * rimF * rimK.x;\ndiffuseColor.a = clamp(diffuseColor.a + rimF * rimK.y, 0.0, 1.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'glassRim'; m.needsUpdate = true;
}
function propMeshes(gltfScene) { const out = []; gltfScene.traverse((o) => { if (o.isMesh) out.push(o); }); return out; }

// ---------------- room ----------------
const room = new THREE.Group();
const plankW = C.shelfGap * 4 + 0.3;
// open-backed shelf (owner's reference: warm blurred lights behind sharp toys), so the wall and its glows show between the globes
if (PS && !C.alone) { for (const m of propMeshes(PS.scene)) { if (m.material.name === 'shelf_back') continue; m.material = propMat(m.material.name); m.position.z += C.shelfZ; room.add(m); } }
else {
  for (const y of C.shelfY) { const p = new THREE.Mesh(GEO.box, mat(C.room.shelf)); p.scale.set(plankW, 0.05, 0.5); p.position.set(0, y - 0.025, C.shelfZ); room.add(p); }
  for (const s of [-1, 1]) { const p = new THREE.Mesh(GEO.box, mat(C.room.shelf)); p.scale.set(0.06, C.shelfY[0] + 0.8, 0.5); p.position.set(s * plankW / 2, (C.shelfY[0] + 0.8) / 2, C.shelfZ); room.add(p); }
}
const table = new THREE.Mesh(GEO.box, mat(C.room.table)); table.scale.set(4.2, 0.08, 2.6); table.position.set(0, -0.04, 0.55); room.add(table);
// the wall and its glows are the background: layer 1, blurred on desktop (look B), drawn as normal on phones (look A)
if (PW) { for (const m of propMeshes(PW.scene)) { m.material = propMat(m.material.name); m.position.z += C.props.wallZ; m.layers.set(1); room.add(m); } }
else { const wall = new THREE.Mesh(GEO.box, mat(C.room.wall)); wall.scale.set(8, 4, 0.05); wall.position.set(0, 1.5, C.shelfZ - 0.3); room.add(wall); }
freeze(room); scene.add(room);

// ---------------- items: globes, drivers, vehicles ----------------
// item = { kind, i, def, g (group), home (Vector3), sphere (hit test), grabY, r }
function makeItem(kind, i, def, g, home, grabY, r) {
  g.position.copy(home); freeze(g); scene.add(g);
  // restY: the height the item rests at now (shelf, row or table); the focus bob is measured from it
  return { kind, i, def, g, home, restY: home.y, grabY, r, sphere: new THREE.Sphere(new THREE.Vector3(), r), scale: 1 };
}
const HOME_X = GLOBES.map((d, i) => ((i % 4) - 1.5) * C.shelfGap);
function slotShelf(i) { return new THREE.Vector3(((i % 4) - 1.5) * C.shelfGap, C.shelfY[i < 4 ? 0 : 1], C.shelfZ); }
function slotRow(j) { return new THREE.Vector3((j - 3.5) * C.rowGap, 0, C.rowZ); }

// inside props of one globe (game/tools/interiors.py, then tools/bake_ao.py): meshes "<id>__matte", "<id>__gloss", "<id>__glow"
// carry their colour with the contact shadows baked in (vertex colours), so each finish is one draw and no lighting is added
const propsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: C.props.mats.inMatte.roughness });
const glossMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: C.props.mats.inGloss.roughness });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const IN_MAT = { matte: propsMat, gloss: glossMat, glow: glowMat };
const BAKED = !!(PI && PI.scene.getObjectByName(GLOBES[0].id + '__matte'));
if (BAKED) for (let i = 0; i < GLOBES.length; i++) ownBase[i] = (PI.scene.userData.ownBase || []).includes(GLOBES[i].id);
function globeInside(d) {
  if (BAKED) {
    const grp = new THREE.Group();
    // each mesh keeps its node's translation and scale: the file stores positions quantized in the mesh's own box (KHR_mesh_quantization)
    // b71: '<id>__fade_*' is a drive-through building's shell (faded only in the race); here it is drawn solid like the rest
    for (const key of ['matte', 'gloss', 'glow', 'fade_matte', 'fade_gloss', 'fade_glow']) { const fin = key.replace('fade_', ''); const o = PI.scene.getObjectByName(d.id + '__' + key); if (!o) continue;
      const m = new THREE.Mesh(o.geometry, IN_MAT[fin]); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.updateMatrix(); m.matrixAutoUpdate = false; grp.add(m); }
    return grp;
  }
  const parts = [], col = new THREE.Color(), M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
  for (const [shape, c, x, y, z, sx, sy, sz] of d.props) {
    const geo = GEO[shape].clone().toNonIndexed(); E.set(sy < 0 ? Math.PI : 0, 0, 0); Qn.setFromEuler(E);
    geo.applyMatrix4(M.compose(P.set(x, C.baseH + 0.01 + y, z), Qn, Sc.set(sx, Math.abs(sy), sz))); geo.deleteAttribute('uv');
    col.set(c); const n = geo.attributes.position.count, ca = new Float32Array(n * 3); for (let k = 0; k < n; k++) col.toArray(ca, k * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(ca, 3)); parts.push(geo);
  }
  if (!PG) { const f = GEO.floor.clone().toNonIndexed(); f.translate(0, C.baseH + 0.005, 0); f.deleteAttribute('uv'); col.set(d.floor); const n = f.attributes.position.count, ca = new Float32Array(n * 3); for (let k = 0; k < n; k++) col.toArray(ca, k * 3); f.setAttribute('color', new THREE.BufferAttribute(ca, 3)); parts.push(f); }
  const merged = mergeGeometries(parts); for (const p of parts) p.dispose(); return new THREE.Mesh(merged, propsMat);
}
const globes = GLOBES.map((d, i) => {
  const g = new THREE.Group(); g.userData.gi = i; g.add(globeInside(d));
  if (!PG) { const base = new THREE.Mesh(GEO.base, mat(d.base)); base.position.y = C.baseH / 2; g.add(base); const dome = new THREE.Mesh(GEO.dome, glass); dome.position.y = yc; g.add(dome); }
  return makeItem('globe', i, d, g, slotShelf(i), yc, C.globeR + 0.02);
});
// one soft round puff texture, drawn once, shared by falling flakes and snow drifts
function softDot() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const PUFF = softDot();
// snow drifts: soft particles heaped into low mounds on the globe floor (seeded, so every load looks the same)
const driftMat = new THREE.PointsMaterial({ size: C.drift.size, map: PUFF, vertexColors: true, transparent: true, alphaTest: 0.02, depthWrite: false, sizeAttenuation: true });
function floorY(r) { const pr = [[0, 0.016], [0.1, 0.014], [0.18, 0.009], [0.224, 0.002]]; for (let k = 1; k < pr.length; k++) if (r <= pr[k][0]) return C.baseH + pr[k - 1][1] + (pr[k][1] - pr[k - 1][1]) * (r - pr[k - 1][0]) / (pr[k][0] - pr[k - 1][0]); return C.baseH + 0.002; }
for (const it of globes) {
  const dr = it.def.drifts; if (!dr) continue;
  let seed = 1234 + it.i * 97; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tint = it.def.driftTint || C.drift.tint, pos = [], col = [], c0 = new THREE.Color(tint[0]), c1 = new THREE.Color(tint[1]), c = new THREE.Color();
  for (const [x, z, sz] of dr) {
    const n = Math.round(C.drift.puffs * sz), R = C.drift.radius * sz, Hh = C.drift.height * sz;
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283, rr = Math.sqrt(rnd()) * R, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr * 0.8;
      const top = Hh * (1 - (rr / R) * (rr / R)), u = Math.sqrt(rnd()), py = floorY(Math.hypot(px, pz)) + top * u + C.drift.size * 0.25;
      pos.push(px, py, pz); c.copy(c1).lerp(c0, Math.min(1, u * (top / Hh) + 0.15 * rnd())); col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, driftMat); pts.matrixAutoUpdate = false; pts.updateMatrix(); it.g.add(pts);
}
if (PG) {
  // the shell of all eight globes: one InstancedMesh per part; the festival band takes each globe's colour
  const bound = new THREE.Sphere(new THREE.Vector3().fromArray(C.props.globeBound[0]), C.props.globeBound[1]);
  for (const m of propMeshes(PG.scene)) {
    const name = m.material.name, im = new THREE.InstancedMesh(m.geometry, propMat(name), GLOBES.length);
    if (name === 'festival') { im.material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: C.props.mats.festival.roughness }); for (let i = 0; i < GLOBES.length; i++) im.setColorAt(i, new THREE.Color(GLOBES[i].base)); }
    // the floor inside each globe takes its festival's ground colour (snow, workshop boards, ice, night tiles...)
    // the baked interiors carry each globe's own floor with its contact shadows: the shared snow part is then not drawn
    if (name === 'snow' && BAKED) { im.dispose(); continue; }
    if (name === 'snow') { im.material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: C.props.mats.snow.roughness }); for (let i = 0; i < GLOBES.length; i++) im.setColorAt(i, new THREE.Color(GLOBES[i].floor)); }
    if (name === 'glass') { im.renderOrder = 1; glassRim(im.material); }
    im.userData.shellBase = name === 'wood' || name === 'festival' || name === 'gold';
    // instances move between the shelf and the table: one fixed bound over that whole area keeps culling on and correct
    im.boundingSphere = bound; im.matrixAutoUpdate = false; im.updateMatrix(); globeParts.push(im); scene.add(im);
  }
  for (const it of globes) place(it.g);
}

// b118: every globe's own track floats over it (until b117 all eight carried the same placeholder oval): a flat ribbon of the road the
// race drives (track_shape.js), tilted to the camera, with a dark arrow at the start line that points the way round. One mesh each, drawn
// only while its globe is; it follows the globe through the same matrix calls as the globe's own parts.
const trackPh = (() => {
  const T = C.trackPh, meshes = GLOBES.map((d) => {
    const s = trackShape(d.id, 'A', T.points), b = shapeBox(s), k = Math.min(T.w / (2 * b.hw + T.band / 0.2), T.d / (2 * b.hd + T.band / 0.2)), n = s.length, P = s.map(([x, z]) => [(x - b.x) * k, (z - b.z) * k]), p = [], c = [], ix = [];
    for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], q = P[(i + 1) % n], l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, nx = -(q[1] - a[1]) / l * T.band / 2, nz = (q[0] - a[0]) / l * T.band / 2; for (const sd of [-1, 1]) { p.push(P[i][0] + nx * sd, 0, P[i][1] + nz * sd); c.push(1, 1, 1); } const o = i * 2, e = ((i + 1) % n) * 2; ix.push(o, o + 1, e, e, o + 1, e + 1); }
    const f = Math.hypot(P[2][0] - P[0][0], P[2][1] - P[0][1]) || 1, fx = (P[2][0] - P[0][0]) / f, fz = (P[2][1] - P[0][1]) / f, A = T.arrow, o = p.length / 3;
    for (const [u, v] of [[A, 0], [-A * 0.6, A * 0.75], [-A * 0.6, -A * 0.75]]) { p.push(P[0][0] + fx * u - fz * v, 0.002, P[0][1] + fz * u + fx * v); c.push(0.12, 0.1, 0.14); } ix.push(o, o + 1, o + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
    g.rotateX(T.tilt); g.translate(0, yc + C.globeR + T.lift + T.d / 2 * Math.sin(T.tilt) * 0.5, 0); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: T.colour, vertexColors: true, side: THREE.DoubleSide, depthTest: false, transparent: true })); m.renderOrder = 4; m.matrixAutoUpdate = false; m.visible = false; scene.add(m); return m; });
  // stands in for one instanced part in place()
  const part = { userData: {}, instanceMatrix: { needsUpdate: false }, meshes, setMatrixAt(i, M) { const m = meshes[i], on = M !== ZERO_M; if (m.visible !== on) m.visible = on; m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; } };
  globeParts.push(part); for (const it of globes) place(it.g); return part;
})();
// race-order badges 1..3, drawn once into canvases
function badgeTex(n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  x.fillStyle = '#F2C14E'; x.beginPath(); x.arc(32, 32, 30, 0, 6.283); x.fill(); x.lineWidth = 4; x.strokeStyle = '#8A5A1E'; x.stroke();
  x.fillStyle = '#472632'; x.font = 'bold 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 32, 35);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// b118: the track card, drawn only when another globe comes to the middle
let cardFor = -1; const cardEl = $('tmap'), cardCtx = cardEl.getContext('2d'); cardEl.width = cardEl.height = C.trackCard.px; $('tk').textContent = TEXT.trackCard; $('tw').textContent = TEXT.lookOut;
function drawCard(i) { if (i === cardFor) return; cardFor = i; const s = trackShape(GLOBES[i].id, 'A', 160); drawShape(cardCtx, C.trackCard.px, s, shapeBox(s), C.trackCard); $('tv').textContent = GLOBES[i].watch; }
const badges = [];
for (let k = 0; k < C.cupSize; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex(k + 1), depthTest: false })); sp.scale.setScalar(C.badge.size); sp.renderOrder = 5; sp.matrixAutoUpdate = false; sp.visible = false; scene.add(sp); badges.push(sp); }
// called when the picks change: track colours and badges
const phCol = { off: new THREE.Color(C.trackPh.colour), on: new THREE.Color(C.trackPh.picked) };
function markCup() {
  for (let i = 0; i < GLOBES.length; i++) trackPh.meshes[i].material.color.copy(S.slots.indexOf(i) >= 0 ? phCol.on : phCol.off);
  for (let k = 0; k < badges.length; k++) badges[k].visible = S.slots[k] >= 0;
}

const driverBody = new THREE.CapsuleGeometry(0.045, 0.06, 4, 10); driverBody.translate(0, 0.075, 0);
const driverHead = new THREE.SphereGeometry(0.042, 14, 10); driverHead.translate(0, 0.165, 0);
const drivers = DRIVERS.map((d, i) => {
  const g = new THREE.Group();
  if (KA) g.add(KA.makeStand(d.id, C.art.riderScale)); else g.add(new THREE.Mesh(driverBody, mat(d.colour)), new THREE.Mesh(driverHead, mat(d.trim)));
  const it = makeItem('driver', i, d, g, slotRow(i), 0.1, 0.12); g.visible = false; return it;
});

// one merged body-and-wheels geometry per vehicle class; seatY = where the driver's feet sit
const CLASS_DIM = { Fast: [0.12, 0.05, 0.27], Balanced: [0.13, 0.07, 0.2], Nimble: [0.12, 0.09, 0.15] };
const vehicleGeo = {}, seatY = {};
for (const k in CLASS_DIM) {
  const [w, h, l] = CLASS_DIM[k], wr = 0.03, parts = [new THREE.BoxGeometry(w, h, l).translate(0, wr + h / 2, 0)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(new THREE.CylinderGeometry(wr, wr, 0.02, 12).rotateZ(Math.PI / 2).translate(sx * (w / 2 + 0.012), wr, sz * l * 0.34));
  vehicleGeo[k] = mergeGeometries(parts); seatY[k] = wr + h; for (const p of parts) p.dispose();
}
const vehicles = VEHICLES.map((d, i) => {
  const g = new THREE.Group(); const m = KA ? KA.makeVehicle(d.id, C.art.scale) : new THREE.Mesh(vehicleGeo[d.cls], mat(d.colour)); m.rotation.y = C.art.turn; g.add(m);
  const it = makeItem('vehicle', i, d, g, slotRow(i), 0.05, 0.13); it.art = m; g.visible = false; return it;
});
// b66: each rider in his race seat, made once; on the snap it is put into the chosen vehicle (matrices copied, nothing made)
const seated = KA ? DRIVERS.map((d) => { const s = KA.makeSeated(d.id, vehicles[0].art); s.matrixAutoUpdate = false; return s; }) : null;
function seatIn(i, v) { const s = seated[i]; for (const c of s.children) { v.art.userData.at.decompose(c.position, c.quaternion, c.scale); c.updateMatrix(); } v.art.add(s); s.updateMatrixWorld(true); }
const LISTS = { track: globes, driver: drivers, vehicle: vehicles };
const ALL = [...globes, ...drivers, ...vehicles];
// home driver of each globe and home vehicle of each driver, looked up once
const GLOBE_DRIVER = GLOBES.map((g) => DRIVERS.findIndex((d) => d.id === g.driver));
const DRIVER_VEHICLE = DRIVERS.map((d) => VEHICLES.findIndex((v) => v.id === d.home));

// focus ring under the focused item
const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: C.ring }));
ring.rotation.x = -Math.PI / 2; ring.matrixAutoUpdate = false; scene.add(ring);

// snow flakes in the focused or chosen globe (one pooled Points object, positions updated in place)
const flakePos = new Float32Array(C.flakes * 3);
for (let i = 0; i < C.flakes; i++) { const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * C.globeR * 0.85; flakePos[i * 3] = Math.cos(a) * rr; flakePos[i * 3 + 1] = (Math.random() - 0.3) * C.globeR * 1.2; flakePos[i * 3 + 2] = Math.sin(a) * rr; }
const flakeGeo = new THREE.BufferGeometry(); flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
flakeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), C.globeR * 1.6);
const flakeMat = new THREE.PointsMaterial({ color: '#ffffff', size: C.flakeSize, map: PUFF, transparent: true, alphaTest: 0.02, sizeAttenuation: true, depthWrite: false });
const flakes = new THREE.Points(flakeGeo, flakeMat); flakes.matrixAutoUpdate = false; scene.add(flakes);
let flakeGlobe = -1;

// ---------------- glowing lights (look A, every device) ----------------
function glowPoints(list, size, strength, layer) {
  const pos = [], col = [], c = new THREE.Color();
  for (const [x, y, z, hex] of list) { pos.push(x, y, z); c.set(hex).multiplyScalar(strength); col.push(c.r, c.g, c.b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size, map: PUFF, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const p = new THREE.Points(g, m); p.matrixAutoUpdate = false; p.updateMatrix(); p.layers.set(layer); scene.add(p); return p;
}
{
  let seed = C.glow.seed; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const [[x0, y0], [x1, y1]] = C.glow.wallArea, wall = [];
  // just in front of the wall and behind the shelf's back panel, so they show only where the wall itself shows
  for (let k = 0; k < C.glow.wallCount; k++) wall.push([x0 + (x1 - x0) * rnd(), y0 + (y1 - y0) * rnd(), C.props.wallZ + 0.006, C.glow.colours[k % C.glow.colours.length]]);
  glowPoints(wall, C.glow.wallSize, C.glow.wallStrength, 1);
  if (!C.alone) glowPoints(C.glow.bulbs.map(([x, y]) => [x, y, C.shelfZ - C.glow.haloZ, '#FFD08A']), C.glow.haloSize, C.glow.haloStrength, 0);
}

// ---------------- desktop look B: blurred background layer, redrawn only when the camera moves ----------------
const DOF = { on: false, dirty: true, rtA: null, rtB: null, last: new Float32Array(16), fog: new THREE.Color(C.room.fog),
  scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad: null, blur: null, copy: null };
{
  const vs = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  DOF.blur = new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv; void main() { vec4 c = texture2D(tex, vUv) * 0.227027;'
      + ' c += (texture2D(tex, vUv + dir * 1.384615) + texture2D(tex, vUv - dir * 1.384615)) * 0.316216;'
      + ' c += (texture2D(tex, vUv + dir * 3.230769) + texture2D(tex, vUv - dir * 3.230769)) * 0.070270; gl_FragColor = c; }' });
  DOF.copy = new THREE.ShaderMaterial({ uniforms: { tex: { value: null } }, vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tex; varying vec2 vUv; void main() { gl_FragColor = texture2D(tex, vUv);\n#include <colorspace_fragment>\n}' });
  DOF.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), DOF.copy); DOF.quad.frustumCulled = false; DOF.scene.add(DOF.quad);
}
function desktopLike() { return matchMedia('(pointer: fine)').matches && !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent); }
function dofSetup() {
  DOF.on = C.dof.desktop && tier === 'medium' && desktopLike();
  if (!DOF.on) { dofOff(); return; }
  const v = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, Math.floor(v.x * C.dof.scale)), h = Math.max(2, Math.floor(v.y * C.dof.scale));
  DOF.rtA = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true }); DOF.rtB = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
  scene.background = null; DOF.dirty = true;
}
function dofOff() { DOF.on = false; camera.layers.enableAll(); scene.background = DOF.fog; if (DOF.rtA) { DOF.rtA.dispose(); DOF.rtB.dispose(); DOF.rtA = DOF.rtB = null; } }
// FRAME-START
function camMoved() {
  const e = camera.matrixWorld.elements; let moved = false;
  for (let i = 0; i < 16; i++) if (DOF.last[i] !== e[i]) { DOF.last[i] = e[i]; moved = true; }
  return moved;
}
function blurPass(src, dst, dx, dy) {
  DOF.blur.uniforms.tex.value = src.texture; DOF.blur.uniforms.dir.value.set(dx * C.dof.spread / src.width, dy * C.dof.spread / src.height);
  DOF.quad.material = DOF.blur; renderer.setRenderTarget(dst); renderer.render(DOF.scene, DOF.cam);
}
function renderScene() {
  if (!DOF.on) { renderer.render(scene, camera); return; }
  if (camMoved()) DOF.dirty = true;
  if (DOF.dirty) {
    camera.layers.set(1); renderer.setRenderTarget(DOF.rtA); renderer.setClearColor(DOF.fog, 1); renderer.clear(); renderer.render(scene, camera);
    for (let k = 0; k < C.dof.passes; k++) { blurPass(DOF.rtA, DOF.rtB, 1, 0); blurPass(DOF.rtB, DOF.rtA, 0, 1); }
    renderer.setRenderTarget(null); camera.layers.set(0); DOF.dirty = false;
  }
  DOF.copy.uniforms.tex.value = DOF.rtA.texture; DOF.quad.material = DOF.copy; renderer.render(DOF.scene, DOF.cam);
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, camera); renderer.autoClear = true;
}
// FRAME-END

// ---------------- the Kid's mitten (approved asset: the hand_* nodes of art/kid/out/kid.glb, copied unchanged by tools/mittens_subset.py) ----------------
// The mitten is modelled wrapped round a 2.8 glass whose centre is (0,0,2.8), the Kid on the -z side.
// handInner shifts that centre to the pivot; the pivot turns it to face the camera (the Kid is the camera here).
const handPivot = new THREE.Group(), handInner = new THREE.Group(), grips = [], leftHand = [];
handInner.position.set(0, 0, -2.8); handPivot.rotation.y = Math.PI; handPivot.add(handInner); handPivot.visible = false; scene.add(handPivot);

// ---------------- sound: two short buffers, rendered once ----------------
let actx = null, master = null, voiceOut = null; const SND = {};
async function renderSound(dur, fn) { const oc = new OfflineAudioContext(1, Math.ceil(44100 * dur), 44100); fn(oc); return oc.startRendering(); }
async function initSound() {
  if (actx) return; actx = new AudioContext(); master = actx.createGain(); master.gain.value = 0.5; master.connect(actx.destination);
  // clink: 780 Hz plus a 1.5 kHz layer so laptops hear it (owner audio rule)
  SND.clink = await renderSound(0.4, (oc) => { for (const [f, v] of [[780, 0.5], [1500, 0.35], [2340, 0.12]]) { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, 0); g.gain.exponentialRampToValueAtTime(0.001, 0.38); o.connect(g).connect(oc.destination); o.start(); } });
  // b66: the Kid's select lines, decoded once here (fetched at load), played through one gain
  voiceOut = actx.createGain(); voiceOut.gain.value = C.flow.voiceVol; voiceOut.connect(actx.destination);
  await voicesIn;
  await Promise.all(Object.keys(VRAW).map((k) => VRAW[k] && actx.decodeAudioData(VRAW[k].slice(0)).then((b) => { VBUF[k] = b; }).catch((e) => console.error('voice sel_' + k + ': ' + e.message))));
  // thump: soft 170 Hz knock with a 2 kHz tick on top
  SND.thump = await renderSound(0.25, (oc) => { for (const [f, v, d] of [[170, 0.7, 0.2], [2000, 0.12, 0.04]]) { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, 0); g.gain.exponentialRampToValueAtTime(0.001, d); o.connect(g).connect(oc.destination); o.start(); } });
}
function unlock() { if (!actx) initSound(); else if (actx.state === 'suspended') actx.resume(); }
function play(name) { if (!actx || !SND[name] || actx.state !== 'running') return; const s = actx.createBufferSource(); s.buffer = SND[name]; s.connect(master); s.start(); }

// ---------------- state ----------------
const S = {
  stage: 'track', focus: 0, picks: { globe: -1, driver: -1, vehicle: -1 }, cup: [], slots: [-1, -1, -1], order: [], paused: false, lost: false,
  t: 0, capT: 0, cam: 0, push: 0, fitK: 1, fitT: 1, slowFrames: 0, lastNow: 0, rowB: 0, panX: 0, lift: 0, downX: 0, downY: 0, down: false,
};
// the one running action, reused for every move (no objects made per event)
const act = { kind: '', t: 0, rate: 1, slot: -1, item: null, from: new THREE.Vector3(), to: new THREE.Vector3(), hand: new THREE.Vector3(), hs: 1, camFrom: 0, camTo: 0, popT: -1, popItem: null };
const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3(), l: new THREE.Vector3(), ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), hit: new THREE.Vector3() };
const CAM = { r0p: new THREE.Vector3().fromArray(C.camRows[0][0]), r0l: new THREE.Vector3().fromArray(C.camRows[0][1]),
  r1p: new THREE.Vector3().fromArray(C.camRows[1][0]), r1l: new THREE.Vector3().fromArray(C.camRows[1][1]), sp: new THREE.Vector3(), sl: new THREE.Vector3(), tp: new THREE.Vector3().fromArray(C.camTable[0]), tl: new THREE.Vector3().fromArray(C.camTable[1]), gp: new THREE.Vector3(), gl: new THREE.Vector3() };
const spot = { table: C.tableSpots.map((p) => new THREE.Vector3().fromArray(p)), globe: new THREE.Vector3().fromArray(C.tableSpots[0]), driver: new THREE.Vector3().fromArray(C.driverSpot), vehicle: new THREE.Vector3().fromArray(C.vehicleSpot), top: new THREE.Vector3() };
spot.top.copy(spot.globe).y += yc + C.globeR + 0.16;
CAM.gl.copy(spot.globe).y += yc - 0.04; CAM.gp.copy(CAM.gl).add(V.a.set(0, 0.1, 0.5));
const G = C.grab;
const H = C.hop, HT = H.rise + H.hover + H.snap;
const E = C.enter;

function ease(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
function seg(t, a, d) { return ease((t - a) / d); }
function arc(out, a, b, u, h) { out.lerpVectors(a, b, u); out.y += h * 4 * u * (1 - u); return out; }
function setGrip(g) { for (let i = 0; i < grips.length; i++) grips[i].morphTargetInfluences[0] = 1 - g; }
function handHome(out) { return camera.localToWorld(out.fromArray(C.handHome)); }
function list() { return LISTS[S.stage] || null; }

// ---------------- starting an action (called from events) ----------------
function startGrab(kind, it, to, camTo) {
  act.kind = kind; act.t = 0; act.rate = kind === 'pick' || kind === 'unpick' ? C.toTableRate : 1; act.item = it; act.from.copy(it.g.position); act.to.copy(to); handHome(act.hand);
  act.hs = C.globeR / 2.8 * C.handScale[it.kind]; act.camFrom = S.cam; act.camTo = camTo;
  const turn = it.kind === 'globe' ? C.handTurn.globe : C.handTurn.small;
  handPivot.rotation.set(turn[0], Math.PI + turn[1], 0); for (let i = 0; i < leftHand.length; i++) leftHand[i].visible = it.kind === 'globe';
  handPivot.scale.setScalar(act.hs); handPivot.visible = true; setGrip(0); play('thump');
}
function startBack(it, to) { act.kind = 'back'; act.t = 0; act.rate = 1; act.item = it; act.from.copy(it.g.position); act.to.copy(to); act.camFrom = S.cam; act.camTo = S.cam; }
// b66: every caption is also said aloud (say(), below); queue = wait for the current line instead of cutting in
function caption(key, queue) { say(key, queue); }
function showCaption(key, secs) { setText(ui.cap, CAPTIONS[key]); setShow(ui.cap, true); S.capT = Math.max(C.captionTime, secs); }
function showRow(arr, on) { for (const it of arr) { it.g.visible = on; it.g.position.copy(it.home); it.restY = it.home.y; it.scale = 1; it.g.scale.setScalar(1); place(it.g); } }

// EVENT-START
function grabFocused() {
  if (act.kind || S.stage === 'done') return;
  const L = list(); if (!L) return; const it = L[S.focus];
  if (S.stage === 'track') {
    // a picked globe sits on the table: tap it to send it back to the shelf; otherwise the mitten puts it on the next free table spot
    if (S.cup.indexOf(it.i) >= 0) unpick(it.i);
    else if (S.cup.length < C.cupSize) { caption(it.def.id); act.slot = S.slots.indexOf(-1); startGrab('pick', it, spot.table[act.slot], 1); }
    else goCup();
  }
  else if (S.stage === 'driver') { S.picks.driver = it.i; caption(it.def.id); startGrab('grabDriver', it, spot.driver, 1); }
  else if (S.stage === 'vehicle') { S.picks.vehicle = it.i; caption(it.def.id); startGrab('grabVehicle', it, spot.vehicle, 1); }
  updateHud();
}
// send a picked globe back to its shelf spot (from a table tap, a tray chip or Back); the camera goes back up to the shelf
function unpick(gi) {
  if (act.kind || S.stage !== 'track' || S.cup.indexOf(gi) < 0) return;
  const g = globes[gi]; S.focus = gi; startGrab('unpick', g, g.home, 0); updateHud();
}
// all three on the table: on to driver and vehicle (race order = table spot order)
function goCup() {
  if (act.kind || S.stage !== 'track' || S.cup.length < C.cupSize) return;
  S.stage = 'driver'; S.picks.globe = S.cup[0]; showRow(drivers, true); S.focus = GLOBE_DRIVER[S.cup[0]]; caption('howRider', true); updateHud();
}
function syncCup() { S.cup.length = 0; for (let k = 0; k < S.slots.length; k++) if (S.slots[k] >= 0) S.cup.push(S.slots[k]); markCup(); }
// focus moves over the globes still on the shelf while picking, and over the three on the table once all are picked
function focusOk(i) { return S.stage !== 'track' || (S.cup.length >= C.cupSize ? S.cup.indexOf(i) >= 0 : S.cup.indexOf(i) < 0); }
function goBack() {
  if (act.kind) return;
  if (S.stage === 'track') { if (S.order.length) unpick(S.order[S.order.length - 1]); updateHud(); return; }
  if (S.stage === 'driver') {
    // back to the table with the three globes still on it, so the Kid can swap one
    showRow(drivers, false); caption('backLine'); S.picks.globe = -1; S.stage = 'track'; S.focus = S.cup[0];
  }
  else if (S.stage === 'vehicle') { const d = drivers[S.picks.driver]; S.picks.driver = -1; showRow(vehicles, false); for (const it of drivers) it.g.visible = true; caption('backLine'); caption('howRider', true); startBack(d, d.home); S.stage = 'driver'; S.focus = d.i; }
  updateHud();
}
function moveFocus(d) {
  const L = list(); if (!L || act.kind) return;
  let f = S.focus;
  for (let n = 0; n < L.length; n++) { f = (f + d + L.length) % L.length; if (focusOk(f)) break; }
  S.focus = f; updateHud();
}
function onKey(e) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  unlock();
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') moveFocus(-1);
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') moveFocus(1);
  else if ((k === 'ArrowUp' || k === 'w' || k === 'W') && S.stage === 'track') moveFocus(-4);
  else if ((k === 'ArrowDown' || k === 's' || k === 'S') && S.stage === 'track') moveFocus(4);
  else if (k === 'Enter' || k === ' ') { if (S.stage === 'done') again(); else grabFocused(); }
  else if (k === 'Escape' || k === 'Backspace') goBack();
  else if ((k === 'g' || k === 'G') && S.stage === 'track') goCup();
  else return;
  e.preventDefault();
}
function pickAt(x, y) {
  const L = list(); if (!L) return -1;
  V.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); V.ray.setFromCamera(V.ndc, camera);
  let best = -1, bd = 1e9;
  for (let i = 0; i < L.length; i++) { const it = L[i]; if (!it.g.visible) continue; if (V.ray.ray.intersectSphere(it.sphere, V.hit)) { const d = V.hit.distanceToSquared(V.ray.ray.origin); if (d < bd) { bd = d; best = i; } } }
  return best;
}
function onPointerDown(e) { unlock(); S.down = true; S.downX = e.clientX; S.downY = e.clientY; }
function switchRow() { if (S.stage === 'track' && !act.kind) moveFocus(S.focus < 4 ? 4 : -4); }
function onPointerUp(e) {
  if (!S.down) return; S.down = false;
  if (act.kind || S.stage === 'done') return;
  const dy = e.clientY - S.downY;
  if (Math.abs(dy) > C.swipePx && Math.abs(dy) > Math.abs(e.clientX - S.downX)) { if (S.stage === 'track' && (dy < 0) === (S.focus < 4)) switchRow(); return; }
  const dx = e.clientX - S.downX;
  if (Math.abs(dx) > C.swipePx) { moveFocus(dx < 0 ? 1 : -1); return; }
  const i = pickAt(e.clientX, e.clientY); if (i < 0) return;
  // b80: a globe the focus may not rest on (a picked one on the table while picking) is sent back by the tap itself
  if (i === S.focus) grabFocused(); else if (focusOk(i)) { S.focus = i; updateHud(); } else unpick(i);
}
function onPointerMove(e) {
  if (e.pointerType !== 'mouse' || act.kind) return;
  // b80 (player report 2026-12-18): the mouse passing over a picked globe on the table must not take the focus off the shelf
  const i = pickAt(e.clientX, e.clientY); if (i >= 0 && i !== S.focus && focusOk(i)) { S.focus = i; updateHud(); }
}
// EVENT-END

// called when an action ends (from the frame loop; no objects made)
function finish(kind) {
  const it = act.item; act.kind = ''; handPivot.visible = false;
  if (kind === 'pick') {
    S.slots[act.slot] = it.i; S.order.push(it.i); syncCup();
    // fewer than three: the camera goes back up to the shelf for the next pick; three: it stays on the table
    if (S.cup.length < C.cupSize) { moveFocus(1); act.kind = 'cam'; act.t = 0; act.rate = 1; act.camFrom = S.cam; act.camTo = 0; }
    else S.focus = S.cup[0];
  }
  else if (kind === 'unpick') { S.slots[S.slots.indexOf(it.i)] = -1; S.order.splice(S.order.indexOf(it.i), 1); syncCup(); }
  else if (kind === 'grabDriver') { S.stage = 'vehicle'; for (const d of drivers) if (d !== it) d.g.visible = false; showRow(vehicles, true); S.focus = DRIVER_VEHICLE[it.i]; caption('howRide', true); }
  else if (kind === 'grabVehicle') { for (const v of vehicles) if (v !== it) v.g.visible = false; act.kind = 'hop'; act.t = 0; act.item = drivers[S.picks.driver]; act.from.copy(act.item.g.position); act.to.copy(it.g.position); act.to.y += KA ? C.art.hopSeat : seatY[it.def.cls]; S.stage = 'snap'; }
  else if (kind === 'hop') { const v = vehicles[S.picks.vehicle], d = act.item;
    if (KA) { d.g.visible = false; seatIn(d.i, v); } else { v.g.add(d.g); d.g.position.set(0, seatY[v.def.cls], 0); place(d.g); } act.popT = 0; act.popItem = v; play('clink'); caption('snap'); caption('push', true); startGrab('enter', v, spot.top, 1); }
  else if (kind === 'enter') { S.stage = 'done'; it.g.visible = false; intoRace(); }
  updateHud();
}

// ---------------- b66 flow: title music, the Kid's play line, then the race page ----------------
// ?norace=1 (tests): stop at the old done card instead of opening the race
const NO_RACE = Q.get('norace') === '1', FL = C.flow;
const music = new Audio('assets/music/glass_top_pole_position.mp3'); music.loop = true; music.volume = FL.musicVol;
// b66: not fetched while the shelf loads; the song streams from the title tap
music.preload = 'none';
// the Kid never talks over himself: one line at a time, the next waits in a short queue; the song dips while he speaks
const talk = { src: null, queue: [], line: '', said: [], voiced: 0 };
const flow = { started: false, line: 0, raceUrl: '' };
function say(key, queue) {
  if (queue && talk.src) { talk.queue.push(key); return; }
  if (talk.src) { const o = talk.src; talk.src = null; o.onended = null; o.stop(); }
  const b = actx && actx.state === 'running' ? VBUF[key] : null;
  showCaption(key, b ? b.duration + 0.4 : 0); talk.line = key; talk.said.push(key);
  if (!b) { setTimeout(lineDone, 1600); return; }
  const src = actx.createBufferSource(); src.buffer = b; src.connect(voiceOut); src.onended = lineDone; talk.src = src; src.start(); talk.voiced++;
  if (flow.line === 0) music.volume = FL.musicVol * FL.duck;
}
function lineDone() {
  talk.src = null;
  if (talk.queue.length) { say(talk.queue.shift(), false); return; }
  if (flow.line === 0) music.volume = FL.musicVol;
  if (flow.line === 1) { flow.line = 2; setTimeout(openRace, FL.afterLine * 1000); }
}
// the title's tap (title.js) arrives inside the gesture: unlock sound, start the song, then the story: why, then how (step 1)
addEventListener('gs:start', async () => {
  flow.started = true; unlock(); music.play().catch((e) => console.error('title music: ' + e.message));
  await soundReady(); if (Q.get('from') === 'race') say('howGlobes', false); else { say('why', false); say('why2', true); say('howGlobes', true); }
  prefetchRace();
});
// one file at a time, low priority, so the picks never wait on it; a failed file is only fetched again by the race
// b66b: the body is read in the stream's own small chunks and dropped: reading whole files (5 MB) into memory and throwing
// them away cost a 106-109 ms garbage-collection frame on the shelf (real GPU runs perf-b66b, perf-b66b2; off: 86 ms)
async function prefetchRace() {
  for (const u of FL.prefetch) {
    if (flow.line) return;
    try { const rd = (await fetch(u, { priority: 'low' })).body.getReader(); while (!(await rd.read()).done) { /* cached by the browser */ } } catch (e) { /* the race page fetches it itself */ }
  }
}
function soundReady() { return new Promise((res) => { const t0 = performance.now(), w = () => (voiceOut && Object.keys(VBUF).length) || performance.now() - t0 > 3000 ? res() : setTimeout(w, 50); w(); }); }
// b66 (rule 27): hidden tab or app: the loop and the song stop, and pick up where they were
addEventListener('visibilitychange', () => {
  S.hidden = document.hidden; S.lastNow = 0;
  if (document.hidden) { music.pause(); if (actx) actx.suspend(); }
  else { if (actx) actx.resume(); if (flow.started && flow.line === 0) music.play().catch(() => {}); }
});
function raceUrl() {
  const p = new URLSearchParams({ cup: S.cup.map((g) => GLOBES[g].id).join(','), n: '0', driver: DRIVERS[S.picks.driver].id, vehicle: VEHICLES[S.picks.vehicle].id });
  for (const k of ['tier', 'fast', 'auto', 'teach', 'hints']) if (Q.has(k)) p.set(k, Q.get(k));
  return 'race.html?' + p.toString();
}
function openRace() { if (flow.line === 3) return; flow.line = 3; if (NO_RACE) setShow(ui.done, true); else location.href = flow.raceUrl; }
// last line ("Shrinking you down... RACE TIME!") as the kart goes into the globe; the race opens when he finishes
function intoRace() {
  flow.raceUrl = raceUrl(); flow.line = 1; music.volume = FL.musicVol * FL.duck;
  if (!talk.src && !talk.queue.length) { flow.line = 2; setTimeout(openRace, FL.afterLine * 1000); }
  setTimeout(openRace, FL.lineMax * 1000);
}

// full reset for a new run in the same page: every moved thing is put back explicitly
function again() {
  if (act.kind) return;
  const d = drivers[S.picks.driver]; if (d && d.g.parent !== scene) scene.add(d.g);
  if (seated) for (const s of seated) if (s.parent) s.removeFromParent();
  for (const L of [globes, drivers, vehicles]) for (const it of L) { it.g.position.copy(it.home); it.restY = it.home.y; it.g.scale.setScalar(1); it.scale = 1; place(it.g); }
  for (const it of globes) it.g.visible = true; globeOn.length = 0; leaving = -1; lastFocus = 0; for (const it of drivers) it.g.visible = false; for (const it of vehicles) it.g.visible = false;
  S.picks.globe = S.picks.driver = S.picks.vehicle = -1; S.slots.fill(-1); S.order.length = 0; syncCup(); S.stage = 'track'; S.focus = 0; S.cam = 0; S.push = 0; act.popT = -1; act.popItem = null;
  handPivot.visible = false; setGrip(0); setShow(ui.done, false); setShow(ui.cap, false); updateHud();
}

// ---------------- HUD (written only when it changes) ----------------
function bar(n) { return Math.max(0, Math.min(5, n)) * 20; }
// globe alone (owner 2026-12-11): while choosing only the focused globe shows, plus the one the camera is sliding away from,
// the one the mitten holds and the picked ones on the table; called on every HUD change and when a slide ends
let leaving = -1, lastFocus = 0;
function setShown(it, on) { if (globeOn[it.i] === on) return; globeOn[it.i] = on; it.g.visible = on; place(it.g); }
function syncShown() {
  if (!C.alone) return;
  if (S.stage === 'track' && S.focus !== lastFocus) { leaving = lastFocus; lastFocus = S.focus; }
  for (const it of globes) setShown(it, S.cup.indexOf(it.i) >= 0 || (act.kind && act.item === it) || (S.stage === 'track' && (it.i === S.focus || it.i === leaving)));
}
function updateHud() {
  syncShown();
  const st = S.stage, L = list(), it = L ? L[S.focus] : null;
  setText(ui.stage, st === 'track' ? TEXT.stageTrack + ' (' + S.cup.length + '/' + C.cupSize + ')' : st === 'driver' ? TEXT.stageDriver : st === 'vehicle' ? TEXT.stageVehicle : TEXT.stageDone);
  const picked = st === 'track' && it && S.cup.indexOf(it.i) >= 0, full = S.cup.length >= C.cupSize;
  setShow(ui.back, st === 'driver' || st === 'vehicle' || (st === 'track' && S.cup.length > 0));
  setShow(ui.grab, !!L && (st !== 'track' || picked || !full)); setText(ui.grab, st !== 'track' ? TEXT.grabBtn : picked ? TEXT.putBack : TEXT.pickBtn);
  setShow(ui.go, st === 'track' && full);
  // arrows while browsing the shelf; the details card for an unpicked globe in the middle
  setShow(ui.prev, st === 'track' && !full); setShow(ui.next, st === 'track' && !full);
  const card = st === 'track' && !full && it && !picked; setShow(ui.gcard, !!card); setShow(ui.tcard, !!card); if (card) drawCard(it.i);
  if (card) { const d = it.def, dr = DRIVERS.find((x) => x.id === d.driver), v = dr && VEHICLES.find((x) => x.id === dr.home);
    setText(ui.gv[0], dr ? dr.name + ' · ' + (v ? v.name : '') : ''); setText(ui.gv[1], d.song || TEXT.songToCome); }
  setShow(ui.tray, st === 'track' && S.cup.length > 0);
  for (let k = 0; k < ui.chips.length; k++) { const g = S.slots[k]; setText(ui.chips[k], (k + 1) + ' · ' + (g >= 0 ? GLOBES[g].name : TEXT.emptySlot)); ui.chips[k].disabled = g < 0; }
  setShow(ui.hint, !!L);
  setShow(ui.cup, st === 'track');
  if (st === 'track') { const other = S.focus < 4 ? 4 : 0; setText(ui.cup, (other ? TEXT.cupDown : TEXT.cupUp) + GLOBES[other].cup); }
  if (!it) { setText(ui.name, ''); setText(ui.detail, ''); setShow(ui.bars, false); setShow(ui.diff, false); return; }
  const d = it.def; setText(ui.name, d.name);
  // b74: measured difficulty label beside a globe's name while choosing (CONFIG.difficulty); written only when it changes
  setShow(ui.diff, st === 'track');
  if (st === 'track') { const di = C.difficulty.measured[d.id], tr = C.difficulty.tiers.find((x) => di < x[0]) || C.difficulty.tiers[C.difficulty.tiers.length - 1];
    setText(ui.diff, TEXT.diffTiers[tr[1]]); if (ui.diff.dataset.c !== tr[2]) { ui.diff.dataset.c = tr[2]; ui.diff.style.background = tr[2]; } }
  if (st === 'track') { setText(ui.detail, d.cup + ' · ' + TEXT.globeN + (it.i + 1) + TEXT.globeOf + GLOBES.length + (picked ? ' · ' + TEXT.raceN + (S.slots.indexOf(it.i) + 1) : '')); setShow(ui.bars, false); }
  else if (st === 'driver') { setText(ui.detail, d.card); setShow(ui.bars, false); }
  else { const dr = DRIVERS[S.picks.driver], cb = C.classBars[d.cls]; setText(ui.detail, TEXT.classCard[d.cls] + ' ' + TEXT.ridePerk[d.id] + (dr && dr.home === d.id ? ' ' + TEXT.homeRide : ''));
    setShow(ui.bars, true); setWidth(ui.b[0], bar(cb[0])); setWidth(ui.b[1], bar(cb[1])); setWidth(ui.b[2], bar(cb[2] + C.weightAccel[dr ? dr.weight : 'Medium'])); }
}

// ---------------- camera fit (computed on resize only) ----------------
function fit() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const half = Math.tan(THREE.MathUtils.degToRad(C.fov / 2)) * camera.aspect, d0 = CAM.r0p.distanceTo(CAM.r0l), dT = CAM.tp.distanceTo(CAM.tl);
  const halfV = Math.tan(THREE.MathUtils.degToRad(C.fov / 2));
  S.fitK = C.single ? Math.max(C.singleViewW / 2 / (half * d0), C.singleViewH / 2 / (halfV * d0)) : Math.max(C.minShelfFit, C.shelfViewWidth / 2 / (half * d0)); S.fitT = Math.max(1, C.tableViewWidth / 2 / (half * dT));
  // view distance and fog grow with the camera's pull-back so nothing is cut off on upright phones
  // the focused globe's half width on screen, for the arrows and the details card (CSS --gx); card above the globe when the side is too narrow
  S.lift = camera.aspect < 1 ? C.singleLiftUpright : C.singleLift;
  if (C.single) { const gx = C.globeR / Math.max(C.singleViewW, C.singleViewH * camera.aspect) * innerWidth; document.documentElement.style.setProperty('--gx', gx.toFixed(0) + 'px');
    ui.gcard.classList.toggle('top', innerWidth / 2 - gx - 86 < 150); ui.tcard.classList.toggle('top', innerWidth / 2 - gx - 86 < 150); }
  const k = Math.max(S.fitK, S.fitT, 1); camera.far = 8 * k; scene.fog.near = 3.2 * k; scene.fog.far = 7.5 * k; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (DOF.on) { const v = renderer.getDrawingBufferSize(V.ndc); const w = Math.max(2, Math.floor(v.x * C.dof.scale)), h = Math.max(2, Math.floor(v.y * C.dof.scale)); DOF.rtA.setSize(w, h); DOF.rtB.setSize(w, h); DOF.dirty = true; }
}
addEventListener('resize', fit);

// FRAME-START
function updateAct(dt) {
  if (!act.kind) return;
  act.t += dt * act.rate; const t = act.t, it = act.item;
  if (act.kind === 'cam') {
    const u = seg(t, 0, C.camBackTime); S.cam = act.camFrom + (act.camTo - act.camFrom) * u;
    if (t >= C.camBackTime) { act.kind = ''; updateHud(); }
    return;
  }
  if (act.kind === 'back') {
    const u = seg(t, 0, C.backTime); arc(it.g.position, act.from, act.to, u, 0.08); place(it.g);
    S.cam = act.camFrom + (act.camTo - act.camFrom) * u;
    if (t >= C.backTime) { act.kind = ''; it.restY = act.to.y; }
    return;
  }
  if (act.kind === 'hop') {
    // piece-snap: rise above the seat, hover, snap down (the swell rings out after)
    const d = it.g.position;
    if (t < H.rise) { const u = seg(t, 0, H.rise); arc(V.a, act.from, act.to, u * 0.5, 0); d.copy(V.a); d.y = act.from.y + (act.to.y + C.hopH - act.from.y) * u; }
    else if (t < H.rise + H.hover) { V.a.lerpVectors(act.from, act.to, 0.5 + 0.5 * seg(t, H.rise, H.hover)); d.copy(V.a); d.y = act.to.y + C.hopH; }
    else { d.copy(act.to); d.y = act.to.y + C.hopH * (1 - seg(t, H.rise + H.hover, H.snap)); }
    place(it.g);
    if (t >= HT) finish('hop');
    return;
  }
  // grab and enter share reach and grip; then carry, release, exit
  const carry = act.kind === 'enter' ? E.carry : G.carry, rel = act.kind === 'enter' ? E.shrink : G.release, ex = act.kind === 'enter' ? E.push : G.exit;
  const t1 = G.reach, t2 = t1 + G.grip, t3 = t2 + carry, t4 = t3 + rel, t5 = t4 + ex;
  const off = it.kind === 'globe' ? C.handOffset.globe : C.handOffset.small; V.c.set(off[0], it.grabY + off[1], off[2]);
  if (t < t1) { V.a.copy(act.from).add(V.c); handPivot.position.lerpVectors(act.hand, V.a, seg(t, 0, G.reach)); setGrip(0); }
  else if (t < t2) { handPivot.position.copy(act.from).add(V.c); setGrip(seg(t, t1, G.grip)); }
  else if (t < t3) {
    const u = seg(t, t2, carry); arc(it.g.position, act.from, act.to, u, C.carryArc); place(it.g);
    handPivot.position.copy(it.g.position).add(V.c); setGrip(1);
    if (act.camTo !== act.camFrom) S.cam = act.camFrom + (act.camTo - act.camFrom) * u;
  } else if (t < t4) {
    const u = seg(t, t3, rel); setGrip(1 - u);
    if (act.kind === 'enter') { V.b.copy(spot.globe); V.b.y += C.baseH + 0.02; it.g.position.lerpVectors(act.to, V.b, u); it.g.scale.setScalar(1 - 0.85 * u); place(it.g); }
  } else if (t < t5) {
    const u = seg(t, t4, ex); V.a.copy(act.to).add(V.c); handHome(V.b); handPivot.position.lerpVectors(V.a, V.b, u);
    if (act.kind === 'enter') { S.push = u; if (u > 0.3) it.g.visible = false; }
  } else {
    // end exactly where the move ends, however large the last step was (a long frame or test speed can jump a whole phase)
    if (act.kind !== 'enter') { it.g.position.copy(act.to); it.restY = act.to.y; place(it.g); }
    S.cam = act.camTo; finish(act.kind); return;
  }
  handPivot.updateMatrix();
}

function updateCamera(dt) {
  // the shelf in view follows the focused globe while choosing, then the chosen globe's shelf
  const gi = S.stage === 'track' ? S.focus : (S.cup.length ? S.cup[0] : 0), target = gi >= 4 ? 1 : 0;
  S.rowB += (target - S.rowB) * Math.min(1, dt * C.rowSpeed);
  CAM.sp.lerpVectors(CAM.r0p, CAM.r1p, S.rowB); CAM.sl.lerpVectors(CAM.r0l, CAM.r1l, S.rowB);
  // one globe at a time: slide sideways to the focused globe's place on the shelf
  if (C.single) { S.panX += (HOME_X[gi] - S.panX) * Math.min(1, dt * C.panSpeed); CAM.sp.x += S.panX; CAM.sl.x += S.panX; CAM.sp.y += S.lift; CAM.sl.y += S.lift;
    if (leaving >= 0 && Math.abs(HOME_X[gi] - S.panX) < 0.01 && Math.abs(target - S.rowB) < 0.01) { leaving = -1; syncShown(); } }
  V.p.lerpVectors(CAM.sp, CAM.tp, ease(S.cam)); V.l.lerpVectors(CAM.sl, CAM.tl, ease(S.cam));
  V.a.subVectors(V.p, V.l).multiplyScalar(S.fitK + (S.fitT - S.fitK) * ease(S.cam)); V.p.copy(V.l).add(V.a);
  if (S.push > 0) { const u = ease(S.push); V.p.lerp(CAM.gp, u); V.l.lerp(CAM.gl, u); }
  camera.position.copy(V.p); camera.lookAt(V.l); camera.updateMatrixWorld();
}

function updateFocus(dt) {
  const L = list();
  // ring and bob only while choosing
  if (L && !act.kind) {
    const it = L[S.focus]; ring.visible = true; ring.position.copy(it.g.position); ring.position.y = it.restY + 0.006;
    const rs = it.kind === 'globe' ? C.baseR[0] + 0.05 : 0.13; ring.scale.set(rs, rs, rs); ring.updateMatrix();
    for (let i = 0; i < L.length; i++) { const o = L[i], on = o === it; o.g.position.y = o.restY + (on ? C.bobH * (0.5 + 0.5 * Math.sin(S.t * C.bobHz * 6.283)) : 0); place(o.g); }
  } else ring.visible = false;
  // flakes live in the focused globe while choosing a track, then in the chosen globe
  const gi = S.stage === 'track' ? (act.kind && act.item && act.item.kind === 'globe' ? act.item.i : S.focus) : (S.cup.length ? S.cup[0] : -1);
  if (gi >= 0 && S.push < 1) {
    const g = globes[gi]; flakes.visible = true; flakes.position.copy(g.g.position); flakes.position.y += yc; flakes.updateMatrix();
    if (flakeGlobe !== gi) { flakeGlobe = gi; flakeMat.color.set(g.def.flake); }
    const lim = C.globeR * 0.8, fall = C.flakeFall * dt;
    for (let i = 1; i < flakePos.length; i += 3) { flakePos[i] -= fall; if (flakePos[i] < -C.domeLift + 0.02) flakePos[i] = lim; }
    flakeGeo.attributes.position.needsUpdate = true;
  } else flakes.visible = false;
  // landing swell
  if (act.popT >= 0) { act.popT += dt; const k = act.popT / C.popTime, s = 1 + C.pop * Math.sin(Math.min(1, k) * Math.PI) * (1 - Math.min(1, k)); if (act.kind !== 'enter' || act.t < G.reach + G.grip + E.carry) { act.popItem.g.scale.setScalar(s); place(act.popItem.g); } if (k >= 1) act.popT = -1; }
  for (let i = 0; i < ALL.length; i++) { const o = ALL[i]; o.sphere.center.copy(o.g.position).y += o.grabY; }
  for (let k = 0; k < badges.length; k++) { const b = badges[k]; if (!b.visible) continue; b.position.copy(globes[S.slots[k]].g.position); b.position.x += C.badge.dx; b.position.y += yc + C.globeR + C.badge.lift; b.updateMatrix(); }
}

function frame(now) {
  requestAnimationFrame(frame);
  try {
    const raw = S.lastNow ? (now - S.lastNow) / 1000 : 0; S.lastNow = now;
    if (S.paused || S.lost || S.hidden) return;
    const dt = Math.min(raw, C.maxDt) * SPEED;
    S.t += dt;
    if (S.capT > 0) { S.capT -= dt; if (S.capT <= 0) setShow(ui.cap, false); }
    updateAct(dt); updateCamera(dt); updateFocus(dt);
    renderer.info.reset(); renderScene();
    // auto step-down if frames stay slow (never in tests: tier locked)
    if (!TIER_LOCKED && tier === 'medium') { S.slowFrames = raw * 1000 > C.stepDownMs ? S.slowFrames + 1 : 0; if (S.slowFrames > C.stepDownFrames) { tier = 'low'; renderer.setPixelRatio(1); dofOff(); } }
  } catch (err) { errors.push(String(err && err.message)); showError(); S.paused = true; }
}
// FRAME-END

// ---------------- pause, context loss, input wiring ----------------
document.addEventListener('visibilitychange', () => { S.paused = document.hidden; S.lastNow = 0; });
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.lost = true; });
renderer.domElement.addEventListener('webglcontextrestored', () => { S.lost = false; S.lastNow = 0; });
addEventListener('keydown', onKey);
renderer.domElement.addEventListener('pointerdown', onPointerDown);
renderer.domElement.addEventListener('pointerup', onPointerUp);
renderer.domElement.addEventListener('pointercancel', () => { S.down = false; });
ui.cup.addEventListener('click', () => { unlock(); switchRow(); });
renderer.domElement.addEventListener('pointermove', onPointerMove);
ui.back.addEventListener('click', () => { unlock(); goBack(); });
ui.grab.addEventListener('click', () => { unlock(); grabFocused(); });
ui.go.addEventListener('click', () => { unlock(); goCup(); });
ui.chips.forEach((c, k) => c.addEventListener('click', () => { unlock(); if (S.slots[k] >= 0) unpick(S.slots[k]); }));
ui.go.textContent = TEXT.go;
ui.prev.textContent = TEXT.prevBtn; ui.next.textContent = TEXT.nextBtn;
ui.prev.addEventListener('click', () => { unlock(); moveFocus(-1); }); ui.next.addEventListener('click', () => { unlock(); moveFocus(1); });
[TEXT.cardDriver, TEXT.cardSong].forEach((t, k) => { ui.gk[k].textContent = t; });
// b66: hazards and named layouts are not in the race yet: their rows stay hidden until built
ui.again.addEventListener('click', () => again());

// ---------------- load, warm up under the card, start ----------------
// The viewer blocks fetch of data: URIs (proven 2026-12-11), so the embedded buffer is decoded here and handed to the loader as a blob: URL.
// plain stand-in mittens (blue balls where the approved mittens sit) so a failed load never stops the game
function plainMittens() {
  const sc = new THREE.Group(), g = new THREE.SphereGeometry(0.75, 16, 12);
  for (const [n, x] of [['hand_r_stand_in', -1.9], ['hand_l_stand_in', 1.9]]) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#5C9BEB' })); m.name = n; m.position.set(x, 1.2, 0.8); m.scale.set(1, 1.3, 0.8); sc.add(m); }
  return { scene: sc };
}
const gltf = MITTENS || plainMittens();
// approved colours from the Felt study (base tone of each ramp); the GLB's vertex colours are shading data for the felt shader
const HAND_COL = { wool_blue: '#5C9BEB', wool_cream: '#ECE4EE', felt_lilac: '#B481AF' };
for (const o of [...gltf.scene.children]) if (o.isMesh && o.name.startsWith('hand_')) {
  if (!o.name.endsWith('stand_in')) o.material = new THREE.MeshStandardMaterial({ color: HAND_COL[o.material.name] || '#5C9BEB', roughness: 0.95 });
  handInner.add(o); if (o.morphTargetInfluences) grips.push(o); if (o.name.startsWith('hand_l_')) leftHand.push(o);
}
freeze(handInner); handPivot.matrixAutoUpdate = false;
// draw every piece once so the first grab never compiles a shader mid-play
for (const L of [drivers, vehicles]) for (const it of L) it.g.visible = true; handPivot.visible = true;
if (seated) for (let i = 0; i < seated.length; i++) seatIn(i, vehicles[i]);
// warm-up must reach every piece: drawn from the table view (driver and vehicle rows, mitten held over the globe spot) and from the shelf view,
// so nothing uploads on first use mid-play (perf dry run 2026-12-11: geometries 31 -> 36 during play before this)
for (const b of badges) b.visible = true;
fit(); S.cam = 1; updateCamera(0); handPivot.position.copy(spot.globe).y += yc; handPivot.scale.setScalar(C.globeR / 2.8); handPivot.updateMatrix();
camera.layers.enableAll(); renderer.compile(scene, camera); renderer.render(scene, camera);
// one globe at a time: the shelf camera sees only one or two globes, so draw from in front of each globe in turn
S.cam = 0; for (let i = GLOBES.length - 1; i >= 0; i--) { S.rowB = i < 4 ? 0 : 1; S.panX = HOME_X[i]; updateCamera(0); renderer.compile(scene, camera); renderer.render(scene, camera); }
dofSetup(); DOF.dirty = true; renderer.info.reset(); renderScene();
for (const b of badges) b.visible = false;
const warmInfo = { geometries: renderer.info.memory.geometries, programs: renderer.info.programs ? renderer.info.programs.length : 0 };
for (const L of [drivers, vehicles]) for (const it of L) it.g.visible = false; handPivot.visible = false;
if (seated) for (const s of seated) s.removeFromParent();
globeOn.length = 0; updateHud(); ui.load.style.display = 'none';
// b66: the title (title.js) may now offer 'Tap to play'
startVoices();
dispatchEvent(new Event('gs:ready'));
requestAnimationFrame(frame);

// small read-only test hooks (listed in README)
window.__game = {
  get stage() { return S.stage; }, get busy() { return !!act.kind; }, get focus() { return S.focus; }, get picks() { return { ...S.picks, cup: S.cup.slice(), slots: S.slots.slice() }; },
  globeAt(i) { const p = globes[i].g.position; return [p.x, p.y, p.z]; },
  get errors() { return errors.slice(); }, get baked() { return BAKED; }, get tier() { return tier; }, get camRow() { return S.rowB; }, get warm() { return { ...warmInfo }; }, get dof() { return DOF.on; },
  // b66: the Kid's story so far (keys said in order, how many were voiced, sound state)
  get talk() { return { said: talk.said.slice(), voiced: talk.voiced, ctx: actx ? actx.state : 'none', line: talk.line }; },
  info() { const r = renderer.info; return { calls: r.render.calls, tris: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, programs: r.programs ? r.programs.length : 0 }; },
  select(i) { if (!act.kind) { S.focus = i; updateHud(); } grabFocused(); }, back: goBack, again, go: goCup, chip(k) { if (S.slots[k] >= 0) unpick(S.slots[k]); },
  // focused globe's height on screen as a share of the screen height (projected bounding sphere)
  spanOf(i) { const s = globes[i].sphere, a = s.center.clone().project(camera).y, b = s.center.clone().addScaledVector(camera.up, s.radius).project(camera).y; return Math.abs(b - a); },
  shownGlobes() { const o = []; for (const it of globes) if (it.g.visible) o.push(it.i); return o; },
  screenOf(kind, i) { const L = kind === 'globe' ? globes : kind === 'driver' ? drivers : vehicles, v = L[i].sphere.center.clone().project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z }; },
  ready: true,
};
