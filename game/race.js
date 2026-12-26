// Globe Shakers GP race prototype, race model 2 (b46, claude/RACE-MODEL.md): plain shapes in the village globe.
// The whole dome is road, gates on the route, the Kid tilts the globe (eyes, then mitten, then tilt), gravity surfing,
// snow-current rides, Globe Shake. Logic: dome_sim.js in fixed steps; collisions: dome_phys.js (Jolt). This file draws,
// reads controls and runs the HUD and the narrator placeholder.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RACE as R, DOME as G, RACE_CALLS, CALL_EVERY, KART_ART as KA, ROOM_ART as RA, SOUND, KID_SHOT as KS, BOOST_FX as BF, TEACH as TCH, DOWNHILL_VIEW as DV, FINISH as FIN, RACE_TEXT as RT, SHOP_FADE as SF, SPEED_FX as SFX0, TILT_FX as TFX0, ROLL as RL0, ROAD_SNOW, SNOW_ROAD, SET_PIECE, IMPACT_FX as IFX0, RACE_MAP as RM, CROSSING, DIVE, PROP_SHADE as PSH, KID_PLAY as KPC, KID_GLASS as KGL, CEIL_ROAD as CRC } from './race_config.js';
import { createKidGlow } from './kid_glow.js';
import { createSparkle } from './sparkle.js';
import { createKidGlass } from './kid_glass.js';
import { createCeilRoad } from './ceil_road.js';
import { pickSpot, best as spotBest } from './kid_spot.js';
import { watched, ceilT } from './kid_play.js';
import { makeKid } from './kid3d.js';
import { createBorder } from './route_border.js';
import { createRoadSnow } from './road_snow.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { WALL, mound } from './track_geom.js';
import { camBlocked, armReach, MOVER } from './cam_arm.js';
import { createTrainArt } from './train_art.js';
import { createFireArt } from './fire_art.js';
import { createWorksArt } from './works_art.js';
import { createGhostArt } from './ghost_art.js';
import { createIceArt } from './ice_art.js';
import { createBeltArt } from './belt_art.js';
import { createPuddleArt } from './puddle_art.js';
import { createEggArt } from './egg_art.js';
import { createBurnArt } from './burn_art.js';
import { createCrossArt } from './cross_art.js';
import { createRoomThings } from './room_art.js';
import { SEE } from './see_through.js';
import { DRIVERS, VEHICLES, GLOBES } from './config.js';
import { createRaceMap } from './race_map.js';
import { createDomeRace, stepDome, startShake, ringOpenIn } from './dome_sim.js';
import { createDomePhysics } from './dome_phys.js';
import { loadKartArt } from './kart_art.js';
import initJolt from './vendor/jolt/jolt-physics.wasm.js';

const Q = new URLSearchParams(location.search);
// b64: ?view=0 turns the three downhill views off, ?view=1,3 turns on only those (stills for the owner's choice)
// b64 test-only: ?roll=X sets the coaster share for stills
// test only: kideye=<units> tries another eye height for the Kid (tests/kid_visibility.py)
if (Q.has('kideye')) KS.eyeH = +Q.get('kideye');
// b58 test-only: kidhold=1 keeps his tell up all race (mittens in), to sample every camera angle
const KID_HOLD = Q.get('kidhold') === '1';
// b79s test-only (stall ladder R2): the race runs (logic, HUD, sound) but the 3D scene is never drawn
const NO_RENDER = Q.get('norender') === '1';
// b79f test-only: kidfade=0 turns the face fade off (for same-moment comparisons)
if (Q.has('kidfade')) KS.fade = { ...KS.fade, on: Q.get('kidfade') === '1' };
const BENCH = Q.get('bench') === '1';
// b81 test-only: speedfx=0 turns every speed-feel part off (side-by-side samples and the control run)
// b82 test-only: tiltfx=0 turns the snow pile and the tilt gauge off (control runs)
const TFX = Q.get('tiltfx') === '0' ? { ...TFX0, pile: false, gauge: false } : TFX0;
// b83 test-only: roll=0 turns the loose balls off (control runs)
const RL = Q.get('roll') === '0' ? { ...RL0, on: false } : RL0;
// b90: ?impactfx=0 turns the impact feel off (shake and bursts)
const IFX = Q.get('impactfx') === '0' || !IFX0.on ? { ...IFX0, shake: false, burst: false } : IFX0;
const SFX = Q.get('speedfx') === '0' ? { ...SFX0, spray: false, floor: false, cam: false, streaks: false, wind: false, swoosh: false, posts: false } : SFX0;
// b66: from the select scene, ?cup=a,b,c&n=i runs the three picked globes in order (race i of 3)
const CUP = (Q.get('cup') || '').split(',').filter(Boolean), CUP_N = Math.max(0, Math.min(CUP.length - 1, +Q.get('n') || 0));
const TRACK = Q.get('track') || CUP[CUP_N] || 'village', AUTO = Q.get('auto') === '1' || BENCH, FAST = +Q.get('fast') || 0, DEBUG = Q.get('debug') === '1';
// b83: this globe's loose balls (none when it has no set or roll=0)
const RSET = RL.on ? RL.sets[TRACK] || null : null;
let STOP_AT = Q.has('stopat') ? +Q.get('stopat') : -1;
// b75 film-only (?cine=1, never in play): the loading-screen cutscene tool (tools/film_cutscene.py) directs the camera
// relative to the player's kart through window.__cine = { back, up, side, look, ease } (world units, 1/s)
const CINE = Q.get('cine') === '1';
// b72 test only (camlog=1): camera and player position every drawn frame, for the camera-vs-props audit (no allocation per frame)
const CAMLOG = Q.get('camlog') === '1' ? new Float32Array(8 * 30000) : null; let camLogN = 0;
const SHAKE_AT = Q.has('shake') ? +Q.get('shake') : -1, LOCK_TIER = Q.get('tier') === 'lock' || BENCH;
const HOME = { santa: 'sleigh', elf: 'tincar', frost: 'skate', time: 'rocket', lion: 'dragon', cupid: 'choco', bunny: 'egg', jack: 'cauldron' };
const GLOBE = GLOBES.find((g) => g.id === TRACK) || GLOBES[0];
const PDRIVER = Q.get('driver') || GLOBE.driver || 'santa', PVEH = Q.get('vehicle') || HOME[PDRIVER];
function roster() {
  const out = [];
  for (const d of Object.keys(HOME)) if (d !== PDRIVER) out.push({ driver: d, vehicle: HOME[d] });
  out.push({ driver: PDRIVER, vehicle: PVEH, player: true });
  return out;
}
const $ = (id) => document.getElementById(id);

