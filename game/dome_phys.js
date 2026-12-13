// Collisions for race model 2 with Jolt Physics (jolt-physics 1.1.2, MIT; owner: "use jolt for collisions").
// Karts are dynamic boxes, the props of the globe one static compound of simple boxes (assets/colliders.json).
// Each step every kart is put at its pose with the velocity the race logic wants; Jolt solves kart-kart and
// kart-prop contacts; the correction goes back to the kart. Scaled up 1000x so Jolt works at the sizes it is tuned for.
import { RACE as R } from './race_config.js';
import { mound } from './track_geom.js';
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

export function createDomePhysics(J, race, boxes) {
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
  const pos = new J.RVec3(0, 0, 0), vel = new J.Vec3(0, 0, 0), rot = new J.Quat(0, 0, 0, 1), L = [0, 0, 0];
  const n = race.karts.length, want = new Float64Array(n * 3), start = new Float64Array(n * 3), aim = new Float64Array(n * 3);
  return {
    contacts: 0, props: boxes ? boxes.length : 0,
    destroy() {
      for (const id of ids) { bi.RemoveBody(id); bi.DestroyBody(id); }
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
      jolt.Step(dt, 1);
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
