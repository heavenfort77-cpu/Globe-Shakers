// Collisions for race model 2 with Jolt Physics (jolt-physics 1.1.2, MIT; owner: "use jolt for collisions").
// Karts are dynamic boxes, the props of the globe one static compound of simple boxes (assets/colliders.json).
// Each step every kart is put at its pose with the velocity the race logic wants; Jolt solves kart-kart and
// kart-prop contacts; the correction goes back to the kart. Scaled up 1000x so Jolt works at the sizes it is tuned for.
import { RACE as R, DOME as G } from './race_config.js';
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

// b83 G1: roll = { cfg (ROLL), set } or null. Loose balls rest on the snow mound; each step their own model moves them by the
// tilt's downhill pull (and the mound's slope), Jolt solves their bumps with props and karts like the karts' own, and the
// result is kept on race.roll (x, z, y, vx, vz and the previous step's x, z for drawing)
function placeRollers(race, boxes, cfg, n) {
  const x = new Float64Array(n), z = new Float64Array(n), rad = cfg.radius; let s = cfg.placeSeed >>> 0, k = 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let tries = 0; tries < 4000 && k < n; tries++) {
    const r = cfg.startMinR + (cfg.startMaxR - cfg.startMinR) * Math.sqrt(rnd()), a = rnd() * Math.PI * 2, px = Math.cos(a) * r, pz = Math.sin(a) * r;
    let ok = true;
    for (const L of ['A', 'B']) { const P = race.routes[L].pos; for (let i = 0; i < P.length && ok; i += 3) if ((P[i] - px) ** 2 + (P[i + 2] - pz) ** 2 < cfg.offRoute ** 2) ok = false; }
    if (ok && boxes) for (const [cx, cz, hx, hz] of boxes) if (Math.abs(px - cx) < hx + rad + cfg.offProp && Math.abs(pz - cz) < hz + rad + cfg.offProp) { ok = false; break; }
    for (let j = 0; j < k && ok; j++) if ((x[j] - px) ** 2 + (z[j] - pz) ** 2 < (rad * 3) ** 2) ok = false;
    if (ok) { x[k] = px; z[k] = pz; k++; }
  }
  return { n: k, x, z };
}
export function createDomePhysics(J, race, boxes, roll) {
  const of = new J.ObjectLayerPairFilterTable(2); of.EnableCollision(0, 1); of.EnableCollision(1, 1);
  const bp = new J.BroadPhaseLayerInterfaceTable(2, 2); bp.MapObjectToBroadPhaseLayer(0, new J.BroadPhaseLayer(0)); bp.MapObjectToBroadPhaseLayer(1, new J.BroadPhaseLayer(1));
  const st = new J.JoltSettings(); st.mObjectLayerPairFilter = of; st.mBroadPhaseLayerInterface = bp;
  st.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, of, 2);
  const jolt = new J.JoltInterface(st); J.destroy(st);
  const ps = jolt.GetPhysicsSystem(), bi = ps.GetBodyInterface(), zero = new J.Vec3(0, 0, 0); ps.SetGravity(zero);
  const pset = ps.GetPhysicsSettings(); pset.mBaumgarte = R.physBaumgarte; pset.mNumPositionSteps = R.physPositionSteps; ps.SetPhysicsSettings(pset);
  // props: one static compound of boxes standing on the mound
  let propsId = null;
  if (boxes && boxes.length) {
    const cs = new J.StaticCompoundShapeSettings(), q = new J.Quat(0, 0, 0, 1), v = new J.Vec3(0, 0, 0), he = new J.Vec3(0, 0, 0);
    for (const [cx, cz, hx, hz, h] of boxes) {
      const base = mound(Math.hypot(cx, cz)), hy = (h + 0.002) / 2;
      he.Set(hx * K, hy * K, hz * K); v.Set(cx * K, (base - 0.002 + hy) * K, cz * K);
      cs.AddShape(v, q, new J.BoxShapeSettings(he, Math.min(hx, hy, hz) * K * 0.2), 0);
    }
    const shape = cs.Create().Get(), bcs = new J.BodyCreationSettings(shape, new J.RVec3(0, 0, 0), q, J.EMotionType_Static, 0);
    const body = bi.CreateBody(bcs); J.destroy(bcs); bi.AddBody(body.GetID(), J.EActivation_DontActivate); propsId = body.GetID();
  }
  // karts: boxes the size they are drawn, mass from the driver's weight
  const ids = [];
  for (const k of race.karts) {
    const cs = new J.BodyCreationSettings(new J.BoxShape(new J.Vec3(R.kartHalfW * K, R.kartHalfH * K, R.kartHalfL * K), R.kartHalfH * K * 0.4, null),
      new J.RVec3(1e4 + k.i * 50, 0, 0), new J.Quat(0, 0, 0, 1), J.EMotionType_Dynamic, 1);
    cs.mGravityFactor = 0; cs.mRestitution = R.bumpRestitution; cs.mFriction = R.bumpFriction; cs.mMotionQuality = J.EMotionQuality_LinearCast;
    cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = R.kartMass * k.dr.weight * (k.dr.shove || 1);
    const b = bi.CreateBody(cs); J.destroy(cs); bi.AddBody(b.GetID(), J.EActivation_Activate); ids.push(b.GetID());
  }
  // b83 G1 loose balls (Jolt spheres moved by the race like the karts)
  const RL = roll && roll.set ? roll.cfg : null, rIds = [];
  if (RL) {
    const pl = placeRollers(race, boxes, RL, roll.set.n), m = pl.n;
    race.roll = { n: m, x: pl.x.slice(0, m), z: pl.z.slice(0, m), y: new Float64Array(m), vx: new Float64Array(m), vz: new Float64Array(m), x0: pl.x.slice(0, m), z0: pl.z.slice(0, m), hits: 0, moved: 0, rest: new Uint8Array(m).fill(1) };
    for (let i = 0; i < m; i++) {
      race.roll.y[i] = mound(Math.hypot(race.roll.x[i], race.roll.z[i])) + RL.radius;
      const cs = new J.BodyCreationSettings(new J.SphereShape(RL.radius * K), new J.RVec3(race.roll.x[i] * K, race.roll.y[i] * K, race.roll.z[i] * K), new J.Quat(0, 0, 0, 1), J.EMotionType_Dynamic, 1);
      cs.mGravityFactor = 0; cs.mRestitution = 0.3; cs.mFriction = 0.2; cs.mMotionQuality = J.EMotionQuality_LinearCast;
      cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = RL.mass;
      const b = bi.CreateBody(cs); J.destroy(cs); bi.AddBody(b.GetID(), J.EActivation_Activate); rIds.push(b.GetID());
    }
  }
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
        if (k.putT > 0 || k.hop) { pos.Set(1e4 + i * 50, 0, 0); rot.Set(0, 0, 0, 1); bi.SetPositionAndRotation(id, pos, rot, J.EActivation_Activate); vel.Set(0, 0, 0); bi.SetLinearVelocity(id, vel); bi.SetAngularVelocity(id, zero); continue; }
        // a kart just set down by the Kid starts where it now is: never feed a jump in place to Jolt as a velocity
        if (k.warp) { k.p0[0] = k.p[0] - k.vel[0] * dt; k.p0[1] = k.p[1] - k.vel[1] * dt; k.p0[2] = k.p[2] - k.vel[2] * dt; k.warp = false; }
        const h = k.air ? 0 : R.kartHalfH;
        for (let a = 0; a < 3; a++) { start[i * 3 + a] = (k.p0[a] + k.n[a] * h) * K; aim[i * 3 + a] = (k.p[a] + k.n[a] * h) * K; want[i * 3 + a] = (aim[i * 3 + a] - start[i * 3 + a]) / dt; }
        L[0] = k.n[1] * k.f[2] - k.n[2] * k.f[1]; L[1] = k.n[2] * k.f[0] - k.n[0] * k.f[2]; L[2] = k.n[0] * k.f[1] - k.n[1] * k.f[0];
        quatFromBasis(L, k.n, k.f, rot);
        pos.Set(start[i * 3], start[i * 3 + 1], start[i * 3 + 2]); bi.SetPositionAndRotation(id, pos, rot, J.EActivation_Activate);
        vel.Set(want[i * 3], want[i * 3 + 1], want[i * 3 + 2]); bi.SetLinearVelocity(id, vel); bi.SetAngularVelocity(id, zero);
      }
      // b83: loose balls: their own rolling model, then into Jolt at their pose with the velocity it wants
      if (RL) {
        const ro = race.roll, gy = Math.max(1e-9, -race.g[1]), sh = race.shake.phase === 2, cap = R.vMaxRef * RL.maxSpeed, k5 = RL.rollShare * RL.gain;
        for (let i = 0; i < ro.n; i++) {
          ro.x0[i] = ro.x[i]; ro.z0[i] = ro.z[i];
          const r = Math.hypot(ro.x[i], ro.z[i]) || 1e-9, ux = ro.x[i] / r, uz = ro.z[i] / r, sl = (mound(r) - mound(r + 0.002)) / 0.002 * RL.moundPull;
          // the pull along the floor: the tilt's sideways gravity plus the mound sloping down to the rim
          let ax = sh ? 0 : (race.g[0] + ux * gy * sl) * k5, az = sh ? 0 : (race.g[2] + uz * gy * sl) * k5;
          const a = Math.hypot(ax, az), v = Math.hypot(ro.vx[i], ro.vz[i]);
          if (v < 1e-5 && a < RL.stick * G.gravity * k5) { ro.vx[i] = 0; ro.vz[i] = 0; ro.rest[i] = 1; }
          else {
            ro.rest[i] = 0; ro.vx[i] += ax * dt; ro.vz[i] += az * dt;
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
      // b83: the balls take Jolt's answer (bumps), stay on the mound and inside the foot of the glass
      if (RL) {
        const ro = race.roll, rm = rimR - RL.radius;
        for (let i = 0; i < ro.n; i++) {
          const p = bi.GetPosition(rIds[i]), v = bi.GetLinearVelocity(rIds[i]);
          let x = p.GetX() / K, z = p.GetZ() / K, vx = v.GetX() / K, vz = v.GetZ() / K;
          if (Math.abs(vx - rWant[i * 2]) + Math.abs(vz - rWant[i * 2 + 1]) > R.physQuiet * 0.5) ro.hits++;
          const r = Math.hypot(x, z);
          if (r > rm) { const ux = x / r, uz = z / r, vr = vx * ux + vz * uz; x = ux * rm; z = uz * rm; if (vr > 0) { vx -= ux * vr * (1 + RL.rimBounce); vz -= uz * vr * (1 + RL.rimBounce); } }
          ro.x[i] = x; ro.z[i] = z; ro.vx[i] = vx; ro.vz[i] = vz; ro.y[i] = mound(Math.hypot(x, z)) + RL.radius;
          if (Math.abs(x - ro.x0[i]) + Math.abs(z - ro.z0[i]) > 1e-7) ro.moved++;
        }
      }
      for (let i = 0; i < n; i++) {
        const k = race.karts[i]; if (k.putT > 0 || k.hop) continue;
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
        }
        k.lastHitT = race.t;
        k.p[0] += qx / K; k.p[1] += qy / K; k.p[2] += qz / K;
        // nose-to-tail hits change the speed along the heading; side hits shove sideways and keep it
        const ef = ex * k.f[0] + ey * k.f[1] + ez * k.f[2];
        L[0] = k.n[1] * k.f[2] - k.n[2] * k.f[1]; L[1] = k.n[2] * k.f[0] - k.n[0] * k.f[2]; L[2] = k.n[0] * k.f[1] - k.n[1] * k.f[0];
        const el = ex * L[0] + ey * L[1] + ez * L[2];
        if (Math.abs(ef) > Math.abs(el) || k.air) { k.vel[0] = vx / K; k.vel[1] = vy / K; k.vel[2] = vz / K; }
        else { const sl = Math.max(-R.maxShove, Math.min(R.maxShove, el / K)); for (let a = 0; a < 3; a++) k.vel[a] = k.vel[a] * (1 - R.sideRub) + L[a] * sl; }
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