// ---------- renderer, scene, camera ----------
// b51 test-only: race.html?bench=1&hide=<part,...> hides parts for the GPU ladder (msaa turns off antialiasing)
const HIDE = BENCH ? (Q.get('hide') || '').split(',').filter(Boolean) : [];
const renderer = new THREE.WebGLRenderer({ antialias: !HIDE.includes('msaa'), powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio || 1, R.pixelRatio);
renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(R.colours.room);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, R.near, R.far);
const sky = new THREE.HemisphereLight('#fff4e6', '#6a5a7a', 1.6); scene.add(sky);
const sun = new THREE.DirectionalLight('#fff2dd', 1.6); sun.position.set(0.3, 1, 0.5); scene.add(sun);
// b77b: the snow's part of a resize is added where the snow exists (below): a resize while the page was still loading
// (awaits at the interiors and the room) touched `snow` before its line ran (suite77 results_board: page error)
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
// b81 S2 (owner 2026-12-20 00:46, "no sense of speed"): fine felt grain and sparkle on the globe floor near the camera, so
// the ground streams past. Injected once into the interior materials (no texture, no extra draw). Props (above floorTop or
// not facing up) keep their look; the detail fades out with camera distance so the far floor does not shimmer
// b81 fix: the floor is the snow mound (TRACK_CONFIG.mound, 16 mm high at the centre, 2 mm at the rim), so "floor" is a pixel
// at or under the mound's height at its radius plus floorTop, facing up (sample 1 used one height, 0.004: no floor matched)
// b86: sfInstall(material, top) puts the same grain on another surface (the road strip and the snow banks); top = how far
// above the mound a pixel may be and still get it (the banks stand up to ROAD_SNOW.bank.h high)
let sfInstall = null;
// b120: soft shadows of the props on the floor, the road and the banks: one small picture per globe, made below from the prop grid
const shadeU = { value: new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat) }; shadeU.value.needsUpdate = true;
if (SFX.floor) {
  const f6 = (v) => v.toFixed(6), MD = TC.mound;
  let moundGl = 'float sfMound(float r) { ';
  for (let i = 1; i < MD.length; i++) moundGl += `if (r <= ${f6(MD[i][0])}) return ${f6(MD[i - 1][1])} + ${f6(MD[i][1] - MD[i - 1][1])} * (r - ${f6(MD[i - 1][0])}) / ${f6(MD[i][0] - MD[i - 1][0])}; `;
  moundGl += `return ${f6(MD[MD.length - 1][1])}; }\n`;
  const SF_FN = 'uniform sampler2D sfShade; varying vec3 sfW; varying float sfNy;\nfloat sfH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + moundGl +
    'float sfN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sfH(i), sfH(i + vec2(1.0, 0.0)), f.x), mix(sfH(i + vec2(0.0, 1.0)), sfH(i + vec2(1.0, 1.0)), f.x), f.y); }\n';
  const sfApply = (top) => `#include <color_fragment>
  { float sfF = step(sfW.y, sfMound(length(sfW.xz)) + ${f6(top)}) * smoothstep(0.75, 0.92, sfNy), sfK = (1.0 - smoothstep(${f6(SFX.floorNear)}, ${f6(SFX.floorFar)}, length(vViewPosition))) * sfF;
    if (sfF > 0.0) diffuseColor.rgb *= 1.0 - ${f6(PSH.on ? PSH.dark : 0)} * texture2D(sfShade, sfW.xz / ${f6(PSH.span)} + 0.5).r;
    if (sfK > 0.0) { float sfG = sfN(sfW.xz / ${f6(SFX.floorFine)}) * 0.6 + sfN(sfW.xz / ${f6(SFX.floorCoarse)}) * 0.4; diffuseColor.rgb *= 1.0 + ${f6(SFX.floorGrain)} * (sfG - 0.5) * 2.0 * sfK;
      vec2 sfC = sfW.xz / ${f6(SFX.floorSparkCell)}; float sfS = step(${f6(1 - SFX.floorSparkShare)}, sfH(floor(sfC) + 17.0)) * (1.0 - smoothstep(0.12, 0.45, length(fract(sfC) - 0.5)));
      diffuseColor.rgb += ${f6(SFX.floorSpark)} * sfK * sfS; } }`;
  sfInstall = (m, top) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.sfShade = shadeU;
      sh.vertexShader = 'varying vec3 sfW; varying float sfNy;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  sfW = (modelMatrix * vec4(transformed, 1.0)).xyz; sfNy = normalize(mat3(modelMatrix) * objectNormal).y;');
      sh.fragmentShader = SF_FN + sh.fragmentShader.replace('#include <color_fragment>', sfApply(top));
    };
    m.customProgramCacheKey = () => 'sfloor' + top.toFixed(5);
  };
  for (const m of [IN_MAT.matte, IN_MAT.gloss]) sfInstall(m, SFX.floorTop);
}
// b71 drive-through shell fade state (SHOP_FADE): materials, current opacity, the shop box for this globe
const fadeMats = [], shopBox = SF.on ? SF.shops[TRACK] : null; let shopA = 1, shopIn = false;
const PI = await loadGltfJson('assets/interiors/' + TRACK + '.json'), glowMeshes = [];
if (PI) {
  for (const fin of ['matte', 'gloss', 'glow']) {
    const o = PI.scene.getObjectByName(TRACK + '__' + fin); if (!o) continue;
    const m = new THREE.Mesh(o.geometry, IN_MAT[fin]); m.position.copy(o.position); m.position.y -= TC.baseTop; m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
    m.updateMatrix(); m.matrixAutoUpdate = false; globe.add(m); if (fin === 'glow') glowMeshes.push(m);
  }
  // b71: a drive-through building's shell (<id>__fade_*) gets its own see-through copies of the materials; transparent stays on
  // (no program switch), only opacity and depth writes change while it fades (fadeShop)
  for (const fin of ['matte', 'gloss', 'glow']) {
    const o = PI.scene.getObjectByName(TRACK + '__fade_' + fin); if (!o) continue;
    const mt = IN_MAT[fin].clone(); mt.transparent = true; fadeMats.push(mt);
    const m = new THREE.Mesh(o.geometry, mt); m.position.copy(o.position); m.position.y -= TC.baseTop; m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
    m.renderOrder = 1; m.updateMatrix(); m.matrixAutoUpdate = false; globe.add(m);
  }
  // only this globe's interior is kept: the other seven are freed now
  PI.scene.traverse((o) => { if (o.isMesh && !o.name.startsWith(TRACK + '__')) o.geometry.dispose(); });
}
const kidGlass = KGL.on && Q.get('kidglass') !== '0' ? createKidGlass(globe, GLOBE.base || '#b8323c', TRACK) : null;
const glass = kidGlass ? kidGlass.pane : new THREE.Mesh(new THREE.SphereGeometry(TC.globeR + 0.0015, 64, 32), new THREE.MeshStandardMaterial({ color: R.colours.glass, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
if (!kidGlass) { glass.position.y = TC.domeLift; glass.renderOrder = 2; globe.add(glass); }
const base = new THREE.Mesh(new THREE.CylinderGeometry(TC.globeR * 0.86, TC.globeR * 0.95, 0.14, 48), new THREE.MeshStandardMaterial({ color: GLOBE.base || '#b8323c', roughness: 0.5 }));
base.position.y = -0.07; globe.add(base);
const room = new THREE.Group(); scene.add(room);
const table = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 2), new THREE.MeshStandardMaterial({ color: '#633C2A', roughness: 0.6 })); table.position.y = -0.17; room.add(table);
const roomThings = Q.get('things') !== '0' ? createRoomThings(room) : null;
// b48: the Kid's room outside the glass is the approved blurred room (art/kid/out/room.png): one background pass,
// turned with the tilt like the room; snow drifts inside the globe (one draw, moved on the GPU)
try { const bg = await new THREE.TextureLoader().loadAsync('assets/tex/room.jpg'); bg.mapping = THREE.EquirectangularReflectionMapping; bg.colorSpace = THREE.SRGBColorSpace; scene.background = bg; scene.backgroundIntensity = RA.roomLight; } catch (e) { console.error('room picture failed, plain room: ' + e.message); }
const snow = RA.snowOn ? (() => {
  const n = RA.snowCount, pos = new Float32Array(n * 3), rnd = new Float32Array(n); let sd = 11;
  const r1 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < n; i++) { const a = r1() * Math.PI * 2, rr = Math.sqrt(r1()) * TC.globeR; pos.set([Math.cos(a) * rr, r1(), Math.sin(a) * rr], i * 3); rnd[i] = r1(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, TC.domeLift, 0), TC.globeR * 1.2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { vh: { value: innerHeight * pixelRatio }, t: { value: 0 }, off: { value: new THREE.Vector2() }, R: { value: TC.globeR }, lift: { value: TC.domeLift }, size: { value: RA.snowSize }, col: { value: new THREE.Color(RA.snowColour) }, op: { value: RA.snowOpacity } },
    vertexShader: `attribute float rnd; uniform float t, R, lift, size, vh; uniform vec2 off; varying float vIn;
      void main() { float h = 2.0 * R; float y = lift - R + mod(position.y * h - t * (0.4 + rnd) * ${RA.snowFall.toFixed(4)}, h);
        vec2 xz = mod(position.xz + off * (0.7 + 0.6 * rnd) + R, 2.0 * R) - R;
        vec3 p = vec3(xz.x + sin(t * 0.7 + rnd * 40.0) * R * 0.04, y, xz.y + cos(t * 0.6 + rnd * 30.0) * R * 0.04);
        vIn = step(length(p - vec3(0.0, lift, 0.0)), R * 0.985) * step(-0.002, p.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = min(size * (0.6 + rnd * 0.8) * projectionMatrix[1][1] * vh * 0.5 / max(-mv.z, 0.002), 24.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 col; uniform float op; varying float vIn;
      void main() { if (vIn < 0.5) discard; float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(col, op * smoothstep(0.5, 0.15, d)); }` });
  const pts = new THREE.Points(g, m); pts.matrixAutoUpdate = false; pts.renderOrder = 3; globe.add(pts); return m;
})() : null;
// b64 option 2: snow slides downhill. The globe's snow is too sparse to read from the chase camera, so a box of flakes
// around the camera (wrapped on the GPU, one draw) streams toward downhill while the globe is tilted; it fades out when
// level. Only uniforms change per frame
const slidePts = DV.slide ? (() => {
  const n = DV.slideCount, pos = new Float32Array(n * 3), rnd = new Float32Array(n); let sd = 23;
  const r1 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < n; i++) { pos.set([r1(), r1(), r1()], i * 3); rnd[i] = r1(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, TC.domeLift, 0), TC.globeR * 1.2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { vh: { value: innerHeight * pixelRatio }, c: { value: new THREE.Vector3() }, off: { value: new THREE.Vector3() }, S: { value: DV.slideBox }, R: { value: TC.globeR }, lift: { value: TC.domeLift }, size: { value: DV.slideSize }, col: { value: new THREE.Color(RA.snowColour) }, op: { value: 0 } },
    vertexShader: `attribute float rnd; uniform vec3 c, off; uniform float S, R, lift, size, vh; varying float vIn;
      void main() { vec3 lo = c - 0.5 * S; vec3 p = lo + mod(position * S + off * (0.75 + 0.5 * rnd) - lo, S);
        vIn = step(length(p - vec3(0.0, lift, 0.0)), R * 0.985) * step(0.0005, p.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = min(size * (0.6 + rnd * 0.8) * projectionMatrix[1][1] * vh * 0.5 / max(-mv.z, 0.002), 18.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 col; uniform float op; varying float vIn;
      void main() { if (vIn < 0.5) discard; float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(col, op * smoothstep(0.5, 0.15, d)); }` });
  const pts = new THREE.Points(g, m); pts.matrixAutoUpdate = false; pts.visible = false; scene.add(pts); return pts;
})() : null;
const slideSnow = slidePts ? slidePts.material : null;
// b82 T3 (owner 2026-12-20 picks "snow piles up on the low side"): one ring at the foot of the glass, lying on the snow mound;
// its vertices rise on the downhill side by the smoothed tilt (pileAmt, pileDir), highest against the glass. Look only (no
// collider); one draw, hidden while level. The heap is the globe's snow colour, lit like the props.
const pileU = { uDir: { value: new THREE.Vector2(1, 0) }, uAmt: { value: 0 } };
let pileAmt = 0, pileDX = 1, pileDZ = 0;
const pileMesh = TFX.pile ? (() => {
  const MD = TC.mound, r1 = MD[MD.length - 1][0], r0 = r1 - TFX.pileW, g = new THREE.RingGeometry(r0, r1, 96, 4); g.rotateX(-Math.PI / 2);
  const mY = (r) => { for (let i = 1; i < MD.length; i++) if (r <= MD[i][0]) return MD[i - 1][1] + (MD[i][1] - MD[i - 1][1]) * (r - MD[i - 1][0]) / (MD[i][0] - MD[i - 1][0]); return MD[MD.length - 1][1]; };
  const P = g.attributes.position, pw = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)); P.setY(i, mY(r) + 0.0004); pw[i] = Math.min(1, Math.max(0, (r - r0) / (r1 - r0))); }
  g.setAttribute('pw', new THREE.BufferAttribute(pw, 1)); g.computeBoundingSphere(); g.boundingSphere.radius += TFX.pileH;
  const m = new THREE.MeshStandardMaterial({ color: TFX.pileColour, roughness: 0.9, metalness: 0, transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, pileU);
    sh.vertexShader = 'attribute float pw; uniform vec2 uDir; uniform float uAmt; varying float vPile;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\n  float pc = max(0.0, dot(normalize(position.xz), uDir)); vPile = uAmt * pow(pc, ${TFX.pilePow.toFixed(3)}) * smoothstep(0.0, 1.0, pw); transformed.y += vPile * ${TFX.pileH.toFixed(6)};`);
    // b82b: only raised snow shows (flat parts see-through, so the ring has no hard edge on the floor)
    sh.fragmentShader = 'varying float vPile;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.a *= smoothstep(0.0, ${TFX.pileShow.toFixed(4)}, vPile);`); };
  m.customProgramCacheKey = () => 'snowpile';
  // drawn before the glass (renderOrder 2), like the other see-through things inside the globe
  const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; mesh.visible = false; scene.add(mesh); return mesh;
})() : null;
// b83 G1: the loose balls, one instanced draw (instance colours from the globe's set), drawn between the last two race steps
// and turned as they roll (angle = distance / radius about the axis across their travel). Built once; a new race in the same
// page keeps the mesh and reads the new race.roll.
const rollQ = [], rollQa = new THREE.Quaternion(), rollAx = new THREE.Vector3(), rollM = new THREE.Matrix4(), rollP = new THREE.Vector3(), rollS = new THREE.Vector3(1, 1, 1);
const rollMesh = RSET ? (() => {
  // b84: each globe's own shape, drawn round the same rolling ball (egg taller, present a box, pumpkin squat)
  const rr = RL.radius, sh = RSET.shape || 'ball';
  const g = sh === 'box' ? new THREE.BoxGeometry(rr * 1.6, rr * 1.6, rr * 1.6) : new THREE.IcosahedronGeometry(rr, sh === 'pumpkin' ? 2 : 1);
  if (sh === 'egg') g.scale(0.85, 1.25, 0.85); else if (sh === 'pumpkin') g.scale(1.15, 0.8, 1.15);
  const m = new THREE.MeshStandardMaterial({ roughness: sh === 'ball' ? 0.35 : 0.7, metalness: sh === 'ball' ? 0.1 : 0 });
  const mesh = new THREE.InstancedMesh(g, m, RSET.pool), c = new THREE.Color();
  for (let i = 0; i < RSET.pool; i++) { mesh.setColorAt(i, c.set(RSET.c[i % RSET.c.length])); rollQ.push(new THREE.Quaternion()); }
  // bounds: the whole globe floor (they roll anywhere on it)
  // b83c: cause: an InstancedMesh culls by its own boundingSphere, computed once from the instances (then all parked at the
  // origin: a 2.6 mm sphere at the globe centre), so the balls were culled whenever the centre was off screen; the geometry's
  // sphere was never used / removed by: the mesh's own sphere covers the whole floor (culling stays on)
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), TC.globeR); mesh.frustumCulled = true; mesh.count = 0; scene.add(mesh); return mesh;
})() : null;
let rollLastT = -1;
// b82 T4: the tilt gauge (race.html #tiltG): last values written (written only on change)
const tgEl = TFX.gauge ? document.getElementById('tiltG') : null, tgFloor = tgEl ? document.getElementById('tgFloor') : null, tgArrow = tgEl ? document.getElementById('tgArrow') : null;
let tgSide = 999, tgAr = 999, tgOp = -1, tgArOp = -1;
// b82: the gauge's opacity writes, made only when the value changes (the same rule as setOpacity)
function tgOpacity(v) { if (v !== tgOp) { tgOp = v; tgEl.style.opacity = v; } }
function tgArrowOpacity(v) { if (v !== tgArOp) { tgArOp = v; tgArrow.style.opacity = v; } }
const tgR = new THREE.Vector3(), tgF = new THREE.Vector3();
addEventListener('resize', () => { if (snow) snow.uniforms.vh.value = innerHeight * pixelRatio; if (slideSnow) slideSnow.uniforms.vh.value = innerHeight * pixelRatio; });
for (const o of [globe, room]) o.traverse((c) => { c.updateMatrix(); c.matrixAutoUpdate = c === room; });
// b54: the approved Kid model for his full-screen tells (KID_SHOT); without it the small b48 panel is used
let KID = null;
if (KS.on) {
  const KG = await loadGltfJson('assets/kid.json');
  if (KG) {
    try {
      const TLd = new THREE.TextureLoader(), [ft, kt, et] = await Promise.all(['assets/tex/felt.png', 'assets/tex/knit.png', 'assets/tex/eye_kid.png'].map((u) => TLd.loadAsync(u)));
      KID = makeKid(KG, ft, kt, et, renderer); KID.root.matrixAutoUpdate = false;
    } catch (e) { console.error('Kid model failed: ' + e.message); }
  }
}
// b55: the Kid stands in the room outside the real glass (owner 2026-12-12 18:13: the rim that came with the overlay
// "would break the immersion"; chose "behind the real glass"). He is drawn in the race scene with the race camera, so
// the globe's floor edge and the props hide him naturally and the glass lies over him. Measured once from the model:
// his eye height and how far his front (mittens in) reaches toward the glass, in his own units.
const kidEye = new THREE.Vector3(), kidBox = new THREE.Box3(), kidEyeBox = new THREE.Box3();
if (KID) {
  KID.pose({ reach: 1, grip: 1 }); KID.root.updateMatrixWorld(true);
  KID.root.getObjectByName('eye_l').getWorldPosition(kidEye); kidBox.setFromObject(KID.root); kidEyeBox.setFromObject(KID.root.getObjectByName('eye_l')); KID.pose({});
  KID.root.matrixAutoUpdate = false;
  // the felt fuzz shell is pushed out along the normal in world units (approved 0.018 at his own size): scale it with
  // him, or at race size the shell stands off his mittens like spikes
  const sc0 = KS.eyeH / kidEye.y; for (const m of KID.materials) m.uniforms.off.value *= sc0;
}
// b58 boost feel (BOOST_FX): snow streaks in a ring round the view, one instanced draw, moved toward the camera while
// the player is over top speed; the view widens with it. Positions kept in preallocated arrays.
SEE.uRes.value = new THREE.Vector2(1, 1); SEE.uYou.value = new THREE.Vector4(0, 0, 0, 1);
const DVa = new THREE.Vector3(), DVb = new THREE.Vector3(), DVc = new THREE.Vector3(), seeOn = R.seeThrough.on && Q.get('see') !== '0'; let diveOn = DIVE.on && Q.get('dive') !== '0', diveT0 = null;
const BASE_FOV = 68, bfx = { amt: 0, z: new Float32Array(BF.streaks), a: new Float32Array(BF.streaks), r: new Float32Array(BF.streaks), v: new Float32Array(BF.streaks) };
const streakMat = new THREE.MeshBasicMaterial({ color: BF.colour, transparent: true, opacity: BF.opacity, depthWrite: false });
const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(BF.streakW, BF.streakW, BF.streakLen), streakMat, BF.streaks);
streaks.matrixAutoUpdate = false; streaks.renderOrder = 4; streaks.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.2, 0), 2);
{ let sd = 7; const r1 = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < BF.streaks; i++) { bfx.a[i] = r1() * Math.PI * 2; bfx.r[i] = BF.ringMin + r1() * (BF.ringMax - BF.ringMin); bfx.z[i] = r1() * BF.depth; bfx.v[i] = 0.7 + r1() * 0.6; } }
const bfM = new THREE.Matrix4();
scene.add(streaks);
// b81 S3/S4/S6: the player's speed share (speed / top), smoothed; the camera, the streaks and the wind read it
let spdS = 0, rumT = 0;
// FRAME-START
function drawBoost(p, dt) {
  if (noBoost) return;
  const sp = Math.hypot(p.vel[0], p.vel[1], p.vel[2]) / (R.vMaxRef * p.cl.top), ground = !p.hop && !p.air && !p.finished && race.phase === 'race';
  const want = ground ? Math.min(1, Math.max(0, (sp - BF.start) / (BF.full - BF.start))) : 0;
  bfx.amt += (want - bfx.amt) * Math.min(1, dt / (want > bfx.amt ? BF.rise : BF.fall));
  if (bfx.amt < 0.01 && want === 0) bfx.amt = 0;
  const sw = ground ? Math.min(1, Math.max(0, (sp - SFX.camFrom) / (SFX.camFull - SFX.camFrom))) : 0;
  spdS += (sw - spdS) * Math.min(1, dt / (sw > spdS ? SFX.camRise : SFX.camFall)); if (spdS < 0.005 && sw === 0) spdS = 0;
  // b77 film-only (?cine=1): a wider lens for stills (__cine.fov, degrees), so the Kid at the rim sits further back (owner 16:02, cover)
  // b81 S3: the view also widens with ordinary speed (camFov at full speed share); the boost's widening adds on top
  const fov = CINE && window.__cine && window.__cine.fov ? window.__cine.fov : BASE_FOV + (SFX.cam ? SFX.camFov * spdS : 0) + BF.fovAdd * bfx.amt;
  if (Math.abs(fov - camera.fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
  // b81 S4: the streaks show at ordinary speed too (streakShare of their full strength), the boost takes them to full
  const amt = Math.max(bfx.amt, SFX.streaks ? SFX.streakShare * spdS : 0), on = amt > 0.01;
  if (streaks.visible !== on) streaks.visible = on;
  if (!on) return;
  streakMat.opacity = BF.opacity * amt; camera.updateMatrixWorld();
  for (let i = 0; i < BF.streaks; i++) {
    bfx.z[i] -= BF.speed * bfx.v[i] * dt; if (bfx.z[i] < 0) bfx.z[i] += BF.depth;
    bfM.makeTranslation(Math.cos(bfx.a[i]) * bfx.r[i], Math.sin(bfx.a[i]) * bfx.r[i], -bfx.z[i] - BF.zMin - BF.streakLen / 2).premultiply(camera.matrixWorld);
    streaks.setMatrixAt(i, bfM);
  }
  streaks.instanceMatrix.needsUpdate = true;
}
// FRAME-END
// b81 S1 (owner 2026-12-20 00:46 "solution is to have snow spray"): flakes kicked up from the player's back wheels, more with
// speed, thrown sideways when turning or gripping, a burst when the slingshot lets go; the globe's own colours and shape
// (SFX.sprayLook). One draw: a fixed pool of points written in place (the next slot is reused round the ring).
const SPN = SFX.sprayPool, sprPos = new Float32Array(SPN * 3), sprVel = new Float32Array(SPN * 3), sprAge = new Float32Array(SPN).fill(1), sprLife = new Float32Array(SPN).fill(1);
const sprO = new THREE.Vector3(), sprF = new THREE.Vector3(), sprN = new THREE.Vector3(), sprL = new THREE.Vector3();
let sprNext = 0, sprAcc = 0, sprBurst = 0, sprLive = 0, sprSd = 91;
const sprPts = SFX.spray ? (() => {
  const look = SFX.sprayLook[TRACK] || SFX.sprayLook.village, seed = new Float32Array(SPN);
  for (let i = 0; i < SPN; i++) { sprSd = (sprSd * 16807) % 2147483647; seed[i] = sprSd / 2147483647; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sprPos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('age', new THREE.BufferAttribute(sprAge, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, TC.domeLift, 0), TC.globeR * 1.2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { vh: { value: innerHeight * pixelRatio }, size: { value: SFX.spraySize }, op: { value: SFX.sprayOpacity }, sq: { value: look.sq }, rim: { value: SFX.sprayRim }, c0: { value: new THREE.Color(look.c[0]) }, c1: { value: new THREE.Color(look.c[1]) }, c2: { value: new THREE.Color(look.c[2]) } },
    vertexShader: `attribute float age, seed; uniform float vh, size; uniform vec3 c0, c1, c2; varying vec3 vC; varying float vA;
      void main() { vA = age; vC = seed < 0.34 ? c0 : seed < 0.67 ? c1 : c2; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = age >= 1.0 ? 0.0 : min(size * (1.0 - 0.45 * age) * (0.7 + seed * 0.6) * projectionMatrix[1][1] * vh * 0.5 / max(-mv.z, 0.002), 20.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float op, sq, rim; varying vec3 vC; varying float vA;
      void main() { if (vA >= 1.0) discard; vec2 d = gl_PointCoord - 0.5; float a, e;
        if (sq > 0.5) { e = max(abs(d.x), abs(d.y)); a = step(e, 0.3); e /= 0.3; } else { e = length(d); if (e > 0.5) discard; a = smoothstep(0.5, 0.3, e); e /= 0.5; }
        // b81: a darker rim, so white flakes read against the white snow
        gl_FragColor = vec4(vC * mix(1.0, rim, smoothstep(0.45, 0.9, e)), op * a * (1.0 - vA * vA));
        #include <colorspace_fragment>
      }` });
  const pts = new THREE.Points(g, m); pts.matrixAutoUpdate = false; pts.renderOrder = 3; pts.visible = false; scene.add(pts); return pts;
})() : null;
if (sprPts) addEventListener('resize', () => { sprPts.material.uniforms.vh.value = innerHeight * pixelRatio; });
// b82: the pile flat and hidden (load warm-up end, new run in the same page)
function pileReset() { pileAmt = 0; pileU.uAmt.value = 0; if (pileMesh) pileMesh.visible = false; }
function sprayReset() { sprAge.fill(1); sprAcc = 0; sprBurst = 0; sprLive = 0; if (sprPts) { sprPts.geometry.attributes.age.needsUpdate = true; sprPts.visible = false; } }
// b90 impact feel (IMPACT_FX): a fixed pool of glowing points for BOOST and slingshot sparks and bump puffs (one draw,
// written in place, the next slot reused round the ring), and a camera shake that only turns the view (trauma squared)
const IPN = IFX.pool, ipPos = new Float32Array(IPN * 3), ipVel = new Float32Array(IPN * 3), ipAge = new Float32Array(IPN).fill(1), ipLife = new Float32Array(IPN).fill(1), ipCol = new Float32Array(IPN * 3);
const IP_BOOST = IFX.boostCol.map((c) => new THREE.Color(c)), IP_BUMP = IFX.bumpCol.map((c) => new THREE.Color(c));
const ipCamA = new THREE.Vector3(), ipCamB = new THREE.Vector3();
let ipNext = 0, ipLive = 0, ipSd = 7919, ipHits = 0, trauma = 0, ipShakeT = 0, shakeN = 0, burstN = 0, ipRollMax = 0;
const ipPts = IFX.burst ? (() => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(ipPos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('age', new THREE.BufferAttribute(ipAge, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('col', new THREE.BufferAttribute(ipCol, 3).setUsage(THREE.DynamicDrawUsage));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, TC.domeLift, 0), TC.globeR * 1.2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { vh: { value: innerHeight * pixelRatio }, size: { value: IFX.size }, op: { value: IFX.opacity } },
    vertexShader: `attribute float age; attribute vec3 col; uniform float vh, size; varying vec3 vC; varying float vA;
      void main() { vA = age; vC = col; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = age >= 1.0 ? 0.0 : min(size * (1.0 - 0.5 * age) * projectionMatrix[1][1] * vh * 0.5 / max(-mv.z, 0.002), 24.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float op; varying vec3 vC; varying float vA;
      void main() { if (vA >= 1.0) discard; float e = length(gl_PointCoord - 0.5); if (e > 0.5) discard;
        gl_FragColor = vec4(vC * (smoothstep(0.5, 0.0, e) + 0.6 * smoothstep(0.18, 0.0, e)), 1.0) * op * (1.0 - vA * vA);
        #include <colorspace_fragment>
      }` });
  const pts = new THREE.Points(g, m); pts.matrixAutoUpdate = false; pts.renderOrder = 3; pts.visible = false; scene.add(pts); return pts;
})() : null;
if (ipPts) addEventListener('resize', () => { ipPts.material.uniforms.vh.value = innerHeight * pixelRatio; });
function impactReset() { ipAge.fill(1); ipLive = 0; trauma = 0; ipShakeT = 0; ipHits = 0; if (ipPts) { ipPts.geometry.attributes.age.needsUpdate = true; ipPts.visible = false; } }
// FRAME-START
function ipRnd() { ipSd = (ipSd * 16807) % 2147483647; return ipSd / 2147483647; }
// kind 0: sparks thrown back from the rear; kind 1: a puff from the nose. Uses the player's frame from the spray (sprO/F/N/L)
function impactBurst(kind, n) {
  if (!ipPts) return; burstN++; const p = race.karts[race.player], cols = kind ? IP_BUMP : IP_BOOST;
  for (let j = 0; j < n; j++) {
    const i = ipNext; ipNext = (ipNext + 1) % IPN; const i3 = i * 3, a = ipRnd() * 2 - 1, b = ipRnd(), c = cols[Math.floor(ipRnd() * cols.length) % cols.length];
    const at = kind ? IFX.bumpAhead : -0.002, sp = kind ? IFX.bumpSpeed * (0.4 + ipRnd()) : IFX.boostSpeed * (0.5 + ipRnd());
    const fw = kind ? 0.3 * (ipRnd() - 0.5) : -1, side = kind ? a : a * IFX.boostSpread / IFX.boostSpeed, up = kind ? IFX.bumpUp * (0.3 + b) : b * IFX.boostSpread / IFX.boostSpeed;
    ipPos[i3] = sprO.x + sprF.x * at + sprN.x * 0.0012; ipPos[i3 + 1] = sprO.y + sprF.y * at + sprN.y * 0.0012; ipPos[i3 + 2] = sprO.z + sprF.z * at + sprN.z * 0.0012;
    ipVel[i3] = p.vel[0] * 0.6 + (sprF.x * fw + sprL.x * side + sprN.x * up) * sp; ipVel[i3 + 1] = p.vel[1] * 0.6 + (sprF.y * fw + sprL.y * side + sprN.y * up) * sp; ipVel[i3 + 2] = p.vel[2] * 0.6 + (sprF.z * fw + sprL.z * side + sprN.z * up) * sp;
    ipCol[i3] = c.r; ipCol[i3 + 1] = c.g; ipCol[i3 + 2] = c.b; ipAge[i] = 0; ipLife[i] = IFX.lifeMin + (IFX.lifeMax - IFX.lifeMin) * ipRnd();
  }
  ipPts.geometry.attributes.col.needsUpdate = true; ipLive = n;
}
function impactHit(t) { if (IFX.shake) { trauma = Math.min(1, trauma + t); shakeN++; } }
// per drawn frame: bumps of the player (prop or kart hit counters), the pool moved, the shake after the camera is aimed
function drawImpact(p, dt) {
  const hits = p.propHits + p.kartHits;
  if (hits > ipHits && race.phase === 'race' && !p.finished && spdS >= IFX.bumpMinSpeed) { const s = Math.min(1, spdS); impactHit(IFX.bumpTrauma * s); if (IFX.burst) impactBurst(1, Math.max(4, Math.round(IFX.bumpN * s))); }
  ipHits = hits;
  if (!ipPts || dt <= 0) return;
  if (ipLive === 0) { if (ipPts.visible) ipPts.visible = false; return; }
  let live = 0; const k = Math.max(0, 1 - IFX.drag * dt);
  for (let i = 0; i < IPN; i++) {
    if (ipAge[i] >= 1) continue;
    const i3 = i * 3; ipAge[i] = Math.min(1, ipAge[i] + dt / ipLife[i]);
    ipVel[i3] *= k; ipVel[i3 + 1] *= k; ipVel[i3 + 2] *= k;
    ipPos[i3] += ipVel[i3] * dt; ipPos[i3 + 1] += ipVel[i3 + 1] * dt; ipPos[i3 + 2] += ipVel[i3 + 2] * dt;
    if (ipAge[i] < 1) live++;
  }
  ipLive = live; const ga = ipPts.geometry.attributes; ga.position.needsUpdate = true; ga.age.needsUpdate = true;
  if (ipPts.visible !== live > 0) ipPts.visible = live > 0;
}
function shakeCamera(dt) {
  if (trauma <= 0 || dt <= 0) return;
  ipShakeT += dt; const s = trauma * trauma, d = Math.PI / 180;
  const yaw = IFX.maxDeg * d * s * Math.sin(ipShakeT * IFX.rateYaw * 6.2832), pitch = IFX.maxDeg * d * s * Math.sin(ipShakeT * IFX.ratePitch * 6.2832 + 1.3), roll = IFX.maxRoll * d * s * Math.sin(ipShakeT * IFX.rateRoll * 6.2832 + 2.1);
  camera.rotateY(yaw); camera.rotateX(pitch); camera.rotateZ(roll); ipRollMax = Math.max(ipRollMax, Math.abs(roll) / d);
  trauma = Math.max(0, trauma - IFX.decay * dt); if (trauma === 0) ipShakeT = 0;
}
// FRAME-END
// FRAME-START
function sprayOne(sp, side) {
  const i = sprNext; sprNext = (sprNext + 1) % SPN; sprSd = (sprSd * 16807) % 2147483647; const r1 = sprSd / 2147483647; sprSd = (sprSd * 16807) % 2147483647; const r2 = sprSd / 2147483647;
  const w = r1 < 0.5 ? -1 : 1, i3 = i * 3, k = 1 - SFX.sprayKick, p = race.karts[race.player];
  const up = SFX.sprayUp * (0.5 + r2) * Math.min(1, sp), wide = SFX.sprayWide * (r2 * 2 - 1) + SFX.sprayThrow * side;
  sprPos[i3] = sprO.x - sprF.x * SFX.sprayBack + sprL.x * SFX.sprayApart * w + sprN.x * SFX.sprayLift;
  sprPos[i3 + 1] = sprO.y - sprF.y * SFX.sprayBack + sprL.y * SFX.sprayApart * w + sprN.y * SFX.sprayLift;
  sprPos[i3 + 2] = sprO.z - sprF.z * SFX.sprayBack + sprL.z * SFX.sprayApart * w + sprN.z * SFX.sprayLift;
  sprVel[i3] = p.vel[0] * k + sprN.x * up + sprL.x * wide; sprVel[i3 + 1] = p.vel[1] * k + sprN.y * up + sprL.y * wide; sprVel[i3 + 2] = p.vel[2] * k + sprN.z * up + sprL.z * wide;
  sprAge[i] = 0; sprLife[i] = SFX.sprayLifeMin + (SFX.sprayLifeMax - SFX.sprayLifeMin) * r1;
}
function drawSpray(p, dt) {
  if (!sprPts || dt <= 0) return;
  const sp = Math.hypot(p.vel[0], p.vel[1], p.vel[2]) / (R.vMaxRef * p.cl.top), on = race.phase === 'race' && !p.air && !p.hop && !p.finished && p.putT <= 0;
  if (on) {
    const share = Math.min(1, Math.max(0, (sp - SFX.sprayFrom) / (SFX.sprayFull - SFX.sprayFrom))), turn = Math.max(Math.abs(input.steer), input.grip ? 1 : 0) * Math.min(1, sp);
    // b117: ploughing along off the road throws up more
    sprAcc += (SFX.sprayRate * share + SFX.sprayTurnRate * turn + SFX.sprayOff * p.off) * dt + sprBurst; sprBurst = 0;
    // thrown to the outside of the turn (steer 1 = left, so to the right); gripping alone throws to both sides
    const side = input.steer ? -Math.sign(input.steer) * turn : turn;
    let n = Math.min(SPN, Math.floor(sprAcc)); sprAcc -= n;
    for (; n > 0; n--) sprayOne(sp, input.steer || n & 1 ? side : -side);
  } else { sprAcc = 0; sprBurst = 0; }
  if (sprLive === 0 && sprAcc === 0 && !on) { if (sprPts.visible) sprPts.visible = false; return; }
  let live = 0; const gv = SFX.sprayGrav * dt;
  for (let i = 0; i < SPN; i++) {
    if (sprAge[i] >= 1) continue;
    const i3 = i * 3; sprAge[i] = Math.min(1, sprAge[i] + dt / sprLife[i]);
    sprVel[i3] -= sprN.x * gv; sprVel[i3 + 1] -= sprN.y * gv; sprVel[i3 + 2] -= sprN.z * gv;
    sprPos[i3] += sprVel[i3] * dt; sprPos[i3 + 1] += sprVel[i3 + 1] * dt; sprPos[i3 + 2] += sprVel[i3 + 2] * dt;
    // under the surface the kart is on: gone
    if ((sprPos[i3] - sprO.x) * sprN.x + (sprPos[i3 + 1] - sprO.y) * sprN.y + (sprPos[i3 + 2] - sprO.z) * sprN.z < -0.0003) sprAge[i] = 1;
    if (sprAge[i] < 1) live++;
  }
  sprLive = live; const ga = sprPts.geometry.attributes; ga.position.needsUpdate = true; ga.age.needsUpdate = true;
  if (sprPts.visible !== live > 0) sprPts.visible = live > 0;
}
// b82 T4: the tilt gauge. The floor line tips by the real sideways angle as the camera sees it (right side lower = downhill to
// the right); the arrow points downhill on screen (up = ahead); dimmed below gaugeDim of a full tilt; hidden at the finish.
// SVG attributes written only when the rounded value changes.
function drawGauge() {
  if (!tgEl) return;
  const on = race.phase === 'race' || race.phase === 'countdown';
  const e = camera.matrixWorld.elements; tgR.set(e[0], 0, e[2]); tgF.set(-e[8], 0, -e[10]); tgR.normalize(); tgF.normalize();
  const gx = race.g[0], gz = race.g[2], gy = -race.g[1], side = gx * tgR.x + gz * tgR.z, fwd = gx * tgF.x + gz * tgF.z;
  // b96: the globe is still tipped during a Shake's warning (phase 1), so the arrow stays (cause: tilt_fx on suite-b95, 31 of
  // 406 frames = the 1.5 s warning); on the ceiling gravity has no sideways part and the share is 0 by itself
  const share = Math.min(1, Math.hypot(gx, gz) / (G.gravity * HILL_SIN));
  const sd = Math.round(Math.atan2(side, Math.max(1e-6, gy)) * 57.2958), ar = Math.round(Math.atan2(side, fwd) * 57.2958 / 3) * 3;
  const op = on ? Math.round((TFX.gaugeOpMin + (TFX.gaugeOpMax - TFX.gaugeOpMin) * share) * 20) / 20 : 0, aop = on && share >= TFX.gaugeDim ? 1 : 0;
  if (sd !== tgSide) { tgSide = sd; tgFloor.setAttribute('transform', `rotate(${sd})`); }
  if (ar !== tgAr) { tgAr = ar; tgArrow.setAttribute('transform', `rotate(${ar})`); }
  tgOpacity(op); tgArrowOpacity(aop);
}
// b81 S6: wind level and brightness follow the speed share; a swoosh when a rival comes alongside or a tall prop passes close
// beside (the camera grid's prop columns, checked at the kart's height on each side). Audio values written only on change.
function drawWind(p, dt) {
  if (!soundReady) return;
  if (windGain) {
    const v = +(SFX.windVol * spdS * Math.sqrt(spdS)).toFixed(3), f = Math.round(SFX.windLo + (SFX.windHi - SFX.windLo) * spdS);
    if (v !== windV) { windV = v; windGain.gain.setTargetAtTime(v, actx.currentTime, 0.08); }
    if (Math.abs(f - windF) > 20) { windF = f; windFilt.frequency.setTargetAtTime(f, actx.currentTime, 0.08); }
  }
  if (!SFX.swoosh || dt <= 0 || spdS < 0.3) return;
  swooshT = Math.max(0, swooshT - dt); let fire = false;
  for (let i = 0; i < race.karts.length && i < passNear.length; i++) {
    if (i === race.player) continue; const k = race.karts[i], d = Math.hypot(k.p[0] - p.p[0], k.p[1] - p.p[1], k.p[2] - p.p[2]);
    if (!passNear[i] && d < SFX.passR) { passNear[i] = 1; fire = true; } else if (passNear[i] && d > SFX.passR * 1.6) passNear[i] = 0;
  }
  if (CAMG) {
    const h = SFX.propH, a = camBlocked(CAMG, sprO.x + sprL.x * SFX.propSide + sprN.x * h, sprO.y + sprL.y * SFX.propSide + sprN.y * h, sprO.z + sprL.z * SFX.propSide + sprN.z * h) ||
      camBlocked(CAMG, sprO.x - sprL.x * SFX.propSide + sprN.x * h, sprO.y - sprL.y * SFX.propSide + sprN.y * h, sprO.z - sprL.z * SFX.propSide + sprN.z * h);
    if (a && !propNear) fire = true; propNear = a;
  }
  if (fire && swooshT <= 0) { play('swoosh'); swooshT = SFX.swooshGap; swooshN++; }
}
// FRAME-END
const kE = new THREE.Vector3(), kE2 = new THREE.Vector3(), kidM = new THREE.Matrix4(), kidS = new THREE.Matrix4(), kidQ = new THREE.Quaternion(), kUp = new THREE.Vector3(), kH = new THREE.Vector3(0, 0, -1), kV = new THREE.Vector3(), kX = new THREE.Vector3(), kP = new THREE.Vector3();
const SPOT = KS.spot.on && Q.get('kidspot') !== '0', spotCam = new Float32Array(9);
let kidAz = 0, spotN = 0, spotCover = 0, spotAhead = 0;
let KID_KEEP = !!KS.keep, kidRest = false, kidTell = false, kidE = 0, kidIn = false, kidInk = true, kidUp = true, kidOff = false;
let kidVisRT = null;
// b79k/b79f (owner 2026-12-16: "the kid must be outside the globe", "whenever kid appear the frame rate not to spike", "it
// must not look unnatural"): the Kid is drawn in the race's one pass with ordinary depth, outside the glass: the floor
// edge hides his lower part, props, karts, glass and snow in front of him cover him, and props fade where they cross his
// face (KS.fade, below). His felt shader needs no lights; his eyes read a baked picture of their two lights (kid3d.js).
// Was: a second scene drawn after the race with its own lights (2.3-4.4 ms CPU per Kid frame, run 79), then a stencil
// mask that kept props off him (b79k-b79v: he read as inside the globe; removed in the clean-up).
// The props that fade: every material in the scene except the Kid's, the karts' (and their shadows, ribbons and speed
// lines), sprites, the glass and the snow. Collected once from the scene before his first appearance (everything is
// built by then; restart keeps the same materials).
const PROP_MATS = [];
function collectProps() {
  PROP_MATS.length = 0;
  const kartRoots = new Set(kartObjs.map((k) => k.g));
  const isKart = (o) => { for (let p = o; p; p = p.parent) if (kartRoots.has(p)) return true; return o === shadows; };
  scene.traverse((o) => { if (!(o.isMesh || o.isInstancedMesh) || o.isSprite) return; if (KID && (KID.root === o || KID.drawn.includes(o))) return;
    if (o === glass || (roomThings && o.material === roomThings.mat) || o === streaks || o === pileMesh || (kidGlass && o === kidGlass.rim) || (kidGlow && o === kidGlow.mesh) || (ceilRoad && ceilRoad.meshes.includes(o)) || isKart(o)) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m !== ribMat && !PROP_MATS.includes(m)) PROP_MATS.push(m); });
}
// b79f: props that cross his face fade there (KS.fade): a screen ellipse around his eyes, set each frame from where his
// eyes project; inside it a prop keeps a share of itself (kfKeep at the centre, all at the rim).
// Injected once into every prop material (the same list as above); no extra draw, no stencil, no blending
const KFU = { kfC: { value: new THREE.Vector2() }, kfR: { value: new THREE.Vector3(1, 1, 1) }, kfOn: { value: 0 }, kfKeep: { value: KS.fade ? KS.fade.keep : 1 }, kfAbove: { value: KS.fade ? KS.fade.above : 0 } };
// the vertex part passes each point's world height (kfWy); a pixel fades only above `above` (floor and road stay solid)
const KF_VS = '#include <project_vertex>\n  { vec4 kfP = vec4(transformed, 1.0);\n  #ifdef USE_INSTANCING\n  kfP = instanceMatrix * kfP;\n  #endif\n  kfWy = (modelMatrix * kfP).y; }\n';
// b94: smooth, not speckled: the share goes out as alpha and the 4x edge smoothing turns it into covered samples (alpha to
// coverage), so a prop over his face is evenly see-through; no blending, no sorting, no extra draw (owner 12-24 "not clear")
const KF_HEAD = 'uniform vec2 kfC; uniform vec3 kfR; uniform float kfOn, kfKeep, kfAbove; varying float kfWy;\nvoid main() {\n  float kfA = 1.0; if (kfOn > 0.5 && kfWy > kfAbove) { vec2 kd = (gl_FragCoord.xy - kfC) / vec2(kfR.x, gl_FragCoord.y > kfC.y ? kfR.y : kfR.z); kfA = mix(kfKeep, 1.0, smoothstep(0.45, 1.0, dot(kd, kd))); }\n';
function addFade(m) {
  if (m.userData.kidFade) return; m.userData.kidFade = true;
  // already see-through materials (the shop shell, glows) keep their own alpha
  if (m.transparent) return; m.alphaToCoverage = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); Object.assign(sh.uniforms, KFU); let f = sh.fragmentShader.replace('void main() {', KF_HEAD); const z = f.lastIndexOf('}'); sh.fragmentShader = f.slice(0, z) + '  if (kfA <= 0.0) discard; gl_FragColor.a = kfA;\n}' + f.slice(z + 1); sh.vertexShader = 'varying float kfWy;\n' + sh.vertexShader.replace('#include <project_vertex>', KF_VS); };
  const pk = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => pk() + '|kidfade'; m.needsUpdate = true;
}
const kfA = new THREE.Vector3(), kfB = new THREE.Vector3(), kfD = new THREE.Vector3(), kfS = new THREE.Vector2();
// FRAME-START (only while he shows)
function placeFade() {
  kfA.set(0, kidEye.y, kidEye.z).applyMatrix4(kidM).project(camera); kfB.copy(kidEye).applyMatrix4(kidM).project(camera); renderer.getDrawingBufferSize(kfS);
  const cx = (kfA.x * 0.5 + 0.5) * kfS.x, cy = (kfA.y * 0.5 + 0.5) * kfS.y, d1 = Math.hypot((kfB.x - kfA.x) * 0.5 * kfS.x, (kfB.y - kfA.y) * 0.5 * kfS.y);
  // b97: sized by the eye further out on screen (a turned head: the near eye is bigger and further out; it was sized by
  // one fixed eye, so on nye the near eye's outer edge stood outside the fade: kid_cover_nye held 0.44, line 0.40)
  kfD.set(-kidEye.x, kidEye.y, kidEye.z).applyMatrix4(kidM).project(camera);
  const d = Math.max(d1, Math.hypot((kfD.x - kfA.x) * 0.5 * kfS.x, (kfD.y - kfA.y) * 0.5 * kfS.y)) || 1;
  // b89: the ellipse reaches up and down by the eyes' screen offset too, so a tilted head keeps both eyes inside it
  // (cause: suite-b86final kid_cover 41-81% on 4 globes = the b86 snow banks below his tilted face, under the lower eye
  // and outside ryDown; level eyes: kdy 0, unchanged)
  const kdy = Math.max(Math.abs(kfB.y - kfA.y), Math.abs(kfD.y - kfA.y)) * 0.5 * kfS.y;
  KFU.kfC.value.set(cx, cy); KFU.kfR.value.set(d * KS.fade.rx, d * KS.fade.ry + kdy, d * KS.fade.ryDown + kdy); KFU.kfOn.value = kfA.z < 1 ? 1 : 0;
}
// FRAME-END
function setupFade() {
  collectProps();
  // installed whenever KS.fade exists; `on` only decides whether play turns it on (placeFade), so kidfade=0 keeps the
  // test hook's floor-only render working (b79e: suite run 4 mutation saw 0 of 8 with the shader not installed)
  if (KS.fade) for (const m of PROP_MATS) addFade(m);
}
const kidQPose = { gx: 0, gy: 0, lid: 0, low: 0, reach: 0, grip: 0, roll: 0, sx: 0, sy: 0 };

