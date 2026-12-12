// Globe Shakers GP race prototype (batch 43, GDD 13 step 1): plain shapes in the village globe.
// Logic: race_sim.js in fixed steps. This file draws, reads controls and runs the HUD and the narrator placeholder.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RACE as R, ITEM_LABELS, RACE_CALLS, RAMPS } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { DRIVERS, VEHICLES, GLOBES } from './config.js';
import { createRace, step, frame } from './race_sim.js';
import { createPhysics } from './physics.js';
import initJolt from './vendor/jolt/jolt-physics.wasm.js';

const Q = new URLSearchParams(location.search);
const TRACK = Q.get('track') || 'village', AUTO = Q.get('auto') === '1', FAST = +Q.get('fast') || 0, DEBUG = Q.get('debug') === '1';
const SHAKE_AT = Q.has('shake') ? +Q.get('shake') : -1, LOCK_TIER = Q.get('tier') === 'lock';
const HOME = { santa: 'sleigh', elf: 'tincar', frost: 'skate', time: 'rocket', lion: 'dragon', cupid: 'choco', bunny: 'egg', jack: 'cauldron' };
const GLOBE = GLOBES.find((g) => g.id === TRACK) || GLOBES[0];
const PDRIVER = Q.get('driver') || GLOBE.driver || 'santa', PVEH = Q.get('vehicle') || HOME[PDRIVER];
function roster() {
  const out = [];
  for (const d of Object.keys(HOME)) if (d !== PDRIVER) out.push({ driver: d, vehicle: HOME[d] });
  out.push({ driver: PDRIVER, vehicle: PVEH, player: true });
  return out;
}
const colourOf = (list, id) => (list.find((x) => x.id === id) || {}).colour || '#888888';

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio || 1, R.pixelRatio);
renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(R.colours.room);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, R.near, R.far);
scene.add(new THREE.HemisphereLight('#fff4e6', '#6a5a7a', 1.6));
const sun = new THREE.DirectionalLight('#fff2dd', 1.6); sun.position.set(0.3, 1, 0.5); scene.add(sun);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
let contextLost = false;
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; });
renderer.domElement.addEventListener('webglcontextrestored', () => { contextLost = false; });

// ---------- the globe: approved interior, glass, base; the room and the Kid's eyes outside ----------
async function loadGltfJson(path) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const gj = await (await fetch(path)).json(), raw = atob(gj.buffers[0].uri.split(',')[1]);
      let bin = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
      if (gj.buffers[0].uri.startsWith('data:application/gzip')) bin = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const url = URL.createObjectURL(new Blob([bin])); gj.buffers[0].uri = url;
      try { return await new GLTFLoader().parseAsync(JSON.stringify(gj), './'); } finally { URL.revokeObjectURL(url); }
    } catch (e) { if (attempt) { console.error(path + ' failed, racing without props: ' + e.message); return null; } }
  }
}
const globe = new THREE.Group(); scene.add(globe);
function hud0(t) { document.getElementById('big').textContent = t; document.getElementById('big').style.fontSize = t ? '28px' : ''; }
const IN_MAT = { matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
const PI = await loadGltfJson('assets/interiors.json');
if (PI) {
  for (const fin of ['matte', 'gloss', 'glow']) {
    const o = PI.scene.getObjectByName(TRACK + '__' + fin); if (!o) continue;
    const m = new THREE.Mesh(o.geometry, IN_MAT[fin]); m.position.copy(o.position); m.position.y -= TC.baseTop; m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
    m.updateMatrix(); m.matrixAutoUpdate = false; globe.add(m);
  }
  // only this globe's interior is kept: the other seven are freed now
  PI.scene.traverse((o) => { if (o.isMesh && !o.name.startsWith(TRACK + '__')) o.geometry.dispose(); });
}
const glass = new THREE.Mesh(new THREE.SphereGeometry(TC.globeR + 0.0015, 64, 32), new THREE.MeshStandardMaterial({ color: R.colours.glass, transparent: true, opacity: 0.1, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
glass.position.y = TC.domeLift; glass.renderOrder = 2; globe.add(glass);
const base = new THREE.Mesh(new THREE.CylinderGeometry(TC.globeR * 0.86, TC.globeR * 0.95, 0.14, 48), new THREE.MeshStandardMaterial({ color: GLOBE.base || '#b8323c', roughness: 0.5 }));
base.position.y = -0.07; globe.add(base);
const room = new THREE.Group(); scene.add(room);
const table = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 2), new THREE.MeshStandardMaterial({ color: '#633C2A', roughness: 0.6 })); table.position.y = -0.17; room.add(table);
const eyeW = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }), eyeI = new THREE.MeshStandardMaterial({ color: '#4a2c1a', roughness: 0.3 });
const eyes = new THREE.Group(); eyes.position.set(0, 0.3, 0.62); room.add(eyes);
for (const sx of [-1, 1]) {
  const w = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 16), eyeW); w.position.set(sx * 0.12, 0, 0); w.scale.z = 0.5; eyes.add(w);
  const ir = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 12), eyeI); ir.position.set(sx * 0.12, 0, -0.035); ir.scale.z = 0.4; eyes.add(ir);
}
for (const o of [globe, room]) o.traverse((c) => { c.updateMatrix(); c.matrixAutoUpdate = c === room || c === eyes; });

