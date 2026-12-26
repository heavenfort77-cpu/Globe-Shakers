// b52 route border (owner 2026-12-12: "the white and green line can use prop to border it to show track"; chosen: low
// props that karts drive over, props replace the painted line and the gate bar, a festival set per globe).
// Each layout gets its border built once as a few InstancedMeshes (one per prop type, one shared standard material);
// a lantern pair stands at every gate, and the next gate's pair glows (2 instances, moved only when the gate changes).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BORDER as BD } from './race_config.js';
import { onOther } from './road_shape.js';

// colour every vertex of a geometry (linear colour from an sRGB hex), or by a function of its position
function paint(g, hex, fn) {
  const c = new THREE.Color(hex), c2 = new THREE.Color(), p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = fn ? c2.set(fn(p.getX(i), p.getY(i), p.getZ(i))) : c; a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const box = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
// prop shapes, world units: x across the route, y up from the surface, z along the route
const SHAPES = {
  // a short run of picket fence, as long as the border step
  fence(L) {
    const s = BD.fence, parts = [box(s.rail, s.rail, L, 0, s.h * 0.35, 0, s.colour), box(s.rail, s.rail, L, 0, s.h * 0.75, 0, s.colour)];
    for (let k = 0; k < s.pickets; k++) parts.push(box(s.picket, s.h, s.picket * 0.6, 0, s.h / 2, -L / 2 + (k + 0.5) * L / s.pickets, s.colour));
    return mergeGeometries(parts.map((g) => g.toNonIndexed()));
  },
  // a candy cane, red and white bands, hook toward the road
  cane() {
    const s = BD.cane, band = (x, y) => (Math.floor(y / s.band) % 2 ? s.red : s.white);
    const stem = paint(new THREE.CylinderGeometry(s.r, s.r, s.h, 6, 6).translate(0, s.h / 2, 0), null, band);
    const hook = paint(new THREE.TorusGeometry(s.hookR, s.r, 4, 6, Math.PI).translate(s.hookR, s.h, 0), s.red);
    return mergeGeometries([stem.toNonIndexed(), hook.toNonIndexed()]);
  },
  // a lantern on a post: the gate marker (b67: the lamp takes the set's colour when one is given)
  lantern(L, c) {
    const s = BD.lantern;
    return mergeGeometries([box(s.post, s.h, s.post, 0, s.h / 2, 0, s.postColour), box(s.lamp, s.lamp, s.lamp, 0, s.h + s.lamp / 2, 0, c || s.lampColour),
      box(s.lamp * 1.3, s.lamp * 0.25, s.lamp * 1.3, 0, s.h + s.lamp * 1.1, 0, s.postColour)].map((g) => g.toNonIndexed()));
  },
  // b67 (owner 2026-12-14 02:45 "prop should be lining the track, i should not be seeing lines"): a festival set for every
  // globe. Low plain-shape props karts drive over (no colliders), sizes in BD.props; "shape:#colour" in a set picks the paint.
  // toy building block (workshop)
  block(L, c) { const s = BD.props.block; return box(s, s, s, 0, s / 2, 0, c).toNonIndexed(); },
  // ice crystal (ice palace)
  crystal(L, c) { const s = BD.props.crystal; return paint(new THREE.OctahedronGeometry(s.r, 0).scale(1, s.tall, 1).translate(0, s.r * s.tall, 0), c).toNonIndexed(); },
  // party popper cone, open end up (New Year's Eve)
  popper(L, c) { const s = BD.props.popper; return paint(new THREE.ConeGeometry(s.r, s.h, 7).rotateX(Math.PI).translate(0, s.h / 2, 0), c).toNonIndexed(); },
  // gold coin standing on its edge, facing along the road (New Year's Eve, Lunar New Year)
  coin(L, c) { const s = BD.props.coin; return paint(new THREE.CylinderGeometry(s.r, s.r, s.t, 10).rotateZ(Math.PI / 2).translate(0, s.r, 0), c).toNonIndexed(); },
  // round paper lantern with gold caps (Lunar New Year)
  paperlantern(L, c) {
    const s = BD.props.paperlantern;
    return mergeGeometries([paint(new THREE.SphereGeometry(s.r, 8, 6).scale(1, 0.8, 1).translate(0, s.r * 0.8 + s.cap, 0), c),
      paint(new THREE.CylinderGeometry(s.r * 0.45, s.r * 0.45, s.cap, 8).translate(0, s.cap / 2, 0), s.gold),
      paint(new THREE.CylinderGeometry(s.r * 0.45, s.r * 0.45, s.cap, 8).translate(0, s.r * 1.6 + s.cap * 1.5, 0), s.gold)].map((g) => g.toNonIndexed()));
  },
  // heart, upright, facing across the road (Valentine's)
  heart(L, c) {
    const s = BD.props.heart, r = s.r;
    return mergeGeometries([paint(new THREE.SphereGeometry(r, 8, 6).translate(-r * 0.7, r * 2.2, 0), c), paint(new THREE.SphereGeometry(r, 8, 6).translate(r * 0.7, r * 2.2, 0), c),
      paint(new THREE.ConeGeometry(r * 1.55, r * 2.2, 4).rotateX(Math.PI).rotateY(Math.PI / 4).scale(1, 1, 0.55).translate(0, r * 1.1, 0), c)].map((g) => g.toNonIndexed()))
      .rotateY(Math.PI / 2);
  },
  // painted egg (Easter)
  egg(L, c) { const s = BD.props.egg; return paint(new THREE.SphereGeometry(s.r, 8, 6).scale(1, s.tall, 1).translate(0, s.r * s.tall, 0), c).toNonIndexed(); },
  // pumpkin with a stem (Halloween)
  pumpkin(L, c) {
    const s = BD.props.pumpkin;
    return mergeGeometries([paint(new THREE.SphereGeometry(s.r, 10, 6).scale(1, 0.75, 1).translate(0, s.r * 0.75, 0), c),
      paint(new THREE.CylinderGeometry(s.r * 0.15, s.r * 0.2, s.r * 0.5, 5).translate(0, s.r * 1.6, 0), s.stem)].map((g) => g.toNonIndexed()));
  },
};
// "shape:#colour" -> [shape, colour]
const parse = (t) => { const i = t.indexOf(':'); return i < 0 ? [t, null] : [t.slice(0, i), t.slice(i + 1)]; };

// b81 S7 (owner 2026-12-20 00:46 picks "fence rhythm"): sp = SPEED_FX (or null): when sp.posts, a slim post stands every
// sp.postEvery border steps on both sides, just outside the border line, so the eye counts them going past
export function createBorder(scene, race, track, sp) {
  const set = BD.sets[track];
  if (!BD.on || !set) return null;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
  const glowMat = new THREE.MeshBasicMaterial({ color: BD.nextGlow });
  const geos = {}; for (const t of new Set([...set.edge, set.gate])) { const [sh, c] = parse(t); geos[t] = SHAPES[sh](BD.step * 0.92, c); }
  const posts = sp && sp.posts;
  // b120 (owner 2026-12-26 11:30, review "the roadside posts look unfinished: two plain boxes"): a striped pole with a ball on top, in the
  // globe's own two colours, standing on a small foot
  if (posts) { const [c, c2, c3] = sp.postLook[track] || sp.postColours, r = sp.postW / 2, h = sp.postH, n = sp.postBands, b = h / n, L = [];
    for (let i = 0; i < n; i++) L.push(paint(new THREE.CylinderGeometry(r, r, b, 7, 1, true).translate(0, b * (i + 0.5), 0), i % 2 ? c2 : c));
    L.push(paint(new THREE.CylinderGeometry(r * 1.5, r * 1.9, h * 0.1, 7).translate(0, h * 0.05, 0), c3), paint(new THREE.IcosahedronGeometry(r * 1.75, 1).translate(0, h + r * 1.2, 0), c3)); geos.__post = mergeGeometries(L.map((g) => (g.index ? g.toNonIndexed() : g))); }
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3();
  // the frame at route point i, moved across the route by off (world units)
  function frame(rt, i, off, out) {
    const i3 = i * 3; N.set(rt.nrm[i3], rt.nrm[i3 + 1], rt.nrm[i3 + 2]); T.set(rt.tan[i3], rt.tan[i3 + 1], rt.tan[i3 + 2]); B.crossVectors(N, T);
    P.set(rt.pos[i3], rt.pos[i3 + 1], rt.pos[i3 + 2]).addScaledVector(B, off).addScaledVector(N, BD.lift);
    out.makeBasis(B, N, T); out.setPosition(P); return out;
  }
  // b119: nothing stands on the other road at a crossing
  const clash = (rt, i, m) => { const e = m.elements; return onOther(rt, i, e[12], e[13], e[14], BD.side + 0.002); };
  function build(rt) {
    const every = Math.max(1, Math.round(BD.step / rt.step)), gateGap = Math.ceil(BD.gateClear / rt.step), list = {};
    for (const t in geos) list[t] = [];
    const nearGate = (i) => rt.gates.some((g) => { const d = Math.abs(i - g); return Math.min(d, rt.n - d) < gateGap; });
    for (const side of [-1, 1]) {
      let k = 0;
      for (let i = 0; i < rt.n; i += every) {
        if (nearGate(i)) continue;
        const t = set.edge[k++ % set.edge.length];
        const m = frame(rt, i, side * BD.side, new THREE.Matrix4()); if (!clash(rt, i, m)) list[t].push(m);
      }
    }
    for (const g of rt.gates) for (const side of [-1, 1]) list[set.gate].push(frame(rt, g, side * (BD.side + BD.lantern.out), new THREE.Matrix4()));
    if (posts) for (let i = 0; i < rt.n; i += every * sp.postEvery) { if (nearGate(i)) continue; for (const side of [-1, 1]) { const m = frame(rt, i, side * (BD.side + sp.postOut), new THREE.Matrix4()); if (!clash(rt, i, m)) list.__post.push(m); } }
    const group = new THREE.Group(), meshes = []; let gateMesh = null;
    for (const t in list) {
      if (!list[t].length) continue;
      const m = new THREE.InstancedMesh(geos[t], mat, list[t].length);
      list[t].forEach((x, j) => m.setMatrixAt(j, x)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
      m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = false; group.add(m); meshes.push(m);
      if (t === set.gate) gateMesh = m;
    }
    group.matrixAutoUpdate = false; scene.add(group); return { group, meshes, gateMesh, gateMats: list[set.gate] };
  }
  const lay = { A: build(race.routes.A), B: build(race.routes.B) };
  // the next gate: its lantern pair glows
  const next = new THREE.InstancedMesh(geos[set.gate], glowMat, 2);
  next.matrixAutoUpdate = false; next.frustumCulled = true; scene.add(next);
  let lastRt = null, lastGate = -1, lastLay = null; const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  // the gate's own lantern pair hides while its glowing pair stands there (matrix writes only when the gate changes)
  // EVENT-START
  function gatePair(L, g, hide) { for (let s = 0; s < 2; s++) L.gateMesh.setMatrixAt(g * 2 + s, hide ? ZERO : L.gateMats[g * 2 + s]); L.gateMesh.instanceMatrix.needsUpdate = true; }
  // EVENT-END
  return {
    meshes: [...lay.A.meshes, ...lay.B.meshes, next],
    postGeo: geos.__post || null,
    groups: [lay.A.group, lay.B.group, next],
    // call per drawn frame: work only when the layout or the next gate changes
    // FRAME-START
    update(rt, layout, gate, finished) {
      next.visible = !finished;
      if (rt === lastRt && gate === lastGate) return;
      if (lastLay && lastGate >= 0) gatePair(lastLay, lastGate, false);
      lastRt = rt; lastGate = gate; lastLay = lay[layout]; lay.A.group.visible = layout === 'A'; lay.B.group.visible = layout === 'B';
      gatePair(lastLay, gate, true);
      const gi = rt.gates[gate];
      next.setMatrixAt(0, frame(rt, gi, -(BD.side + BD.lantern.out), M)); next.setMatrixAt(1, frame(rt, gi, BD.side + BD.lantern.out, M));
      next.instanceMatrix.needsUpdate = true; next.computeBoundingSphere();
    },
    // FRAME-END
    showAll() { lay.A.group.visible = lay.B.group.visible = next.visible = true; },
  };
}