// ---------- race, physics (Jolt), gates ----------
const JOLT = await initJolt().catch((e) => { hud0('Physics could not load: ' + e.message); throw e; });
let BOXES = {};
try { BOXES = await (await fetch('assets/colliders.json')).json(); } catch (e) { console.error('prop colliders failed: ' + e.message); }
// b72: prop height grid for the camera's spring arm (tools/camgrid.py): this globe's lowest and highest prop surface per cell, mm
let CAMG = null;
// test only: camarm=0 runs the old free camera (the mutation run of tests/camera_props_test.py)
if (R.camArm && Q.get('camarm') !== '0') try {
  const cg = await (await fetch('assets/camgrid.json')).json(), g = cg.globes[TRACK];
  const unz = async (b64) => new Uint16Array(await new Response(new Blob([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (g) CAMG = { cell: cg.cell, n: cg.n, low: await unz(g.low), top: await unz(g.top) };
} catch (e) { console.error('camera grid failed: ' + e.message); }
// b120: the shadow picture: every grid cell a prop reaches down to the floor in, softened by two box blurs
if (PSH.on && CAMG && Q.get('propshade') !== '0') {
  const n = CAMG.n, sp = PSH.spread; let a = new Float32Array(n * n), b = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) a[i] = CAMG.top[i] && CAMG.low[i] / 1000 < PSH.low ? 1 : 0;
  for (let pass = 0; pass < 4; pass++) { const st = pass % 2 ? n : 1; for (let i = 0; i < n * n; i++) { let t = 0; const k = st === 1 ? i % n : i / n | 0; for (let d = -sp; d <= sp; d++) if (k + d >= 0 && k + d < n) t += a[i + d * st]; b[i] = t / (2 * sp + 1); } [a, b] = [b, a]; }
  const px = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) px[i] = Math.round(a[i] * 255);
  const tx = new THREE.DataTexture(px, n, n, THREE.RedFormat); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.unpackAlignment = 1; tx.needsUpdate = true; shadeU.value.dispose(); shadeU.value = tx;
}
function newRace() { const r = createDomeRace({ track: TRACK, seed: Q.has('seed') ? +Q.get('seed') : (Date.now() & 0xffff) + 1, roster: roster(), kidPlay: Q.get('kidplay') !== '0', perks: Q.get('perks') !== '0', snowRoad: Q.get('snowroad') !== '0', setPiece: Q.get('setpiece') !== '0' }); r.phys = createDomePhysics(JOLT, r, BOXES[TRACK], RSET ? { cfg: RL, set: RSET } : null); return r; }
let race = newRace();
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
for (const o of [gateInst, nextGate]) { o.matrixAutoUpdate = false; scene.add(o); }
// b52: props border the route where the globe has a set; then the painted line and gate bars stay hidden
const border = createBorder(scene, race, TRACK, SFX);
// b86 road strip and snow banks (one draw each for the shown layout); ROAD_SNOW.on false = off
const roadSnow = createRoadSnow(scene, race, TRACK);
// b91: the stretch of road the Kid watches
const kidGlow = createKidGlow(scene, race);
// b97: the ceiling track of a Globe Shake
const ceilRoad = createCeilRoad(scene, race, TRACK);
// b92: halos on the lit parts and glints on the snow banks
// b103 Snow Village's toy train
const train = race.train ? createTrainArt(scene, globe, race, Object.values(IN_MAT)) : null; let trainTold = false;
// b104 Lunar New Year's dragon fire
const fire = race.fire ? createFireArt(scene, race) : null;
// b105 New Year's fireworks
const works = race.fireworks ? createWorksArt(scene, race) : null;
// b107 Halloween's ghosts: they turn the scene's two lights down (glowing things and the karts keep their light)
const ghosts = race.ghosts ? createGhostArt(scene, race, [sky, sun]) : null;
// b108 the ice palace's sheets of bare ice
const iceArt = race.route.iceK ? createIceArt(scene, race) : null; let iceTold = false, sliding = false;
// b109 the workshop's conveyor belts
const belts = race.belts ? createBeltArt(scene, race) : null; let beltTold = false;
// b110 Valentine's chocolate puddles (and the chocolate on the screen), Easter's giant eggs
const puddles = race.puddles ? createPuddleArt(scene, race) : null, splatEl = $('splat'); let splatT = 0, splatOn = 0, pudTold = false;
function setSplat(o) { if (o !== splatOn) { splatOn = o; splatEl.style.opacity = o; } }
const eggs = race.eggs ? createEggArt(scene) : null;
// b117: flames on karts the dragon or a firework caught; the pill the first time the player leaves the road
const burn = race.fire || race.fireworks ? createBurnArt(scene, race.karts.length, race.fire ? SET_PIECE.fire.colours : SET_PIECE.fireworks.colours) : null; let offTold = false, offT = 0;
// the set-piece whose words a caught or lucky player reads
const PIECE = race.eggs ? SET_PIECE.eggs : race.ghosts ? SET_PIECE.ghosts : race.fireworks ? SET_PIECE.fireworks : SET_PIECE.fire;
const sparkle = Q.get('sparkle') === '0' ? null : createSparkle(globe, glowMeshes, race, innerHeight * pixelRatio, [1, 1, 1]);
if (sparkle) addEventListener('resize', () => { sparkle.vh.value = innerHeight * pixelRatio; });
if (roadSnow && sfInstall) for (const m of roadSnow.mats) sfInstall(m, SFX.floorTop + ROAD_SNOW.bank.h);
const M4 = new THREE.Matrix4(), P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), F = new THREE.Vector3(), Lf = new THREE.Vector3(), Up = new THREE.Vector3();
// b119: the crossing of a figure eight
const crossArt = race.route.cross2 && race.route.cross2.length > 1 ? createCrossArt(scene, race) : null; let crossTold = false;
// b118: the map of the road in the race
const raceMap = RM.on && Q.get('map') !== '0' ? createRaceMap($('map'), race, TRACK, race.karts.map((k) => (DRIVERS.find((d) => d.id === k.driver) || DRIVERS[0]).colour)) : null;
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
  lines.A.visible = !border && race.layout === 'A'; lines.B.visible = !border && race.layout === 'B'; gateInst.visible = !border;
}
buildGates();

// b53 snow currents (plain shapes): a faint ribbon through the air, a flat ring at its start, pickups along it (b75f: small
// flashing arrows pointing along the ride, owner 10:06; they were snowflakes).
// Built once for both layouts; the shown layout's set is visible; the player's taken flakes hide during the ride
const curMat = new THREE.MeshBasicMaterial({ color: G.curColour, transparent: true, opacity: G.curOpacity, depthWrite: false, side: THREE.DoubleSide });
const curRingMat = new THREE.MeshBasicMaterial({ color: G.curRingColour, polygonOffset: true, polygonOffsetFactor: -4 });
const curSets = { A: [], B: [] }, flakeMats = { A: [], B: [] }, ringObjs = { A: [], B: [] };
const flakeGeo = (() => { const A = G.curArrow, L = A.len, W = A.wide, sh = new THREE.Shape();
  sh.moveTo(0, L / 2); sh.lineTo(W / 2, -L / 2); sh.lineTo(0, -L / 6); sh.lineTo(-W / 2, -L / 2); sh.closePath();
  // flat chevron pointing +y, laid along +z (the ride's direction in the pickup's frame), its tip tilted up
  return new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2).rotateX(-A.tilt); })();
flakeGeo.computeBoundingSphere(); flakeGeo.boundingSphere.center.set(0, TC.domeLift, 0); flakeGeo.boundingSphere.radius = TC.globeR * 1.2;
const flakeInst = new THREE.InstancedMesh(flakeGeo, new THREE.MeshBasicMaterial({ color: G.curArrow.colours[0], side: THREE.DoubleSide, toneMapped: false }), 2 * G.curFlakes);
const arrowCols = G.curArrow.colours.map((c) => new THREE.Color(c)); let arrowLit = -1;
// the arrows flash: the colour is written only when it flips
function drawArrows(now) { const lit = Math.floor(now * 0.001 * G.curArrow.rate * 2) % 2; if (lit !== arrowLit) { arrowLit = lit; flakeInst.material.color.copy(arrowCols[lit]); } }
flakeInst.matrixAutoUpdate = false; flakeInst.count = 0; scene.add(flakeInst);
for (const lay of ['A', 'B']) {
  const rt = race.routes[lay];
  for (const c of rt.currents) {
    const pts = []; for (let q = 0; q <= G.curSamples; q++) pts.push(new THREE.Vector3(c.pts[q * 3], c.pts[q * 3 + 1], c.pts[q * 3 + 2]));
    // b64: each ring and ribbon has its own material (shut, countdown, open), written only when its state changes
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), G.curSamples, G.curHalfW * 0.6, 8, false), G.ringTimerOn ? curMat.clone() : curMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(G.curEntryR * 0.8, 0.0008, 6, 24), G.ringTimerOn ? curRingMat.clone() : curRingMat);
    ringObjs[lay].push({ c: ringObjs[lay].length, ring, tube, st: -1 });
    flatMatrix(rt, c.i, M4); ring.matrix.makeRotationX(-Math.PI / 2).premultiply(M4);
    for (const o of [tube, ring]) { o.matrixAutoUpdate = false; o.visible = false; scene.add(o); }
    curSets[lay].push(tube, ring);
    // pickup matrices: on the ribbon at its share of the length, offset across it, pointing along it (same frame as the ride)
    for (let f = 0; f < c.fu.length; f++) {
      const want = c.fu[f] * c.P; let q = 0; while (q < G.curSamples - 1 && c.cum[q + 1] < want) q++;
      const a = q * 3; T.set(c.pts[a + 3] - c.pts[a], c.pts[a + 4] - c.pts[a + 1], c.pts[a + 5] - c.pts[a + 2]).normalize();
      N.set(c.n0[0], c.n0[1], c.n0[2]).lerp(B.set(c.n1[0], c.n1[1], c.n1[2]), c.fu[f]); N.addScaledVector(T, -N.dot(T)).normalize();
      Lf.crossVectors(N, T); P.set(c.pts[a], c.pts[a + 1], c.pts[a + 2]).addScaledVector(Lf, c.fo[f]);
      flakeMats[lay].push(new THREE.Matrix4().makeBasis(Lf, N, T).setPosition(P));
    }
  }
}
const ZERO4 = new THREE.Matrix4().makeScale(0, 0, 0);
// slope share of a full tilt (gravity x sin of the largest tilt)
const HILL_SIN = Math.sin(G.tiltMax * Math.PI / 180);
// b64 ring timer look: 0 shut (dim), 1 countdown lit, 2 countdown dark (blinks ringBlink a second), 3 open (bright)
const RING_OPEN = new THREE.Color(G.curRingColour), RING_SHUT = new THREE.Color(G.ringShutColour);
function drawRings() {
  if (!G.ringTimerOn) return;
  const os = ringObjs[race.layout];
  for (let j = 0; j < os.length; j++) {
    const o = os[j], u = ringOpenIn(race, o.c);
    const st = u <= 0 ? 3 : u > G.ringTell ? 0 : Math.floor(u * G.ringBlink * 2) % 2 ? 2 : 1;
    if (st === o.st) continue; o.st = st;
    const lit = st === 3 || st === 1, rm = o.ring.material, tm = o.tube.material;
    rm.color.copy(lit ? RING_OPEN : RING_SHUT); rm.transparent = !lit; rm.opacity = lit ? 1 : G.ringShutOpacity; rm.needsUpdate = true;
    tm.opacity = st === 3 ? G.curOpacity : st === 1 ? G.curOpacity * 0.6 : G.curShutOpacity;
  }
}
// b53 move texts, made once: grip with how wound up the tyres are (tenths)
const GRIP_TXT = [];
for (let i = 0; i <= 10; i++) GRIP_TXT.push(i ? 'GRIP ' + '|'.repeat(i) : 'GRIP');
let curKey = -1;
// shown layout and the player's taken flakes: written only when they change
function drawCurrents() {
  const p = race.karts[race.player], riding = p.hop, key = (race.layout === 'A' ? 0 : 100000) + (riding ? (p.hopCur + 1) * 1000 + p.flakeMask : 0);
  if (key === curKey) return; curKey = key;
  for (const lay of ['A', 'B']) for (let j = 0; j < curSets[lay].length; j++) curSets[lay][j].visible = lay === race.layout;
  const ms = flakeMats[race.layout];
  for (let j = 0; j < ms.length; j++) { const c = Math.floor(j / G.curFlakes), f = j % G.curFlakes; flakeInst.setMatrixAt(j, riding && c === p.hopCur && (p.flakeMask & (1 << f)) ? ZERO4 : ms[j]); }
  flakeInst.count = ms.length; flakeInst.instanceMatrix.needsUpdate = true;
}

// ---------- karts: the approved riders in their vehicles (kart_art.js), built once; a restart only resets them ----------
const ART = await loadKartArt(renderer);
// b75e: the "YOU" marker over the player's kart at the start (R.you): drawn once into a texture at load; a sprite that
// keeps its size on screen and draws over everything
const youCv = document.createElement('canvas'); youCv.width = 256; youCv.height = 160;
{ const c = youCv.getContext('2d'); c.font = '900 84px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = '#1c120c'; c.fillStyle = R.you.colour;
  c.strokeText(RT.you, 128, 52); c.fillText(RT.you, 128, 52);
  c.beginPath(); c.moveTo(98, 104); c.lineTo(158, 104); c.lineTo(128, 148); c.closePath(); c.stroke(); c.fill(); }
const youTex = new THREE.CanvasTexture(youCv); youTex.colorSpace = THREE.SRGBColorSpace;
const youSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: youTex, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true }));
youSpr.scale.set(R.you.size * 1.6, R.you.size, 1); youSpr.renderOrder = 10; youSpr.matrixAutoUpdate = false; youSpr.visible = R.you.on; scene.add(youSpr);
const kartObjs = [];
// b77 (owner 16:02 "do it"): slingshot ribbons, one per kart, made once and kept (pooled): a strip of SR.points pairs of
// vertices whose head follows the kart while its slingshot holds; the tail shrinks away after. Idle ribbons leave the scene.
// The rider's colour, its opacity fading to 0 along the strip (b77 sample: additive washed out on the sand and read as a
// painted line). Bounds cover the whole globe (never unculled).
const SR = G.slingRibbon, ribMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
const ribs = [];
for (let i = 0; i < 8; i++) {
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(SR.points * 12), 3), col = new THREE.BufferAttribute(new Float32Array(SR.points * 16), 4), idx = [];
  pos.setUsage(THREE.DynamicDrawUsage); col.setUsage(THREE.DynamicDrawUsage);
  // two strips: vertices 4 per point (left ribbon's two edges, then the right ribbon's)
  for (let j = 0; j < SR.points - 1; j++) for (const o of [0, 2]) { const a = 4 * j + o; idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
  geo.setAttribute('position', pos); geo.setAttribute('color', col); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, TC.domeLift, 0), TC.globeR * 2);
  const mesh = new THREE.Mesh(geo, ribMat); mesh.matrixAutoUpdate = false; mesh.renderOrder = 2;
  // pts: ring of points (x, y, z, side x, y, z, normal x, y, z), head = newest; n = points in use; cut = tail points owed
  ribs.push({ mesh, pos, col, pts: new Float32Array(SR.points * 9), head: 0, n: 0, cut: 0, on: false, c: new THREE.Color() });
}
function ribbonReset() { for (const r of ribs) { r.n = 0; r.cut = 0; r.on = false; r.mesh.removeFromParent(); } }
// b77: the white knock flash on the player's kart, one glow card made once (radial texture drawn once)
const KFL = G.knockFlash, flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const flashSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: KFL.colour, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
flashSpr.scale.setScalar(KFL.size); flashSpr.renderOrder = 3;
let flashT = 0, hitStopT = 0, hitStopN = 0, flashN = 0, ribbonMax = 0, heldFrames = 0, ribbonLead = 0;
// soft contact shadows: one instanced draw for all karts
const shadowGeo = new THREE.PlaneGeometry(R.kartHalfW * 2 * KA.shadowW, R.kartHalfL * 2 * KA.shadowL).rotateX(-Math.PI / 2);
shadowGeo.computeBoundingSphere(); shadowGeo.boundingSphere.center.set(0, TC.domeLift, 0); shadowGeo.boundingSphere.radius = TC.globeR * 1.2;
const shadows = new THREE.InstancedMesh(shadowGeo, ART.shadowMat, 8); shadows.matrixAutoUpdate = false; shadows.renderOrder = 1; scene.add(shadows);
function makeKarts() {
  if (kartObjs.length !== race.karts.length) {
    for (const o of kartObjs) scene.remove(o.g);
    kartObjs.length = 0;
    for (const k of race.karts) { const g = ART.makeKart(k.driver, k.vehicle, k === race.karts[race.player]); scene.add(g); kartObjs.push({ g, far: null, pp: new THREE.Vector3(), pf: new THREE.Vector3() }); }
  }
  // kept, not rebuilt: reset what a rebuild used to reset (interpolation start, visibility)
  for (let i = 0; i < race.karts.length; i++) { const k = race.karts[i], o = kartObjs[i]; o.pp.set(k.p[0], k.p[1], k.p[2]); o.pf.set(k.f[0], k.f[1], k.f[2]); o.g.visible = true; }
  shadows.count = race.karts.length;
  // b77: ribbons and the flash are kept across races: reset them (points, tail, scene membership) and set rider colours
  ribbonReset(); for (let i = 0; i < race.karts.length; i++) ribs[i].c.set((DRIVERS.find((d) => d.id === race.karts[i].driver) || {}).colour || '#ffd23f');
  flashT = 0; hitStopT = 0; flashSpr.removeFromParent();
}
makeKarts();

// ---------- sound (b49): the owner's song for this globe, effects rendered once into buffers, one-shot sources ----------
// Every warning and gameplay sound has a 1-4 kHz layer (heard on laptop speakers). One mix: master, music, effects.
let sndAir = false, sndSurf = false, sndHits = 0, sndFin = false;
let voiceBus = null, voiceSrc = null, voiceCount = 0;
let actx = null, master = null, sfxBus = null, musicBus = null, music = null, soundReady = false;
// b81 S6: the wind loop (built once in initSound) and the last values written to it (written only when they change)
let windGain = null, windFilt = null, windV = -1, windF = -1, swooshT = 0, swooshN = 0;
const passNear = new Uint8Array(8); let propNear = false;
let musicOn = true; try { musicOn = localStorage.getItem('gsgp_music') !== 'off'; } catch (e) { /* storage blocked: music on */ }
const SND = {};
async function renderSound(dur, fn) { const oc = new OfflineAudioContext(1, Math.ceil(44100 * dur), 44100); fn(oc); return oc.startRendering(); }
function tone(oc, f, t0, len, vol, type, f1) {
  const o = oc.createOscillator(), g = oc.createGain(); o.type = type || 'square'; o.frequency.setValueAtTime(f, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + len);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.01, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  o.connect(g).connect(oc.destination); o.start(t0); o.stop(t0 + len);
}
function noise(oc, t0, len, vol, type, f0, f1, q) {
  const n = Math.ceil(44100 * len), buf = oc.createBuffer(1, n, 44100), d = buf.getChannelData(0); let sd = 7;
  for (let i = 0; i < n; i++) { sd = (sd * 16807) % 2147483647; d[i] = sd / 1073741823.5 - 1; }
  const src = oc.createBufferSource(), fl = oc.createBiquadFilter(), g = oc.createGain(); src.buffer = buf; fl.type = type; fl.Q.value = q || 1;
  fl.frequency.setValueAtTime(f0, t0); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t0 + len);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.03, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  src.connect(fl).connect(g).connect(oc.destination); src.start(t0);
}
const bell = (oc, f, t0, len, vol) => { tone(oc, f, t0, len, vol, 'sine'); tone(oc, f * 2.76, t0, len * 0.5, vol * 0.35, 'sine'); tone(oc, f * 5.4, t0, len * 0.25, vol * 0.15, 'sine'); };
// b61 (owner 2026-12-13: "audio gone"): phones allow sound only inside the tap itself (and count a touch on its release),
// so the context, the song element and its play() start before any await, and every later tap or key retries them until
// they run. iPhones: the audio session is set to playback so the silent switch does not mute the game.
async function initSound() {
  if (actx) { audioRetry(); return; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not offered: ignore */ }
  actx = new AudioContext(); master = actx.createGain(); master.gain.value = SOUND.master; master.connect(actx.destination);
  sfxBus = actx.createGain(); sfxBus.gain.value = SOUND.effects; sfxBus.connect(master);
  musicBus = actx.createGain(); musicBus.gain.value = musicOn ? SOUND.music : 0; musicBus.connect(master);
  // the owner's song for this globe (claude/SOUNDTRACK.md); globes without their own song yet play the title song
  music = new Audio('assets/music/' + (SOUND.songs[TRACK] || SOUND.songs.title) + '.mp3'); music.loop = true; music.preload = 'auto';
  // b66b: per-song level (race_config SOUND.songGain), one gain node made here once
  const songLevel = actx.createGain(); songLevel.gain.value = SOUND.songGain[TRACK] || 1; songLevel.connect(musicBus);
  actx.createMediaElementSource(music).connect(songLevel);
  audioRetry();
  const B = await Promise.all([
    renderSound(0.18, (oc) => { tone(oc, 880, 0, 0.16, 0.25); tone(oc, 1760, 0, 0.1, 0.1, 'sine'); }),
    renderSound(0.6, (oc) => { for (const f of [1047, 1319, 1568]) tone(oc, f, 0, 0.55, 0.14, 'square'); tone(oc, 2093, 0, 0.3, 0.1, 'sine'); }),
    renderSound(0.22, (oc) => { tone(oc, 1500, 0, 0.08, 0.16, 'sine'); tone(oc, 2200, 0.09, 0.1, 0.16, 'sine'); }),
    renderSound(0.4, (oc) => { noise(oc, 0, 0.35, 0.35, 'bandpass', 900, 2200, 1.2); tone(oc, 260, 0, 0.2, 0.3, 'triangle', 140); tone(oc, 1800, 0.05, 0.1, 0.12, 'sine'); }),
    renderSound(0.9, (oc) => { tone(oc, 190, 0, 0.85, 0.22, 'sawtooth', 110); noise(oc, 0, 0.8, 0.12, 'bandpass', 2500, 1500, 6); }),
    renderSound(0.7, (oc) => { bell(oc, 1320, 0, 0.6, 0.16); bell(oc, 1980, 0.07, 0.6, 0.12); }),
    renderSound(0.7, (oc) => { noise(oc, 0, 0.65, 0.5, 'bandpass', 500, 3200, 2); tone(oc, 1200, 0, 0.3, 0.06, 'sine', 2400); }),
    renderSound(0.35, (oc) => { tone(oc, 220, 0, 0.3, 0.35, 'sine', 880); tone(oc, 2000, 0, 0.04, 0.15, 'square'); }),
    renderSound(0.3, (oc) => { tone(oc, 90, 0, 0.25, 0.5, 'sine', 45); noise(oc, 0, 0.12, 0.3, 'lowpass', 2500, 400); }),
    renderSound(0.2, (oc) => { tone(oc, 210, 0, 0.12, 0.35, 'triangle', 120); noise(oc, 0, 0.09, 0.35, 'bandpass', 1600, 900, 2); }),
    renderSound(0.8, (oc) => { tone(oc, 1800, 0, 0.75, 0.16, 'sine', 380); noise(oc, 0.3, 0.4, 0.1, 'lowpass', 1200, 300); }),
    renderSound(1.8, (oc) => { tone(oc, 50, 0, 1.7, 0.45, 'sawtooth', 38); noise(oc, 0, 1.6, 0.25, 'lowpass', 300, 120); for (let i = 0; i < 12; i++) bell(oc, 2200 + (i * 613) % 1800, i * 0.13, 0.25, 0.08); }),
    renderSound(1.6, (oc) => { [523, 659, 784, 1047].forEach((f, i) => tone(oc, f, i * 0.12, 0.5 + i * 0.2, 0.15, 'square')); bell(oc, 2093, 0.48, 1.0, 0.14); }),
  ]);
  ['beep', 'go', 'eyes', 'hand', 'tilt', 'gate', 'surf', 'hop', 'land', 'bump', 'fall', 'shake', 'finish'].forEach((n, i) => { SND[n] = B[i]; });
  // b81 S6 (owner 2026-12-20 00:46): wind that rises with speed (one looped noise buffer rendered once, a low-pass and a gain
  // moved by drawWind) and a pass-by swoosh (one buffer, played like the other effects). Wind replaces no engine sound (b75f).
  if (SFX.wind) {
    const wb = await renderSound(2, (oc) => { const n = Math.ceil(44100 * 2), b = oc.createBuffer(1, n, 44100), d = b.getChannelData(0); let sd = 5, lp = 0;
      for (let i = 0; i < n; i++) { sd = (sd * 16807) % 2147483647; lp += (sd / 1073741823.5 - 1 - lp) * 0.35; d[i] = lp * 1.6; }
      // the loop seam: the last 0.1 s crossfades into the first (no click when it wraps)
      const x = 4410; for (let i = 0; i < x; i++) { const t = i / x; d[n - x + i] = d[n - x + i] * (1 - t) + d[i] * t; }
      const src = oc.createBufferSource(); src.buffer = b; src.connect(oc.destination); src.start(0); });
    const ws = actx.createBufferSource(); ws.buffer = wb; ws.loop = true; ws.loopEnd = 2 - 0.1;
    windFilt = actx.createBiquadFilter(); windFilt.type = 'lowpass'; windFilt.frequency.value = SFX.windLo; windGain = actx.createGain(); windGain.gain.value = 0;
    ws.connect(windFilt).connect(windGain).connect(sfxBus); ws.start();
  }
  if (fire) {
    const W = SET_PIECE.fire;
    SND.huff = await renderSound(1.1, (oc) => { noise(oc, 0, 1.05, 0.5 * W.huff, 'bandpass', 500, 2400, 1.5); tone(oc, 110, 0.05, 0.9, 0.18 * W.huff, 'sawtooth', 190); });
    SND.roar = await renderSound(1.9, (oc) => { noise(oc, 0, 1.8, 0.8 * W.roar, 'lowpass', 1400, 420); noise(oc, 0, 1.6, 0.3 * W.roar, 'bandpass', 2600, 1500, 0.9); tone(oc, 95, 0, 1.2, 0.3 * W.roar, 'sawtooth', 58); });
  }
  if (puddles) {
    const W = SET_PIECE.puddles;
    // a wet slap that drops, and two bubbles after it
    SND.squelch = await renderSound(0.6, (oc) => { noise(oc, 0, 0.16, 0.7 * W.squelch, 'bandpass', 1500, 420, 1.2); tone(oc, 260, 0, 0.18, 0.45 * W.squelch, 'sine', 90); for (const [t0, f] of [[0.2, 620], [0.33, 830]]) tone(oc, f, t0, 0.09, 0.28 * W.squelch, 'sine', f * 1.9); });
  }
  if (eggs) {
    const W = SET_PIECE.eggs;
    // a hollow wooden rumble that wobbles; a crack: snap, then bits
    SND.rumble = await renderSound(2.2, (oc) => { noise(oc, 0, 2.1, 0.45 * W.rumble, 'lowpass', 520, 300); for (let i = 0; i < 11; i++) { tone(oc, 150 + (i % 3) * 22, i * 0.18, 0.13, 0.32 * W.rumble, 'triangle', 105); noise(oc, i * 0.18, 0.05, 0.22 * W.rumble, 'bandpass', 1500 + (i % 4) * 250, 1100, 2.5); } });
    SND.crack = await renderSound(0.7, (oc) => { noise(oc, 0, 0.06, 0.9 * W.crack, 'highpass', 2600, 1600); tone(oc, 900, 0, 0.07, 0.35 * W.crack, 'square', 260); for (let i = 0; i < 7; i++) noise(oc, 0.07 + i * 0.055, 0.04, (0.36 - i * 0.04) * W.crack, 'bandpass', 2400 + (i * 5 % 4) * 600, 2000, 3); });
  }
  if (belts) {
    const W = SET_PIECE.belts;
    // the swap: two bright ticks (warning); a clunk, then the motor winding up
    SND.tick = await renderSound(0.4, (oc) => { for (const t0 of [0, 0.16]) { tone(oc, 1760, t0, 0.09, 0.3 * W.clunk, 'square', 1480); noise(oc, t0, 0.03, 0.3 * W.clunk, 'bandpass', 3000, 2000, 2); } });
    SND.clunk = await renderSound(0.9, (oc) => { tone(oc, 190, 0, 0.16, 0.6 * W.clunk, 'triangle', 90); noise(oc, 0, 0.08, 0.6 * W.clunk, 'bandpass', 1900, 1100, 1.5); tone(oc, 120, 0.1, 0.7, 0.16 * W.clunk, 'sawtooth', 260); noise(oc, 0.1, 0.7, 0.14 * W.clunk, 'bandpass', 1300, 2300, 3); });
  }
  if (iceArt) {
    const W = SET_PIECE.ice;
    // blades on ice: a hiss that falls, with a thin glassy ring over it
    SND.scrape = await renderSound(0.7, (oc) => { noise(oc, 0, 0.6, 0.55 * W.scrape, 'bandpass', 3600, 1700, 1.6); noise(oc, 0.03, 0.4, 0.3 * W.scrape, 'highpass', 5200, 3800); tone(oc, 2093, 0, 0.35, 0.07 * W.scrape, 'sine', 1568); });
  }
  if (ghosts) {
    const W = SET_PIECE.ghosts;
    // a wavering "wooo" that rises and falls (three voices), and a short falling "boo" with breath
    SND.wooo = await renderSound(1.7, (oc) => { for (const [f, v, t0] of [[392, 0.3, 0], [587.3, 0.2, 0.15], [784, 0.14, 0.3]]) { const o = oc.createOscillator(), g = oc.createGain(), l = oc.createOscillator(), lg = oc.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t0); o.frequency.linearRampToValueAtTime(f * 1.5, t0 + 0.6); o.frequency.linearRampToValueAtTime(f * 1.1, t0 + 1.35); l.frequency.value = 6; lg.gain.value = f * 0.025; l.connect(lg).connect(o.frequency); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v * W.wooo, t0 + 0.25); g.gain.linearRampToValueAtTime(0, t0 + 1.35); o.connect(g).connect(oc.destination); o.start(t0); l.start(t0); o.stop(t0 + 1.4); l.stop(t0 + 1.4); } noise(oc, 0, 1.6, 0.16 * W.wooo, 'bandpass', 1200, 2200, 4); });
    SND.boo = await renderSound(0.8, (oc) => { tone(oc, 520, 0, 0.6, 0.45 * W.boo, 'triangle', 240); tone(oc, 1040, 0, 0.45, 0.16 * W.boo, 'sine', 500); noise(oc, 0, 0.5, 0.3 * W.boo, 'bandpass', 2200, 800, 1.5); });
  }
  if (works) {
    const W = SET_PIECE.fireworks;
    // three rockets whizz up, one after the other; a burst: thump, bright crack, crackle
    SND.whizz = await renderSound(1.5, (oc) => { for (const t0 of [0, 0.16, 0.32]) { tone(oc, 700, t0, 0.95, 0.16 * W.whizz, 'sine', 2600); noise(oc, t0, 0.9, 0.3 * W.whizz, 'bandpass', 1500, 4200, 2); } });
    SND.bang = await renderSound(1.1, (oc) => { tone(oc, 150, 0, 0.3, 0.7 * W.bang, 'sine', 48); noise(oc, 0, 0.28, 0.6 * W.bang, 'bandpass', 2600, 900, 0.7); for (let i = 0; i < 12; i++) noise(oc, 0.14 + i * 0.068 + (i * 7 % 5) * 0.006, 0.04, (0.3 - i * 0.02) * W.bang, 'bandpass', 3200 + (i * 5 % 4) * 500, 2600, 3); });
  }
  if (train) {
    const W = SET_PIECE.train;
    // a two-note toy whistle (B5 987.8 Hz and D6 1174.7 Hz with a little breath), twice; and five soft wheel beats
    SND.whistle = await renderSound(1.1, (oc) => { for (const [t0, len] of [[0, 0.28], [0.4, 0.55]]) { for (const [f, v] of [[987.8, 0.3], [1174.7, 0.26], [2349.3, 0.06]]) { const o = oc.createOscillator(), g = oc.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v * W.whistle, t0 + 0.03); g.gain.setValueAtTime(v * W.whistle, t0 + len - 0.06); g.gain.linearRampToValueAtTime(0, t0 + len); o.connect(g).connect(oc.destination); o.start(t0); o.stop(t0 + len); } noise(oc, t0, len, 0.1 * W.whistle, 'bandpass', 2200, 2600, 3); } });
    SND.chug = await renderSound(0.95, (oc) => { for (let i = 0; i < 5; i++) noise(oc, i * 0.17, 0.12, 0.5 * W.chug, 'bandpass', 1400, 700, 1.2); });
  }
  if (SFX.swoosh) SND.swoosh = await renderSound(0.5, (oc) => { noise(oc, 0, 0.45, 0.4 * SFX.swooshVol, 'bandpass', 900, 3000, 1.4); noise(oc, 0.05, 0.35, 0.25 * SFX.swooshVol, 'lowpass', 2500, 500); });
  voiceBus = actx.createGain(); voiceBus.gain.value = SOUND.voice; voiceBus.connect(master);
  await decodeVoices();
  soundReady = true; syncMusic();
}
// b75 (owner 2026-12-15 07:28 "narrator was not speaking"): cause: in a cup race initSound runs at page start (b66),
// before the Kid's voice files arrive, and decoded none (cup race: 0 voices, 3 lines said, 0 started) / removed by: each
// file is decoded once, whichever comes last: the sound start or the file's arrival (called from both) / proof: narrator_test
const voiceDecoding = {};
function decodeVoices() {
  if (!actx) return Promise.resolve();
  return Promise.all(Object.entries(VOICE_RAW).flatMap(([k, list]) => list.map((b, i) => {
    const id = k + '_' + i; if (!b || voiceDecoding[id]) return voiceDecoding[id];
    return (voiceDecoding[id] = actx.decodeAudioData(b).then((buf) => { (VOICE[k] || (VOICE[k] = []))[i] = buf; }).catch((e) => console.error('voice ' + k + ' decode failed: ' + e.message)));
  })));
}
// one Kid line at a time; the music dips under him and comes back after (on the audio clock). Returns its length (s).
function sayVoice(k, i) {
  const buf = soundReady && VOICE[k] && VOICE[k][i]; if (!buf) return 0;
  if (voiceSrc) { try { voiceSrc.stop(); } catch (e) { /* already ended */ } }
  voiceSrc = actx.createBufferSource(); voiceSrc.buffer = buf; voiceSrc.connect(voiceBus); voiceSrc.start(); voiceCount++;
  const t = actx.currentTime, base = musicOn ? SOUND.music : 0, g = musicBus.gain;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(base * SOUND.duck, t, 0.05); g.setTargetAtTime(base, t + buf.duration, 0.2);
  return buf.duration;
}
function play(name) { if (!soundReady || !SND[name]) return; const s = actx.createBufferSource(); s.buffer = SND[name]; s.connect(sfxBus); s.start(); }
// resume the context and start the song if they are not running yet (called in taps, key presses and when sound is ready)
function audioRetry() {
  if (!actx || paused || document.hidden) return;
  if (actx.state !== 'running') actx.resume().catch(() => {});
  if (music && music.paused) music.play().catch(() => {});
}
function syncMusic() { if (!soundReady) return; if (paused || document.hidden) { music.pause(); actx.suspend(); } else { actx.resume(); if (music.paused) music.play().catch(() => {}); } }
function setMusicOn(v) { musicOn = v; try { localStorage.setItem('gsgp_music', v ? 'on' : 'off'); } catch (e) { /* storage blocked */ } if (musicBus) musicBus.gain.value = v ? SOUND.music : 0; $('btnMusic').textContent = 'Music: ' + (v ? 'on' : 'off'); }

