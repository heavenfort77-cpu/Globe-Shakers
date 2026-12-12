// Kart collisions with Jolt Physics (jolt-physics 1.1.2, MIT; owner 2026-12-12: "use jolt for collisions").
// The race logic (race_sim.js) drives karts in track space; each step this module puts every kart's box into a Jolt
// world at its 3D pose with the velocity it wants, lets Jolt solve kart-kart and kart-rail contacts, and hands back
// the correction. Jolt works in metres, so the world is scaled up (R.physScale): a 4.6 mm kart is a 4.6 m box.
// No gravity: karts are held to the road by the race logic; Jolt only answers "who hits whom, and how hard".
import { RACE as R } from './race_config.js';
import { frame } from './race_sim.js';

const K = R.physScale;
function quatFromBasis(x, y, z, out) {
  // rotation whose columns are the kart's left (x), up (y) and forward (z) axes
  const m00 = x.x, m01 = y.x, m02 = z.x, m10 = x.y, m11 = y.y, m12 = z.y, m20 = x.z, m21 = y.z, m22 = z.z, tr = m00 + m11 + m22;
  let qx, qy, qz, qw;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); qw = 0.25 / s; qx = (m21 - m12) * s; qy = (m02 - m20) * s; qz = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); qw = (m21 - m12) / s; qx = 0.25 * s; qy = (m01 + m10) / s; qz = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); qw = (m02 - m20) / s; qx = (m01 + m10) / s; qy = 0.25 * s; qz = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); qw = (m10 - m01) / s; qx = (m02 + m20) / s; qy = (m12 + m21) / s; qz = 0.25 * s; }
  out.Set(qx, qy, qz, qw);
}

