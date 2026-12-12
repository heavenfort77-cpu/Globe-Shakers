// Globe Shakers GP race prototype, race model 2 (b46, claude/RACE-MODEL.md): plain shapes in the village globe.
// The whole dome is road, gates on the route, the Kid tilts the globe (eyes, then mitten, then tilt), gravity surfing,
// glass leap, Globe Shake. Logic: dome_sim.js in fixed steps; collisions: dome_phys.js (Jolt). This file draws,
// reads controls and runs the HUD and the narrator placeholder.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RACE as R, DOME as G, RACE_CALLS } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { DRIVERS, VEHICLES, GLOBES } from './config.js';
import { createDomeRace, stepDome, startShake } from './dome_sim.js';
import { createDomePhysics } from './dome_phys.js';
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
const $ = (id) => document.getElementById(id);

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
function hud0(t) { $('big').textContent = t; $('big').style.fontSize = t ? '28px' : ''; }

// ---------- the globe: approved interior, glass, base; the room outside ----------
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
hud0('Loading...');
const globe = new THREE.Group(); scene.add(globe);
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
const glass = new THREE.Mesh(new THREE.SphereGeometry(TC.globeR + 0.0015, 64, 32), new THREE.MeshStandardMaterial({ color: R.colours.glass, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
glass.position.y = TC.domeLift; glass.renderOrder = 2; globe.add(glass);
const base = new THREE.Mesh(new THREE.CylinderGeometry(TC.globeR * 0.86, TC.globeR * 0.95, 0.14, 48), new THREE.MeshStandardMaterial({ color: GLOBE.base || '#b8323c', roughness: 0.5 }));
base.position.y = -0.07; globe.add(base);
const room = new THREE.Group(); scene.add(room);
const table = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 2), new THREE.MeshStandardMaterial({ color: '#633C2A', roughness: 0.6 })); table.position.y = -0.17; room.add(table);
for (let i = 0; i < 6; i++) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffd27a' : '#ff9a5a' })); const a = i / 6 * Math.PI * 2; lamp.position.set(Math.cos(a) * 1.1, 0.35 + (i % 3) * 0.12, Math.sin(a) * 1.1); room.add(lamp); }
for (const o of [globe, room]) o.traverse((c) => { c.updateMatrix(); c.matrixAutoUpdate = c === room; });

// ---------- race, physics (Jolt), gates ----------
const JOLT = await initJolt().catch((e) => { hud0('Physics could not load: ' + e.message); throw e; });
let BOXES = {};
try { BOXES = await (await fetch('assets/colliders.json')).json(); } catch (e) { console.error('prop colliders failed: ' + e.message); }
function newRace() { const r = createDomeRace({ track: TRACK, seed: (Date.now() & 0xffff) + 1, roster: roster() }); r.phys = createDomePhysics(JOLT, r, BOXES[TRACK]); return r; }
let race = newRace();
hud0('');
// the route: a faint painted line on the surface, one per layout, built once
const LIFT = 0.0004, lineMat = new THREE.MeshBasicMaterial({ color: G.lineColour, transparent: true, opacity: G.lineOpacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
function routeLine(rt) {
  const n = rt.n, v = new Float32Array((n + 1) * 6), idx = [];
  for (let i = 0; i <= n; i++) {
    const j = (i % n) * 3, nx = rt.nrm[j], ny = rt.nrm[j + 1], nz = rt.nrm[j + 2], tx = rt.tan[j], ty = rt.tan[j + 1], tz = rt.tan[j + 2];
    const lx = (ny * tz - nz * ty) * G.lineWidth / 2, ly = (nz * tx - nx * tz) * G.lineWidth / 2, lz = (nx * ty - ny * tx) * G.lineWidth / 2;
    v.set([rt.pos[j] + lx + nx * LIFT, rt.pos[j + 1] + ly + ny * LIFT, rt.pos[j + 2] + lz + nz * LIFT, rt.pos[j] - lx + nx * LIFT, rt.pos[j + 1] - ly + ny * LIFT, rt.pos[j + 2] - lz + nz * LIFT], i * 6);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, lineMat); m.matrixAutoUpdate = false; m.renderOrder = 1; return m;
}
const lines = { A: routeLine(race.routes.A), B: routeLine(race.routes.B) };
scene.add(lines.A, lines.B);
// gates: flat marks across the line, as wide as the gate; the next gate in a brighter colour
const markGeo = new THREE.BoxGeometry(G.gateR * 2, 0.0003, G.gateMarkLen);
markGeo.computeBoundingSphere(); markGeo.boundingSphere.center.set(0, TC.domeLift, 0); markGeo.boundingSphere.radius = TC.globeR * 1.2;
const gateInst = new THREE.InstancedMesh(markGeo, new THREE.MeshBasicMaterial({ color: G.gateMarkColour, polygonOffset: true, polygonOffsetFactor: -3 }), 64);
const nextGate = new THREE.Mesh(new THREE.BoxGeometry(G.gateR * 2, 0.0005, G.gateMarkLen * 1.6), new THREE.MeshBasicMaterial({ color: G.nextGateColour, polygonOffset: true, polygonOffsetFactor: -4 }));
// the hop's landing spot: a flat dot on the line
const hopDot = new THREE.Mesh(new THREE.CircleGeometry(G.hopRingR, 20), new THREE.MeshBasicMaterial({ color: G.hopRingColour, polygonOffset: true, polygonOffsetFactor: -4 }));
for (const o of [gateInst, nextGate, hopDot]) { o.matrixAutoUpdate = false; scene.add(o); }
const M4 = new THREE.Matrix4(), P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), F = new THREE.Vector3(), Lf = new THREE.Vector3(), Up = new THREE.Vector3();
let gatesFor = null;
// a flat mark lying on the surface at route point i: x across the route, y the surface normal, z along the route
function flatMatrix(rt, i, out) {
  const i3 = i * 3; P.set(rt.pos[i3], rt.pos[i3 + 1], rt.pos[i3 + 2]); N.set(rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]); T.set(rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]);
  B.crossVectors(N, T); P.addScaledVector(N, LIFT); out.makeBasis(B, N, T); out.setPosition(P);
}
function buildGates() {
  const rt = race.route; gatesFor = rt;
  for (let g = 0; g < rt.gates.length; g++) { flatMatrix(rt, rt.gates[g], M4); gateInst.setMatrixAt(g, M4); }
  gateInst.count = rt.gates.length; gateInst.instanceMatrix.needsUpdate = true;
  lines.A.visible = race.layout === 'A'; lines.B.visible = race.layout === 'B';
}
buildGates();