// ---------- controls: keyboard and touch (left thumb steers, it drives itself) ----------
// b56: the controls card holds the first race of a visit before the countdown (not in auto, bench or fast runs; hints=0 skips)
// b57 (owner): only on the player's very first race; remembered on this device (hints=1 shows it again)
let hintsSeen = false;
// storage blocked: the card shows, as on a first visit
try { hintsSeen = localStorage.getItem('gsgp.hintsSeen') === '1'; } catch (e) { }
// b75d: true while the race waits for the loading film's first full play (its clock held, like the controls card)
let filmHold = false;
function endFilm() {
  if (endFilm.done) return; endFilm.done = true; filmHold = false; window.__filmEnded = null; hud0(''); last = performance.now();
  const film = $('loadFilm'), out = R.loadFilm.fadeOut; document.body.classList.remove('film');
  film.style.pointerEvents = 'none'; film.style.setProperty('--f', out + 's'); film.classList.remove('on');
  setTimeout(() => { film.pause(); film.removeAttribute('src'); film.load(); film.hidden = true; }, out * 1000 + 50);
  if (hintOpen) $('hints').style.display = 'flex';
}
let hintOpen = R.firstRaceHints && !AUTO && !FAST && Q.get('hints') !== '0' && (!hintsSeen || Q.get('hints') === '1');
function closeHints() { if (!hintOpen) return; hintOpen = false; $('hints').style.display = 'none'; last = performance.now(); try { localStorage.setItem('gsgp.hintsSeen', '1'); } catch (e) { /* storage blocked: shown again next visit */ } }
// b60: first-race skill prompts (TEACH). taught: skills already done on this device (localStorage, try/catch);
// teach=1 teaches again, teach=0 skips; never in auto, bench or fast runs (tests can force it with teach=1)
const TEACH_ON = TCH.on && Q.get('teach') !== '0' && (Q.get('teach') === '1' || (!AUTO && !FAST));
let taught = {}; try { taught = JSON.parse(localStorage.getItem('gsgp.taught') || '{}') || {}; } catch (e) { taught = {}; }
if (Q.get('teach') === '1') taught = {};
// b62: GRIP and BOOST are the two buttons (b74: the retired LEAP button, its key and its prompt are deleted)
const TEACH_SKILLS = ['surf', 'grip'], TEACH_BTN = { surf: 0, grip: 1 };
const teach = { skill: '', t: 0, fl: 0, shownSkill: '', count: { surf: 0, grip: 0 }, doneN: 0 };
// b57 (owner 2026-12-12: phones landscape only): a touch screen taller than wide shows the turn card and the race
// waits; checked on resize and orientation change, not per frame
let portraitBlock = false;
function checkPortrait() { const b = touchMode && innerHeight > innerWidth; if (b !== portraitBlock) { portraitBlock = b; $('rotate').style.display = b ? 'flex' : 'none'; if (!b) last = performance.now(); } }
const keys = {}, input = { steer: 0, go: 0, surf: false, auto: AUTO };
let touchMode = matchMedia('(pointer: coarse)').matches, paused = false, steerTouch = null, steerX0 = 0, steerVal = 0, btnSurf = false, btnGrip = false, tapSurf = false, mouseGrip = false, mouseSurf = false;
if (touchMode) document.body.classList.add('touch');
if (Q.get('from') === 'select' || CUP.length) { $('toSelect').style.display = ''; $('toSelect').href = 'index.html?from=race'; }
// b66: the next globe of the cup keeps the player's driver and vehicle
if (CUP.length && CUP_N < CUP.length - 1) {
  const nx = new URLSearchParams(location.search); nx.set('n', String(CUP_N + 1)); nx.delete('track');
  const a = $('toNext'); a.href = 'race.html?' + nx.toString(); a.style.display = ''; $('toNextBtn').textContent = RT.nextGlobe.replace('{n}', CUP_N + 2).replace('{m}', CUP.length);
}
// b66: arriving from the select scene (or the previous globe) the player has already tapped this site, which Chrome
// lets carry into this page: start the sound now so the countdown is heard; if the browser still says no, the first touch starts it
if (CUP.length) initSound();
addEventListener('keydown', (e) => {
  initSound();
  if (filmHold) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); endFilm(); } return; }
  if (hintOpen) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); closeHints(); } return; }
  if (e.repeat) { if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') { setPaused(!paused); return; }
  if (e.code === 'KeyM') { setMusicOn(!musicOn); return; }
  keys[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
function releaseAll() { for (const k in keys) keys[k] = false; steerTouch = null; steerVal = 0; btnSurf = false; btnGrip = false; mouseGrip = false; mouseSurf = false; $('steerKnob').style.display = 'none'; }
addEventListener('blur', () => { releaseAll(); setPaused(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); setPaused(true); } });
// a touch counts as the player's go-ahead for sound on its release: retry there too (and on clicks)
for (const ev of ['pointerup', 'touchend', 'click']) addEventListener(ev, initSound, true);
addEventListener('pointerdown', (e) => { initSound(); if (e.pointerType === 'touch' && !touchMode) { touchMode = true; document.body.classList.add('touch'); checkPortrait(); } }, true);
const pad = $('steerPad'), knob = $('steerKnob');
pad.addEventListener('pointerdown', (e) => { steerTouch = e.pointerId; steerX0 = e.clientX; knob.style.display = 'block'; knob.style.left = (e.clientX - 32) + 'px'; knob.style.top = (e.clientY - pad.getBoundingClientRect().top - 32) + 'px'; pad.setPointerCapture(e.pointerId); });
pad.addEventListener('pointermove', (e) => { if (e.pointerId === steerTouch) steerVal = Math.max(-1, Math.min(1, -(e.clientX - steerX0) / 60)); });
for (const ev of ['pointerup', 'pointercancel']) pad.addEventListener(ev, (e) => { if (e.pointerId === steerTouch) { steerTouch = null; steerVal = 0; knob.style.display = 'none'; } });
// b54: a tap is latched until the sim has stepped once, so a tap shorter than a frame still counts
for (const [id, set] of [['btnItem', (v) => { btnSurf = v; if (v) tapSurf = true; }], ['btnGrip', (v) => { btnGrip = v; }]]) {
  const b = $(id); b.addEventListener('pointerdown', (e) => { set(true); b.setPointerCapture(e.pointerId); e.preventDefault(); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => set(false));
}
// b117 (owner 2026-12-24 19:58 "for desktop and laptop would mouse be better for grip and boost?"): left button held = GRIP, right button =
// BOOST, anywhere but on a button or card; the keys stay. e.buttons is read on every mouse event, so a release that was missed (the
// pointer left the window) is put right by the next move
function readMouse(e) {
  if (touchMode || !R.mouse) return;
  const g = !!(e.buttons & 1), s = !!(e.buttons & 2); if (e.type === 'mousedown' && e.target.closest && e.target.closest('button, a, .card')) return;
  if (e.type === 'mousemove') { if (!g) mouseGrip = false; if (!s) mouseSurf = false; return; }
  if (s && !mouseSurf) tapSurf = true; mouseGrip = g && (mouseGrip || e.button === 0); mouseSurf = s && (mouseSurf || e.button === 2);
}
for (const ev of ['mousedown', 'mouseup', 'mousemove']) addEventListener(ev, readMouse);
addEventListener('contextmenu', (e) => { if (!touchMode && R.mouse) e.preventDefault(); });
$('btnPause').addEventListener('click', () => setPaused(!paused));
$('btnResume').addEventListener('click', () => setPaused(false));
$('btnGo').addEventListener('click', closeHints);
$('btnMusic').addEventListener('click', () => setMusicOn(!musicOn)); setMusicOn(musicOn);
// b79f: the props that fade where they cross the Kid's face (karts and track pieces exist by now)
setupFade();
$('btnRestart2').addEventListener('click', () => { setPaused(false); restart(); });
$('btnAgain').addEventListener('click', () => restart());
function setPaused(v) { if (race.phase === 'done' && v) return; paused = v; $('pausecard').style.display = v ? 'flex' : 'none'; if (!v) last = performance.now(); syncMusic(); }

// ---------- HUD, the Kid's tells and the narrator placeholder (DOM written only on change) ----------
const hud = { teach: $('teach'), teachKey: $('teachKey'), teachWhy: $('teachWhy'), place: $('place'), lap: $('lap'), clock: $('clock'), item: $('item'), call: $('call'), big: $('big'), warn: $('warn'), debug: $('debug'), gate: $('gate'), kpT: $('kpT'), kp: $('kp'), beat: $('beat') };
const surfBar = $('surf').firstElementChild;
// the Kid's frame table (art/kid/race_frames.py); the panel stays hidden if it fails to load
// b55: the Kid's voice (owner 2026-12-12, his clips made in Google AI Studio, assets/voice/<call>_<n>.mp3, one per line
// of RACE_CALLS, silence trimmed and loudness-matched to -16 LUFS). Fetched while loading, decoded once when sound starts.
const VOICE = {}, VOICE_RAW = {};
// b67: only this globe's start line is fetched (the other seven globes' start lines are not needed here)
await Promise.all(Object.entries(RACE_CALLS).filter(([k]) => !k.startsWith('start_') || k === 'start_' + TRACK).flatMap(([k, lines]) => lines.map((_, i) => fetch('assets/voice/' + k + '_' + (i + 1) + '.mp3').then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => { (VOICE_RAW[k] || (VOICE_RAW[k] = []))[i] = b; }).catch((e) => console.error('voice ' + k + '_' + (i + 1) + ' failed: ' + e.message)))));
decodeVoices();
// b79w: the old small Kid panel (kid_atlas, b48) is gone: the 3D Kid is the only tell (owner 12-12: no small strip)
const btnEls = [$('btnItem'), $('btnGrip')];
const shown = { kpT: '', kp: -1, beat: -1, kpM: -1, kpOn: -1, beatS: -1, teach: -1, teachKey: '', teachWhy: '', wind: -1, btns: '', place: '', lap: '', clock: '', item: '', call: '', big: '', warn: -1, callOn: -1, debug: '', gate: '', surf: -1, kid: '', kf: -1, mitOn: -1 };
const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
// b67: which line list each race event calls (event type -> RACE_CALLS key), and how much each moment matters
const CALL_OF = { fling: 'slingshot' };
const PRIO = { win: 10, lose: 10, shake: 8, fall: 7, missGate: 7, slingshot: 6, ride: 6, comeback: 6, tilt: 5, knock: 5, lastLap: 5, overtake: 4, overtaken: 3, boost: 3, start: 2 };
// the globe's own start line, and per kart the lines that name its rider (made once; makeKarts() fills NAMED)
const START_KEY = RACE_CALLS['start_' + TRACK] ? 'start_' + TRACK : '';
const NAMED = { passed: [], passedBy: [] };
// the roster never changes in this page (restart keeps the same riders), so the keys are set once
for (let i = 0; i < race.karts.length; i++) { const d = race.karts[i].driver; NAMED.passed[i] = RACE_CALLS['passed_' + d] ? 'passed_' + d : ''; NAMED.passedBy[i] = RACE_CALLS['passedBy_' + d] ? 'passedBy_' + d : ''; }
let evOther = -1;
// b67: how many times each often-called moment has come (CALL_EVERY: only every Nth is called)
const seenN = { tilt: 0, boost: 0 };
// test hook: the last 64 line keys the Kid said (a fixed ring, nothing made per call)
const SAID = new Array(64).fill(''); let saidN = 0;
const callIdx = {}; let lastCall = -99, callUntil = 0, nextLine = '', resultsShownAt = -1, resultsOpen = false;
function setText(key, v) { if (shown[key] !== v) { shown[key] = v; hud[key].textContent = v; } }
function setOpacity(key, on) { const v = on ? 1 : 0; const s = key === 'call' ? 'callOn' : key; if (shown[s] !== v) { shown[s] = v; hud[key].style.opacity = v; } }
const DIGITS = ['GO!', '1', '2', '3'];
function clockText(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }
function showError(e) { console.error(e); hud.big.textContent = 'Error: ' + e.message; paused = true; }
// b50 bench (race.html?bench=1): plays itself on the default tier (locked), settles 6 s after the start, then times
// 20 s of real frames on this device and shows the numbers on screen. Frame times go in a preallocated array.
const BEN = { on: BENCH, phase: 0, t: 0, n: 0, d: new Float32Array(6000), cpu: new Float32Array(6000), calls: 0, tris: 0, mem0: 0, result: null, long: [], steps: 0, prevCpu: 0, rt: new Float32Array(16), rm: new Float32Array(16), rc: new Float32Array(16), rs: new Int16Array(16), re: new Array(16).fill(''), ri: 0, kf: new Uint8Array(6000), fc: 0, ft: 0, sk: new Float64Array(8), sn: new Float64Array(8), mk: new Float64Array(8), mn: new Float64Array(8), nk: 0, nn: 0, psec: new Float64Array(8), kPrev: false, kT0: -1, appN: 0, appWorst: 0 };
// b79m: loop section timestamps of this frame (bench only): entry, sim done, sound+teach done, karts+track done, Kid+room+camera
// done, main render done, Kid pass done, HUD done. Sections: 0 before the loop ran (rAF time to entry), 1 sim, 2 teach+narrate+
// sound, 3 karts+track pieces, 4 Kid+room+camera, 5 main render (CPU), 6 Kid render pass (CPU), 7 HUD+teach card
const BTS = new Float64Array(8), BSEC = ['beforeLoop', 'sim', 'teachSound', 'kartsTrack', 'kidRoomCamera', 'renderMain', 'renderKid', 'hud'];
// b51: GPU time of each frame's passes (EXT_disjoint_timer_query_webgl2, bench only): a ring of 8 queries read back
// a few frames later, never waited on
// b79m: each query also carries whether the Kid was in the scene that frame (k), copied to dk when read back
const GQ = { gl: renderer.getContext(), ext: null, q: [], st: new Int8Array(8), w: 0, n: 0, d: new Float32Array(6000), k: new Uint8Array(8), dk: new Uint8Array(6000) };
if (BENCH) { GQ.ext = GQ.gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (GQ.ext) for (let i = 0; i < 8; i++) GQ.q.push(GQ.gl.createQuery()); }
function gqBegin() { if (!GQ.ext || BEN.phase !== 2 || GQ.st[GQ.w]) return -1; GQ.gl.beginQuery(GQ.ext.TIME_ELAPSED_EXT, GQ.q[GQ.w]); GQ.k[GQ.w] = kidE > 0 ? 1 : 0; return GQ.w; }
function gqEnd(i) { if (i < 0) return; GQ.gl.endQuery(GQ.ext.TIME_ELAPSED_EXT); GQ.st[i] = 1; GQ.w = (i + 1) % 8; }
function gqPoll() {
  if (!GQ.ext) return; const gl = GQ.gl, dis = gl.getParameter(GQ.ext.GPU_DISJOINT_EXT);
  for (let i = 0; i < 8; i++) if (GQ.st[i] && gl.getQueryParameter(GQ.q[i], gl.QUERY_RESULT_AVAILABLE)) { if (!dis && GQ.n < GQ.d.length) { GQ.dk[GQ.n] = GQ.k[i]; GQ.d[GQ.n++] = gl.getQueryParameter(GQ.q[i], gl.QUERY_RESULT) / 1e6; } GQ.st[i] = 0; }
}
// what happened this frame, for the long-frame log (b51 diagnosis): logic steps run, Kid panel frame change, events
function benchDone() {
  const a = Array.from(BEN.d.subarray(0, BEN.n)).sort((x, y) => x - y), sum = a.reduce((q, v) => q + v, 0);
  const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info');
  BEN.result = { track: TRACK, frames: BEN.n, fps: +(BEN.n / (sum / 1000)).toFixed(1), p95: +(a[Math.floor(BEN.n * 0.95)] || 0).toFixed(1), worst: +(a[BEN.n - 1] || 0).toFixed(1), over100: a.filter((v) => v > 100).length,
    calls: BEN.calls, triangles: BEN.tris, geometriesStart: BEN.mem0, geometriesEnd: renderer.info.memory.geometries, pixelRatio, screen: innerWidth + 'x' + innerHeight, gpu: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) };
  const c = Array.from(BEN.cpu.subarray(0, BEN.n)).sort((x, y) => x - y);
  BEN.result.cpuP95 = +(c[Math.floor(BEN.n * 0.95)] || 0).toFixed(2); BEN.result.cpuWorst = +(c[BEN.n - 1] || 0).toFixed(2); BEN.result.long = BEN.long;
  const gq = Array.from(GQ.d.subarray(0, GQ.n)).sort((x, y) => x - y);
  BEN.result.gpuFrames = GQ.n; BEN.result.gpuP50 = +(gq[Math.floor(GQ.n * 0.5)] || 0).toFixed(2); BEN.result.gpuP95 = +(gq[Math.floor(GQ.n * 0.95)] || 0).toFixed(2); BEN.result.hide = HIDE.join(',');
  // b79m (player report 2026-12-16: about 27 fps "mainly when the kid comes into view"): the same numbers split by
  // whether the Kid was in the scene that frame (kid) or not (noKid); frame time, CPU time in the loop, GPU time
  const part = (src, flags, n, want) => { const v = []; for (let i = 0; i < n; i++) if (flags[i] === want) v.push(src[i]); v.sort((x, y) => x - y); return v; };
  const pct = (v, q) => +(v[Math.floor(v.length * q)] || 0).toFixed(2);
  for (const [name, want] of [['kid', 1], ['noKid', 0]]) { const d = part(BEN.d, BEN.kf, BEN.n, want), c = part(BEN.cpu, BEN.kf, BEN.n, want), g = part(GQ.d, GQ.dk, GQ.n, want), sd = d.reduce((q, v) => q + v, 0);
    BEN.result[name] = { frames: d.length, fps: sd ? +(d.length / (sd / 1000)).toFixed(1) : 0, p50: pct(d, 0.5), p95: pct(d, 0.95), worst: +(d[d.length - 1] || 0).toFixed(1), cpuP50: pct(c, 0.5), cpuP95: pct(c, 0.95), gpuFrames: g.length, gpuP50: pct(g, 0.5), gpuP95: pct(g, 0.95) }; }
  BEN.result.kidHold = KID_HOLD; BEN.result.kidAppear = { n: BEN.appN, worst: +BEN.appWorst.toFixed(1) };
  BEN.result.sections = {}; for (let i = 0; i < 8; i++) BEN.result.sections[BSEC[i]] = { kidMean: BEN.nk ? +(BEN.sk[i] / BEN.nk).toFixed(2) : 0, kidMax: +BEN.mk[i].toFixed(1), noKidMean: BEN.nn ? +(BEN.sn[i] / BEN.nn).toFixed(2) : 0, noKidMax: +BEN.mn[i].toFixed(1) };
  BEN.result.heapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : -1;
  const r = BEN.result, ok = r.fps >= 55 && r.p95 <= 20 && r.worst <= 100;
  $('resTitle').textContent = 'Bench: ' + (ok ? 'PASS' : 'FAIL');
  $('resList').innerHTML = ['fps ' + r.fps + ' (need 55)', 'p95 frame ' + r.p95 + ' ms (need 20)', 'worst frame ' + r.worst + ' ms (need 100), over 100 ms: ' + r.over100, 'draw calls ' + r.calls + ', triangles ' + r.triangles,
    'Kid in view: ' + r.kid.frames + ' frames, ' + r.kid.fps + ' fps, p95 ' + r.kid.p95 + ' ms, CPU p95 ' + r.kid.cpuP95 + ', GPU p95 ' + r.kid.gpuP95, 'Kid not in view: ' + r.noKid.frames + ' frames, ' + r.noKid.fps + ' fps, p95 ' + r.noKid.p95 + ' ms, CPU p95 ' + r.noKid.cpuP95 + ', GPU p95 ' + r.noKid.gpuP95,
    'track ' + r.track + ', screen ' + r.screen + ', pixel ratio ' + r.pixelRatio, 'GPU: ' + r.gpu].map((t) => '<li>' + t.replace(/</g, '') + '</li>').join('');
  $('results').style.display = 'flex'; resultsOpen = true;
}
// b51 ladder: hide the named parts once, when the timed window starts
let hideKarts = false, noBoost = false;
function applyHide() {
  for (const h of HIDE) {
    if (h === 'glass') glass.visible = false; else if (h === 'base') base.visible = false; else if (h === 'room') room.visible = false; else if (h === 'shadows') shadows.visible = false;
    else if (h === 'bg') scene.background = new THREE.Color(R.colours.room);
    else if (h === 'snow') { for (const o of globe.children) if (o.isPoints) o.visible = false; }
    else if (h === 'interior') { for (const o of globe.children) if (Object.values(IN_MAT).includes(o.material)) o.visible = false; }
    else if (h === 'border' && border) { for (const g of border.groups) g.visible = false; }
    // b86m (measurement only): the road strip and snow banks not drawn (the sim still slows karts in the snow)
    else if (h === 'roadsnow' && roadSnow) { for (const m of roadSnow.meshes) m.visible = false; }
    else if (h === 'karts') hideKarts = true;
    // b64 ladder: each downhill view off on its own
    else if (h === 'slide') { DV.slide = false; if (slidePts) slidePts.visible = false; } else if (h === 'roll') DV.roll = false;
    else if (h === 'boost') { noBoost = true; streaks.visible = false; camera.fov = BASE_FOV; camera.updateProjectionMatrix(); }
    // b77 bench-only: the slingshot ribbons, knock flash and hit-stop all off (same-run control for the b77 cost)
    else if (h === 'fx') { SR.on = false; KFL.on = false; G.hitStop = 0; }
    // b79m bench-only: the Kid's fuzz shells off, or his eyes off (b79k: by merged mesh)
  }
}
function benchFrame(dt, cpu) {
  if (BEN.phase === 0) { if (race.phase === 'race') { BEN.phase = 1; BEN.t = 0; } return; }
  BEN.t += dt;
  if (BEN.phase === 1) { if (BEN.t >= 6) { BEN.phase = 2; BEN.t = 0; BEN.n = 0; BEN.mem0 = renderer.info.memory.geometries; applyHide(); } return; }
  if (BEN.phase === 2) {
    if (BEN.n < BEN.d.length) { BEN.d[BEN.n] = dt * 1000; BEN.cpu[BEN.n] = cpu; BEN.kf[BEN.n] = kidE > 0 ? 1 : 0; BEN.n++; }
    // b79k: each time the Kid appears, the worst frame of his first 0.5 s (owner 08:45: no spike when he appears)
    if (kidE > 0 && !BEN.kPrev) { BEN.kT0 = BEN.t; BEN.appN++; } BEN.kPrev = kidE > 0;
    if (kidE > 0 && BEN.t - BEN.kT0 <= 0.5 && dt * 1000 > BEN.appWorst) BEN.appWorst = dt * 1000;
    // a frame over 20 ms: when it came, its CPU time in the loop, and what this frame did (strings only on long frames)
    // b62 measurement: the first 40 frames over 20 ms as before, and every frame over 50 ms after that (up to 200), each
    // over 100 ms with the frames of the 200 ms before it (ring of the last 16: time, ms, cpu, sim steps, first event)
    if (dt > 0.02 && (BEN.long.length < 40 || (dt > 0.05 && BEN.long.length < 200))) { const p = race.karts[race.player]; let ev = ''; for (let e = 0; e < race.evN; e++) ev += race.events[e].type + ' ';
      const sec = []; for (let i = 0; i < 8; i++) sec.push(+(i === 0 ? BTS[0] - BEN.rafNow : BTS[i] - BTS[i - 1]).toFixed(1));
      const rec = { sec, prevSec: Array.from(BEN.psec, (x) => +x.toFixed(1)), kidE: +kidE.toFixed(2), t: +BEN.t.toFixed(2), ms: +(dt * 1000).toFixed(1), cpu: +cpu.toFixed(1), prevCpu: +BEN.prevCpu.toFixed(1), steps: BEN.steps, tilt: race.tilt.phase, shake: race.shake.phase, hop: p.hop, air: p.air, ev: ev.trim() };
      if (dt > 0.1) { rec.before = []; for (let j = 1; j <= 16; j++) { const q = (BEN.ri - j + 16) % 16; if (BEN.rt[q] > 0 && BEN.t - BEN.rt[q] <= 0.2) rec.before.push([+BEN.rt[q].toFixed(3), +BEN.rm[q].toFixed(1), +BEN.rc[q].toFixed(1), BEN.rs[q], BEN.re[q]]); } }
      BEN.long.push(rec); }
    BEN.rt[BEN.ri] = BEN.t; BEN.rm[BEN.ri] = dt * 1000; BEN.rc[BEN.ri] = cpu; BEN.rs[BEN.ri] = BEN.steps; BEN.re[BEN.ri] = race.evN ? race.events[0].type : ''; BEN.ri = (BEN.ri + 1) % 16;
    BEN.prevCpu = cpu; for (let i = 0; i < 8; i++) BEN.psec[i] = i === 0 ? BTS[0] - BEN.rafNow : BTS[i] - BTS[i - 1];
    // b79m: calls and triangles of both passes (renderer.info resets per render: the Kid pass alone was counted before)
    if (BEN.fc > BEN.calls) BEN.calls = BEN.fc;
    if (BEN.ft > BEN.tris) BEN.tris = BEN.ft;
    { const k = kidE > 0, S = k ? BEN.sk : BEN.sn, M = k ? BEN.mk : BEN.mn; for (let i = 0; i < 8; i++) { const v = i === 0 ? BTS[0] - BEN.rafNow : (i === 6 && !k ? 0 : BTS[i] - BTS[i - 1 - (i === 1 ? 0 : 0)]); S[i] += v; if (v > M[i]) M[i] = v; } if (k) BEN.nk++; else BEN.nn++; }
    if (BEN.t >= 20) { BEN.phase = 3; benchDone(); }
  }
}
// b76 (owner 2026-12-15 11:04 "score board per round very bare. should be with theme of globe. after 3 race should have a
// score board on placing"): each race's board is headed and framed in its globe's colours with medals, rider colours and
// cup points; the placings of earlier races come in the link (res = one string of kart numbers per race, best first) and
// go on to the next race's link; after the last race of the cup the cup board totals them.
const CUP_RES = (() => { if (!CUP.length) return []; const out = [];
  for (const seg of (Q.get('res') || '').split('.').slice(0, CUP_N)) { const o = seg.split('').map(Number);
    if (o.length === 8 && new Set(o).size === 8 && o.every((x) => x >= 0 && x < 8)) out.push(o); else break; }
  return out; })();
