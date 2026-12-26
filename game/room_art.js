// b120 (owner 2026-12-26 11:30, playtest review "put something huge in the empty room"): the Kid's things on the table outside the glass: a
// mug of cocoa, a jar of pencils, a stack of picture books. They stand where the room was flat brown, tilt with the room, and show how
// small the racers are. One draw each, colours per vertex. Sizes and places in race_config.js ROOM_THINGS.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOM_THINGS as T } from './race_config.js';

function paint(g, hex, fn) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color(hex), d = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const k = fn ? d.set(fn(p.getX(i), p.getY(i), p.getZ(i)) || hex) : c; a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
const V = (x, y) => new THREE.Vector2(x, y);
function mug(q) {
  const r = q.r, h = q.h, t = r * 0.09, out = [];
  // the wall with a rounded lip and foot, in and out
  out.push(paint(new THREE.LatheGeometry([V(0, 0), V(r * 0.86, 0), V(r * 0.96, h * 0.03), V(r, h * 0.1), V(r, h * 0.36)], 40), q.cup), paint(new THREE.LatheGeometry([V(r, h * 0.36), V(r, h * 0.62)], 40), q.band),
    paint(new THREE.LatheGeometry([V(r, h * 0.62), V(r, h * 0.97), V(r - t * 0.5, h), V(r - t, h * 0.97), V(r - t, h * 0.82)], 40), q.cup), paint(new THREE.CircleGeometry(r - t, 32).rotateX(-Math.PI / 2).translate(0, h * 0.86, 0), q.cocoa));
  // white snow dots on the band
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; out.push(paint(new THREE.SphereGeometry(r * 0.085, 10, 6).scale(1, 1, 0.3).rotateY(Math.PI / 2 - a).translate(Math.cos(a) * r, h * 0.49, Math.sin(a) * r), q.dot)); }
  out.push(paint(new THREE.TorusGeometry(h * 0.27, r * 0.13, 10, 24, Math.PI).rotateZ(-Math.PI / 2).scale(0.95, 1.05, 1).translate(r * 0.96, h * 0.5, 0), q.band));
  // marshmallows
  for (const [x, z, s, y] of [[-0.3, 0.2, 0.26, 0.9], [0.3, 0.3, 0.24, 0.9], [0.05, -0.36, 0.27, 0.91]]) { const w = r * s; out.push(paint(new THREE.LatheGeometry([V(0, -w * 0.6), V(w * 0.8, -w * 0.6), V(w, -w * 0.4), V(w, w * 0.4), V(w * 0.8, w * 0.6), V(0, w * 0.6)], 18).rotateX(0.25).rotateZ(x * 0.6).translate(x * r, h * y, z * r), q.mallow)); }
  return out;
}
function pencil(len, r, hex, top) {
  const g = [paint(new THREE.CylinderGeometry(r, r, len, 6, 1, true).translate(0, len / 2, 0), hex), paint(new THREE.CylinderGeometry(r * 0.32, r, r * 2.6, 6, 1, true).translate(0, len + r * 1.3, 0), top.wood), paint(new THREE.ConeGeometry(r * 0.32, r * 0.9, 6).translate(0, len + r * 3.05, 0), hex)];
  return mergeGeometries(g);
}
function jar(q) {
  const out = [paint(new THREE.LatheGeometry([V(0, 0), V(q.r, 0), V(q.r, q.h * 0.2)], 32), q.trim), paint(new THREE.LatheGeometry([V(q.r, q.h * 0.2), V(q.r, q.h * 0.85)], 32), q.cup), paint(new THREE.LatheGeometry([V(q.r, q.h * 0.85), V(q.r * 1.05, q.h * 0.87), V(q.r * 1.05, q.h), V(q.r * 0.93, q.h), V(q.r * 0.93, q.h * 0.4)], 32), q.trim)];
  q.pencils.forEach((c, i) => { const a = i / q.pencils.length * Math.PI * 2 + 0.4, lean = 0.2 + 0.06 * (i % 3), g = pencil(q.len * (1 - 0.09 * (i % 4)), q.pr, c, q); out.push(g.rotateX(lean).rotateY(a).translate(Math.sin(a) * q.r * 0.1, q.h * 0.06, Math.cos(a) * q.r * 0.1)); });
  return out;
}
function books(q) {
  const out = []; let y = 0;
  q.list.forEach(([w, d, h, c, rot], i) => { const cover = h * 0.12, part = (g, hex, yy, dx = 0) => out.push(paint(g.translate(dx, yy, 0).rotateY(rot).translate(0, y, 0), hex)); void i;
    part(new THREE.BoxGeometry(w, cover, d), c, cover / 2); part(new THREE.BoxGeometry(w * 0.95, h - cover * 2, d * 0.93), q.page, h / 2, w * 0.01); part(new THREE.BoxGeometry(w, cover, d), c, h - cover / 2); part(new THREE.BoxGeometry(w * 0.035, h, d), c, h / 2, -w * 0.485); part(new THREE.BoxGeometry(w * 0.037, h * 0.5, d * 0.5), q.gold, h / 2, -w * 0.487); y += h; });
  return out;
}
// a glass bauble with a gold cap, resting on the table; a present with a ribbon and a bow
function bauble(q) {
  const r = q.r, stripe = (x, y) => (Math.abs(y / r) < 0.2 ? q.band : Math.abs(Math.abs(y / r) - 0.32) < 0.05 ? q.gold : '');
  return [paint(new THREE.SphereGeometry(r, 40, 40), q.glass, stripe), paint(new THREE.CylinderGeometry(r * 0.2, r * 0.22, r * 0.2, 16).translate(0, r * 1.05, 0), q.gold), paint(new THREE.TorusGeometry(r * 0.12, r * 0.03, 8, 18).translate(0, r * 1.25, 0), q.gold)].map((g) => g.rotateZ(0.35).translate(0, r, 0));
}
function gift(q) {
  const { w, h, d } = q, t = w * 0.13, out = [paint(new THREE.BoxGeometry(w, h * 0.8, d).translate(0, h * 0.4, 0), q.paper), paint(new THREE.BoxGeometry(w * 1.05, h * 0.2, d * 1.05).translate(0, h * 0.88, 0), q.paper), paint(new THREE.BoxGeometry(t, h * 0.985, d * 1.06).translate(0, h * 0.4925, 0), q.ribbon), paint(new THREE.BoxGeometry(w * 1.06, h * 0.985, t).translate(0, h * 0.4925, 0), q.ribbon)];
  for (const s of [-1, 1]) out.push(paint(new THREE.TorusGeometry(w * 0.15, w * 0.045, 8, 20).scale(1.25, 0.8, 1.6).rotateZ(s * 0.45).translate(s * w * 0.17, h * 1.08, 0), q.ribbon));
  out.push(paint(new THREE.SphereGeometry(w * 0.07, 12, 8).translate(0, h * 1.03, 0), q.ribbon)); return out;
}
export function createRoomThings(parent) {
  if (!T.on) return null; const MAKE = { mug, jar, books, bauble, gift }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: T.rough, metalness: 0 }), items = [];
  for (const q of T.list) {
    const a = q.at * Math.PI / 180, g = mergeGeometries(MAKE[q.make](q)).rotateY(q.turn || 0); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.position.set(Math.sin(a) * q.far, T.table, Math.cos(a) * q.far); m.updateMatrix(); m.matrixAutoUpdate = false; parent.add(m); items.push({ m, sx: Math.sin(a), sz: Math.cos(a), far: q.far, k: 0 });
  }
  // FRAME-START
  // the Kid leans in where he looks (his head is wider than the globe): what stands there is pushed back behind him, and comes back after
  function update(dt, e, x, z) {
    const l = Math.hypot(x, z) || 1, f = 1 - Math.exp(-dt * T.pushRate);
    for (let i = 0; i < items.length; i++) { const o = items[i], c = (o.sx * x + o.sz * z) / l, want = e > 0 ? Math.min(1, Math.max(0, (c - T.pushFrom) / 0.35)) : 0, k = Math.abs(want - o.k) < 0.002 ? want : o.k + (want - o.k) * f;
      if (k === o.k) continue; o.k = k; const r = o.far + k * T.push; o.m.position.x = o.sx * r; o.m.position.z = o.sz * r; o.m.updateMatrix(); o.m.matrixWorldNeedsUpdate = true; }
  }
  // FRAME-END
  return { items, mat, update };
}
