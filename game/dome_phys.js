// Collisions for race model 2 with Jolt Physics (jolt-physics 1.1.2, MIT; owner: "use jolt for collisions").
// Karts are dynamic boxes, the props of the globe one static compound of simple boxes (assets/colliders.json).
// Each step every kart is put at its pose with the velocity the race logic wants; Jolt solves kart-kart and
// kart-prop contacts; the correction goes back to the kart. Scaled up 1000x so Jolt works at the sizes it is tuned for.
import { RACE as R, DOME as G, SET_PIECE } from './race_config.js';
import { mound } from './track_geom.js';
import { TRACK_CONFIG as TCF } from './tracks.js';
import { stickToSurface } from './dome_sim.js';

const K = R.physScale;
function quatFromBasis(x, y, z, out) {
  const m00 = x[0], m01 = y[0], m02 = z[0], m10 = x[1], m11 = y[1], m12 = z[1], m20 = x[2], m21 = y[2], m22 = z[2], tr = m00 + m11 + m22;
  let qx, qy, qz, qw;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); qw = 0.25 / s; qx = (m21 - m12) * s; qy = (m02 - m20) * s; qz = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); qw = (m21 - m12) / s; qx = 0.25 * s; qy = (m01 + m10) / s; qz = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); qw = (m02 - m20) / s; qx = (m01 + m10) / s; qy = 0.25 * s; qz = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); qw = (m10 - m01) / s; qx = (m02 + m20) / s; qy = (m12 + m21) / s; qz = 0.25 * s; }
  out.Set(qx, qy, qz, qw);
}