let raceOrder = null;
function textOn(hex) { const c = new THREE.Color(hex); return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 0.5 ? '#1c120c' : '#fff7ec'; }
function themeCard(globeId) { const g = GLOBES.find((x) => x.id === globeId) || GLOBES[0], card = $('resCard'); card.style.setProperty('--gb', g.base); card.style.setProperty('--gt', textOn(g.base)); return g; }
function resRow(k, place, extra) {
  const li = document.createElement('li'), dr = DRIVERS.find((d) => d.id === k.driver) || {}, vh = VEHICLES.find((v) => v.id === k.vehicle) || {};
  const md = document.createElement('span'); md.className = 'medal' + (place <= 3 ? ' p' + place : ''); md.textContent = ORD[place];
  const dot = document.createElement('span'); dot.className = 'dot'; dot.style.setProperty('--dc', dr.colour || '#fff');
  const who = document.createElement('span'); who.className = 'who'; who.textContent = (dr.name || k.driver) + (k.isPlayer ? ' ' + RT.resYou : '');
  const sub = document.createElement('span'); sub.className = 'sub'; sub.textContent = vh.name || ''; who.appendChild(sub);
  const tm = document.createElement('span'); tm.className = 'time'; tm.textContent = k.finished ? clockText(k.finishT) : '--';
  const pt = document.createElement('span'); pt.className = 'pts'; pt.textContent = extra;
  li.append(md, dot, who, tm, pt); if (k.isPlayer) li.className = 'me'; return li;
}
function showResults() {
  const list = $('resList'), ks = race.karts.slice().sort((a, b) => a.place - b.place), g = themeCard(TRACK);
  raceOrder = ks.map((k) => race.karts.indexOf(k));
  list.textContent = ''; list.hidden = false; $('cupBoard').hidden = true; $('resCard').classList.remove('cupOpen');
  $('resGlobe').textContent = g.name; $('resRound').textContent = CUP.length ? RT.resRound.replace('{n}', CUP_N + 1).replace('{m}', CUP.length) : '';
  for (let i = 0; i < ks.length; i++) list.appendChild(resRow(ks[i], i + 1, CUP.length ? '+' + R.cupPoints[i] : ''));
  $('resTitle').textContent = race.karts[race.player].place === 1 ? RT.resWin : RT.resPlace.replace('{p}', ORD[race.karts[race.player].place]);
  if (CUP.length) {
    const res = CUP_RES.concat([raceOrder]).map((o) => o.join('')).join('.');
    if (CUP_N < CUP.length - 1) { const nx = new URL($('toNext').href, location.href); nx.searchParams.set('res', res); $('toNext').href = nx.pathname.split('/').pop() + nx.search; }
    else { $('btnCup').textContent = RT.cupBtn; $('btnCup').style.display = ''; }
  }
  $('results').style.display = 'flex'; resultsOpen = true; finUp = false; document.body.classList.remove('fin');
}
// the cup board: points per kart over the cup's races (races missing from the link count nothing and show a dash)
function showCup() {
  const races = CUP_RES.concat([raceOrder]), n = race.karts.length, tot = new Array(n).fill(0), at = [];
  for (let i = 0; i < n; i++) at.push(new Array(CUP.length).fill(0));
  races.forEach((o, r) => { const ri = r + (CUP.length - races.length); o.forEach((k, pl) => { tot[k] += R.cupPoints[pl]; at[k][ri] = pl + 1; }); });
  // most points first; a tie goes to the better place in the last race
  const order = [...Array(n).keys()].sort((a, b) => tot[b] - tot[a] || at[a][CUP.length - 1] - at[b][CUP.length - 1]);
  const tb = $('cupTable'); tb.textContent = '';
  const hr = document.createElement('tr'); for (const h of ['', '', ...CUP.map((id) => (GLOBES.find((x) => x.id === id) || {}).name || id), RT.cupPoints]) { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); }
  tb.appendChild(hr);
  order.forEach((k, i) => {
    const kt = race.karts[k], dr = DRIVERS.find((d) => d.id === kt.driver) || {}, tr = document.createElement('tr');
    const c0 = document.createElement('td'), md = document.createElement('span'); md.className = 'medal' + (i < 3 ? ' p' + (i + 1) : ''); md.textContent = ORD[i + 1]; c0.appendChild(md); tr.appendChild(c0);
    const c1 = document.createElement('td'); c1.className = 'who'; const dot = document.createElement('span'); dot.className = 'dot'; dot.style.setProperty('--dc', dr.colour || '#fff'); dot.style.display = 'inline-block'; dot.style.marginRight = '6px';
    c1.append(dot, (dr.name || kt.driver) + (kt.isPlayer ? ' ' + RT.resYou : '')); tr.appendChild(c1);
    for (let r = 0; r < CUP.length; r++) { const c = document.createElement('td'); c.textContent = at[k][r] ? ORD[at[k][r]] : '\u2013'; tr.appendChild(c); }
    const cp = document.createElement('td'); cp.textContent = String(tot[k]); tr.appendChild(cp);
    if (kt.isPlayer) tr.className = 'me'; tb.appendChild(tr);
  });
  const me = order.indexOf(race.player) + 1;
  $('resTitle').textContent = me === 1 ? RT.cupWin : RT.cupPlace.replace('{p}', ORD[me]);
  $('resCard').classList.add('cupOpen'); $('resGlobe').textContent = RT.cupHead; $('resRound').textContent = ''; $('resList').hidden = true; $('cupBoard').hidden = false; $('btnCup').style.display = 'none';
}
$('btnCup').addEventListener('click', showCup);
// b69: the finish banner. Written once when the player crosses the line; the race (and every other kart) runs on behind it.
// Results come on a tap or key after FIN.tapGuard, when every kart is home (after FIN.minT), or at FIN.maxT.
let finUp = false, finAt = -1, allHomeAt = -1, prefetched = false;
// test-only (tests/perf_gpu.py control ladder): ?finbanner=0 turns the banner off, ?finprefetch=0 the next-globe prefetch
if (Q.has('finbanner')) FIN.on = Q.get('finbanner') === '1';
if (Q.has('finprefetch')) FIN.prefetchNext = Q.get('finprefetch') === '1';
function showFinish(now) {
  const pl = race.karts[race.player], pl1 = pl.place === 1;
  $('finT').textContent = RT.finish;
  $('finP').textContent = pl1 ? RT.placeWin : RT.place.replace('{p}', ORD[pl.place]);
  $('finS').textContent = (CUP.length ? RT.globeOf.replace('{n}', CUP_N + 1).replace('{m}', CUP.length) + '  \u00b7  ' : '') + (touchMode ? RT.tapResults : RT.keyResults);
  document.body.classList.add('fin'); finUp = true; finAt = now;
}
function finishTick(now) {
  if (race.phase === 'done' && allHomeAt < 0) allHomeAt = now;
  const up = (now - finAt) / 1000;
  if (up >= FIN.maxT || (allHomeAt >= 0 && up >= FIN.minT && (now - allHomeAt) / 1000 >= FIN.allHomeHold)) showResults();
}
function finishSkip() { if (finUp && !resultsOpen && (performance.now() - finAt) / 1000 >= FIN.tapGuard) showResults(); }
addEventListener('pointerdown', finishSkip);
addEventListener('keydown', (e) => { if (!e.repeat && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) finishSkip(); });
// the next globe's own files (its song and start lines); everything else the next page needs is already in the cache
async function drainUrl(u) { try { const r = await fetch(u); const rd = r.body.getReader(); for (;;) { const c = await rd.read(); if (c.done) break; } } catch (e) { console.warn('prefetch ' + u + ': ' + e.message); } }
async function prefetchNext() {
  if (!CUP.length || CUP_N >= CUP.length - 1) return;
  const nx = CUP[CUP_N + 1], song = SOUND.songs[nx] || SOUND.songs.title, starts = RACE_CALLS['start_' + nx] || [];
  window.__finPrefetch = { globe: nx, files: 1 + starts.length, done: 0 };
  await drainUrl('assets/music/' + song + '.mp3'); window.__finPrefetch.done++;
  for (let i = 0; i < starts.length; i++) { await drainUrl('assets/voice/start_' + nx + '_' + (i + 1) + '.mp3'); window.__finPrefetch.done++; }
}
function restart() {
  race.phys.destroy(); race = newRace(); buildGates();
  kidE = 0; if (kidIn) { KID.root.removeFromParent(); kidIn = false; }
  if (kidOff) { kidOff = false; camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  makeKarts(); $('results').style.display = 'none'; resultsOpen = false; resultsShownAt = -1; finUp = false; finAt = -1; allHomeAt = -1; document.body.classList.remove('fin'); input.auto = AUTO; lastCall = -99; callUntil = 0;
  for (const k in shown) shown[k] = typeof shown[k] === 'number' ? -1 : ''; camReady = false; acc = 0; snowTold = false; trainTold = false; MOVER.on = false;
  for (const k in callIdx) callIdx[k] = 0;
  sndAir = false; sndSurf = false; sndHits = 0; sndFin = false;
  diveOn = DIVE.on && Q.get('dive') !== '0'; diveT0 = null; sprayReset(); impactReset(); kpMsgT = 0; if (kidGlow) kidGlow.reset(); if (ceilRoad) ceilRoad.reset(); spdS = 0; rumT = 0; pileReset();
}

// style writers, called only when the value changed (the caller compares against shown)
function setSurf(sw) { shown.surf = sw; surfBar.style.width = sw + '%'; }
const kpBar = $('kpM'), kpFill = $('kpF');
function kpStyle(m) { kpBar.style.display = m < 0 ? 'none' : 'block'; if (m >= 0) kpFill.style.transform = 'scaleX(' + m / 100 + ')'; }
function beatStyle(s) { hud.beat.style.setProperty('--r', 1 + Math.max(0, s) / 50 * 1.6); hud.beat.className = 'hud' + (s <= 10 && s > -50 ? ' now' : ''); }

// ---------- per-frame drawing ----------
const drD = new THREE.Vector3(), drU = new THREE.Vector3(), drP = new THREE.Vector3();
let snowTold = false; const snowAhead = Math.round(SNOW_ROAD.tellAhead / race.route.step);
let kpMsg = '', kpMsgT = 0, ceilCam = 0, camMode = 0, camModeT = 0;
let last = performance.now(), acc = 0, slowT = 0, frames = 0, evBest = '', evPr = 0, shakeT = 0, dtDraw = 0, camReady = false;
// b65a: tilt knock camera jolt (seconds left, strength) and its scratch vector
let knockT = 0, knockA = 0, knockN = 0, knockMax = 0; const KJ = new THREE.Vector3();
// b75 film-only cutscene camera (cineCamera): its vectors, made once
const cinePos = new THREE.Vector3(), cineF = new THREE.Vector3(), cineN = new THREE.Vector3(), CN = new THREE.Vector3(), CF = new THREE.Vector3(), CS = new THREE.Vector3(), CT = new THREE.Vector3(), CP = new THREE.Vector3();
let cineIn = false;
const camPos = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0), camLook = new THREE.Vector3(), Pi = new THREE.Vector3(), Fi = new THREE.Vector3();
// b72 spring arm: where the arm starts (the player's kart top) and its current length as a share of the full arm
const camPiv = new THREE.Vector3(); const camStepV = new THREE.Vector3(), camStepT = new THREE.Vector3(), camSide = new THREE.Vector3(); let camArmF = 1, camSnapN = 0;  // camSnapN: frames the hard arm had to stop the smoothed camera (test hook arm())
// FRAME-START
// b77: one kart's ribbon (Pi, Lf, N are the kart's drawn place and axes, set by drawKarts just before)
function drawRibbon(r, k) {
  const on = k.flingT > 0 && !k.finished;
  if (!on && r.n === 0) return;
  const P9 = r.pts, M = SR.points;
  if (on) {
    if (!r.on) { r.on = true; r.n = 0; r.cut = 0; if (!r.mesh.parent) scene.add(r.mesh); }
    // the head follows the kart; fixed points are laid every SR.gap along the path behind it (not one per frame, so the
    // length is SR.points x SR.gap at any frame rate: b77 sample, slow frames spread the points and the trail grew)
    if (r.n < 2) { r.n = 2; r.head = 0; for (let o = 0; o <= 9; o += 9) { P9[o] = Pi.x; P9[o + 1] = Pi.y; P9[o + 2] = Pi.z; P9[o + 3] = Lf.x; P9[o + 4] = Lf.y; P9[o + 5] = Lf.z; P9[o + 6] = N.x; P9[o + 7] = N.y; P9[o + 8] = N.z; } }
    let q = ((r.head + 1) % M) * 9, d = Math.hypot(Pi.x - P9[q], Pi.y - P9[q + 1], Pi.z - P9[q + 2]);
    // a kart further ahead than the whole trail (a long frame, or fast test mode): start the trail one length behind it
    if (d > (M - 1) * SR.gap) { const t = 1 - (M - 1) * SR.gap / d; P9[q] += (Pi.x - P9[q]) * t; P9[q + 1] += (Pi.y - P9[q + 1]) * t; P9[q + 2] += (Pi.z - P9[q + 2]) * t; d = (M - 1) * SR.gap; }
    for (let g = 0; d >= SR.gap && g < M; g++) {
      const h = r.head * 9, t = SR.gap / d;
      P9[h] = P9[q] + (Pi.x - P9[q]) * t; P9[h + 1] = P9[q + 1] + (Pi.y - P9[q + 1]) * t; P9[h + 2] = P9[q + 2] + (Pi.z - P9[q + 2]) * t;
      P9[h + 3] = Lf.x; P9[h + 4] = Lf.y; P9[h + 5] = Lf.z; P9[h + 6] = N.x; P9[h + 7] = N.y; P9[h + 8] = N.z;
      q = h; r.head = (r.head + M - 1) % M; r.n = Math.min(M, r.n + 1); d -= SR.gap;
    }
    if (d > ribbonLead) ribbonLead = d;
    const h = r.head * 9;
    P9[h] = Pi.x; P9[h + 1] = Pi.y; P9[h + 2] = Pi.z; P9[h + 3] = Lf.x; P9[h + 4] = Lf.y; P9[h + 5] = Lf.z; P9[h + 6] = N.x; P9[h + 7] = N.y; P9[h + 8] = N.z;
  } else {
    // the slingshot ended: the tail shrinks away over SR.tail s
    r.on = false; r.cut += dtDraw * M / SR.tail; const c = Math.floor(r.cut); r.cut -= c; r.n = Math.max(0, r.n - c);
    if (r.n < 2) { r.n = 0; r.mesh.removeFromParent(); return; }
  }
  if (r.n > ribbonMax) ribbonMax = r.n;
  const pa = r.pos.array, ca = r.col.array, w = SR.width * 0.5, L = SR.lift, D = SR.apart, last = Math.max(1, r.n - 1);
  for (let j = 0; j < r.n; j++) {
    const s = ((r.head + j) % M) * 9, f = 1 - j / last, ww = w * f, v = 12 * j, u = 16 * j;
    const bx = P9[s] + P9[s + 6] * L, by = P9[s + 1] + P9[s + 7] * L, bz = P9[s + 2] + P9[s + 8] * L, sx = P9[s + 3], sy = P9[s + 4], sz = P9[s + 5];
    // left ribbon edges at +D +- ww, right ribbon edges at -D +- ww along the kart's side axis
    for (let q = 0; q < 4; q++) { const o = (q < 2 ? D : -D) + (q % 2 ? -ww : ww), x = 3 * q, c = 4 * q;
      pa[v + x] = bx + sx * o; pa[v + x + 1] = by + sy * o; pa[v + x + 2] = bz + sz * o;
      ca[u + c] = r.c.r; ca[u + c + 1] = r.c.g; ca[u + c + 2] = r.c.b; ca[u + c + 3] = SR.opacity * f; }
  }
  r.pos.needsUpdate = true; r.col.needsUpdate = true; r.mesh.geometry.setDrawRange(0, 12 * (r.n - 1));
}
// b77: the knock flash: the glow card over the player's kart fades out over KFL.time
function drawFlash() {
  flashT = Math.max(0, flashT - dtDraw);
  if (flashT <= 0) { flashSpr.removeFromParent(); return; }
  if (!flashSpr.parent) scene.add(flashSpr);
  flashSpr.position.copy(Pi).addScaledVector(N, KFL.size * 0.25); flashSpr.material.opacity = flashT / KFL.time;
}
function drawRollers(a) {
  const ro = race.roll; if (!rollMesh || !ro) return;
  if (rollMesh.count !== ro.n) rollMesh.count = ro.n;
  for (let i = 0; i < ro.n; i++) {
    const x = ro.x0[i] + (ro.x[i] - ro.x0[i]) * a, z = ro.z0[i] + (ro.z[i] - ro.z0[i]) * a;
    rollP.set(x, ro.y[i], z);
    // out of play: no size; growing in after release, shrinking out at the glass
    const sc = !ro.on[i] ? 0 : Math.min(1, ro.age[i] / RL.popIn) * (ro.out[i] > 0 ? Math.max(0, 1 - ro.out[i] / RL.popOut) : 1); rollS.setScalar(sc);
    if (dtDraw > 0 && rollLastT !== race.t) { const vx = ro.vx[i], vz = ro.vz[i], v = Math.hypot(vx, vz);
      if (v > 1e-6) { rollAx.set(vz / v, 0, -vx / v); rollQa.setFromAxisAngle(rollAx, v * dtDraw / RL.radius); rollQ[i].premultiply(rollQa); } }
    rollM.compose(rollP, rollQ[i], rollS); rollMesh.setMatrixAt(i, rollM);
  }
  rollLastT = race.t; rollMesh.instanceMatrix.needsUpdate = true;
}
function drawKarts(a) {
  shadows.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i], o = kartObjs[i];
    o.g.visible = (k.putT <= 0 || k.putT < 0.4) && !hideKarts;
    // b121: a kart far from the camera is drawn with its simple version (KART_ART.far); a little slack so it never flickers
    if (i !== race.player) { const e = o.g.matrix.elements, c = camera.position, d = Math.hypot(e[12] - c.x, e[13] - c.y, e[14] - c.z), f = d > KA.far * (o.far ? 0.94 : 1.06); if (f !== o.far) { o.far = f; ART.setFar(o.g, f); } }
    Pi.set(k.p[0], k.p[1], k.p[2]); Pi.lerpVectors(o.pp, Pi, a);
    Fi.set(k.f[0], k.f[1], k.f[2]); Fi.lerpVectors(o.pf, Fi, a).normalize();
    N.set(k.n[0], k.n[1], k.n[2]);
    // b86: a kart in deep snow rides on top of it (the sim's snow height under it, road_shape.js)
    if (k.snowH > 0) Pi.addScaledVector(N, k.snowH);
    // in flight the kart points along its velocity
    if (k.air && !k.hop && !k.fl.m) Fi.set(k.vel[0], k.vel[1], k.vel[2]).normalize();
    Lf.crossVectors(N, Fi).normalize(); F.crossVectors(Lf, N);
    o.g.matrix.makeBasis(Lf, N, F); o.g.matrix.setPosition(Pi); o.g.matrixWorldNeedsUpdate = true;
    if (SR.on) drawRibbon(ribs[i], k);
    if (i === race.player && flashT > 0) drawFlash();
    // contact shadow on the surface under the kart (hidden in the air)
    if (k.air || !o.g.visible) M4.makeScale(0, 0, 0); else { M4.copy(o.g.matrix); P.copy(N).multiplyScalar(LIFT); M4.elements[12] += P.x; M4.elements[13] += P.y; M4.elements[14] += P.z; }
    shadows.setMatrixAt(i, M4);
    if (i === race.player) {
      // b75e: the YOU marker follows the drawn kart while it shows
      const youOn = R.you.on && race.t < R.you.until && !k.finished;
      if (youSpr.visible !== youOn) youSpr.visible = youOn;
      if (youOn) { youSpr.position.copy(Pi).addScaledVector(N, R.you.lift + R.you.bob * Math.sin(performance.now() * 0.001 * R.you.bobRate)); youSpr.updateMatrix(); }
      camPiv.copy(Pi).addScaledVector(N, R.camPivotUp);
      // b81 S1: where the spray starts (the drawn kart's place and frame)
      sprO.copy(Pi); sprF.copy(F); sprN.copy(N); sprL.copy(Lf);
      // chase camera behind the kart, its up is the surface normal (left stays left on the glass and the ceiling)
      // riding a snow current: the camera keeps behind along the ribbon's chord and above its mean normal, so a steep
      // climb does not swing it down into the props
      if (k.hop) { const c = race.route.currents[k.hopCur], q = c.pts, e = q.length - 3; F.set(q[e] - q[0], q[e + 1] - q[1], q[e + 2] - q[2]).normalize(); N.set(c.n0[0] + c.n1[0], c.n0[1] + c.n1[1], c.n0[2] + c.n1[2]); N.addScaledVector(F, -N.dot(F)).normalize(); }
      // b75e: closer and higher over the player's kart on the grid, easing out to the chase over startCam.blend s after GO
      const sb = Math.min(1, Math.max(0, race.t / R.startCam.blend)), se = sb * sb * (3 - 2 * sb);
      const cw = race.shake.phase === 2 || k.fl.m ? 1 : 0; ceilCam += (cw - ceilCam) * (1 - Math.exp(-R.ceilBlend * dtDraw));
      const cBack = R.camBack + (R.ceilBack - R.camBack) * ceilCam, cUp = R.camUp + (R.ceilUp - R.camUp) * ceilCam;
      Up.copy(Pi).addScaledVector(F, -(R.startCam.back + (cBack - R.startCam.back) * se)).addScaledVector(N, R.startCam.up + (cUp * (1 - (SFX.cam ? SFX.camDrop * spdS : 0)) - R.startCam.up) * se);
      // b97 the drop: dropW 0-1 toward a view from above the kart down at its landing place (drD aim, drU the view's up)
      let dropW = 0;
      if (k.fl.m === 2) {
        const a = Math.min(1, k.fl.t / R.dropIn), b = Math.min(1, Math.max(0, (k.fl.T - k.fl.t) / R.dropOut)), i3 = k.fl.i1 * 3, tn = race.route.tan, q = k.fl.p1; dropW = a * a * (3 - 2 * a) * b * b * (3 - 2 * b);
        drD.set(q[0] + tn[i3] * R.dropAim - Pi.x, q[1] + tn[i3 + 1] * R.dropAim - Pi.y, q[2] + tn[i3 + 2] * R.dropAim - Pi.z).normalize(); 
        // one banked dive: the view leans from the kart's own ahead toward the landing, its up rolls with the kart
        // (b97c: an up of its own snapped round at 1221 deg/s, normal racing 129 at most)
        const lean = Math.min(R.dropLean, Math.acos(Math.max(-1, Math.min(1, F.dot(drD))))) * dropW; drU.crossVectors(F, drD); if (drU.lengthSq() > 1e-6) drD.copy(F).applyAxisAngle(drU.normalize(), lean); else drD.copy(F);
        drU.copy(N).addScaledVector(drD, -N.dot(drD)).normalize();
        // beside the glass the camera comes closer along the same line (pushed sideways instead, the view swung at 555 deg/s)
        drP.copy(Pi).addScaledVector(drU, R.dropUp); drP.y -= TC.domeLift; const dm = TC.globeR - 0.004, pd = drP.dot(drD), dq = pd * pd - drP.lengthSq() + dm * dm, back = Math.min(R.dropBack, Math.max(0.006, pd + Math.sqrt(Math.max(0, dq))));
        drP.addScaledVector(drD, -back); drP.y += TC.domeLift;
        Up.lerp(drP, dropW); N.copy(drU);
      }
      const mv = k.fl.m === 1 ? 2 : k.hop ? 1 : k.fl.m ? 3 : 0; if (mv !== camMode) { camMode = mv; camModeT = mv === 1 || mv === 2 ? 0 : R.camMoveIn; } camModeT += dtDraw;
      const f = camReady ? 1 - Math.exp(-(mv ? R.camFollowMove * Math.min(1, camModeT / Math.max(1e-3, R.camMoveIn)) : R.camFollow) * dtDraw) : 1;
      // b64 option 1: on the floor the camera's up turns part of the way toward real up, so a tilted floor looks tilted
      if (DV.roll && !k.air && !k.hop && k.s <= WALL.sFloor && !race.shake.phase) { const gl = Math.hypot(race.g[0], race.g[1], race.g[2]); N.multiplyScalar(1 - DV.rollShare).addScaledVector(B.set(-race.g[0], -race.g[1], -race.g[2]), DV.rollShare / gl).normalize(); }
      camPos.lerp(Up, f); camUp.lerp(N, f).normalize();
      Up.copy(Pi).addScaledVector(F, R.camAhead); if (dropW > 0) { drP.copy(Pi).addScaledVector(drD, R.camAhead); Up.lerp(drP, dropW); } camLook.lerp(Up, f); camReady = true;
    }
  }
}
// b110: the puddles; the chocolate on the screen fades (written in ten steps); the pill the first time a pattern is ahead
function puddleFrame(dt) {
  const F = SET_PIECE.puddles, q = race.karts[race.player], rt = race.route; puddles.update(race.puddles, dt);
  if (splatT > 0) splatT = Math.max(0, splatT - dt); const o = Math.ceil(Math.min(1, splatT / F.splatT * 1.6) * F.splat * 10) / 10; setSplat(o);
  if (!pudTold && !rt.ceiling && race.puddles.ph === 2 && ((rt.puddles[0] - q.ri + rt.n) % rt.n) * rt.step < F.tellAhead) { pudTold = true; kpSay(F.text); }
}
// b109: the pill the first time a stretch of belts comes up
function beltHint() { const F = SET_PIECE.belts, rt = race.route, q = race.karts[race.player]; for (let i = 0; i < rt.belts.length; i++) if (((rt.belts[i] - q.ri + rt.n) % rt.n) * rt.step < F.tellAhead) { beltTold = true; kpSay(F.text); break; } }
// b108: the ice of this layout; the pill the first time a sheet comes up; the scrape when the player starts to slide on it
function iceFrame() {
  const F = SET_PIECE.ice, rt = race.route, q = race.karts[race.player]; iceArt.update(race.layout);
  if (!iceTold && !rt.ceiling && race.t > 2) for (let i = 0; i < rt.iceAt.length; i++) { const d = ((rt.iceAt[i] - q.ri + rt.n) % rt.n) * rt.step; if (d < F.tellAhead) { iceTold = true; kpSay(F.text); break; } }
  const on = q.slide > F.slideFrom; if (on !== sliding) { sliding = on; if (on) play('scrape'); }
}
function drawGates() {
  if (race.route !== gatesFor) buildGates();
  const p = race.karts[race.player], rt = race.route;
  if (border) { border.update(rt, race.layout, p.gate, p.finished); nextGate.visible = false; }
  else { flatMatrix(rt, rt.gates[p.gate], nextGate.matrix); nextGate.matrixWorldNeedsUpdate = true; nextGate.visible = !p.finished; }
  if (roadSnow) roadSnow.update(race.layout);
  if (ceilRoad) ceilRoad.update(race, p.gate, dtDraw);
  if (fire) fire.update(race.fire, dtDraw);
  if (works) works.update(race.fireworks, dtDraw);
  if (burn) burn.update(race.karts, kartObjs, dtDraw);
  if (crossArt) { crossArt.update(race, dtDraw); if (!crossTold && !race.route.ceiling && race.t > 2) for (let i = 0; i < 2; i++) if (((race.route.cross2[i] - p.ri + rt.n) % rt.n) * rt.step < CROSSING.tellAhead) { crossTold = true; kpSay(CROSSING.text); } }
  if (iceArt) iceFrame();
  if (puddles) puddleFrame(dtDraw);
  if (eggs) eggs.update(race.eggs, dtDraw, race.route);
  if (belts) { belts.update(race.belts, dtDraw, race.layout); if (!beltTold && !race.route.ceiling && race.t > 2) beltHint(); }
  if (ghosts) ghosts.update(race.ghosts, dtDraw, race.route.ceiling || race.karts[race.player].finished);
  if (train) {
    const T = SET_PIECE.train, tr = race.train; train.update(tr, dtDraw);
    MOVER.on = tr.off > 0; MOVER.x0 = T.x0 + tr.off - 0.003; MOVER.x1 = T.x1 + tr.off + 0.003; MOVER.z0 = T.z - T.halfZ - 0.003; MOVER.z1 = T.z + T.halfZ + 0.003; MOVER.h = 0.068;
  }
}
function kpSay(t) { kpMsg = t; kpMsgT = KPC.look.toast; }
// b91: the pill (message or "watching", and the shake meter) and the beat ring that shrinks onto its target on the beat
function drawKidPlay(p, dt) {
  if (kidGlow) kidGlow.update(race, dt);
  // b99: once a race, as the first deep snow stretch comes up
  if (!snowTold && race.phase === 'race' && !race.shake.phase && !p.air && !p.hop && race.route.sdK && race.route.sdK[(p.ri + snowAhead) % race.route.n] > 0) { snowTold = true; kpSay(SNOW_ROAD.tell); }
  // b117: off the road for a third of a second: say so, once a race
  if (!offTold && race.phase === 'race' && !p.finished) { offT = p.off > 0.5 ? offT + dt : 0; if (offT > 0.33) { offTold = true; kpSay(ROAD_SNOW.far.text); } }
  if (kpMsgT > 0) kpMsgT -= dt;
  const kp = race.kp, live = race.phase === 'race' && !p.finished, w = live && kp.show && watched(race, p), up = race.shake.phase === 2 && kp.ride && live;
  const meter = live && kp.earn && race.shake.used < G.shakeMax && !race.shake.phase;
  setText('kpT', !live ? '' : kpMsgT > 0 ? kpMsg : up ? KPC.text.beat[touchMode ? 1 : 0] : w ? KPC.text.watch : '');
  const on = live && (kpMsgT > 0 || up || w || meter) ? 1 : 0, m = meter ? Math.round(p.kp.m * 50) * 2 : -1;
  setOpacity('kp', on);
  if (m !== shown.kpM) { shown.kpM = m; kpStyle(m); }
  let s = -99;
  if (up) { const e = ceilT - race.shake.t - KPC.ride.first, i = Math.max(0, Math.ceil(e / KPC.ride.gap - KPC.ride.window / KPC.ride.gap)); if (i < KPC.ride.beats) s = Math.round(Math.max(-0.2, Math.min(1, (i * KPC.ride.gap - e) / KPC.ride.gap)) * 50); }
  setOpacity('beat', s > -50 ? 1 : 0);
  if (s !== shown.beatS) { shown.beatS = s; beatStyle(s); }
}
function handleEvents() {
  for (let e = 0; e < race.evN; e++) {
    const ev = race.events[e], key = CALL_OF[ev.type] || ev.type, pr = PRIO[key] || 0;
    // b67: a knock is called only when it really shoved the player (the same 20 the camera jolt needs)
    const every = CALL_EVERY[key] || 1, nth = every > 1 ? seenN[key]++ % every : 0;
    if (pr > evPr && nth === 0 && (key === 'start' ? START_KEY : RACE_CALLS[key]) && (key !== 'knock' || ev.other >= 20)) { evPr = pr; evBest = key; evOther = ev.other; }
    // b103 the toy train: heard when it is near; the pill once a race, with the player on the way to it
    if (ev.type === 'train') { const q = race.karts[race.player], T = SET_PIECE.train, d = ((race.route.cross - q.ri + race.route.n) % race.route.n) * race.route.step; if (Math.hypot(q.p[0] - T.crossX, q.p[2] - T.z) < 0.22) play(ev.other === 1 ? 'whistle' : 'chug'); if (ev.other === 1 && !trainTold && d < 0.2 && !race.route.ceiling) { trainTold = true; kpSay(T.text); } }
    // b104 the dragon: breath in, roar; caught in it (a jolt and the pill) or blown through
    else if (ev.type === 'fire') { const q = race.karts[race.player], F = SET_PIECE.fire, d = ((race.route.fire - q.ri + race.route.n) % race.route.n) * race.route.step; if (Math.hypot(q.p[0] - F.aim[0], q.p[2] - F.aim[1]) < 0.2) play(ev.other === 1 ? 'huff' : 'roar'); if (ev.other === 1 && !trainTold && d < 0.2 && !race.route.ceiling) { trainTold = true; kpSay(F.text); } }
    // b105 the fireworks: up they go, and each burst as it lands
    else if (ev.type === 'rockets' || ev.type === 'burst') { const q = race.karts[race.player], F = SET_PIECE.fireworks, up = ev.type === 'rockets', a = F.aim[up ? 1 : ev.other], d = race.route.ceiling ? 9 : ((race.route.works[0] - q.ri + race.route.n) % race.route.n) * race.route.step; if (Math.hypot(q.p[0] - a[0], q.p[2] - a[1]) < 0.2) play(up ? 'whizz' : 'bang'); if (up && !trainTold && d < 0.2) { trainTold = true; kpSay(F.text); } }
    // b110 into the chocolate (other 1: stuck, 0: BOOST splashed through); the giant eggs wobble, roll, get smashed
    else if (ev.type === 'splat') { play('squelch'); splatT = SET_PIECE.puddles.splatT * (ev.other ? 1 : 0.6); }
    else if (ev.type === 'eggs') { const q = race.karts[race.player], F = SET_PIECE.eggs; if (Math.hypot(q.p[0] - F.from[0], q.p[2] - F.from[1]) < 0.26 && ev.other === 1) play('rumble'); if (ev.other === 1 && !trainTold) { trainTold = true; kpSay(F.text); } }
    else if (ev.type === 'eggSmash') { const q = race.karts[race.player], k = race.karts[ev.kart]; if (Math.hypot(q.p[0] - k.p[0], q.p[2] - k.p[2]) < 0.15) play('crack'); }
    // b109 the belts are about to swap, and swap: heard near them
    else if (ev.type === 'belts') { const q = race.karts[race.player], at = SET_PIECE.belts.at; let d = 9; for (let i = 0; i < at.length; i++) d = Math.min(d, Math.hypot(q.p[0] - at[i][0], q.p[2] - at[i][1])); if (d < 0.14) play(ev.other ? 'tick' : 'clunk'); }
    // b107 the ghosts rise
    else if (ev.type === 'ghosts') { const q = race.karts[race.player], F = SET_PIECE.ghosts, d = race.route.ceiling ? 9 : ((race.route.ghosts[0] - q.ri + race.route.n) % race.route.n) * race.route.step; if (Math.hypot(q.p[0] - F.aim[1][0], q.p[2] - F.aim[1][1]) < 0.2) play('wooo'); if (!trainTold && d < 0.2) { trainTold = true; kpSay(F.text); } }
    else if (ev.type === 'burn') { play(ghosts ? 'boo' : 'bump'); knockT = G.knockCamTime; knockA = ghosts ? 0.25 : 0.5; kpSay(PIECE.caught); }
    // b117: past a live hazard untouched: BOOST filled
    else if (ev.type === 'dodge') { play('gate'); kpSay(SET_PIECE.dodge.text); }
    else if (ev.type === 'fireBlown') { play(eggs ? 'crack' : 'swoosh'); kpSay(PIECE.blown); }
    else if (ev.type === 'trainHit') { play('bump'); knockT = G.knockCamTime; knockA = Math.max(0.3, ev.other / 100); }
    else if (ev.type === 'shake') play('shake'); else if (ev.type === 'tiltEyes') play('eyes'); else if (ev.type === 'tilt') play('tilt');
    // b65a: the tilt knock hits the player: bump sound and a camera jolt scaled by how square-on the shove came (0-150)
    else if (ev.type === 'knock' && ev.other >= 20) { play('bump'); knockT = G.knockCamTime; knockA = ev.other / 100; knockN++;
      // b77: hit-stop (the race holds G.hitStop s) and the white flash on the player's kart
      if (G.hitStop > 0) { hitStopT = G.hitStop; hitStopN++; } if (KFL.on) { flashT = KFL.time; flashN++; } }
    else if (ev.kart === race.player && (ev.type === 'fall' || ev.type === 'missGate' || ev.type === 'ride')) play(ev.type === 'ride' ? 'hop' : 'fall');
    else if (ev.kart === race.player && ev.type === 'fling') { play('surf'); if (SFX.spray) sprBurst = SFX.sprayBurst; impactHit(IFX.flingTrauma); if (IFX.burst) impactBurst(0, IFX.flingN); }
    // b90: the player's BOOST starts: a kick and sparks from the rear
    else if (ev.kart === race.player && ev.type === 'boost') { impactHit(IFX.boostTrauma); if (IFX.burst) impactBurst(0, IFX.boostN); }
    else if (ev.kart === race.player && ev.type === 'flake') play('gate');
    // b91 the Kid's eyes and shake as play: a message on the pill, a sound, sparks for the good ones
    else if (ev.kart === race.player && ev.type === 'brace') { play('gate'); if (IFX.burst) impactBurst(0, IFX.boostN); }
    else if (ev.kart === race.player && ev.type === 'stunt') { kpSay(KPC.text.stunt[ev.other]); if (ev.other !== 5) play('beep'); }
    else if (ev.kart === race.player && ev.type === 'beat') { play('gate'); kpSay(KPC.text.hit[ev.other]); }
    else if (ev.kart === race.player && ev.type === 'beatMiss') { play('fall'); kpSay(KPC.text.miss); }
    else if (ev.kart === race.player && ev.type === 'landGood') { play('surf'); kpSay(KPC.text.landGood); if (IFX.burst) impactBurst(0, IFX.flingN); }
    else if (ev.kart === race.player && ev.type === 'landBad') { play('land'); kpSay(KPC.text.landBad); }
    if (ev.type === 'shake' && ev.kart === race.player && race.kp.earn) kpSay(KPC.text.earned);
  }
}
function narrate(now) {
  if (!evBest) return;
  if (now - lastCall >= R.callGap * 1000 || evPr >= 8) {
    // b67: who and where: the start names the globe; two passes in three name the rider passed or passing
    let key = evBest === 'start' ? START_KEY : evBest;
    if ((evBest === 'overtake' || evBest === 'overtaken') && evOther >= 0 && (callIdx[evBest] || 0) % 3 !== 2) { const nk = (evBest === 'overtake' ? NAMED.passed : NAMED.passedBy)[evOther]; if (nk) { callIdx[evBest] = (callIdx[evBest] || 0) + 1; key = nk; } }
    const lines = RACE_CALLS[key], i = callIdx[key] || 0; callIdx[key] = i + 1;
    const d = sayVoice(key, i % lines.length); SAID[saidN++ % 64] = key;
    nextLine = lines[i % lines.length]; lastCall = now; callUntil = now + Math.max(R.callShow, d + 0.3) * 1000;
  }
  evBest = ''; evPr = 0; evOther = -1;
}
// b75 film-only: the cutscene camera, eased toward its spot beside the player's drawn kart (no allocation)
function cineCamera(p) {
  // the kart is drawn inside the room, which the Kid tilts: its place and axes are taken into world space
  const c = window.__cine, g = kartObjs[race.player].g; g.updateWorldMatrix(true, false);
  const W = g.parent.matrixWorld;
  CN.set(p.n[0], p.n[1], p.n[2]).transformDirection(W); CF.set(p.f[0], p.f[1], p.f[2]).transformDirection(W);
  // b75d (owner 09:04 "jarring"): the heading and up the camera works from turn smoothly (c.turn, 1/s), so a sharp turn of
  // the kart does not whip the shot round
  if (!cineIn || c.snap) { cineF.copy(CF); cineN.copy(CN); } else { const u = 1 - Math.exp(-(c.turn || 6) * dtDraw); cineF.lerp(CF, u).normalize(); cineN.lerp(CN, u).normalize(); }
  CF.copy(cineF); CN.copy(cineN); CS.crossVectors(CF, CN).normalize();
  CT.setFromMatrixPosition(g.matrixWorld);
  CP.copy(CT).addScaledVector(CF, -c.back).addScaledVector(CN, c.up).addScaledVector(CS, c.side);
  if (!cineIn || c.snap) { cinePos.copy(CP); cineIn = true; } else cinePos.lerp(CP, 1 - Math.exp(-c.ease * dtDraw));
  camera.position.copy(cinePos); camera.up.copy(CN); camera.lookAt(CT.addScaledVector(CF, c.look).addScaledVector(CN, c.lookUp || 0));
}
// the Kid's tell: his eyes turn toward the side the globe will lean (tell 1), then both mittens reach in and grip
// (tell 2), then the tilt; a Globe Shake plays his approved shake (approved poses, art/kid/race_frames.py).
function drawKid() {
  const tl = race.tilt, sh = race.shake.phase === 1, warn = KID_HOLD || sh || tl.phase === 'eyes' || tl.phase === 'hand' || tl.phase === 'tilt';
  if (!warn) { shown.mitOn = 0; return; }
  // where the lean points on screen: the horizontal lean direction in the camera's right axis
  B.set(1, 0, 0).applyQuaternion(camera.quaternion); Up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  const sx = tl.lookX * B.x + tl.lookZ * B.z, sy = tl.lookX * Up.x + tl.lookZ * Up.z, m = Math.hypot(sx, sy) || 1, u = sx / m;
  const hand = tl.phase === 'hand' || tl.phase === 'tilt' || sh ? 1 : 0;
  if (hand && shown.mitOn !== 1) play('hand');
  shown.mitOn = hand;
  if (KID) {
    // the approved poses (art/kid/race_frames.py, gif.py), driven by the tell's own clock instead of fixed frames
    const q = kidQPose, au = Math.min(1, Math.abs(u));
    if (sh) {
      const w = race.t * KS.shakeRate * 2 * Math.PI;
      q.gx = 3; q.gy = 1; q.reach = 1; q.grip = 1; q.low = 14; q.lid = 10;
      q.roll = KS.shakeRoll * Math.sin(w); q.sx = KS.shakeX * Math.sin(w + 0.5); q.sy = KS.shakeY * Math.sin(2 * w);
    } else {
      const e0 = tl.phase === 'eyes' ? Math.min(1, (race.kp.eyes - tl.t) / KS.glanceTime) : 1, e = e0 * e0 * (3 - 2 * e0);
      const v = tl.phase === 'eyes' ? 0 : tl.phase === 'hand' ? Math.min(1, 1 - tl.t / G.handLead) : 1;
      const reach = 1 - (1 - Math.min(1, v * 1.4)) ** 3, g0 = Math.max(0, (v - 0.55) / 0.45), grip = g0 * g0 * (3 - 2 * g0);
      q.gx = KS.glanceX * u * e; q.gy = KS.glanceY[0] + (KS.glanceY[1] - KS.glanceY[0]) * au * e;
      q.reach = reach; q.grip = grip; q.low = 14 * grip; q.lid = -9 * reach; q.roll = 0; q.sx = 0; q.sy = 0;
    }
    KID.pose(q);
  }
}
// b54: the Kid's layer. His camera keeps the approved framing; on wide screens it zooms in toward a 16:9 width
// (`cover`), and `lift` moves him up the screen so the player's kart and the track stay in view below him. Narrow
// screens shrink him like the approved viewer (K = 2 x clamp(aspect x 1.12, 0.5, 1)).
// He stands where the player's view meets the glass: along the camera's heading, flattened in the room, his front just
// outside the glass, upright in the room (he holds the globe, so the tilt turns him with the room), facing the camera.
// His size is fixed in the world (eyes KS.eyeH above the floor); he rises up from behind the globe's edge over `ease`.
// b94: at the start of a tell: the camera's place now and guessed a little ahead along the road, then the clearest gap
function pickKidSpot(p) {
  camera.getWorldDirection(kV); kidAz = Math.atan2(kV.x, kV.z); if (!CAMG || p.air || p.hop || kV.y < -0.95) return;
  const rt = race.route, sp = Math.hypot(p.vel[0], p.vel[1], p.vel[2]), A = KS.spot.ahead; let n = 0, ax = 0, az = 0;
  for (let i = 0; i < A.length; i++) {
    if (A[i] === 0) { spotCam[n * 3] = camera.position.x; spotCam[n * 3 + 1] = camera.position.y; spotCam[n * 3 + 2] = camera.position.z; ax += kV.x; az += kV.z; n++; continue; }
    const j = (p.ri + Math.round(sp * A[i] / rt.step)) % rt.n * 3;
    for (let a = 0; a < 3; a++) spotCam[n * 3 + a] = rt.pos[j + a] - rt.tan[j + a] * R.camBack + rt.nrm[j + a] * R.camUp;
    ax += rt.tan[j]; az += rt.tan[j + 2]; n++;
  }
  const sc = KS.eyeH / kidEye.y, eyeY = KS.eyeH - (kidEyeBox.min.y - KS.lidAbove / sc) * sc, eyeR = Math.sqrt(Math.max(0, TC.globeR * TC.globeR - (eyeY - TC.domeLift) ** 2)) + KS.gap;
  if (Math.hypot(ax, az) > 0.2) kidAz = Math.atan2(ax, az);
  kidAz += pickSpot(CAMG, spotCam, n, kidAz, eyeY, eyeR, Math.abs(kidEye.x) * sc); spotN++; spotCover += spotBest.cover; spotAhead += spotBest.ahead;
}
function placeKid(e) {
  // size: KS.eyeH sets his scale (eyes that high above his own base); he then stands lower, so the globe's floor edge
  // cuts across his lower lids (`lidAbove` above the floor) as the approved rim does
  const ee = e * e * (3 - 2 * e), sc = KS.eyeH / kidEye.y, down = (kidEyeBox.min.y - KS.lidAbove / sc) * sc;
  kUp.set(0, 1, 0).applyQuaternion(room.quaternion);
  camera.getWorldDirection(kV); kV.addScaledVector(kUp, -kV.dot(kUp));
  if (kV.lengthSq() > 1e-6) {
    kV.normalize();
    // b94: he keeps the place he picked; only a view turned further than `hold` from it draws him along
    if (SPOT && e > 0) {
      const now = Math.atan2(kV.x, kV.z); let d = kidAz - now; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > KS.spot.hold) kidAz = now + Math.sign(d) * KS.spot.hold;
      kH.set(Math.sin(kidAz), 0, Math.cos(kidAz)).addScaledVector(kUp, -(Math.sin(kidAz) * kUp.x + Math.cos(kidAz) * kUp.z)).normalize();
    } else kH.copy(kV);
  }
  // his front reaches kidBox.max.z (his units) toward us: put it KS.gap beyond the glass at his eye height
  const eyeY = KS.eyeH - down, r = Math.sqrt(Math.max(0, TC.globeR * TC.globeR - (eyeY - TC.domeLift) ** 2)) + KS.gap + kidBox.max.z * sc;
  // origin: the floor's centre
  // b79w: between tells (KS.keep, e = 0) he sinks by his whole height plus `keepUnder`, so no part of him rises past the
  // floor edge (kid_cover_test 'between': sinking by `enter` alone left 5,400-16,000 of his pixels on screen)
  const under = e === 0 ? kidBox.max.y * sc + KS.keepUnder : 0;
  kP.set(0, 0, 0).addScaledVector(kH, r).addScaledVector(kUp, -down - (1 - ee) * KS.enter - under);
  // basis: his +z faces back toward the globe's centre, +y the room's up
  kV.copy(kH).negate(); kX.crossVectors(kUp, kV).normalize(); kV.crossVectors(kX, kUp);
  kidM.makeBasis(kX, kUp, kV); kidQ.setFromRotationMatrix(kidM); KID.setKey(kidQ);
  kidM.multiply(kidS.makeScale(sc, sc, sc)); kidM.setPosition(kP);
  // b58: keep his eyes on screen: if they would fall outside `inView` of the screen (a loop can put the room's floor edge
  // out of view, or behind the camera) his eyes go to the nearest point inside it, on that point's ray from the camera,
  // no nearer than his own distance and always beyond the real glass. He stays upright in the room, so an upside-down
  // view shows him upside down (owner's flip)
  camera.updateMatrixWorld();
  kE.set(0, kidEye.y, kidEye.z).applyMatrix4(kidM); kE2.copy(kE).project(camera);
  // (only while he is showing: e > 0 always in play; b79m4 kidkeep calls it with e = 0 to keep him sunk and unseen)
  if (e > 0 && (kE2.z > 1 || Math.abs(kE2.x) > KS.inView || Math.abs(kE2.y) > KS.inView)) {
    const tx = kE2.z > 1 ? 0 : Math.max(-KS.inView, Math.min(KS.inView, kE2.x)), ty = kE2.z > 1 ? KS.inView * 0.5 : Math.max(-KS.inView, Math.min(KS.inView, kE2.y));
    kV.set(tx, ty, 0.5).unproject(camera).sub(camera.position).normalize();
    // the ray leaves the glass sphere at t: |o + t v - c| = R, o inside
    kX.copy(camera.position); kX.y -= TC.domeLift; const bq = kX.dot(kV), cq = kX.lengthSq() - TC.globeR * TC.globeR, tEx = -bq + Math.sqrt(Math.max(0, bq * bq - cq));
    const dist = Math.max(kE.distanceTo(camera.position), tEx + KS.gap + kidBox.max.z * sc);
    kE2.copy(camera.position).addScaledVector(kV, dist).sub(kE); kP.add(kE2); kidM.setPosition(kP);
  }
  KID.root.matrix.copy(kidM); KID.root.matrixWorldNeedsUpdate = true;
  KFU.kfOn.value = 0; if (e > 0 && KS.fade && KS.fade.on) placeFade();
  if (!kidIn) { scene.add(KID.root); kidIn = true; }
  // b114: sunk (e = 0) he is still drawn, but writes no pixel: hairline gaps in the floor let single pixels of him through
  // (kid_cover, Halloween in suite-b108 and b111, Easter in b113). A blend state only: no shader is rebuilt
  if (kidInk !== (e > 0)) { kidInk = e > 0; for (let i = 0; i < KID.drawn.length; i++) { const m = KID.drawn[i].material; if (m.userData.dw === undefined) m.userData.dw = m.depthWrite; m.colorWrite = kidInk; m.depthWrite = kidInk && m.userData.dw; } }
}
// b60: which skills the screen cues right now (the same cues the HUD shows)
function teachCue(k, p) {
  if (k === 'surf') return !p.hop && p.surf > 0.1 && p.surfT <= 0;
  // b91: from the glance on, so the prompt teaches the brace
  return !p.hop && !p.air && (race.tilt.phase === 'hand' || race.kp.brace && race.tilt.phase === 'eyes');
}
function teachStep(p, dtReal) {
  if (!TEACH_ON) return;
  if (teach.skill) {
    teach.t += dtReal;
    const k = teach.skill, done = k === 'surf' ? p.surfT > 0 : p.flings > teach.fl;
    const gone = k === 'grip' ? (!p.gripIn && race.tilt.phase !== 'eyes' && race.tilt.phase !== 'hand' && race.tilt.phase !== 'tilt') || p.hop : !teachCue(k, p);
    if (done) { taught[k] = 1; teach.doneN++; try { localStorage.setItem('gsgp.taught', JSON.stringify(taught)); } catch (e) { /* storage blocked: taught again next visit */ } }
    if (done || gone || teach.t > TCH.maxReal || race.phase !== 'race' || p.finished) teach.skill = '';
    return;
  }
  if (race.phase !== 'race' || p.finished || race.shake.phase) return;
  for (let i = 0; i < TEACH_SKILLS.length; i++) { const k = TEACH_SKILLS[i]; if (!taught[k] && teachCue(k, p)) { teach.skill = k; teach.t = 0; teach.fl = p.flings; teach.count[k]++; break; } }
}
// the prompt: written only when its text changes; on phones the button it names pulses
function drawTeach(p) {
  const k = teach.skill, d = touchMode ? 1 : 0;
  let key = '', why = '';
  if (k === 'surf') { key = TCH.surf[d]; why = TCH.surfWhy; }
  // b64: "let go" only once wound up AND facing downhill; wound up but not facing downhill: keep holding, turn downhill
  else if (k === 'grip') { const wound = p.gripIn && p.wind >= TCH.letGo * G.windMax, go = wound && facingDown(p); key = go ? TCH.gripGo[d] : wound ? TCH.gripTurn[d] : TCH.grip[d]; why = go ? TCH.gripGoWhy : wound ? TCH.gripTurnWhy : race.tilt.phase === 'eyes' ? TCH.gripEyes : TCH.gripWhy; }
  setText('teachKey', key); setText('teachWhy', why); setOpacity('teach', !!k);
  if (k !== teach.shownSkill) { if (teach.shownSkill) btnEls[TEACH_BTN[teach.shownSkill]].classList.remove('teach'); if (k && touchMode) btnEls[TEACH_BTN[k]].classList.add('teach'); teach.shownSkill = k; }
}
// b64: the player on the floor with the slope along its heading at least letGoFace of a full tilt (not in a Globe Shake)
function facingDown(p) { const g = race.g; return !race.shake.phase && p.s <= WALL.sFloor && (g[0] * p.f[0] + g[1] * p.f[1] + g[2] * p.f[2]) / (G.gravity * HILL_SIN) >= DV.letGoFace; }
function drawHud(now) {
  const p = race.karts[race.player];
  // b54: phone buttons light when their move can happen now (BOOST: meter; GRIP: held), dim otherwise
  if (touchMode) {
    const st = (p.surf > 0.1 && !p.hop ? 'r' : 'd') + (p.gripIn ? (p.wind >= G.windMin && facingDown(p) ? 'o' : 'r') : 'g');
    if (st !== shown.btns) { shown.btns = st; for (let i = 0; i < 2; i++) btnEls[i].className = 'btn' + (st[i] === 'r' ? ' ready' : st[i] === 'o' ? ' go' : st[i] === 'd' ? ' dim' : ''); }
    // b58: the GRIP button fills round as the slingshot winds (tenths, written only on change)
    const wc = p.gripIn ? Math.round(p.wind / G.windMax * 10) : 0;
    if (wc !== shown.wind) { shown.wind = wc; btnEls[1].style.setProperty('--c', wc * 10 + '%'); }
  }
  setText('place', ORD[p.place]);
  setText('lap', 'Lap ' + Math.min(R.laps, Math.max(1, p.lap + 1)) + '/' + R.laps);
  setText('gate', 'Gate ' + (p.gate === 0 ? race.route.gates.length : p.gate) + '/' + race.route.gates.length);
  setText('clock', clockText(Math.max(0, p.finished ? p.finishT : race.t)));
  setText('item', p.fl.m ? CRC.text[p.fl.m] : race.shake.phase === 2 ? CRC.ceiling : p.hop ? 'SNOW RIDE!' : p.air ? 'Falling!' : p.gripIn ? (p.wind >= G.windMin && facingDown(p) ? DV.letGoText : GRIP_TXT[Math.round(p.wind / G.windMax * 10)]) : p.flingT > 0 ? 'SLINGSHOT!' : p.surfT > 0 ? 'BOOSTING' : p.surf > 0.1 ? 'Boost ready' : '');
  const sw = Math.round(p.surf / G.surfMax * 100);
  if (sw !== shown.surf) setSurf(sw);
  setText('call', nextLine); setOpacity('call', now < callUntil);
  // b75d: while the race waits for the loading film the skip hint stands where the countdown will be (no digit, no beep)
  // (b97: the warning may be drawn out up to shakeWait; the word goes once the player flies)
  const cd = filmHold ? (touchMode ? RT.filmSkipTap : RT.filmSkipKey) : race.phase === 'countdown' ? DIGITS[Math.min(3, Math.ceil(-race.t))] : race.t < 0.8 ? 'GO!' : race.shake.phase === 1 && !p.fl.m ? 'SHAKE!' : '';
  if (cd !== shown.big && cd && cd !== 'SHAKE!' && !filmHold) play(cd === 'GO!' ? 'go' : 'beep');
  setText('big', cd);
  setOpacity('warn', 0);
}
function loop(now) {
  requestAnimationFrame(loop);
  try {
    if (BEN.on) BTS[0] = performance.now();
    // b93: never negative (cause: the first frame's time stamp can lie before `last`, set when loading ended: -0.16 s on a
    // slow machine, which ran every draw clock backwards once / found by sparkle_test halloween)
    const dt = Math.max(0, (now - last) / 1000); last = now; dtDraw = Math.min(dt, R.maxFrame);
    if (paused || contextLost || portraitBlock) return;
    // b64 test-only: ?stopat=T holds the race at race time T (same-moment stills across views)
    if (STOP_AT >= 0 && race.t >= STOP_AT) return;
    // tier: step the pixel ratio down if frames stay slow (owner rule 31)
    if (!LOCK_TIER) { slowT = dt > 0.02 ? slowT + dt : Math.max(0, slowT - dt); if (slowT > 2 && pixelRatio > 0.8) { pixelRatio = Math.max(0.8, pixelRatio - 0.2); renderer.setPixelRatio(pixelRatio); if (snow) snow.uniforms.vh.value = innerHeight * pixelRatio; if (slideSnow) slideSnow.uniforms.vh.value = innerHeight * pixelRatio; slowT = 0; } }
    // b56: while the controls card is up the grid is drawn but the race clock does not run
    // b77: a frame that starts in a hit-stop is held: the race clock does not run (the camera jolt, the Kid and the snow
    // still draw); the hold counts down after the frame, so even a slow frame holds once (sling_knock_fx_test line 3)
    const held = hitStopT > 0;
    if (!hintOpen && !filmHold && !held) acc += Math.min(dt, R.maxFrame);
    if (FAST && !held) acc = R.step * FAST;
    const p = race.karts[race.player];
    input.steer = keys.ArrowLeft || keys.KeyA ? 1 : keys.ArrowRight || keys.KeyD ? -1 : steerVal;
    input.go = touchMode || R.keyAutoGo || keys.ArrowUp || keys.KeyW ? 1 : 0;
    input.surf = !!(keys.ShiftLeft || keys.ShiftRight || btnSurf || mouseSurf || tapSurf); input.grip = !!(keys.KeyS || keys.ArrowDown || btnGrip || mouseGrip);
    if (p.finished) input.auto = true;
    let steps = 0;
    if (held) heldFrames++;
    while (!held && hitStopT <= 0 && acc >= R.step && steps < 8) {
      if (SHAKE_AT >= 0 && Math.abs(race.t - SHAKE_AT) < R.step / 2 && !race.shake.phase && race.shake.used < G.shakeMax) startShake(race, race.player);
      for (let i = 0; i < race.karts.length; i++) { const k = race.karts[i], o = kartObjs[i]; o.pp.set(k.p[0], k.p[1], k.p[2]); o.pf.set(k.f[0], k.f[1], k.f[2]); }
      const g0 = p.gate;
      stepDome(race, input); handleEvents(); acc -= R.step; steps++;
      if (p.gate !== g0) play('gate');
    }
    if (held && !hintOpen && !filmHold) hitStopT = Math.max(0, hitStopT - Math.min(dt, R.maxFrame));
    if (steps) tapSurf = false;
    if (BEN.on) BTS[1] = performance.now();
    teachStep(p, Math.min(dt, R.maxFrame));
    narrate(now);
    if (soundReady) {
      // the player's own sounds: landing, BOOST, bumps, finish (b75f, owner 10:05 "i dont want engine sound": no engine)
      const hits = p.propHits + p.kartHits, inAir = p.air || p.hop;
      if (sndAir && !inAir) play('land'); sndAir = inAir;
      if (p.surfT > 0 && !sndSurf) play('surf'); sndSurf = p.surfT > 0;
      if (hits > sndHits) play('bump'); sndHits = hits;
      if (p.finished && !sndFin) play('finish'); sndFin = p.finished;
    }
    if (BEN.on) BTS[2] = performance.now();
    drawKarts(FAST ? 1 : Math.min(1, acc / R.step)); drawRollers(FAST ? 1 : Math.min(1, acc / R.step)); drawGates(); drawCurrents(); drawRings(); drawArrows(now); 
    if (BEN.on) BTS[3] = performance.now();
    // the Kid's tilt: the room outside leans the other way; a Globe Shake swings it wildly (GDD 4 and 8)
    shakeT = race.shake.phase ? shakeT + dtDraw : 0;
    room.rotation.z = race.tilt.x * Math.PI / 180 + (race.shake.phase ? Math.sin(shakeT * 14) * 0.15 : 0);
    room.rotation.x = -race.tilt.z * Math.PI / 180 + (race.shake.phase ? Math.sin(shakeT * 9) * 0.1 : 0);
    scene.backgroundRotation.set(room.rotation.x, RA.roomYaw, room.rotation.z);
    if (snow) snow.uniforms.t.value += dtDraw * (race.shake.phase ? RA.snowShake : 1);
    // b64 option 2: the snow drifts toward downhill (the sideways part of gravity), not during a Globe Shake
    if (snow && DV.slide && !race.shake.phase) snow.uniforms.off.value.x += race.g[0] / G.gravity / HILL_SIN * DV.slideSpeed * dtDraw, snow.uniforms.off.value.y += race.g[2] / G.gravity / HILL_SIN * DV.slideSpeed * dtDraw;
    if (slidePts && DV.slide) {
      const tl = race.shake.phase ? 0 : Math.min(1, Math.hypot(race.tilt.x, race.tilt.z) / G.tiltMax), u = slideSnow.uniforms, on = tl > 0.05;
      if (slidePts.visible !== on) slidePts.visible = on;
      if (on) { u.op.value = DV.slideOpacity * tl; u.c.value.copy(camPos); u.off.value.x += race.g[0] / G.gravity / HILL_SIN * DV.slideSpeedNear * dtDraw; u.off.value.z += race.g[2] / G.gravity / HILL_SIN * DV.slideSpeedNear * dtDraw; u.off.value.y -= DV.slideFall * dtDraw; }
    }
    // b82 T3: the pile follows the tilt's size and downhill direction, smoothed (none in a Globe Shake)
    if (pileMesh) {
      const hz = Math.hypot(race.g[0], race.g[2]), want = race.shake.phase ? 0 : Math.min(1, hz / (G.gravity * HILL_SIN));
      pileAmt += (want - pileAmt) * Math.min(1, dtDraw / (want > pileAmt ? TFX.pileRise : TFX.pileFall)); if (pileAmt < 0.003 && want === 0) pileAmt = 0;
      if (hz > G.gravity * 0.02) { const k = Math.min(1, dtDraw / TFX.pileRise); pileDX += (race.g[0] / hz - pileDX) * k; pileDZ += (race.g[2] / hz - pileDZ) * k; const l = Math.hypot(pileDX, pileDZ) || 1; pileDX /= l; pileDZ /= l; }
      pileU.uAmt.value = pileAmt; pileU.uDir.value.set(pileDX, pileDZ); if (pileMesh.visible !== pileAmt > 0) pileMesh.visible = pileAmt > 0;
    }
    camera.position.copy(camPos);
    // b65a: knock jolt: a quick sideways shake that settles in knockCamTime (no allocation: KJ is reused)
    if (knockT > 0) {
      knockT = Math.max(0, knockT - dtDraw); const u = 1 - knockT / G.knockCamTime, a = G.knockCam * knockA * (1 - u) * (1 - u) * Math.sin(u * 28);
      KJ.subVectors(camLook, camPos).cross(camUp).normalize(); camera.position.addScaledVector(KJ, a); knockMax = Math.max(knockMax, Math.abs(a));
    }
    // b81 S3: a light rumble along the camera's up at speed (before the spring arm, which still keeps it out of props)
    if (SFX.cam && spdS > 0.01 && dtDraw > 0) { rumT += dtDraw; camera.position.addScaledVector(camUp, SFX.camRumble * spdS * spdS * (Math.sin(rumT * SFX.camRumbleRate * 6.2832) * 0.6 + Math.sin(rumT * SFX.camRumbleRate * 4.07) * 0.4)); }
    // b72: the spring arm last, after the knock jolt, so nothing moves the camera back into a prop
    if (CAMG) armCamera(dtDraw);
    camera.up.copy(camUp); camera.lookAt(camLook);
    if (diveOn) diveCamera();
    // b90: impact shake turns the aimed view (after the spring arm; the camera's place is not moved)
    ipCamA.copy(camera.position); shakeCamera(dtDraw); ipCamB.copy(camera.position); if (seeOn) seeFrame();
    if (CINE && window.__cine) cineCamera(p);
    if (CAMLOG && camLogN < 30000 && race.phase !== 'countdown') { const pk = kartObjs[race.player].g.matrix.elements, o = camLogN * 8; CAMLOG[o] = camera.position.x; CAMLOG[o + 1] = camera.position.y; CAMLOG[o + 2] = camera.position.z; CAMLOG[o + 3] = pk[12]; CAMLOG[o + 4] = pk[13]; CAMLOG[o + 5] = pk[14]; CAMLOG[o + 6] = race.t; CAMLOG[o + 7] = race.karts[race.player].hop ? 1 : 0; camLogN++; }
    if (shopBox && fadeMats.length) fadeShop(p, dtDraw);
    drawBoost(p, dtDraw); drawSpray(p, dtDraw); drawImpact(p, dtDraw); drawKidPlay(p, dtDraw); if (raceMap) raceMap.update(race, dtDraw); if (sparkle) sparkle.update(dtDraw, race.layout); drawWind(p, dtDraw); drawGauge();
    // b54: the Kid's layer during his tells (eyes, mittens) and a Globe Shake warning
    // he rises from behind the globe's edge over `ease` seconds and sinks back out
    const tl = race.tilt; kidTell = !!KID && !p.finished && (KID_HOLD || race.shake.phase === 1 || tl.phase === 'eyes' || tl.phase === 'hand');
    // upright in the room while the camera is (on the floor); on the glass, the ceiling or in a loop he is turned with
    // the view round the globe's centre (b58), so the full shot always gives the tell
    kidUp = camUp.dot(kUp.set(0, 1, 0).applyQuaternion(room.quaternion)) > KS.upright;
    // b58 (owner "just flip kid upside down"): no small strip; he stays upright in the room, so a view that is not upright shows him turned
    const kWant = kidTell; if (SPOT && kWant && kidE === 0) pickKidSpot(p);
    kidE = kWant ? Math.min(1, kidE + dtDraw / KS.ease) : Math.max(0, kidE - dtDraw / KS.ease);
    // while he is in, the view tilts up by `drop` of the screen (off-axis, no change of perspective) so his eyes sit in
    // the upper half and the kart lower down
    if (kidE > 0) { const ee = kidE * kidE * (3 - 2 * kidE); camera.setViewOffset(camera.aspect * 1000, 1000, 0, -KS.drop * ee * 1000, camera.aspect * 1000, 1000); }
    else if (kidOff) { camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
    kidOff = kidE > 0;
    drawKid();
    // b79w: kept in the scene between tells (KS.keep), sunk and unseen, in his rest pose (set once per gap)
    if (KID_KEEP && KID && kidE === 0 && !kidRest) { KID.pose({}); kidRest = true; } else if (kidE > 0) kidRest = false;
    if (kidE > 0 || (KID_KEEP && KID)) placeKid(kidE); else if (kidIn) { KID.root.removeFromParent(); kidIn = false; KFU.kfOn.value = 0; }
    if (kidGlass) kidGlass.update(dtDraw, kidE, kH.x, kH.z);
    if (roomThings) roomThings.update(dtDraw, kidE, kH.x, kH.z);
    if (BEN.on) BTS[4] = performance.now();
    const gqi = BEN.on ? gqBegin() : -1;
    if (!NO_RENDER) renderer.render(scene, camera); frames++;
    if (BEN.on) { BTS[5] = performance.now(); BEN.fc = renderer.info.render.calls; BEN.ft = renderer.info.render.triangles; }
    if (BEN.on) { BTS[6] = performance.now(); gqEnd(gqi); gqPoll(); }
    drawHud(now); drawTeach(p);
    if (BEN.on) BTS[7] = performance.now();
    if (p.finished && resultsShownAt < 0) { resultsShownAt = now; if (FIN.on && !BEN.on) showFinish(now); if (FIN.prefetchNext && !prefetched) { prefetched = true; prefetchNext(); } }
    if (finUp) finishTick(now);
    else if (!FIN.on && resultsShownAt >= 0 && !resultsOpen && !BEN.on && (race.phase === 'done' || now - resultsShownAt > FIN.resultsMaxT * 1000)) showResults();
    if (BEN.on && BEN.phase < 3) { BEN.steps = steps; BEN.rafNow = now; benchFrame(dt, performance.now() - now); }
    if (DEBUG && frames % 30 === 0) setText('debug', 'calls ' + renderer.info.render.calls + '  tris ' + renderer.info.render.triangles + '  ratio ' + pixelRatio.toFixed(2));
  } catch (e) { showError(e); }
}
// FRAME-END
// warm-up under the loading text: every shader and texture is compiled and uploaded before the first frame
// b77: every ribbon and the knock flash join the scene for the warm-up (their shaders, buffers and texture upload now);
// they leave again after the warm-up draws below
for (const r of ribs) { r.mesh.geometry.setDrawRange(0, 12); scene.add(r.mesh); } scene.add(flashSpr);
ART.warm(renderer); renderer.compile(scene, camera);
// draw every hidden piece once (both route lines, the next-gate mark, the hop dot) so none uploads mid-race; then restore
// b64: the downhill snow box too (hidden until the first tilt; its first draw uploaded mid-race: geometries 59 -> 60, a
// 1.1 s frame on the real GPU, run 26 ice r2)
for (const o of [lines.A, lines.B, nextGate, ...curSets.A, ...curSets.B]) o.visible = true;
if (slidePts) slidePts.visible = true;
// b81: the spray pool drawn once too (its shader and buffers upload now), then emptied
if (pileMesh) { pileU.uAmt.value = 1; pileMesh.visible = true; }
if (sprPts) { sprAge.fill(0.5); sprPts.geometry.attributes.age.needsUpdate = true; sprPts.visible = true; }
if (ipPts) { ipAge.fill(0.5); ipPts.geometry.attributes.age.needsUpdate = true; ipPts.visible = true; }
flakeInst.count = flakeMats.A.length; for (let j = 0; j < flakeMats.A.length; j++) flakeInst.setMatrixAt(j, flakeMats.A[j]);
if (border) border.showAll();
camera.position.set(0, TC.domeLift, TC.globeR * 0.5); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
renderer.render(scene, camera);
// b72: and once from outside the globe, which sees all of it: the inside view above culls what is behind it (the front of the
// globe), so a piece there (village rides after b72) first uploaded mid-race (perf-b72 run 62 village: geometries 60 -> 61, a
// 101 ms frame). Proof: geometries do not change during the race (perf_gpu memory flat)
camera.position.set(0, TC.domeLift + R.warmBack * 0.3, R.warmBack); camera.lookAt(0, TC.domeLift * 0.5, 0); camera.updateMatrixWorld();
if (roadSnow) roadSnow.showAll();
if (train) train.showAll();
if (fire) fire.showAll();
if (works) works.showAll();
if (burn) burn.showAll();
if (crossArt) crossArt.showAll();
if (ghosts) ghosts.showAll();
if (iceArt) iceArt.showAll();
if (belts) belts.showAll();
if (puddles) puddles.showAll();
if (eggs) eggs.showAll();
if (ceilRoad) ceilRoad.warm();
if (kidGlow) kidGlow.warm();
renderer.render(scene, camera);
if (roadSnow) roadSnow.update(race.layout);
ribbonReset(); flashSpr.removeFromParent(); sprayReset(); impactReset(); pileReset(); if (kidGlow) kidGlow.reset(); if (ceilRoad) ceilRoad.reset();
// b54: the Kid's layer drawn once with his mittens in, so his shaders and textures are ready before the race
// b55: the Kid drawn once exactly as in play (a level camera, his real place outside the glass, his floor cut-out), so
// his shaders, textures and meshes are uploaded now; proof: geometries and textures do not change at his first tell
if (KID) {
  camera.position.set(0, 0.02, 0.1); camera.lookAt(0, 0.03, -1); camera.updateMatrixWorld(); camUp.set(0, 1, 0);
  KID.pose({ reach: 1, grip: 0.5 }); placeKid(1); KID.root.updateMatrixWorld(true);
  // b79k: one pass (his materials and the faded props compile here)
  renderer.compile(scene, camera); renderer.render(scene, camera);
  KID.root.removeFromParent(); kidIn = false; KID.pose({});
  camera.position.set(0, TC.domeLift, TC.globeR * 0.5); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
}
buildGates(); nextGate.visible = false; curKey = -1; drawCurrents();
  for (const lay of ['A', 'B']) for (const o of ringObjs[lay]) o.st = -1; if (snow) snow.uniforms.off.value.set(0, 0);
// b69b: the finish banner painted once at 1% with real text (every place word's glyphs), held two frames, then hidden;
// window.__finWarm counts the frames it was on screen (the proof that the warm-up ran)
$('finT').textContent = RT.finish; $('finP').textContent = RT.place.replace('{p}', ORD.slice(1).join(' ')); $('finS').textContent = RT.globeOf.replace('{n}', 1).replace('{m}', 3) + '  \u00b7  ' + RT.tapResults + ' ' + RT.keyResults;
// b76b: the result board is filled once now (this race's karts, its globe's colours) so its first paint happens under the warm-up
{ const ks = race.karts.slice().sort((a, b) => a.place - b.place), list = $('resList'); themeCard(TRACK); $('resGlobe').textContent = (GLOBES.find((x) => x.id === TRACK) || GLOBES[0]).name;
  for (let i = 0; i < ks.length; i++) list.appendChild(resRow(ks[i], i + 1, '+' + R.cupPoints[i])); }
document.body.classList.add('finwarm'); window.__finWarm = 0;
requestAnimationFrame(() => { window.__finWarm++; requestAnimationFrame(() => { window.__finWarm++; requestAnimationFrame(() => { window.__finWarm++; document.body.classList.remove('finwarm'); }); }); });
// b75: the loading film ends with the loading: faded out over the race (b75d), then stopped and its file let go (no decoder
// kept during the race). b75d: on a device that has not seen it to the end, the race waits for it (tap / Enter skips)
window.__raceReady = true;
{ const film = $('loadFilm'); let seen = false; try { seen = localStorage.getItem('gsgp.filmSeen') === '1'; } catch (e) { /* storage blocked */ }
  if (R.loadFilm.on && R.loadFilm.watchOnce && !seen && !AUTO && !FAST && Q.get('film') !== '0' && film.getAttribute('src') && !film.error) {
    filmHold = true; window.__filmEnded = endFilm; hud0(touchMode ? RT.filmSkipTap : RT.filmSkipKey);
    film.style.pointerEvents = 'auto'; film.addEventListener('pointerdown', (e) => { e.preventDefault(); endFilm(); }, { once: true });
  } else endFilm(); }
checkPortrait(); addEventListener('resize', checkPortrait); addEventListener('orientationchange', checkPortrait);
requestAnimationFrame(loop);

// small read-only test hooks
// b72: spring arm (cam_arm.js, shared with tools/ride_picks.mjs). b73: pulls in smoothly (camArmIn) toward the soft arm, never
// past the hard arm; grows back at camArmOut per second.
// b120: from outside the globe down to the grid view during the first digit of the countdown
function diveCamera() {
  if (diveT0 === null) diveT0 = race.t; const u0 = race.phase === 'countdown' ? (race.t - diveT0) / DIVE.time : 1; if (u0 >= 1) { diveOn = false; return; }
  const u = u0 * u0 * u0 * (u0 * (u0 * 6 - 15) + 10); DVa.subVectors(camLook, camPos).setY(0).normalize().multiplyScalar(-Math.sqrt(1 - DIVE.above * DIVE.above)); DVa.y = DIVE.above; DVa.multiplyScalar(DIVE.far); DVa.y += TC.domeLift;
  DVa.lerp(camera.position, u); DVa.y += Math.sin(u * Math.PI) * DIVE.arc; camera.position.copy(DVa);
  DVb.set(0, TC.domeLift * 0.6, 0).lerp(camLook, u); DVc.set(0, 1, 0).lerp(camUp, u).normalize(); camera.up.copy(DVc); camera.lookAt(DVb);
}
// b120: where the player's kart stands on the screen, for the karts that must not cover it (see_through.js)
function seeFrame() {
  camera.updateMatrixWorld(); const e = kartObjs[race.player].g.matrix.elements; DVa.set(e[12], e[13], e[14]).applyMatrix4(camera.matrixWorldInverse); const d = -DVa.z, q = SEE.uYou.value;
  if (d < 0.004 || diveOn ) { q.z = 0; return; }
  DVa.applyMatrix4(camera.projectionMatrix); q.x = DVa.x; q.y = DVa.y; q.z = d - R.seeThrough.behind; q.w = R.seeThrough.size / (d * Math.tan(camera.fov * Math.PI / 360)); renderer.getDrawingBufferSize(SEE.uRes.value);
}
function armCamera(dt) {
  const c = camera.position, dx = c.x - camPiv.x, dy = c.y - camPiv.y, dz = c.z - camPiv.z;
  // b73: hard arm (the limit, never passed) and soft arm (seen camArmSoft earlier, approached at camArmIn per second)
  const hit = armReach(CAMG, camPiv.x, camPiv.y, camPiv.z, c.x, c.y, c.z), hard = Math.max(R.camArmMin, hit);
  const goal = Math.min(hard, Math.max(R.camArmMin, armReach(CAMG, camPiv.x, camPiv.y, camPiv.z, c.x, c.y, c.z, R.camArmSoft)));
  camArmF += (goal - camArmF) * (1 - Math.exp(-(goal < camArmF ? R.camArmIn : R.camArmOut) * dt));
  if (camArmF > hard) { camArmF = hard; camSnapN++; }
  if (camArmF < 1) c.set(camPiv.x + dx * camArmF, camPiv.y + dy * camArmF, camPiv.z + dz * camArmF);
  // the shortest arm, or the full arm, still in a prop: step out of it to the nearest spot that is clear and can see the kart:
  // up along the camera's up (b72), then down, then to either side (b96, cause: suite-b95 village, a kart caught under a tree's
  // branches in a Globe Shake: only up was tried, into more branches); none found: no step. It eases back when not needed
  camStepT.set(0, 0, 0); let found = false;
  if (hit < R.camArmMin || camBlocked(CAMG, c.x, c.y, c.z)) {
    camSide.set(camPiv.x - c.x, camPiv.y - c.y, camPiv.z - c.z).cross(camUp).normalize();
    for (let u = R.camArmStep; u <= R.camLiftMax && !found; u += R.camArmStep) for (let d = 0; d < 4 && !found; d++) {
      const v = d < 2 ? camUp : camSide, q = d % 2 ? -u : u, x = c.x + v.x * q, y = c.y + v.y * q, z = c.z + v.z * q;
      if (y - mound(Math.hypot(x, z)) < R.camFloor || Math.hypot(x, y - TC.domeLift, z) > TC.globeR - R.camFloor) continue;
      if (!camBlocked(CAMG, x, y, z) && armReach(CAMG, camPiv.x, camPiv.y, camPiv.z, x, y, z) === 1) { camStepT.copy(v).multiplyScalar(q); found = true; }
    }
  }
  // toward the new spot smoothly when the spot on the way is clear and sees the kart too, at once when it is not
  if (found) {
    camStepV.lerp(camStepT, 1 - Math.exp(-R.camArmIn * dt)); const x = c.x + camStepV.x, y = c.y + camStepV.y, z = c.z + camStepV.z;
    if (camBlocked(CAMG, x, y, z) || armReach(CAMG, camPiv.x, camPiv.y, camPiv.z, x, y, z) < 1) camStepV.copy(camStepT);
  } else camStepV.multiplyScalar(Math.exp(-R.camArmOut * dt));
  if (camStepV.lengthSq() > 1e-10) c.add(camStepV);
}
// b71: fade the shop shell while the camera is inside it or the player's kart is in (or about to enter) its footprint;
// materials change only when the opacity changes
function fadeShop(p, dt) {
  const b = shopBox, n = SF.near, c = camera.position;
  shopIn = (c.x > b.x[0] && c.x < b.x[1] && c.z > b.z[0] && c.z < b.z[1] && c.y < b.top)
    || (p.p[0] > b.x[0] - n && p.p[0] < b.x[1] + n && p.p[2] > b.z[0] - n && p.p[2] < b.z[1] + n && p.p[1] < b.top);
  const goal = shopIn ? SF.alpha : 1, step = dt * (1 - SF.alpha) / SF.time;
  const a = shopA < goal ? Math.min(goal, shopA + step) : Math.max(goal, shopA - step);
  if (a === shopA) return;
  shopA = a; const solid = a >= 1;
  for (let i = 0; i < fadeMats.length; i++) { fadeMats[i].opacity = a; fadeMats[i].depthWrite = solid; }
}
window.__race = {
  // b64 test-only control: move the ?stopat hold to race time t (clips stepped frame by frame)
  stopAt: (t) => { STOP_AT = t; },
  // b64: downhill views and ring timer (read-only): tilt, the player's hill share, floor, arrow, ring looks
  hill: () => { const p = race.karts[race.player]; return { tx: race.tilt.x, tz: race.tilt.z, hm: p.hm, floor: p.s <= WALL.sFloor, rollDeg: Math.acos(Math.min(1, camUp.x * p.n[0] + camUp.y * p.n[1] + camUp.z * p.n[2])) * 180 / Math.PI, rings: ringObjs[race.layout].map((o) => o.st), ringD: race.route.currents.map((c) => Math.hypot(c.pts[0] - p.p[0], c.pts[1] - p.p[1], c.pts[2] - p.p[2])), place: p.place }; },
  // b66: which globe this page races (from ?track or the cup)
  track: TRACK,
  // b67: line keys the Kid said, oldest first (up to 64)
  said: () => { const n = Math.min(saidN, 64), out = []; for (let j = saidN - n; j < saidN; j++) out.push(SAID[j % 64]); return out; },
  // b79c test hook (read-only): what the race read from the controls this frame, and whether the sim's player kart is gripping
  input: () => ({ steer: input.steer, grip: input.grip, surf: input.surf, auto: !!input.auto, gripIn: !!race.karts[race.player].gripIn, hop: !!race.karts[race.player].hop, air: !!race.karts[race.player].air, paused, touch: touchMode }),
  state: () => ({ teach: teach.skill, taught: Object.keys(taught).join(','), teachCount: teach.count, teachDone: teach.doneN, hints: hintOpen, portrait: portraitBlock, phase: race.phase, t: race.t, layout: race.layout, shake: race.shake.phase, shakes: race.shake.used, tilt: race.tilt.phase, player: race.karts[race.player].place, finished: race.finishedN, laps: race.karts.map((k) => k.lap), putBacks: race.putBacks }),
  counts: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs.length }),
  restart,
  // b49: sound state, and the loudest sample of each effect (proves none rendered silent)
  // b65a: tilt knocks the player felt on this page, and the largest camera jolt drawn (m)
  knock: () => ({ n: knockN, jolt: knockMax, hitStops: hitStopN, flashes: flashN, held: heldFrames, flashOn: !!flashSpr.parent }),
  // b77b: the snow's screen height uniform and the pixel ratio (load_resize_test)
  snowVh: () => (snow ? snow.uniforms.vh.value : -1), pixelRatio: () => pixelRatio,
  // b77: slingshot ribbons: how many are in the scene now, and the most points any one has drawn
  ribbons: () => ({ inScene: ribs.reduce((a, r) => a + (r.mesh.parent ? 1 : 0), 0), maxPoints: ribbonMax, lead: ribbonLead, gap: SR.gap }),
  // b81 speed feel (read-only): smoothed speed share, live spray flakes, field of view, streaks shown, posts per layout, floor detail installed
  // b82 tilt read (read-only): pile amount and direction, gauge floor angle, arrow angle, opacity (as written to the page)
  tiltfx: () => ({ pile: +pileAmt.toFixed(3), pileOn: !!(pileMesh && pileMesh.visible), dir: [+pileDX.toFixed(3), +pileDZ.toFixed(3)], g: [race.g[0], race.g[1], race.g[2]], side: tgSide, arrow: tgAr, op: tgOp, arrowOp: tgArOp, gauge: !!tgEl }),
  // b83 (read-only): the loose balls as drawn
  rollDraw: () => { if (!rollMesh) return null; const e = rollMesh.instanceMatrix.array, out = []; for (let i = 0; i < rollMesh.count; i++) out.push([+e[i * 16].toFixed(5), +e[i * 16 + 12].toFixed(4), +e[i * 16 + 13].toFixed(4), +e[i * 16 + 14].toFixed(4)]); return { count: rollMesh.count, visible: rollMesh.visible, inScene: !!rollMesh.parent, bound: rollMesh.boundingSphere ? +rollMesh.boundingSphere.radius.toFixed(4) : -1, globeR: TC.globeR, m: out.filter((q) => q[0] !== 0) }; },
  // b83 loose balls (read-only): count, how many have moved and bumped (step counts), positions and speeds
  roll: () => { const r = race.roll; return r ? { n: r.n, on: Array.from(r.on), moved: r.moved, hits: r.hits, releases: r.releases, released: r.released, vanished: r.vanished, full: r.full, src: r.src.map((o) => [o.cx, o.cz, o.hx, o.hz, o.rx, o.rz]), x: Array.from(r.x), z: Array.from(r.z), vx: Array.from(r.vx), vz: Array.from(r.vz), age: Array.from(r.age), drawn: rollMesh ? rollMesh.count : 0 } : null; },
  // b90 test hook: the camera's place after and before the impact shake this frame
  camPlace: () => [ipCamB.x, ipCamB.y, ipCamB.z, ipCamA.x, ipCamA.y, ipCamA.z],
  // b97 (read-only): the player's flight, height, up direction and the ceiling track
  // b104 test hook: the fire's phase, side, who was caught, what is drawn
  fire: () => (fire ? { ph: race.fire.ph, t: +race.fire.t.toFixed(2), side: race.fire.side, hits: race.fire.hits, blown: race.fire.blown, ...fire.info(), meshes: fire.meshes.length } : null),
  // b110 test hooks: the puddles' phase, how far up, which halves, the player in one, the chocolate on the screen; the eggs' phase, how far, smashed
  // b117: how far off the road the player is (0-1), karts burning, dodges so far, this layout's tubes
  road: () => ({ off: race.karts[race.player].off, snow: race.karts[race.player].snow, burn: burn ? burn.info().lit : 0, dodges: race.dodges, tubes: race.route.currents ? race.route.currents.length : 0 }),
  // b118: the map: times drawn, layout shown, where a kart is on it (canvas px) and where its place on the road is
  map: (i = race.player) => (raceMap ? raceMap.info(race, i) : null),
  // b119: the crossing: route points, which road's lamps are red
  crossing: () => (crossArt ? { ...crossArt.info(race), told: crossTold } : null),
  puddles: () => (puddles ? { ahead: race.route.ceiling ? 9 : +(((race.route.puddles[0] - race.karts[race.player].ri + race.route.n) % race.route.n) * race.route.step).toFixed(3), ph: race.puddles.ph, t: +race.puddles.t.toFixed(2), up: +race.puddles.up.toFixed(2), lay: Array.from(race.puddles.lay).join(), laid: race.puddles.laid, in: race.puddles.in, hits: race.puddles.hits, splat: splatOn, ...puddles.info(), meshes: puddles.meshes.length } : null),
  splat: () => { splatT = SET_PIECE.puddles.splatT; },
  eggs: () => (eggs ? { ph: race.eggs.ph, t: +race.eggs.t.toFixed(2), out: Array.from(race.eggs.out, (v) => +v.toFixed(3)), gone: Array.from(race.eggs.gone), hits: race.eggs.hits, blown: race.eggs.blown, ahead: race.route.ceiling ? 9 : +(((race.route.eggs[0] - race.karts[race.player].ri + race.route.n) % race.route.n) * race.route.step - Math.max(0, race.eggs.out[0])).toFixed(3), ...eggs.info(), meshes: eggs.meshes.length } : null),
  // b109 test hook: which side runs forward, warning, belt speed, what carries the player, seconds all karts spent on each
  belts: () => (belts ? { side: race.belts.side, warn: race.belts.warn, t: +race.belts.t.toFixed(2), m: +race.belts.m.toFixed(2), swaps: race.belts.swaps, under: +race.karts[race.player].belt.toFixed(2), good: +race.belts.good.toFixed(1), bad: +race.belts.bad.toFixed(1), told: beltTold, ...belts.info(), meshes: belts.meshes.length } : null),
  // b108 test hook: ice under the player, sideways speed there, which layout's ice is drawn
  ice: () => (iceArt ? { under: +race.karts[race.player].ice.toFixed(2), slide: +race.karts[race.player].slide.toFixed(3), grip: !!race.karts[race.player].gripIn, told: iceTold, ...iceArt.info(), meshes: iceArt.meshes.length } : null),
  // b107 test hook: the ghosts' phase, first side, who was caught, seconds of dark left, the lights' share, what is drawn
  ghosts: () => (ghosts ? { ph: race.ghosts.ph, t: +race.ghosts.t.toFixed(2), side: race.ghosts.side, hits: race.ghosts.hits, blown: race.ghosts.blown, dark: +race.ghosts.dark.toFixed(2), ...ghosts.info(), meshes: ghosts.meshes.length } : null),
  // b107 test hook: the player's lights go out as if a ghost had touched them
  ghostDark: () => { if (race.ghosts) race.ghosts.dark = SET_PIECE.ghosts.darkT; },
  // b105 test hook: the fireworks' phase, first side, landed, road to the first landing, who was caught, what is drawn
  works: () => (works ? { ahead: race.route.ceiling ? 9 : +((((race.route.works[0] - race.karts[race.player].ri + 1.5 * race.route.n) % race.route.n) - race.route.n / 2) * race.route.step).toFixed(3), ph: race.fireworks.ph, t: +race.fireworks.t.toFixed(2), side: race.fireworks.side, down: race.fireworks.down, hits: race.fireworks.hits, blown: race.fireworks.blown, ...works.info(), meshes: works.meshes.length } : null),
  // b103 test hook: the train's phase, how far out, its lamps, bumps, draws
  train: () => (train ? { ph: race.train.ph, t: +race.train.t.toFixed(2), off: +race.train.off.toFixed(4), shown: +train.off().toFixed(4), lit: train.lit(), hits: race.train.hits, meshes: train.meshes.length, told: trainTold } : null),
  // b99 test hook: route samples from the player to the nearest deep snow stretch ahead (negative: inside it) and the snow under it
  snowNext: () => { const p = race.karts[race.player], rt = race.route; let at = 0, d = 1e9; for (const q of rt.sdAt || []) { let e = q - p.ri; if (e < -SNOW_ROAD.len / rt.step) e += rt.n; if (e < d) { d = e; at = q; } } return { at, d, ri: p.lap >= 0 ? p.ri : -1, depth: p.snowR, slow: p.snow, told: snowTold }; },
  ceiling: () => { const p = race.karts[race.player]; return { fl: p.fl.m, ft: +p.fl.t.toFixed(2), y: +p.p[1].toFixed(4), ny: +p.n[1].toFixed(3), camUpY: +camUp.y.toFixed(3), road: ceilRoad ? ceilRoad.info() : null, ups: race.karts.map((k) => +k.p[1].toFixed(3)) }; },
  // b94 (read-only): places picked, mean share of his eyes hidden there by the grid, where he stands and where the view faces
  kidSpot: () => { camera.getWorldDirection(kV); return { on: SPOT, n: spotN, cover: spotN ? +(spotCover / spotN).toFixed(3) : 0, ahead: spotN ? +(spotAhead / spotN).toFixed(3) : 0, az: +kidAz.toFixed(3), view: +Math.atan2(kV.x, kV.z).toFixed(3), e: +kidE.toFixed(2), glass: kidGlass ? kidGlass.info() : null }; },
  // b92 (read-only): halos and glints made, and their draws
  sparkle: () => sparkle ? { halos: sparkle.halos, glints: sparkle.glints, draws: sparkle.objs.length, t: +sparkle.objs[0].material.uniforms.t.value.toFixed(2) } : null,
  // b91 (read-only): the parts that are on, the player's play state and the glow
  kidplay: () => { const p = race.karts[race.player], q = p.kp, k = race.kp; return { on: [k.brace, k.show, k.earn, k.ride], seen: k.seen, bluffs: k.bluffs, bluff: !!k.bluff, tilt: race.tilt.phase, eyesT: k.eyesT, m: q.m, braces: q.braces, stunts: q.stunts, earned: q.earned, hits: q.hits, goodLand: q.goodLand, wind: p.wind, watched: watched(race, p), used: race.shake.used, shake: race.shake.phase, shakeT: race.shake.t, beatE: ceilT - race.shake.t - KPC.ride.first, glow: kidGlow ? kidGlow.info() : null }; },
  // b90 impact feel (read-only): trauma now, shakes and bursts started, live points, largest roll seen (degrees)
  impact: () => ({ on: IFX.on, shake: IFX.shake, burst: IFX.burst, trauma, shakes: shakeN, bursts: burstN, live: ipLive, rollMax: +ipRollMax.toFixed(3) }),
  speedfx: () => ({ spd: +spdS.toFixed(3), boost: +bfx.amt.toFixed(3), live: sprLive, pool: SPN, fov: +camera.fov.toFixed(2), streaks: streaks.visible, posts: border ? border.meshes.filter((m) => m.geometry === border.postGeo).reduce((n, m) => n + m.count, 0) : 0, floor: IN_MAT.matte.customProgramCacheKey().includes('sfloor'), swooshes: swooshN, wind: windV }),
  sound: () => ({ voices: Object.values(VOICE).reduce((n, l) => n + l.filter(Boolean).length, 0), voicePeakMin: +Math.min(...Object.values(VOICE).flatMap((l) => l.map((b) => { const d = b.getChannelData(0); let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); return m; }))).toFixed(3), voiceCount, ready: soundReady, ctx: actx ? actx.state : 'none', song: music ? music.src.split('/').pop() : '', playing: !!music && !music.paused, time: music ? music.currentTime : 0, musicOn,
    wind: windGain ? { level: windV, cut: windF } : null, swooshes: swooshN,
    peaks: Object.fromEntries(Object.entries(SND).map(([n, b]) => { const d = b.getChannelData(0); let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); return [n, +m.toFixed(3)]; })) }),
  // b50: hit counts per kart (prop hits and kart bumps, as episodes)
  bench: () => BEN.result,
  // b53: the player's moves (loop, snow ride, grip) and how many each kart made
  // b79c test hook: how much of the Kid's eyes is on screen as play draws it (props covering him, the face fade on):
  // his eyes drawn flat magenta (1) alone and (2) in the scene with karts (and their shadows, ribbons, speed lines),
  // sprites, the glass and the snow hidden; an eye pixel of (1) that is not magenta in (2) is covered. Not part of play.
  // b79e (owner 2026-12-16: keep the floor hiding him as it physically does; the check counts props only): (3) the same
  // scene with every faded surface above KS.fade.above removed (fade ellipse huge, keep 0) leaves only the floor and what
  // the fade never touches: eye pixels it hides are floorHidden; props are judged on the rest (propShare). kidSeen: pixels
  // the whole Kid changes in that scene in play colours (drawn vs not drawn; owner: count what a player sees).
  kidCover: () => {
    if (!kidIn) return null;
    const em = KID.eyeMat, w = 240, h = Math.round(240 / camera.aspect), rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), A = new Uint8Array(w * h * 4), B = new Uint8Array(w * h * 4), bg = scene.background;
    const isKart = (o) => { for (let p = o; p; p = p.parent) if (kartObjs.some((k) => k.g === p)) return true; return o === shadows; };
    const hid = [], others = [];
    scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isSprite || o.isInstancedMesh) || !o.visible || KID.drawn.includes(o)) return;
      if (o.isPoints || o.isSprite || o === glass || o === streaks || o.material === ribMat || isKart(o)) { hid.push(o); o.visible = false; } else others.push(o); });
    const draw = (buf) => { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf); };
    // the face fade's ellipse is in screen pixels: scale it to this small target for the two renders, then put it back
    renderer.getDrawingBufferSize(kfS); const sx = w / kfS.x, sy = h / kfS.y, c0 = KFU.kfC.value.clone(), r0 = KFU.kfR.value.clone();
    KFU.kfC.value.set(c0.x * sx, c0.y * sy); KFU.kfR.value.set(r0.x * sx, r0.y * sy, r0.z * sy);
    em.uniforms.mono.value = 1; scene.background = null; for (const o of others) o.visible = false; draw(B); for (const o of others) o.visible = true; draw(A);
    const F = new Uint8Array(w * h * 4), on0 = KFU.kfOn.value, k0 = KFU.kfKeep.value;
    KFU.kfOn.value = 1; KFU.kfKeep.value = 0; KFU.kfR.value.set(1e6, 1e6, 1e6); draw(F); KFU.kfOn.value = on0; KFU.kfKeep.value = k0; em.uniforms.mono.value = 0;
    // b89m: kidSeen drawn with the ellipse still scaled to this target (it was drawn after the restore: the fade sat at
    // full-screen pixels in a 240-wide target, so faded props counted as covering him)
    const S1 = new Uint8Array(w * h * 4), S0 = new Uint8Array(w * h * 4); draw(S1); for (const m of KID.drawn) m.visible = false; draw(S0); for (const m of KID.drawn) m.visible = true;
    KFU.kfC.value.copy(c0); KFU.kfR.value.copy(r0);
    let kidSeen = 0; const seenAt = []; for (let j = 0; j < S1.length; j += 4) if (Math.abs(S1[j] - S0[j]) + Math.abs(S1[j + 1] - S0[j + 1]) + Math.abs(S1[j + 2] - S0[j + 2]) > 12) { if (kidSeen++ < 3) seenAt.push([j / 4 % w, Math.floor(j / 4 / w), S1[j], S1[j + 1], S1[j + 2], S0[j], S0[j + 1], S0[j + 2]]); }
    for (const o of hid) o.visible = true; scene.background = bg; renderer.setRenderTarget(null); rt.dispose();
    // b96: the fade is by covered samples (b94), so this target needs samples too (without them no prop faded, not even for
    // the floor-only picture F, and propCovered was always 0). A pixel one sample in four of which is a prop counts a quarter
    const mag = (X, j) => X[j] > 200 && X[j + 1] < 60 && X[j + 2] > 200, hid1 = (X, j) => mag(X, j) ? 0 : X[j] > 150 && X[j + 1] < 100 && X[j + 2] > 150 ? 0.25 : 1; let eyePx = 0, cov = 0, floorPx = 0, propPx = 0;
    for (let i = 0; i < w * h; i++) { const j = i * 4; if (!mag(B, j)) continue; eyePx++; const c = hid1(A, j); cov += c; if (!mag(F, j)) floorPx++; else propPx += c; }
    const open = eyePx - floorPx;
    return { eyePixels: eyePx, covered: cov, share: eyePx ? +(cov / eyePx).toFixed(4) : 0, floorHidden: floorPx, propCovered: propPx, propShare: open ? +(propPx / open).toFixed(4) : 0, kidSeen, seenAt };
  },
  // b55 test hook: share of the Kid's outline not hidden by the globe's props and floor, from the current camera
  // (a small mask render; built on first use, not part of play)
  kidVis: () => {
    if (!kidIn) return null;
    const w = 200, h = Math.round(200 / camera.aspect), rt = kidVisRT || (kidVisRT = new THREE.WebGLRenderTarget(w, h)), buf = new Uint8Array(w * h * 4);
    const white = new THREE.MeshBasicMaterial({ color: '#fff' }), black = new THREE.MeshBasicMaterial({ color: '#000' }), prevAuto = renderer.autoClear, bg = scene.background;
    const count = () => { renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf); let n = 0; for (let i = 0; i < buf.length; i += 4) if (buf[i] > 128) n++; return n; };
    scene.background = null; renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1);
    KID.root.visible = false; scene.overrideMaterial = black; renderer.clear(); renderer.render(scene, camera);
    KID.root.visible = true; for (const m of KID.drawn) m.visible = false; KID.root.traverse((o) => { if (o.isMesh && !KID.drawn.includes(o)) o.visible = true; o.layers.set(1); }); camera.layers.set(1); scene.overrideMaterial = white; renderer.autoClear = false; renderer.render(scene, camera);
    const seen = count(); renderer.clear(); renderer.render(scene, camera); const all = count();
    // the same for his eyes alone (they carry the tell): depth from the race and the rest of him, then the eyes
    const eyes = [KID.root.getObjectByName('eye_l'), KID.root.getObjectByName('eye_r')];
    for (const e of eyes) e.layers.set(2);
    camera.layers.set(0); camera.layers.enable(1); scene.overrideMaterial = black; renderer.clear(); renderer.render(scene, camera);
    camera.layers.set(2); scene.overrideMaterial = white; renderer.render(scene, camera); const eSeen = count();
    renderer.clear(); renderer.render(scene, camera); const eAll = count();
    KID.root.traverse((o) => { o.layers.set(0); if (o.isMesh) o.visible = KID.drawn.includes(o); }); camera.layers.set(0); scene.overrideMaterial = null; renderer.autoClear = prevAuto; scene.background = bg; renderer.setRenderTarget(null);
    white.dispose(); black.dispose();
    return { seen, all, share: all ? +(seen / all).toFixed(3) : 0, screen: +(all / (w * h)).toFixed(3), eyes: eAll ? +(eSeen / eAll).toFixed(3) : 0, eyesOnScreen: eAll };
  },
  // b54: the Kid's shot: on, in the scene, field of view, his reach and grip
  kid: () => ({ eyesNdc: kidIn ? (camera.updateMatrixWorld(), kE.set(0, kidEye.y, kidEye.z).applyMatrix4(KID.root.matrix).project(camera), [+kE.x.toFixed(3), +kE.y.toFixed(3), +kE.z.toFixed(6)]) : null, model: !!KID, shot: kidTell, inScene: kidIn, upright: kidUp, reach: kidQPose.reach, grip: kidQPose.grip, gx: +kidQPose.gx.toFixed(2) }),
  // b69 test hook, read-only: each kart's position on the route, home or not, and the finish banner's state
  camlog: () => (CAMLOG ? Array.from(CAMLOG.subarray(0, camLogN * 8)) : null),
  arm: () => ({ f: camArmF, snaps: camSnapN }),
  // b75e test hook, read-only: the YOU marker and the camera's place (start view check)
  start: () => ({ you: youSpr.visible, me: race.player, cam: [camera.position.x, camera.position.y, camera.position.z], karts: race.karts.map((k) => [k.p[0], k.p[1], k.p[2]]) }),
  motion: () => ({ me: race.player, plap: race.karts[race.player].lap, karts: race.karts.map((k) => [k.p[0], k.p[2], k.finished]), finUp, finFor: finUp ? (performance.now() - finAt) / 1000 : -1, resultsOpen, phase: race.phase }),
  hits: () => race.karts.map((k) => ({ driver: k.driver, prop: k.propHits, kart: k.kartHits, lap: k.lap, finished: k.finished, finishT: k.finishT })),
};