// ---------- race and its roads (built once; a restart reuses them); Jolt solves the collisions ----------
hud0('Loading physics...');
// if the physics engine cannot start here, say so on screen instead of hanging on the loading line
const JOLT = await initJolt().catch((e) => { hud0('Physics could not load: ' + e.message); throw e; });
let race = createRace({ track: TRACK, seed: (Date.now() & 0xffff) + 1, roster: roster() });
race.phys = createPhysics(JOLT, race);
hud0('');
const P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), F = new THREE.Vector3(), Lf = new THREE.Vector3();
function roadMesh(tr, ceiling) {
  const n = tr.n, kw = 0.0016, lift = 0.0004, pos = [], col = [], ind = [], c = new THREE.Color();
  const road = new THREE.Color(ceiling ? R.colours.ceiling : R.colours.road), k1 = new THREE.Color(R.colours.kerb1), k2 = new THREE.Color(R.colours.kerb2), rl = new THREE.Color(R.colours.rail);
  const put = (s, d, h, colr) => { frame(tr, s, d, h, P, N, T); pos.push(P.x, P.y, P.z); col.push(colr.r, colr.g, colr.b); return pos.length / 3 - 1; };
  const quad = (a, b2, c2, d2) => ind.push(a, b2, c2, a, c2, d2);
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const s = (i % n) * tr.step, stripe = Math.floor(i / 6) % 2 ? k1 : k2;
    c.copy(road); if (tr.glass[i % n] && !ceiling) c.offsetHSL(0, 0, 0.06);
    const row = [put(s, tr.H + kw, lift, stripe), put(s, tr.H, lift, c), put(s, -tr.H, lift, c), put(s, -tr.H - kw, lift, stripe),
      put(s, tr.H + R.edgeMargin, lift, rl), put(s, tr.H + R.edgeMargin, 0.0028, rl), put(s, -tr.H - R.edgeMargin, lift, rl), put(s, -tr.H - R.edgeMargin, 0.0028, rl)];
    if (prev) {
      quad(prev[0], row[0], row[1], prev[1]); quad(prev[1], row[1], row[2], prev[2]); quad(prev[2], row[2], row[3], prev[3]);
      if (tr.rail[(i - 1) % n] && tr.rail[i % n]) { quad(prev[4], row[4], row[5], prev[5]); quad(prev[6], row[6], row[7], prev[7]); }
    }
    prev = row;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.matrixAutoUpdate = false; return m;
}
function rampMesh(tr) {
  const pos = [], ind = [], len = 0.012, rise = 0.0022, steps = 6;
  for (const f of RAMPS[TRACK] || []) {
    const s0 = f * tr.L - len, base0 = pos.length / 3;
    for (let k = 0; k <= steps; k++) for (const side of [1, -1]) { frame(tr, s0 + len * k / steps, side * tr.H * 0.6, 0.0005 + rise * k / steps, P, N, T); pos.push(P.x, P.y, P.z); }
    for (let k = 0; k < steps; k++) { const a = base0 + k * 2; ind.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.5, side: THREE.DoubleSide })); m.matrixAutoUpdate = false; return m;
}
const roads = { A: roadMesh(race.tracks.A), B: roadMesh(race.tracks.B), C: roadMesh(race.tracks.C, true) };
const ramps = { A: rampMesh(race.tracks.A), B: rampMesh(race.tracks.B) };
for (const k of ['A', 'B', 'C']) { roads[k].visible = false; globe.add(roads[k]); }
for (const k of ['A', 'B']) { ramps[k].visible = false; globe.add(ramps[k]); }

