// b86 road and deep snow (owner 2026-12-20 21:24 "slow areas beside the track ... a different colour for the track";
// 21:41 "snow outside of track should pile higher"). Look only in this file: one road strip and one snow-bank mesh per
// layout, built once at load (two draws for the shown layout). The slow-down off the road lives in dome_sim (RS.slow).
import * as THREE from 'three';
import { ROAD_SNOW as RS, BORDER as BD } from './race_config.js';
import { surfaceAt, WALL } from './track_geom.js';

const S = {};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// bank height (world units) at distance d outside the road's edge
function bankH(d) { const b = RS.bank; return b.h * smooth(b.start, b.start + b.rise, d) * (1 - smooth(b.width - b.fall, b.width, d)); }

// route samples bucketed on a coarse grid, to find where another part of the same route passes close by
function routeGrid(rt, cell) {
  const g = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < rt.n; i++) { const k = key(rt.pos[i * 3], rt.pos[i * 3 + 1], rt.pos[i * 3 + 2]); if (!g.has(k)) g.set(k, []); g.get(k).push(i); }
  return { near(x, y, z, i0, r, skip) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell); let best = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = g.get(`${cx + a},${cy + b},${cz + c}`); if (!l) continue;
      for (const j of l) { const di = Math.abs(j - i0), dd = Math.min(di, rt.n - di); if (dd < skip) continue;
        const d = Math.hypot(rt.pos[j * 3] - x, rt.pos[j * 3 + 1] - y, rt.pos[j * 3 + 2] - z); if (d < best) best = d; }
    }
    return best < r ? best : Infinity;
  } };
}

function build(rt, track, look) {
  const stride = Math.max(1, Math.round(RS.every / rt.step)), half = BD.side - RS.roadInset, col = new THREE.Color(), edge = new THREE.Color();
  col.set(look.road); edge.set(look.edge);
  const grid = routeGrid(rt, RS.bank.width + half + 0.004), skip = Math.ceil(RS.selfSkip / rt.step), clearR = half + RS.bank.clear;
  const P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3();
  const rows = []; for (let i = 0; i < rt.n; i += stride) rows.push(i);
  // road: columns across (edge, inner, inner, edge), lifted off the surface
  const across = [-half, -half + RS.edgeW, half - RS.edgeW, half], rp = [], rc = [], ri = [];
  // banks: per side, RS.bank.cols columns from the road edge outward
  const bc = RS.bank.cols, bp = [], bn = [], bcol = [], bi = [], snow = new THREE.Color(RS.bank.colour), snowLow = new THREE.Color(RS.bank.foot);
  for (let r = 0; r < rows.length; r++) {
    const i = rows[r], i3 = i * 3;
    P.set(rt.pos[i3], rt.pos[i3 + 1], rt.pos[i3 + 2]); N.set(rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]); T.set(rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]); B.crossVectors(N, T).normalize();
    for (let c = 0; c < 4; c++) {
      const o = across[c], x = P.x + B.x * o, y = P.y + B.y * o, z = P.z + B.z * o; surfaceAt(x, y, z, S);
      rp.push(S.x + S.nx * RS.lift, S.y + S.ny * RS.lift, S.z + S.nz * RS.lift); const k = c === 0 || c === 3 ? edge : col; rc.push(k.r, k.g, k.b);
    }
    // banks only on the floor (snow piles where it can lie), fading out before the fillet
    surfaceAt(P.x, P.y, P.z, S); const floorK = 1 - smooth(WALL.sFloor - RS.bank.floorFade, WALL.sFloor, S.s);
    for (const side of [-1, 1]) for (let c = 0; c < bc; c++) {
      const d = RS.bank.width * c / (bc - 1), o = side * (half + d);
      surfaceAt(P.x + B.x * o, P.y + B.y * o, P.z + B.z * o, S);
      // no snow where another part of this route runs close by (crossings, hairpins), so it never buries the road
      const other = grid.near(S.x, S.y, S.z, i, clearR + RS.bank.clearRamp, skip);
      const clear = other === Infinity ? 1 : smooth(clearR, clearR + RS.bank.clearRamp, other);
      const h = bankH(d) * floorK * clear;
      bp.push(S.x + S.nx * (h + RS.lift * 0.5), S.y + S.ny * (h + RS.lift * 0.5), S.z + S.nz * (h + RS.lift * 0.5)); bn.push(S.nx, S.ny, S.nz);
      const k = h / RS.bank.h; bcol.push(snowLow.r + (snow.r - snowLow.r) * k, snowLow.g + (snow.g - snowLow.g) * k, snowLow.b + (snow.b - snowLow.b) * k);
    }
    if (r === 0) continue;
    const a = (r - 1) * 4, b = r * 4; for (let c = 0; c < 3; c++) ri.push(a + c, b + c, a + c + 1, a + c + 1, b + c, b + c + 1);
    for (let s = 0; s < 2; s++) { const a2 = ((r - 1) * 2 + s) * bc, b2 = (r * 2 + s) * bc;
      for (let c = 0; c < bc - 1; c++) { if (s === 0) bi.push(a2 + c + 1, b2 + c + 1, a2 + c, a2 + c, b2 + c + 1, b2 + c); else bi.push(a2 + c, b2 + c, a2 + c + 1, a2 + c + 1, b2 + c, b2 + c + 1); } }
  }
  // close the loop
  const L = rows.length - 1;
  for (let c = 0; c < 3; c++) ri.push(L * 4 + c, c, L * 4 + c + 1, L * 4 + c + 1, c, c + 1);
  for (let s = 0; s < 2; s++) { const a2 = (L * 2 + s) * bc, b2 = s * bc;
    for (let c = 0; c < bc - 1; c++) { if (s === 0) bi.push(a2 + c + 1, b2 + c + 1, a2 + c, a2 + c, b2 + c + 1, b2 + c); else bi.push(a2 + c, b2 + c, a2 + c + 1, a2 + c + 1, b2 + c, b2 + c + 1); } }
  const road = new THREE.BufferGeometry(); road.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); road.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); road.setIndex(ri); road.computeVertexNormals();
  const bank = new THREE.BufferGeometry(); bank.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bank.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3)); bank.setIndex(bi); bank.computeVertexNormals();
  return { road, bank };
}

// scene: the race scene; race: dome race (routes A and B); track: globe id; look: ?roadlook=N picks a sample look
export function createRoadSnow(scene, race, track, lookN) {
  if (!RS.on) return null;
  const looks = RS.looks[track] || RS.looks.default, look = looks[Math.min(looks.length - 1, lookN | 0)];
  const roadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: RS.roadRough, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const bankMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const lay = {}, meshes = [];
  for (const L of ['A', 'B']) {
    const g = build(race.routes[L], track, look), group = new THREE.Group();
    for (const [geo, mat] of [[g.road, roadMat], [g.bank, bankMat]]) {
      geo.computeBoundingSphere(); const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; group.add(m); meshes.push(m);
    }
    group.matrixAutoUpdate = false; group.visible = L === race.layout; scene.add(group); lay[L] = group;
  }
  let shown = race.layout;
  return {
    meshes,
    // per drawn frame: writes only when the layout changes
    // FRAME-START
    update(layout) { if (layout === shown) return; shown = layout; lay.A.visible = layout === 'A'; lay.B.visible = layout === 'B'; },
    // FRAME-END
  };
}
