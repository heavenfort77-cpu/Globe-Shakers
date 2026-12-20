// b86 road and deep snow, the drawing (owner 2026-12-20 21:24 "slow areas beside the track and maybe a different colour
// for the track"; 21:41 "snow outside of track should pile higher"; 23:12 look B: festival colour per globe). One road strip
// and one snow-bank mesh per layout, built once at load (two draws for the shown layout). The bank shape and the slow-down
// are shared with the sim (road_shape.js), so what you see is what slows you.
import * as THREE from 'three';
import { ROAD_SNOW as RS } from './race_config.js';
import { GLOBES } from './config.js';
import { surfaceAt } from './track_geom.js';
import { ROAD_HALF, bankH, prepBanks } from './road_shape.js';

const S = {};
function build(rt, look, floorHex) {
  const stride = Math.max(1, Math.round(RS.every / rt.step)), half = ROAD_HALF, col = new THREE.Color(look.road), edge = new THREE.Color(look.edge);
  const K = prepBanks(rt), cols = RS.bank.cols;
  const foot = new THREE.Color(floorHex), top = foot.clone().lerp(new THREE.Color('#ffffff'), RS.bank.topLift);
  const P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3();
  const rows = []; for (let i = 0; i < rt.n; i += stride) rows.push(i);
  // road: columns across (edge, inner, inner, edge), lifted off the surface
  const across = [-half, -half + RS.edgeW, half - RS.edgeW, half], rp = [], rc = [], ri = [];
  const bp = [], bcol = [], bi = [];
  for (let r = 0; r < rows.length; r++) {
    const i = rows[r], i3 = i * 3;
    P.set(rt.pos[i3], rt.pos[i3 + 1], rt.pos[i3 + 2]); N.set(rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]); T.set(rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]); B.crossVectors(N, T).normalize();
    for (let c = 0; c < 4; c++) {
      const o = across[c]; surfaceAt(P.x + B.x * o, P.y + B.y * o, P.z + B.z * o, S);
      rp.push(S.x + S.nx * RS.lift, S.y + S.ny * RS.lift, S.z + S.nz * RS.lift); const k = c === 0 || c === 3 ? edge : col; rc.push(k.r, k.g, k.b);
    }
    for (let s = 0; s < 2; s++) for (let c = 0; c < cols; c++) {
      const d = RS.bank.width * c / (cols - 1), o = (s ? 1 : -1) * (half + d);
      surfaceAt(P.x + B.x * o, P.y + B.y * o, P.z + B.z * o, S);
      const h = bankH(d) * K[(i * 2 + s) * cols + c], up = h + RS.lift * 0.5;
      bp.push(S.x + S.nx * up, S.y + S.ny * up, S.z + S.nz * up);
      const k = h / RS.bank.h; bcol.push(foot.r + (top.r - foot.r) * k, foot.g + (top.g - foot.g) * k, foot.b + (top.b - foot.b) * k);
    }
    if (r === 0) continue;
    const a = (r - 1) * 4, b = r * 4;
    for (let c = 0; c < 3; c++) ri.push(a + c, b + c, a + c + 1, a + c + 1, b + c, b + c + 1);
    quadsBank(bi, r - 1, r, cols);
  }
  // close the loop
  const L = rows.length - 1;
  for (let c = 0; c < 3; c++) ri.push(L * 4 + c, c, L * 4 + c + 1, L * 4 + c + 1, c, c + 1);
  quadsBank(bi, L, 0, cols);
  const road = new THREE.BufferGeometry(); road.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); road.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); road.setIndex(ri); road.computeVertexNormals();
  const bank = new THREE.BufferGeometry(); bank.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bank.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3)); bank.setIndex(bi); bank.computeVertexNormals();
  return { road, bank };
}
// bank triangles between row ra and row rb (side 0 runs outward along -B: wound the other way so both face up)
function quadsBank(bi, ra, rb, cols) {
  for (let s = 0; s < 2; s++) { const a2 = (ra * 2 + s) * cols, b2 = (rb * 2 + s) * cols;
    for (let c = 0; c < cols - 1; c++) { if (s === 0) bi.push(a2 + c + 1, b2 + c + 1, a2 + c, a2 + c, b2 + c + 1, b2 + c); else bi.push(a2 + c, b2 + c, a2 + c + 1, a2 + c + 1, b2 + c, b2 + c + 1); } }
}

// scene: the race scene; race: dome race (routes A and B); track: globe id
export function createRoadSnow(scene, race, track) {
  if (!RS.on || !RS.looks[track]) return null;
  const g0 = GLOBES.find((g) => g.id === track), floorHex = g0 && g0.floor ? g0.floor : '#ffffff';
  const roadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: RS.roadRough, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const bankMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const lay = {}, meshes = [];
  for (const L of ['A', 'B']) {
    const g = build(race.routes[L], RS.looks[track], floorHex), group = new THREE.Group();
    for (const [geo, mat] of [[g.road, roadMat], [g.bank, bankMat]]) {
      geo.computeBoundingSphere(); const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; group.add(m); meshes.push(m);
    }
    group.matrixAutoUpdate = false; group.visible = L === race.layout; scene.add(group); lay[L] = group;
  }
  let shown = race.layout;
  return {
    meshes,
    // the two materials (race.js puts the floor grain on them)
    mats: [roadMat, bankMat],
    // per drawn frame: writes only when the layout changes
    // load warm-up: both layouts shown, so the hidden layout's meshes upload now and not at the first Globe Shake (cause:
    // perf-b86 run 94 lny and village r2 'geometries 62 -> 64' = the other layout's road + bank first drawn mid-race);
    // the next update() puts the right one back
    showAll() { lay.A.visible = true; lay.B.visible = true; shown = null; },
    // FRAME-START
    update(layout) { if (layout === shown) return; shown = layout; lay.A.visible = layout === 'A'; lay.B.visible = layout === 'B'; },
    // FRAME-END
  };
}