// ---------- karts (plain shapes: vehicle box, rider box, shield bubble) ----------
const kartObjs = [];
const bodyGeo = new THREE.BoxGeometry(0.0046, 0.0018, 0.0064), riderGeo = new THREE.BoxGeometry(0.0026, 0.0032, 0.0024), shieldGeo = new THREE.SphereGeometry(0.0048, 16, 10);
const shieldMat = new THREE.MeshStandardMaterial({ color: '#9fe0ff', transparent: true, opacity: 0.35, depthWrite: false });
function makeKarts() {
  for (const o of kartObjs) scene.remove(o.g);
  kartObjs.length = 0;
  for (const k of race.karts) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false;
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: colourOf(VEHICLES, k.vehicle), roughness: 0.4 })); body.position.y = 0.0011;
    const rider = new THREE.Mesh(riderGeo, new THREE.MeshStandardMaterial({ color: colourOf(DRIVERS, k.driver), roughness: 0.7 })); rider.position.set(0, 0.0034, -0.0008);
    const shield = new THREE.Mesh(shieldGeo, shieldMat); shield.position.y = 0.002; shield.visible = false;
    for (const c of [body, rider, shield]) { c.updateMatrix(); c.matrixAutoUpdate = false; g.add(c); }
    scene.add(g); kartObjs.push({ g, shield, ps: k.s, pd: k.d, ph: k.hz, pp: k.psi });
  }
}
makeKarts();

// ---------- items: fixed pools drawn as instanced meshes (count = live ones) ----------
function inst(geo, colour, cap) { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.5, emissive: colour, emissiveIntensity: 0.15 }), cap); m.count = 0; m.frustumCulled = true; geo.computeBoundingSphere(); m.matrixAutoUpdate = false; scene.add(m); return m; }
const boxInst = inst(new THREE.BoxGeometry(0.0032, 0.0032, 0.0032), R.colours.box, race.boxes.length);
const snowInst = inst(new THREE.SphereGeometry(0.0016, 10, 8), R.colours.snowball, race.shots.length);
const robinInst = inst(new THREE.ConeGeometry(0.0014, 0.0036, 8).rotateX(Math.PI / 2), R.colours.robin, race.shots.length);
const trapInst = inst(new THREE.TorusGeometry(0.0022, 0.0006, 6, 14).rotateX(Math.PI / 2), R.colours.lights, race.traps.length);
const bangInst = inst(new THREE.SphereGeometry(0.0016, 8, 6), R.colours.bang, race.bangs.length);
// pooled instanced meshes are drawn for the whole globe: one bound covering it (owner lesson: moving instances need one culling bound)
for (const m of [boxInst, snowInst, robinInst, trapInst, bangInst]) { m.geometry.boundingSphere.center.set(0, TC.domeLift, 0); m.geometry.boundingSphere.radius = TC.globeR * 1.1; }

// ---------- sound: buffers rendered once, one-shot sources (1-4 kHz layer on every warning) ----------
let actx = null; const SND = {};
async function renderSound(dur, fn) { const oc = new OfflineAudioContext(1, Math.ceil(44100 * dur), 44100); fn(oc); return oc.startRendering(); }
function tone(oc, f, t0, len, vol, type) { const o = oc.createOscillator(), g = oc.createGain(); o.type = type || 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + len); o.connect(g).connect(oc.destination); o.start(t0); o.stop(t0 + len); }
async function initSound() {
  if (actx) return; actx = new AudioContext();
  SND.beep = await renderSound(0.15, (oc) => tone(oc, 880, 0, 0.14, 0.25));
  SND.go = await renderSound(0.35, (oc) => tone(oc, 1760, 0, 0.33, 0.25));
  SND.warn = await renderSound(0.3, (oc) => { tone(oc, 2000, 0, 0.1, 0.2); tone(oc, 2000, 0.15, 0.1, 0.2); });
  SND.bonk = await renderSound(0.25, (oc) => { tone(oc, 220, 0, 0.2, 0.3, 'triangle'); tone(oc, 1500, 0, 0.08, 0.15); });
  SND.shake = await renderSound(1.5, (oc) => { tone(oc, 55, 0, 1.4, 0.5, 'sawtooth'); for (let i = 0; i < 6; i++) tone(oc, 1200, i * 0.25, 0.1, 0.15); });
  SND.box = await renderSound(0.2, (oc) => { tone(oc, 1320, 0, 0.08, 0.15); tone(oc, 1980, 0.07, 0.1, 0.15); });
}
function play(name) { if (!actx || !SND[name]) return; const s = actx.createBufferSource(); s.buffer = SND[name]; s.connect(actx.destination); s.start(); }