// b83 G1: roll = { cfg (ROLL), set } or null. Owner 2026-12-20 chose "roll out beside the road": big props beside the road
// are sources; when the Kid's tilt starts (after his eyes and hand), each source on the uphill side of the road lets go of
// perRelease balls from its downhill edge; they roll across the road (their own model: tilt pull + mound slope; Jolt solves
// bumps with props and karts) and vanish at the foot of the glass or after lifeMax. Fixed pool; state on race.roll.
function pickSources(race, boxes, cfg) {
  const P = race.routes.A.pos, n = P.length / 3, out = [];
  const rows = [];
  for (const [cx, cz, hx, hz] of boxes || []) {
    if (4 * hx * hz < cfg.srcArea) continue;
    let best = 1, bi = 0;
    for (let i = 0; i < n; i++) { const dx = Math.max(0, Math.abs(P[i * 3] - cx) - hx), dz = Math.max(0, Math.abs(P[i * 3 + 2] - cz) - hz), d = Math.hypot(dx, dz); if (d < best) { best = d; bi = i; } }
    if (best >= cfg.srcRoadMin && best <= cfg.srcRoadMax) rows.push({ cx, cz, hx, hz, area: 4 * hx * hz, ri: bi, rx: P[bi * 3], rz: P[bi * 3 + 2] });
  }
  rows.sort((a, b) => b.area - a.area);
  for (const r of rows) {
    if (out.length >= cfg.sources) break;
    if (out.some((o) => Math.min(Math.abs(o.ri - r.ri), n - Math.abs(o.ri - r.ri)) < n * cfg.srcSpread || Math.hypot(o.cx - r.cx, o.cz - r.cz) < cfg.srcGap)) continue;
    out.push(r);
  }
  return out;
}
function inBox(boxes, x, z, pad) { for (const [cx, cz, hx, hz] of boxes || []) if (Math.abs(x - cx) < hx + pad && Math.abs(z - cz) < hz + pad) return true; return false; }
export function createDomePhysics(J, race, boxes, roll) {
  // b124: Jolt copies every value it is given; tmp holds ours, all freed once the bodies stand (69-154 KB a race stayed behind before)
  const tmp = [], T_ = (o) => { tmp.push(o); return o; };
  const of = new J.ObjectLayerPairFilterTable(2); of.EnableCollision(0, 1); of.EnableCollision(1, 1);
  const bp = new J.BroadPhaseLayerInterfaceTable(2, 2); bp.MapObjectToBroadPhaseLayer(0, T_(new J.BroadPhaseLayer(0))); bp.MapObjectToBroadPhaseLayer(1, T_(new J.BroadPhaseLayer(1)));
  const st = new J.JoltSettings(); st.mObjectLayerPairFilter = of; st.mBroadPhaseLayerInterface = bp;
  st.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, of, 2);
  const jolt = new J.JoltInterface(st); J.destroy(st);
  const ps = jolt.GetPhysicsSystem(), bi = ps.GetBodyInterface(), zero = new J.Vec3(0, 0, 0); ps.SetGravity(zero);
  const pset = ps.GetPhysicsSettings(); pset.mBaumgarte = R.physBaumgarte; pset.mNumPositionSteps = R.physPositionSteps; ps.SetPhysicsSettings(pset);
  // props: one static compound of boxes standing on the mound
  let propsId = null;
  // b103: the toy train moves: its parked boxes come out of the fixed props (set_piece.js holds its own moving box)
  if (race.train && boxes) { const T = SET_PIECE.train; boxes = boxes.filter(([cx, cz]) => !(cx > T.x0 - 0.005 && cx < T.railTo && Math.abs(cz - T.z) < 0.02)); }
  if (boxes && boxes.length) {
    const cs = T_(new J.StaticCompoundShapeSettings()), q = T_(new J.Quat(0, 0, 0, 1)), v = T_(new J.Vec3(0, 0, 0)), he = T_(new J.Vec3(0, 0, 0));
    for (const [cx, cz, hx, hz, h] of boxes) {
      const base = mound(Math.hypot(cx, cz)), hy = (h + 0.002) / 2;
      he.Set(hx * K, hy * K, hz * K); v.Set(cx * K, (base - 0.002 + hy) * K, cz * K);
      cs.AddShape(v, q, new J.BoxShapeSettings(he, Math.min(hx, hy, hz) * K * 0.2), 0);
    }
    const shape = cs.Create().Get(), bcs = new J.BodyCreationSettings(shape, T_(new J.RVec3(0, 0, 0)), q, J.EMotionType_Static, 0);
    const body = bi.CreateBody(bcs); J.destroy(bcs); bi.AddBody(body.GetID(), J.EActivation_DontActivate); propsId = body.GetID();
  }
  // karts: boxes the size they are drawn, mass from the driver's weight
  const ids = [];
  for (const k of race.karts) {
    const cs = new J.BodyCreationSettings(new J.BoxShape(T_(new J.Vec3(R.kartHalfW * K, R.kartHalfH * K, R.kartHalfL * K)), R.kartHalfH * K * 0.4, null),
      T_(new J.RVec3(1e4 + k.i * 50, 0, 0)), T_(new J.Quat(0, 0, 0, 1)), J.EMotionType_Dynamic, 1);
    cs.mGravityFactor = 0; cs.mRestitution = R.bumpRestitution; cs.mFriction = R.bumpFriction; cs.mMotionQuality = J.EMotionQuality_LinearCast;
    cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = R.kartMass * k.dr.weight * (k.dr.shove || 1) * k.pk.hitMul;
    const b = bi.CreateBody(cs); J.destroy(cs); bi.AddBody(b.GetID(), J.EActivation_Activate); ids.push(b.GetID());
  }
  // b83 G1 loose balls (Jolt spheres moved by the race like the karts)
  // b84: a globe's set may override any ROLL value (source rules, release gap)
  const RL = roll && roll.set ? { ...roll.cfg, ...roll.set } : null, rIds = [];
  const PARK = 2e4;
  if (RL) {
    const m = roll.set.pool, src = pickSources(race, boxes, RL);
    race.roll = { n: m, x: new Float64Array(m), z: new Float64Array(m), y: new Float64Array(m), vx: new Float64Array(m), vz: new Float64Array(m), x0: new Float64Array(m), z0: new Float64Array(m),
      on: new Uint8Array(m), age: new Float64Array(m), out: new Float64Array(m), src, srcT: new Float64Array(src.length), hits: 0, moved: 0, releases: 0, released: 0, vanished: 0, full: 0, next: 0 };
    for (let i = 0; i < m; i++) {
      const cs = new J.BodyCreationSettings(new J.SphereShape(RL.radius * K), T_(new J.RVec3((PARK + i * 20) * K, 0, 0)), T_(new J.Quat(0, 0, 0, 1)), J.EMotionType_Dynamic, 1);
      cs.mGravityFactor = 0; cs.mRestitution = 0.3; cs.mFriction = 0.2; cs.mMotionQuality = J.EMotionQuality_LinearCast;
      cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = RL.mass;
      const b = bi.CreateBody(cs); J.destroy(cs); bi.AddBody(b.GetID(), J.EActivation_Activate); rIds.push(b.GetID());
    }
  }
  for (const o of tmp) J.destroy(o);
  tmp.length = 0;
  // the foot of the glass: where the snow mound ends
  const rimR = TCF.mound[TCF.mound.length - 1][0], rWant = new Float64Array(rIds.length * 2);
  const pos = new J.RVec3(0, 0, 0), vel = new J.Vec3(0, 0, 0), rot = new J.Quat(0, 0, 0, 1), L = [0, 0, 0];
  const n = race.karts.length, want = new Float64Array(n * 3), start = new Float64Array(n * 3), aim = new Float64Array(n * 3);
  return {
    contacts: 0, props: boxes ? boxes.length : 0,
    destroy() {
      for (const id of ids) { bi.RemoveBody(id); bi.DestroyBody(id); }
      for (const id of rIds) { bi.RemoveBody(id); bi.DestroyBody(id); }
      if (propsId) { bi.RemoveBody(propsId); bi.DestroyBody(propsId); }
      J.destroy(pos); J.destroy(vel); J.destroy(rot); J.destroy(zero); J.destroy(jolt);
    },
    // FRAME-START (per step: preallocated Jolt values only)
    resolve(race, dt) {
      for (let i = 0; i < n; i++) {
        const k = race.karts[i], id = ids[i];
        if (k.putT > 0 || k.hop || k.fl.m) { pos.Set(1e4 + i * 50, 0, 0); rot.Set(0, 0, 0, 1); bi.SetPositionAndRotation(id, pos, rot, J.EActivation_Activate); vel.Set(0, 0, 0); bi.SetLinearVelocity(id, vel); bi.SetAngularVelocity(id, zero); continue; }
        // a kart just set down by the Kid starts where it now is: never feed a jump in place to Jolt as a velocity
        if (k.warp) { k.p0[0] = k.p[0] - k.vel[0] * dt; k.p0[1] = k.p[1] - k.vel[1] * dt; k.p0[2] = k.p[2] - k.vel[2] * dt; k.warp = false; }
        const h = k.air ? 0 : R.kartHalfH;
        for (let a = 0; a < 3; a++) { start[i * 3 + a] = (k.p0[a] + k.n[a] * h) * K; aim[i * 3 + a] = (k.p[a] + k.n[a] * h) * K; want[i * 3 + a] = (aim[i * 3 + a] - start[i * 3 + a]) / dt; }
        L[0] = k.n[1] * k.f[2] - k.n[2] * k.f[1]; L[1] = k.n[2] * k.f[0] - k.n[0] * k.f[2]; L[2] = k.n[0] * k.f[1] - k.n[1] * k.f[0];
        quatFromBasis(L, k.n, k.f, rot);
        pos.Set(start[i * 3], start[i * 3 + 1], start[i * 3 + 2]); bi.SetPositionAndRotation(id, pos, rot, J.EActivation_Activate);
        vel.Set(want[i * 3], want[i * 3 + 1], want[i * 3 + 2]); bi.SetLinearVelocity(id, vel); bi.SetAngularVelocity(id, zero);
      }
      // b83b: release: while the globe is tipped (at least releaseShare of a full tilt) with the road downhill of a source, the
      // source lets a ball go every releaseGap seconds, from its side that faces the road (stepped out until clear of props)
      if (RL) {
        const ro = race.roll, gh = Math.hypot(race.g[0], race.g[2]), share = gh / (G.gravity * Math.sin(G.tiltMax * Math.PI / 180));
        for (let si = 0; si < ro.src.length; si++) {
          const sc = ro.src[si]; ro.srcT[si] = Math.max(0, ro.srcT[si] - dt);
          if (race.shake.phase || race.phase !== 'race' || share < RL.releaseShare || ro.srcT[si] > 0) continue;
          const dx = sc.rx - sc.cx, dz = sc.rz - sc.cz, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
          if ((race.g[0] * ux + race.g[2] * uz) / gh < RL.releaseDot) continue;
          let j = -1; for (let q = 0; q < ro.n; q++) { const c = (ro.next + q) % ro.n; if (!ro.on[c]) { j = c; break; } }
          if (j < 0) { ro.full++; continue; }
          ro.next = (j + 1) % ro.n; ro.srcT[si] = RL.releaseGap; ro.releases++;
          const edge = sc.hx * Math.abs(ux) + sc.hz * Math.abs(uz) + RL.radius + 0.0015;
          let x = sc.cx + ux * edge, z = sc.cz + uz * edge;
          for (let t = 0; t < 6 && inBox(boxes, x, z, RL.radius); t++) { x += ux * 0.003; z += uz * 0.003; }
          ro.x[j] = x; ro.z[j] = z; ro.x0[j] = x; ro.z0[j] = z; ro.y[j] = mound(Math.hypot(x, z)) + RL.radius;
          ro.vx[j] = ux * RL.kick; ro.vz[j] = uz * RL.kick; ro.on[j] = 1; ro.age[j] = 0; ro.out[j] = 0; ro.released++;
        }
        const gy = Math.max(1e-9, -race.g[1]), sh = race.shake.phase === 2, cap = R.vMaxRef * RL.maxSpeed, k5 = RL.rollShare * RL.gain;
        for (let i = 0; i < ro.n; i++) {
          ro.x0[i] = ro.x[i]; ro.z0[i] = ro.z[i];
          if (!ro.on[i]) continue;
          ro.age[i] += dt;
          const r = Math.hypot(ro.x[i], ro.z[i]) || 1e-9, ux = ro.x[i] / r, uz = ro.z[i] / r, sl = (mound(r) - mound(r + 0.002)) / 0.002 * RL.moundPull;
          // the pull along the floor: the tilt's sideways gravity plus the mound sloping down to the rim
          const ax = sh ? 0 : (race.g[0] + ux * gy * sl) * k5, az = sh ? 0 : (race.g[2] + uz * gy * sl) * k5;
          const a = Math.hypot(ax, az), v = Math.hypot(ro.vx[i], ro.vz[i]);
          if (v < 1e-5 && a < RL.stick * G.gravity * k5) { ro.vx[i] = 0; ro.vz[i] = 0; }
          else {
            ro.vx[i] += ax * dt; ro.vz[i] += az * dt;
            const v2 = Math.hypot(ro.vx[i], ro.vz[i]), f = Math.min(v2, RL.friction * G.gravity * dt);
            if (v2 > 0) { ro.vx[i] -= ro.vx[i] / v2 * f; ro.vz[i] -= ro.vz[i] / v2 * f; }
            const v3 = Math.hypot(ro.vx[i], ro.vz[i]); if (v3 > cap) { ro.vx[i] *= cap / v3; ro.vz[i] *= cap / v3; }
          }
          rWant[i * 2] = ro.vx[i]; rWant[i * 2 + 1] = ro.vz[i];
          pos.Set(ro.x[i] * K, ro.y[i] * K, ro.z[i] * K); bi.SetPosition(rIds[i], pos, J.EActivation_Activate);
          vel.Set(ro.vx[i] * K, 0, ro.vz[i] * K); bi.SetLinearVelocity(rIds[i], vel);
        }
      }
      jolt.Step(dt, 1);
      // b83: the balls take Jolt's answer (bumps), stay on the mound; at the foot of the glass or after lifeMax they go out
      // (popOut seconds to shrink in the drawing), then back to the pool, parked far away
      if (RL) {
        const ro = race.roll, rm = rimR - RL.radius;
        for (let i = 0; i < ro.n; i++) {
          if (!ro.on[i]) continue;
          if (ro.out[i] > 0) { ro.out[i] += dt; if (ro.out[i] >= RL.popOut) { ro.on[i] = 0; ro.vanished++; pos.Set((PARK + i * 20) * K, 0, 0); bi.SetPosition(rIds[i], pos, J.EActivation_DontActivate); vel.Set(0, 0, 0); bi.SetLinearVelocity(rIds[i], vel); } }
          const p = bi.GetPosition(rIds[i]), v = bi.GetLinearVelocity(rIds[i]);
          let x = p.GetX() / K, z = p.GetZ() / K; const vx = v.GetX() / K, vz = v.GetZ() / K;
          if (!ro.on[i]) continue;
          if (Math.abs(vx - rWant[i * 2]) + Math.abs(vz - rWant[i * 2 + 1]) > R.physQuiet * 0.5) ro.hits++;
          const r = Math.hypot(x, z);
          if (r > rm) { x = x / r * rm; z = z / r * rm; }
          if ((r > rm - 0.001 || ro.age[i] > RL.lifeMax) && ro.out[i] === 0) ro.out[i] = 1e-6;
          ro.x[i] = x; ro.z[i] = z; ro.vx[i] = vx; ro.vz[i] = vz; ro.y[i] = mound(Math.hypot(x, z)) + RL.radius;
          if (Math.abs(x - ro.x0[i]) + Math.abs(z - ro.z0[i]) > 1e-7) ro.moved++;
        }
      }
      // b83d: the karts take Jolt's answer (restored: b83b's rewrite had deleted this loop, so no kart was bumped)
      for (let i = 0; i < n; i++) {
        const k = race.karts[i]; if (k.putT > 0 || k.hop || k.fl.m) continue;
        const v = bi.GetLinearVelocity(ids[i]), p = bi.GetPosition(ids[i]), vx = v.GetX(), vy = v.GetY(), vz = v.GetZ();
        const ex = vx - want[i * 3], ey = vy - want[i * 3 + 1], ez = vz - want[i * 3 + 2];
        const qx = p.GetX() - aim[i * 3], qy = p.GetY() - aim[i * 3 + 1], qz = p.GetZ() - aim[i * 3 + 2];
        if (qx * qx + qy * qy + qz * qz < R.physQuietPos * R.physQuietPos * K * K && ex * ex + ey * ey + ez * ez < R.physQuiet * R.physQuiet * K * K) continue;
        this.contacts++;
        // b50: count hits per kart, one per contact episode (a new one after hitGap without contact): a kart close by, or a prop
        if (race.t - k.lastHitT > R.hitGap) {
          let near = false;
          for (let j = 0; j < n; j++) { if (j === i) continue; const o = race.karts[j], dx = o.p[0] - k.p[0], dy = o.p[1] - k.p[1], dz = o.p[2] - k.p[2]; if (dx * dx + dy * dy + dz * dz < R.kartHitNear * R.kartHitNear) { near = true; break; } }
          // b68: where the last prop hit was (route point and position), for tests/hand_steer_probe.mjs hit maps
          if (near) k.kartHits++; else { k.propHits++; k.propHitRi = k.ri; k.propHitX = k.p[0]; k.propHitZ = k.p[2]; }
          // b93: the Egg bounces off a bump with a burst
          if (k.pk.bounce > 0 && !k.air) { k.slingV = Math.max(k.flingT > 0 ? k.slingV : 1, k.pk.bounceTop); k.flingT = Math.max(k.flingT, k.pk.bounce); }
        }
        k.lastHitT = race.t;
        k.p[0] += qx / K; k.p[1] += qy / K; k.p[2] += qz / K;
        // b93: speed along the heading before the bump (perks: Santa and Jack-o'-Lantern keep some of what a bump takes)
        const vb = k.vel[0] * k.f[0] + k.vel[1] * k.f[1] + k.vel[2] * k.f[2];
        // nose-to-tail hits change the speed along the heading; side hits shove sideways and keep it
        const ef = ex * k.f[0] + ey * k.f[1] + ez * k.f[2];
        L[0] = k.n[1] * k.f[2] - k.n[2] * k.f[1]; L[1] = k.n[2] * k.f[0] - k.n[0] * k.f[2]; L[2] = k.n[0] * k.f[1] - k.n[1] * k.f[0];
        const el = ex * L[0] + ey * L[1] + ez * L[2];
        if (Math.abs(ef) > Math.abs(el) || k.air) { k.vel[0] = vx / K; k.vel[1] = vy / K; k.vel[2] = vz / K; }
        else { const sl = Math.max(-R.maxShove, Math.min(R.maxShove, el / K)); for (let a = 0; a < 3; a++) k.vel[a] = k.vel[a] * (1 - R.sideRub) + L[a] * sl; }
        if (k.pk.bumpKeep > 0 && !k.air) { const lost = vb - (k.vel[0] * k.f[0] + k.vel[1] * k.f[1] + k.vel[2] * k.f[2]); if (lost > 0) for (let a = 0; a < 3; a++) k.vel[a] += k.f[a] * lost * k.pk.bumpKeep; }
        if (!k.air) {
          stickToSurface(k);
          // a bump never pushes a kart past the speed cap
          const sp = Math.hypot(k.vel[0], k.vel[1], k.vel[2]), cap = R.vMaxRef * k.cl.top * R.boostCap;
          if (sp > cap) for (let a = 0; a < 3; a++) k.vel[a] *= cap / sp;
        }
      }
    },
    // FRAME-END
  };
}