// ---------- karts (plain shapes: vehicle box, rider box) ----------
const kartObjs = [];
const bodyGeo = new THREE.BoxGeometry(0.0046, 0.0018, 0.0064), riderGeo = new THREE.BoxGeometry(0.0026, 0.0032, 0.0024);
function makeKarts() {
  for (const o of kartObjs) scene.remove(o.g);
  kartObjs.length = 0;
  for (const k of race.karts) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false;
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: colourOf(VEHICLES, k.vehicle), roughness: 0.4 })); body.position.y = 0.0011;
    const rider = new THREE.Mesh(riderGeo, new THREE.MeshStandardMaterial({ color: colourOf(DRIVERS, k.driver), roughness: 0.7 })); rider.position.set(0, 0.0034, -0.0008);
    for (const c of [body, rider]) { c.updateMatrix(); c.matrixAutoUpdate = false; g.add(c); }
    scene.add(g); kartObjs.push({ g, pp: new THREE.Vector3(...k.p), pf: new THREE.Vector3(...k.f) });
  }
}
makeKarts();

// ---------- sound: buffers rendered once, one-shot sources (1-4 kHz layer on every warning) ----------
let actx = null; const SND = {};
async function renderSound(dur, fn) { const oc = new OfflineAudioContext(1, Math.ceil(44100 * dur), 44100); fn(oc); return oc.startRendering(); }
function tone(oc, f, t0, len, vol, type) { const o = oc.createOscillator(), g = oc.createGain(); o.type = type || 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + len); o.connect(g).connect(oc.destination); o.start(t0); o.stop(t0 + len); }
async function initSound() {
  if (actx) return; actx = new AudioContext();
  SND.beep = await renderSound(0.15, (oc) => tone(oc, 880, 0, 0.14, 0.25));
  SND.go = await renderSound(0.35, (oc) => tone(oc, 1760, 0, 0.33, 0.25));
  SND.eyes = await renderSound(0.2, (oc) => { tone(oc, 1500, 0, 0.08, 0.15); tone(oc, 2200, 0.08, 0.08, 0.15); });
  SND.hand = await renderSound(0.3, (oc) => { tone(oc, 300, 0, 0.25, 0.25, 'triangle'); tone(oc, 1800, 0, 0.1, 0.15); });
  SND.gate = await renderSound(0.2, (oc) => { tone(oc, 1320, 0, 0.08, 0.15); tone(oc, 1980, 0.07, 0.1, 0.15); });
  SND.shake = await renderSound(1.5, (oc) => { tone(oc, 55, 0, 1.4, 0.5, 'sawtooth'); for (let i = 0; i < 6; i++) tone(oc, 1200, i * 0.25, 0.1, 0.15); });
}
function play(name) { if (!actx || !SND[name]) return; const s = actx.createBufferSource(); s.buffer = SND[name]; s.connect(actx.destination); s.start(); }