// ---------- controls: keyboard (GDD 12) and touch (left thumb steers, it drives itself) ----------
const keys = {}, input = { steer: 0, go: 0, drift: false, item: false, auto: AUTO };
let touchMode = matchMedia('(pointer: coarse)').matches, paused = false, steerTouch = null, steerX0 = 0, steerVal = 0, btnDrift = false, btnItem = false;
const $ = (id) => document.getElementById(id);
addEventListener('keydown', (e) => {
  initSound();
  if (e.repeat) { if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { setPaused(!paused); return; }
  keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
function releaseAll() { for (const k in keys) keys[k] = false; steerTouch = null; steerVal = 0; btnDrift = false; btnItem = false; $('steerKnob').style.display = 'none'; }
addEventListener('blur', () => { releaseAll(); setPaused(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); setPaused(true); } });
addEventListener('pointerdown', (e) => { initSound(); if (e.pointerType === 'touch' && !touchMode) { touchMode = true; document.body.classList.add('touch'); } }, true);
if (touchMode) document.body.classList.add('touch');
// the select scene link shows only when the race was opened from it (the race prototype also ships on its own)
if (Q.get('from') === 'select') document.getElementById('toSelect').style.display = '';
const pad = $('steerPad'), knob = $('steerKnob');
pad.addEventListener('pointerdown', (e) => { steerTouch = e.pointerId; steerX0 = e.clientX; knob.style.display = 'block'; knob.style.left = (e.clientX - 32) + 'px'; knob.style.top = (e.clientY - pad.getBoundingClientRect().top - 32) + 'px'; pad.setPointerCapture(e.pointerId); });
pad.addEventListener('pointermove', (e) => { if (e.pointerId === steerTouch) steerVal = Math.max(-1, Math.min(1, -(e.clientX - steerX0) / 60)); });
for (const ev of ['pointerup', 'pointercancel']) pad.addEventListener(ev, (e) => { if (e.pointerId === steerTouch) { steerTouch = null; steerVal = 0; knob.style.display = 'none'; } });
for (const [id, set] of [['btnDrift', (v) => { btnDrift = v; }], ['btnItem', (v) => { btnItem = v; }]]) {
  const b = $(id); b.addEventListener('pointerdown', (e) => { set(true); b.setPointerCapture(e.pointerId); e.preventDefault(); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => set(false));
}
$('btnPause').addEventListener('click', () => setPaused(!paused));
$('btnResume').addEventListener('click', () => setPaused(false));
$('btnRestart2').addEventListener('click', () => { setPaused(false); restart(); });
$('btnAgain').addEventListener('click', () => restart());
function setPaused(v) { if (race.phase === 'done' && v) return; paused = v; $('pausecard').style.display = v ? 'flex' : 'none'; if (!v) last = performance.now(); }

// ---------- HUD and the narrator placeholder (writes only on change) ----------
const hud = { place: $('place'), lap: $('lap'), clock: $('clock'), item: $('item'), call: $('call'), big: $('big'), warn: $('warn'), debug: $('debug') };
const shown = { place: '', lap: '', clock: '', item: '', call: '', big: '', warn: -1, callOn: -1, debug: '' };
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const PRIO = { win: 10, lose: 10, photoFinish: 9, shake: 8, fall: 7, hitYou: 7, bigHit: 6, comeback: 6, lastLap: 5, overtake: 4, overtaken: 3, nearMiss: 3, start: 2 };
const callIdx = {}; let lastCall = -99, callUntil = 0, nextLine = '', resultsShownAt = -1;
function setText(key, v) { if (shown[key] !== v) { shown[key] = v; hud[key].textContent = v; } }
function setOpacity(key, on) { const v = on ? 1 : 0; if (shown[key === 'call' ? 'callOn' : key] !== v) { shown[key === 'call' ? 'callOn' : key] = v; hud[key].style.opacity = v; } }
const DIGITS = ['GO!', '1', '2', '3'];
function clockText(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }

// ---------- per-frame drawing ----------
let last = performance.now(), acc = 0, slowT = 0, lastTr = race.tr, frames = 0, evBest = '', evPr = 0, shakeT = 0;
const camPos = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0), camLook = new THREE.Vector3(), M4 = new THREE.Matrix4(), Mi = new THREE.Matrix4(), Qr = new THREE.Quaternion(), Sv = new THREE.Vector3(1, 1, 1), Up = new THREE.Vector3();
let camReady = false, resultsOpen = false;
// a frame error stops the race and says so, the loop keeps running (owner rule)
function showError(e) { console.error(e); hud.big.textContent = 'Error: ' + e.message; paused = true; }
function restart() {
  race.phys.destroy();
  race = createRace({ track: TRACK, seed: (Date.now() & 0xffff) + 1, roster: roster() });
  race.phys = createPhysics(JOLT, race);
  makeKarts(); $('results').style.display = 'none'; resultsOpen = false; resultsShownAt = -1; input.auto = AUTO; lastCall = -99; callUntil = 0;
  for (const k in shown) shown[k] = typeof shown[k] === 'number' ? -1 : ''; camReady = false; lastTr = race.tr; acc = 0;
  for (const k in callIdx) callIdx[k] = 0;
}
function showResults() {
  const list = $('resList'), ks = race.karts.slice().sort((a, b) => a.place - b.place);
  list.textContent = '';
  for (const k of ks) { const li = document.createElement('li'); li.textContent = (DRIVERS.find((d) => d.id === k.driver) || {}).name + (k.isPlayer ? ' (you)' : '') + '  ' + (k.finished ? clockText(k.finishT) : '--'); if (k.isPlayer) li.style.fontWeight = '800'; list.appendChild(li); }
  $('resTitle').textContent = race.karts[race.player].place === 1 ? 'You win! Top of the tree!' : 'You finished ' + ORD[race.karts[race.player].place];
  $('results').style.display = 'flex'; resultsOpen = true;
}
// FRAME-START
function kartPose(k, o, a, tr, out) {
  let s = k.s, d = k.d, h = k.hz, ps = k.psi;
  if (tr === lastTr) { let ds = k.s - o.ps; if (ds > tr.L / 2) ds -= tr.L; else if (ds < -tr.L / 2) ds += tr.L; s = o.ps + ds * a; d = o.pd + (k.d - o.pd) * a; h = o.ph + (k.hz - o.ph) * a; ps = o.pp + (k.psi - o.pp) * a; }
  frame(tr, s, d, h, P, N, T);
  B.crossVectors(N, T);
  const yaw = ps + k.spinA + (k.trickT > 0 ? (1 - k.trickT / R.trickTime) * Math.PI * 2 : 0) + (k.drifting ? k.driftDir * 0.35 : 0);
  F.copy(T).multiplyScalar(Math.cos(yaw)).addScaledVector(B, Math.sin(yaw));
  Lf.crossVectors(N, F);
  out.makeBasis(Lf, N, F); out.setPosition(P);
}
function drawKarts(a) {
  const tr = race.tr;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i], o = kartObjs[i];
    o.g.visible = k.putT <= 0 || k.putT < 0.4;
    kartPose(k, o, a, tr, o.g.matrix); o.g.matrixWorldNeedsUpdate = true;
    o.shield.visible = k.shield > 0;
    if (i === race.player) {
      // chase camera: behind and above the kart, its up is the road's normal (left stays left on the glass and the ceiling)
      const yaw = (k.psi + (k.drifting ? k.driftDir * 0.2 : 0)) * 0.6;
      F.copy(T).multiplyScalar(Math.cos(yaw)).addScaledVector(B, Math.sin(yaw));
      Up.copy(P).addScaledVector(F, -R.camBack).addScaledVector(N, R.camUp);
      const f = camReady ? 1 - Math.exp(-R.camFollow * dtDraw) : 1;
      camPos.lerp(Up, f); camUp.lerp(N, f).normalize();
      Up.copy(P).addScaledVector(F, R.camAhead); camLook.lerp(Up, f); camReady = true;
    }
  }
}
function drawItems() {
  const tr = race.tr; let n = 0;
  Sv.set(1, 1, 1);
  for (let b = 0; b < race.boxes.length; b++) {
    const bx = race.boxes[b]; if (!bx.live || race.shake.phase === 2) continue;
    frame(tr, bx.s, bx.d, 0.0028, P, N, T); Qr.setFromAxisAngle(N, race.t * 2); M4.compose(P, Qr, Sv); boxInst.setMatrixAt(n++, M4);
  }
  boxInst.count = n; boxInst.instanceMatrix.needsUpdate = true;
  let ns = 0, nr = 0;
  for (let p = 0; p < race.shots.length; p++) {
    const sh = race.shots[p]; if (!sh.live) continue;
    frame(tr, sh.s, sh.d, 0.0022, P, N, T); B.crossVectors(N, T); Mi.makeBasis(B, N, T); Mi.setPosition(P);
    if (sh.type === 'robin') robinInst.setMatrixAt(nr++, Mi); else snowInst.setMatrixAt(ns++, Mi);
  }
  snowInst.count = ns; robinInst.count = nr; snowInst.instanceMatrix.needsUpdate = true; robinInst.instanceMatrix.needsUpdate = true;
  let nt = 0;
  for (let p = 0; p < race.traps.length; p++) { const tp = race.traps[p]; if (!tp.live) continue; frame(tr, tp.s, tp.d, 0.0007, P, N, T); B.crossVectors(N, T); Mi.makeBasis(B, N, T); Mi.setPosition(P); trapInst.setMatrixAt(nt++, Mi); }
  trapInst.count = nt; trapInst.instanceMatrix.needsUpdate = true;
  let nb = 0;
  for (let p = 0; p < race.bangs.length; p++) {
    const bg = race.bangs[p]; if (!bg.live) continue; const k = race.karts[bg.kart];
    frame(tr, k.s, k.d, 0.004 + nb * 0.0012, P, N, T); const sc = 0.6 + 0.4 * Math.sin(race.t * 40); Sv.set(sc, sc, sc); Qr.identity(); M4.compose(P, Qr, Sv); bangInst.setMatrixAt(nb++, M4);
  }
  Sv.set(1, 1, 1); bangInst.count = nb; bangInst.instanceMatrix.needsUpdate = true;
}
function handleEvents() {
  for (let e = 0; e < race.evN; e++) {
    const ev = race.events[e], pr = PRIO[ev.type] || 0;
    if (pr > evPr) { evPr = pr; evBest = ev.type; }
    if (ev.type === 'shake') play('shake'); else if (ev.type === 'bigHit' || ev.type === 'hitYou') play('bonk');
  }
}
function narrate(now) {
  if (!evBest) return;
  if (now - lastCall >= R.callGap * 1000 || evPr >= 8) {
    const lines = RACE_CALLS[evBest], i = callIdx[evBest] || 0; callIdx[evBest] = i + 1;
    nextLine = lines[i % lines.length]; lastCall = now; callUntil = now + R.callShow * 1000;
  }
  evBest = ''; evPr = 0;
}
function drawHud(now) {
  const p = race.karts[race.player];
  setText('place', ORD[p.place]);
  setText('lap', 'Lap ' + Math.min(R.laps, Math.max(1, p.lap + 1)) + '/' + R.laps);
  setText('clock', clockText(Math.max(0, p.finished ? p.finishT : race.t)));
  setText('item', p.item ? ITEM_LABELS[p.item] + (p.item2 ? ' + ' + ITEM_LABELS[p.item2] : '') : '-');
  setText('call', nextLine); setOpacity('call', now < callUntil);
  const cd = race.phase === 'countdown' ? DIGITS[Math.min(3, Math.ceil(-race.t))] : race.t < 0.8 ? 'GO!' : race.shake.phase === 1 ? 'SHAKE!' : '';
  if (cd !== shown.big) { if (cd && cd !== 'SHAKE!') play(cd === 'GO!' ? 'go' : 'beep'); }
  setText('big', cd);
  const w = p.threat ? 1 : 0;
  if (w && shown.warn !== 1) play('warn');
  setOpacity('warn', w);
}
let dtDraw = 0;
function loop(now) {
  requestAnimationFrame(loop);
  try {
    let dt = (now - last) / 1000; last = now; dtDraw = Math.min(dt, R.maxFrame);
    if (paused || contextLost) return;
    // tier: step the pixel ratio down if frames stay slow (owner rule 31)
    if (!LOCK_TIER) { slowT = dt > 0.02 ? slowT + dt : Math.max(0, slowT - dt); if (slowT > 2 && pixelRatio > 0.8) { pixelRatio = Math.max(0.8, pixelRatio - 0.2); renderer.setPixelRatio(pixelRatio); slowT = 0; } }
    acc += Math.min(dt, R.maxFrame);
    if (FAST) acc = R.step * FAST;
    const p = race.karts[race.player];
    input.steer = keys.ArrowLeft || keys.KeyA ? 1 : keys.ArrowRight || keys.KeyD ? -1 : steerVal;
    input.go = touchMode || keys.ArrowUp || keys.KeyW ? 1 : 0;
    input.drift = !!(keys.Space || btnDrift); input.item = !!(keys.ShiftLeft || keys.ShiftRight || btnItem);
    if (p.finished) input.auto = true;
    let steps = 0;
    while (acc >= R.step && steps < 8) {
      if (SHAKE_AT >= 0 && Math.abs(race.t - SHAKE_AT) < R.step / 2) p.item = 'shake';
      lastTr = race.tr;
      for (let i = 0; i < race.karts.length; i++) { const k = race.karts[i], o = kartObjs[i]; o.ps = k.s; o.pd = k.d; o.ph = k.hz; o.pp = k.psi; }
      step(race, input); handleEvents(); acc -= R.step; steps++;
    }
    narrate(now);
    const a = FAST ? 1 : acc / R.step;
    roads.A.visible = race.tr === race.tracks.A; roads.B.visible = race.tr === race.tracks.B; roads.C.visible = race.shake.phase > 0;
    ramps.A.visible = roads.A.visible; ramps.B.visible = roads.B.visible;
    drawKarts(a); drawItems();
    // Globe Shake: the room and the Kid swing outside; the globe and the road stay put (GDD 4 and 8)
    shakeT = race.shake.phase ? shakeT + dtDraw : 0;
    room.rotation.z = race.shake.phase ? Math.sin(shakeT * 14) * 0.12 : 0; room.rotation.x = race.shake.phase ? Math.sin(shakeT * 9) * 0.08 : 0;
    camera.position.copy(camPos); camera.up.copy(camUp); camera.lookAt(camLook);
    renderer.render(scene, camera); frames++;
    drawHud(now);
    if (p.finished && resultsShownAt < 0) resultsShownAt = now;
    if (resultsShownAt >= 0 && !resultsOpen && (race.phase === 'done' || now - resultsShownAt > 15000)) showResults();
    if (DEBUG && frames % 30 === 0) setText('debug', 'calls ' + renderer.info.render.calls + '  tris ' + renderer.info.render.triangles + '  ratio ' + pixelRatio.toFixed(2));
  } catch (e) { showError(e); }
}
// FRAME-END
requestAnimationFrame(loop);

// small read-only test hooks
window.__race = {
  state: () => ({ phase: race.phase, t: race.t, layout: race.layout, shake: race.shake.phase, shakes: race.shake.used, player: race.karts[race.player].place, finished: race.finishedN, laps: race.karts.map((k) => k.lap) }),
  contacts: () => ({ jolt: race.phys.contacts, railCatch: race.railCatch }),
  counts: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs.length }),
  camera: () => ({ cam: camera.position.toArray(), kart: kartObjs[race.player].g.matrix.elements.slice(12, 15), visible: kartObjs[race.player].g.visible, driver: race.karts[race.player].driver }),
  restart,
};