export function createPhysics(J, race) {
  const of = new J.ObjectLayerPairFilterTable(2); of.EnableCollision(0, 1); of.EnableCollision(1, 1);
  const bp = new J.BroadPhaseLayerInterfaceTable(2, 2); bp.MapObjectToBroadPhaseLayer(0, new J.BroadPhaseLayer(0)); bp.MapObjectToBroadPhaseLayer(1, new J.BroadPhaseLayer(1));
  const st = new J.JoltSettings(); st.mObjectLayerPairFilter = of; st.mBroadPhaseLayerInterface = bp;
  st.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, of, 2);
  const jolt = new J.JoltInterface(st); J.destroy(st);
  const ps = jolt.GetPhysicsSystem(), bi = ps.GetBodyInterface();
  const zero = new J.Vec3(0, 0, 0); ps.SetGravity(zero);
  // karts are re-aimed every step, so overlap must be pushed out within a step or two, not drained over many
  const pset = ps.GetPhysicsSettings(); pset.mBaumgarte = R.physBaumgarte; pset.mNumPositionSteps = R.physPositionSteps; ps.SetPhysicsSettings(pset);
  // rails: one static mesh per road (A, B, ceiling), a wall at the rail line on samples that have a rail
  const rails = {};
  for (const key of ['A', 'B', 'C']) {
    const tr = race.tracks[key], tl = new J.TriangleList(), P = { x: 0, y: 0, z: 0 }, N = { x: 0, y: 0, z: 0 }, T = { x: 0, y: 0, z: 0 };
    const off = tr.H + R.edgeMargin + R.kartHalfW, corner = (s, d, h) => { frame(tr, s, d, h, P, N, T); return [P.x * K, P.y * K, P.z * K]; };
    const add = (a, b, c) => { for (const [p, q, r] of [[a, b, c], [a, c, b]]) { const t = new J.Triangle(); for (const [i, v] of [[0, p], [1, q], [2, r]]) { const f = t.get_mV(i); f.set_x(v[0]); f.set_y(v[1]); f.set_z(v[2]); } tl.push_back(t); J.destroy(t); } };
    for (let i = 0; i < tr.n; i++) {
      const j = (i + 1) % tr.n; if (!tr.rail[i] || !tr.rail[j]) continue;
      const s0 = i * tr.step, s1 = s0 + tr.step, o0 = off, o1 = off;
      for (const side of [1, -1]) {
        const a = corner(s0, side * o0, -R.railHeight * 0.3), b = corner(s1, side * o1, -R.railHeight * 0.3), c = corner(s1, side * o1, R.railHeight), d = corner(s0, side * o0, R.railHeight);
        add(a, b, c); add(a, c, d);
      }
    }
    if (tl.size() === 0) { J.destroy(tl); continue; }
    const mss = new J.MeshShapeSettings(tl), res = mss.Create(); J.destroy(tl);
    const cs = new J.BodyCreationSettings(res.Get(), new J.RVec3(0, 0, 0), new J.Quat(0, 0, 0, 1), J.EMotionType_Static, 0);
    const body = bi.CreateBody(cs); J.destroy(cs); J.destroy(mss);
    rails[key] = body.GetID();
  }
  let active = '';
  // karts: boxes the size they are drawn, mass from the driver's weight
  const ids = [];
  for (const k of race.karts) {
    const cs = new J.BodyCreationSettings(new J.BoxShape(new J.Vec3(R.kartHalfW * K, R.kartHalfH * K, R.kartHalfL * K), R.kartHalfH * K * 0.4, null),
      new J.RVec3(1e4 + k.i * 50, 0, 0), new J.Quat(0, 0, 0, 1), J.EMotionType_Dynamic, 1);
    cs.mGravityFactor = 0; cs.mRestitution = R.bumpRestitution; cs.mFriction = R.bumpFriction; cs.mMotionQuality = J.EMotionQuality_LinearCast;
    cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = R.kartMass * k.dr.weight * (k.dr.shove || 1);
    const b = bi.CreateBody(cs); J.destroy(cs); bi.AddBody(b.GetID(), J.EActivation_Activate); ids.push(b.GetID());
  }
  const pos = new J.RVec3(0, 0, 0), vel = new J.Vec3(0, 0, 0), rot = new J.Quat(0, 0, 0, 1);
  const P0 = { x: 0, y: 0, z: 0 }, P1 = { x: 0, y: 0, z: 0 }, N = { x: 0, y: 0, z: 0 }, T = { x: 0, y: 0, z: 0 }, Lf = { x: 0, y: 0, z: 0 }, F = { x: 0, y: 0, z: 0 };
  const want = new Float64Array(race.karts.length * 3), start = new Float64Array(race.karts.length * 3);
  const phys = {
    contacts: 0,
    setLayout(key) {
      if (key === active) return;
      if (active && rails[active] && bi.IsAdded(rails[active])) bi.RemoveBody(rails[active]);
      if (rails[key]) bi.AddBody(rails[key], J.EActivation_DontActivate);
      active = key;
    },
    destroy() {
      for (const id of ids) { bi.RemoveBody(id); bi.DestroyBody(id); }
      for (const key in rails) { if (bi.IsAdded(rails[key])) bi.RemoveBody(rails[key]); bi.DestroyBody(rails[key]); }
      J.destroy(pos); J.destroy(vel); J.destroy(rot); J.destroy(zero); J.destroy(jolt);
    },
    // FRAME-START (per step: preallocated Jolt values only)
    resolve(race, dt) {
      const tr = race.tr;
      for (let i = 0; i < race.karts.length; i++) {
        const k = race.karts[i], id = ids[i];
        if (k.putT > 0) { pos.Set(1e4 + i * 50, 0, 0); rot.Set(0, 0, 0, 1); bi.SetPositionAndRotation(id, pos, rot, J.EActivation_Activate); vel.Set(0, 0, 0); bi.SetLinearVelocity(id, vel); bi.SetAngularVelocity(id, zero); continue; }
        // a kart the Kid has just set down (or any other jump in place) starts from where it now is, moving at its own
        // speed: never feed the jump to Jolt as a velocity
        if (k.warp) { k.s0 = k.s - k.v * dt; k.d0 = k.d; k.hz0 = k.hz; k.psi0 = k.psi; k.warp = false; }
        frame(tr, k.s0, k.d0, k.hz0 + R.kartHalfH, P0, N, T);
        // kart axes: forward turned by its heading against the road, left = up x forward
        const c = Math.cos(k.psi0), sn = Math.sin(k.psi0), bx = N.y * T.z - N.z * T.y, by = N.z * T.x - N.x * T.z, bz = N.x * T.y - N.y * T.x;
        F.x = T.x * c + bx * sn; F.y = T.y * c + by * sn; F.z = T.z * c + bz * sn;
        Lf.x = N.y * F.z - N.z * F.y; Lf.y = N.z * F.x - N.x * F.z; Lf.z = N.x * F.y - N.y * F.x;
        quatFromBasis(Lf, N, F, rot);
        frame(tr, k.s, k.d, k.hz + R.kartHalfH, P1, N, T);
        want[i * 3] = (P1.x - P0.x) * K / dt; want[i * 3 + 1] = (P1.y - P0.y) * K / dt; want[i * 3 + 2] = (P1.z - P0.z) * K / dt;
        start[i * 3] = P0.x * K; start[i * 3 + 1] = P0.y * K; start[i * 3 + 2] = P0.z * K;
        pos.Set(start[i * 3], start[i * 3 + 1], start[i * 3 + 2]); bi.SetPositionAndRotation(id, pos, rot, J.EActivation_Activate);
        vel.Set(want[i * 3], want[i * 3 + 1], want[i * 3 + 2]); bi.SetLinearVelocity(id, vel); bi.SetAngularVelocity(id, zero);
      }
      jolt.Step(dt, 1);
      for (let i = 0; i < race.karts.length; i++) {
        const k = race.karts[i]; if (k.putT > 0) continue;
        const v = bi.GetLinearVelocity(ids[i]), vx = v.GetX(), vy = v.GetY(), vz = v.GetZ();
        const ex = vx - want[i * 3], ey = vy - want[i * 3 + 1], ez = vz - want[i * 3 + 2];
        // untouched by Jolt only if both its speed and its position came out as asked (Jolt also corrects overlap by position)
        const p = bi.GetPosition(ids[i]);
        const qx = p.GetX() - start[i * 3] - want[i * 3] * dt, qy = p.GetY() - start[i * 3 + 1] - want[i * 3 + 1] * dt, qz = p.GetZ() - start[i * 3 + 2] - want[i * 3 + 2] * dt;
        const moved = qx * qx + qy * qy + qz * qz > R.physQuietPos * R.physQuietPos * K * K;
        if (!moved && ex * ex + ey * ey + ez * ez < R.physQuiet * R.physQuiet * K * K) continue;
        // in contact: move the kart by Jolt's correction and take Jolt's velocity, both in track terms
        this.contacts++;
        frame(tr, k.s, k.d, k.hz + R.kartHalfH, P1, N, T);
        const dx = p.GetX() / K - P1.x, dy = p.GetY() / K - P1.y, dz = p.GetZ() / K - P1.z;
        const bx = N.y * T.z - N.z * T.y, by = N.z * T.x - N.x * T.z, bz = N.x * T.y - N.y * T.x;
        k.s += dx * T.x + dy * T.y + dz * T.z; k.d += dx * bx + dy * by + dz * bz;
        const c = Math.cos(k.psi), sn = Math.sin(k.psi);
        const fx = T.x * c + bx * sn, fy = T.y * c + by * sn, fz = T.z * c + bz * sn, lx = bx * c - T.x * sn, ly = by * c - T.y * sn, lz = bz * c - T.z * sn;
        const vf = (vx * fx + vy * fy + vz * fz) / K, vl = (vx * lx + vy * ly + vz * lz) / K;
        // which way Jolt pushed: nose-to-tail hits change forward speed; side hits shove sideways and keep the speed
        // (a kart angled into a neighbour must not be pinned to a stop)
        const ef = ex * fx + ey * fy + ez * fz, el = ex * lx + ey * ly + ez * lz;
        if (Math.abs(ef) > Math.abs(el)) k.v = Math.max(0, Math.min(vf, k.vCap)); else k.v *= 1 - R.sideRub;
        k.dv = Math.max(-R.maxShove, Math.min(R.maxShove, vl));
      }
    },
    // FRAME-END
  };
  phys.setLayout(race.layout);
  return phys;
}