// ---------- controls: keyboard and touch (left thumb steers, it drives itself) ----------
const keys = {}, input = { steer: 0, go: 0, surf: false, leap: false, auto: AUTO };
let touchMode = matchMedia('(pointer: coarse)').matches, paused = false, steerTouch = null, steerX0 = 0, steerVal = 0, btnLeap = false, btnSurf = false;
if (touchMode) document.body.classList.add('touch');
if (Q.get('from') === 'select') $('toSelect').style.display = '';
addEventListener('keydown', (e) => {
  initSound();
  if (e.repeat) { if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { setPaused(!paused); return; }
  keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
function releaseAll() { for (const k in keys) keys[k] = false; steerTouch = null; steerVal = 0; btnLeap = false; btnSurf = false; $('steerKnob').style.display = 'none'; }
addEventListener('blur', () => { releaseAll(); setPaused(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); setPaused(true); } });
addEventListener('pointerdown', (e) => { initSound(); if (e.pointerType === 'touch' && !touchMode) { touchMode = true; document.body.classList.add('touch'); } }, true);
const pad = $('steerPad'), knob = $('steerKnob');
pad.addEventListener('pointerdown', (e) => { steerTouch = e.pointerId; steerX0 = e.clientX; knob.style.display = 'block'; knob.style.left = (e.clientX - 32) + 'px'; knob.style.top = (e.clientY - pad.getBoundingClientRect().top - 32) + 'px'; pad.setPointerCapture(e.pointerId); });
pad.addEventListener('pointermove', (e) => { if (e.pointerId === steerTouch) steerVal = Math.max(-1, Math.min(1, -(e.clientX - steerX0) / 60)); });
for (const ev of ['pointerup', 'pointercancel']) pad.addEventListener(ev, (e) => { if (e.pointerId === steerTouch) { steerTouch = null; steerVal = 0; knob.style.display = 'none'; } });
for (const [id, set] of [['btnDrift', (v) => { btnLeap = v; }], ['btnItem', (v) => { btnSurf = v; }]]) {
  const b = $(id); b.addEventListener('pointerdown', (e) => { set(true); b.setPointerCapture(e.pointerId); e.preventDefault(); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => set(false));
}
$('btnPause').addEventListener('click', () => setPaused(!paused));
$('btnResume').addEventListener('click', () => setPaused(false));
$('btnRestart2').addEventListener('click', () => { setPaused(false); restart(); });
$('btnAgain').addEventListener('click', () => restart());
function setPaused(v) { if (race.phase === 'done' && v) return; paused = v; $('pausecard').style.display = v ? 'flex' : 'none'; if (!v) last = performance.now(); }

// ---------- HUD, the Kid's tells and the narrator placeholder (DOM written only on change) ----------
const hud = { place: $('place'), lap: $('lap'), clock: $('clock'), item: $('item'), call: $('call'), big: $('big'), warn: $('warn'), debug: $('debug'), gate: $('gate') };
const surfBar = $('surf').firstElementChild, kidEl = $('kid'), mitten = $('mitten'), pupils = [...document.querySelectorAll('#kid .eye b')];
const shown = { place: '', lap: '', clock: '', item: '', call: '', big: '', warn: -1, callOn: -1, debug: '', gate: '', surf: -1, kid: '', px: 99, py: 99, mitOn: -1, mx: -1, my: -1 };
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const PRIO = { win: 10, lose: 10, photoFinish: 9, shake: 8, fall: 7, leap: 6, tilt: 5, comeback: 6, lastLap: 5, overtake: 4, overtaken: 3, start: 2 };
const callIdx = {}; let lastCall = -99, callUntil = 0, nextLine = '', resultsShownAt = -1, resultsOpen = false;
function setText(key, v) { if (shown[key] !== v) { shown[key] = v; hud[key].textContent = v; } }
function setOpacity(key, on) { const v = on ? 1 : 0; const s = key === 'call' ? 'callOn' : key; if (shown[s] !== v) { shown[s] = v; hud[key].style.opacity = v; } }
const DIGITS = ['GO!', '1', '2', '3'];
function clockText(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }
function showError(e) { console.error(e); hud.big.textContent = 'Error: ' + e.message; paused = true; }
function showResults() {
  const list = $('resList'), ks = race.karts.slice().sort((a, b) => a.place - b.place);
  list.textContent = '';
  for (const k of ks) { const li = document.createElement('li'); li.textContent = (DRIVERS.find((d) => d.id === k.driver) || {}).name + (k.isPlayer ? ' (you)' : '') + '  ' + (k.finished ? clockText(k.finishT) : '--'); if (k.isPlayer) li.style.fontWeight = '800'; list.appendChild(li); }
  $('resTitle').textContent = race.karts[race.player].place === 1 ? 'You win! Top of the tree!' : 'You finished ' + ORD[race.karts[race.player].place];
  $('results').style.display = 'flex'; resultsOpen = true;
}
function restart() {
  race.phys.destroy(); race = newRace(); buildGates();
  makeKarts(); $('results').style.display = 'none'; resultsOpen = false; resultsShownAt = -1; input.auto = AUTO; lastCall = -99; callUntil = 0;
  for (const k in shown) shown[k] = typeof shown[k] === 'number' ? -1 : ''; camReady = false; acc = 0;
  for (const k in callIdx) callIdx[k] = 0;
}

// style writers, called only when the value changed (the caller compares against shown)
function setPupils(px, py) { shown.px = px; shown.py = py; const t = 'translate(' + px + 'px,' + py + 'px)'; for (const b of pupils) b.style.transform = t; }
function setMitten(on, mx, my) { shown.mitOn = on; shown.mx = mx; shown.my = my; if (on) { mitten.style.left = mx + 'px'; mitten.style.top = my + 'px'; } mitten.style.opacity = on ? 1 : 0; }
function setSurf(sw) { shown.surf = sw; surfBar.style.width = sw + '%'; }

// ---------- per-frame drawing ----------
let last = performance.now(), acc = 0, slowT = 0, frames = 0, evBest = '', evPr = 0, shakeT = 0, dtDraw = 0, camReady = false;
const camPos = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0), camLook = new THREE.Vector3(), Pi = new THREE.Vector3(), Fi = new THREE.Vector3();
// FRAME-START
function drawKarts(a) {
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i], o = kartObjs[i];
    o.g.visible = k.putT <= 0 || k.putT < 0.4;
    Pi.set(k.p[0], k.p[1], k.p[2]); Pi.lerpVectors(o.pp, Pi, a);
    Fi.set(k.f[0], k.f[1], k.f[2]); Fi.lerpVectors(o.pf, Fi, a).normalize();
    N.set(k.n[0], k.n[1], k.n[2]);
    // in flight the kart points along its velocity
    if (k.air && !k.hop) Fi.set(k.vel[0], k.vel[1], k.vel[2]).normalize();
    Lf.crossVectors(N, Fi).normalize(); F.crossVectors(Lf, N);
    o.g.matrix.makeBasis(Lf, N, F); o.g.matrix.setPosition(Pi); o.g.matrixWorldNeedsUpdate = true;
    if (i === race.player) {
      // chase camera behind the kart, its up is the surface normal (left stays left on the glass and the ceiling)
      Up.copy(Pi).addScaledVector(F, -R.camBack).addScaledVector(N, R.camUp);
      const f = camReady ? 1 - Math.exp(-R.camFollow * dtDraw) : 1;
      camPos.lerp(Up, f); camUp.lerp(N, f).normalize();
      Up.copy(Pi).addScaledVector(F, R.camAhead); camLook.lerp(Up, f); camReady = true;
    }
  }
}
function drawGates() {
  if (race.route !== gatesFor) buildGates();
  const p = race.karts[race.player], rt = race.route;
  flatMatrix(rt, rt.gates[p.gate], nextGate.matrix); nextGate.matrixWorldNeedsUpdate = true; nextGate.visible = !p.finished;
  // the dot lies flat (circle faces +z: turn it so it faces the surface normal)
  hopDot.visible = (p.hopReady || p.hop) && !p.finished;
  if (hopDot.visible && !p.hop) { flatMatrix(rt, p.hopI, M4); hopDot.matrix.makeRotationX(-Math.PI / 2).premultiply(M4); hopDot.matrixWorldNeedsUpdate = true; }
}
function handleEvents() {
  for (let e = 0; e < race.evN; e++) {
    const ev = race.events[e], pr = PRIO[ev.type] || 0;
    if (pr > evPr && RACE_CALLS[ev.type]) { evPr = pr; evBest = ev.type; }
    if (ev.type === 'shake') play('shake'); else if (ev.type === 'tiltEyes') play('eyes');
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
// the Kid: his eyes turn toward the side the globe will lean (tell 1), then his mitten shows there (tell 2)
function drawKid() {
  const tl = race.tilt, warn = race.shake.phase === 1 || tl.phase === 'eyes' || tl.phase === 'hand' || tl.phase === 'tilt';
  const kidState = warn ? 'on' : '';
  if (shown.kid !== kidState) { shown.kid = kidState; kidEl.className = 'hud' + (warn ? ' on' : ''); }
  // where the lean points on screen: the horizontal lean direction in the camera's right and up
  B.set(1, 0, 0).applyQuaternion(camera.quaternion); Up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  let sx = tl.lookX * B.x + tl.lookZ * B.z, sy = tl.lookX * Up.x + tl.lookZ * Up.z;
  if (race.shake.phase) { sx = Math.sin(race.t * 30); sy = 1; }
  const m = Math.hypot(sx, sy) || 1, px = Math.round(sx / m * 8), py = Math.round(-sy / m * 8);
  if (px !== shown.px || py !== shown.py) setPupils(px, py);
  const on = tl.phase === 'hand' || tl.phase === 'tilt' || race.shake.phase === 1 ? 1 : 0;
  const mx = on ? Math.round(innerWidth / 2 + sx / m * innerWidth * 0.38 - 32) : 0, my = on ? Math.round(innerHeight / 2 - sy / m * innerHeight * 0.35 - 32) : 0;
  if (on && shown.mitOn !== 1) play('hand');
  if (on !== shown.mitOn || mx !== shown.mx || my !== shown.my) setMitten(on, mx, my);
}
function drawHud(now) {
  const p = race.karts[race.player];
  setText('place', ORD[p.place]);
  setText('lap', 'Lap ' + Math.min(R.laps, Math.max(1, p.lap + 1)) + '/' + R.laps);
  setText('gate', 'Gate ' + (p.gate === 0 ? race.route.gates.length : p.gate) + '/' + race.route.gates.length);
  setText('clock', clockText(Math.max(0, p.finished ? p.finishT : race.t)));
  setText('item', p.hop ? 'LEAP!' : p.air ? 'Falling!' : p.surfT > 0 ? 'SURFING' : p.hopReady ? 'Leap ready' : p.surf > 0.1 ? 'Surf ready' : '-');
  const sw = Math.round(p.surf / G.surfMax * 100);
  if (sw !== shown.surf) setSurf(sw);
  setText('call', nextLine); setOpacity('call', now < callUntil);
  const cd = race.phase === 'countdown' ? DIGITS[Math.min(3, Math.ceil(-race.t))] : race.t < 0.8 ? 'GO!' : race.shake.phase === 1 ? 'SHAKE!' : '';
  if (cd !== shown.big && cd && cd !== 'SHAKE!') play(cd === 'GO!' ? 'go' : 'beep');
  setText('big', cd);
  setOpacity('warn', 0);
}
function loop(now) {
  requestAnimationFrame(loop);
  try {
    const dt = (now - last) / 1000; last = now; dtDraw = Math.min(dt, R.maxFrame);
    if (paused || contextLost) return;
    // tier: step the pixel ratio down if frames stay slow (owner rule 31)
    if (!LOCK_TIER) { slowT = dt > 0.02 ? slowT + dt : Math.max(0, slowT - dt); if (slowT > 2 && pixelRatio > 0.8) { pixelRatio = Math.max(0.8, pixelRatio - 0.2); renderer.setPixelRatio(pixelRatio); slowT = 0; } }
    acc += Math.min(dt, R.maxFrame);
    if (FAST) acc = R.step * FAST;
    const p = race.karts[race.player];
    input.steer = keys.ArrowLeft || keys.KeyA ? 1 : keys.ArrowRight || keys.KeyD ? -1 : steerVal;
    input.go = touchMode || keys.ArrowUp || keys.KeyW ? 1 : 0;
    input.leap = !!(keys.Space || btnLeap); input.surf = !!(keys.ShiftLeft || keys.ShiftRight || btnSurf);
    if (p.finished) input.auto = true;
    let steps = 0;
    while (acc >= R.step && steps < 8) {
      if (SHAKE_AT >= 0 && Math.abs(race.t - SHAKE_AT) < R.step / 2 && !race.shake.phase && race.shake.used < G.shakeMax) startShake(race, race.player);
      for (let i = 0; i < race.karts.length; i++) { const k = race.karts[i], o = kartObjs[i]; o.pp.set(k.p[0], k.p[1], k.p[2]); o.pf.set(k.f[0], k.f[1], k.f[2]); }
      const g0 = p.gate;
      stepDome(race, input); handleEvents(); acc -= R.step; steps++;
      if (p.gate !== g0) play('gate');
    }
    narrate(now);
    drawKarts(FAST ? 1 : acc / R.step); drawGates();
    // the Kid's tilt: the room outside leans the other way; a Globe Shake swings it wildly (GDD 4 and 8)
    shakeT = race.shake.phase ? shakeT + dtDraw : 0;
    room.rotation.z = race.tilt.x * Math.PI / 180 + (race.shake.phase ? Math.sin(shakeT * 14) * 0.15 : 0);
    room.rotation.x = -race.tilt.z * Math.PI / 180 + (race.shake.phase ? Math.sin(shakeT * 9) * 0.1 : 0);
    camera.position.copy(camPos); camera.up.copy(camUp); camera.lookAt(camLook);
    renderer.render(scene, camera); frames++;
    drawKid(); drawHud(now);
    if (p.finished && resultsShownAt < 0) resultsShownAt = now;
    if (resultsShownAt >= 0 && !resultsOpen && (race.phase === 'done' || now - resultsShownAt > 15000)) showResults();
    if (DEBUG && frames % 30 === 0) setText('debug', 'calls ' + renderer.info.render.calls + '  tris ' + renderer.info.render.triangles + '  ratio ' + pixelRatio.toFixed(2));
  } catch (e) { showError(e); }
}
// FRAME-END
requestAnimationFrame(loop);

// small read-only test hooks
window.__race = {
  state: () => ({ phase: race.phase, t: race.t, layout: race.layout, shake: race.shake.phase, shakes: race.shake.used, tilt: race.tilt.phase, player: race.karts[race.player].place, finished: race.finishedN, laps: race.karts.map((k) => k.lap) }),
  counts: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs.length }),
  contacts: () => ({ jolt: race.phys.contacts, props: race.phys.props, putBacks: race.putBacks }),
  restart,
};
