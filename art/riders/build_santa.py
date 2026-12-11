"""Santa rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose, rigid parts, one bone per part.
Reference: owner's pick "A" (needle-felted Santa, etsy, licence not stated; technique and colours only, measured 2026-12-12).
Run: python3 -I build_santa.py  -> out/santa.glb, out/santa_info.json"""
import bpy, bmesh, math, random, json, sys, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
OUT = os.path.join(HERE, 'out', 'santa.glb')
# triangle ceiling for the rider at full detail (team assumption 2026-12-12)
BUDGET = 8000
# round parts: segments around, rings top to bottom
SEG, RING = 18, 10
# coat profile from the seat up: (height, radius); front/back depth vs width; belly push forward
BODY = [(0.0, 0.25), (0.04, 0.295), (0.12, 0.318), (0.22, 0.312), (0.32, 0.285), (0.42, 0.235), (0.50, 0.175), (0.55, 0.10)]
BODY_DEPTH, BELLY = 0.90, 0.12
# head centre and radii (x, y, z); head + hat is about 0.42 of seated height (A seated is about 0.32; raised for race distance)
HEAD_C, HEAD_R = (0.0, -0.04, 0.70), (0.165, 0.16, 0.165)
# hair behind the face: centre and radii (ear to ear, down to the collar)
# (a shell 7% outside the head's own shape, so it hugs the head; it hangs lower than the head at the back), lock count and depth
HAIR_C, HAIR_R, HAIR_HANG, LOCKS = HEAD_C, tuple(r * 1.07 for r in HEAD_R), 1.25, (12, 0.011)
# hat band: height, tilt back (degrees), major radius, tube radius (out, up)
BAND_Z, BAND_TILT, BAND_R, BAND_T = 0.815, 6, 0.172, (0.042, 0.046)
# hat centreline (falls to Santa's right and back, like A) with radius at each point; pompom radius
HAT = [((0, 0.0, 0.80), 0.150), ((0, 0.02, 0.90), 0.128), ((-0.04, 0.07, 0.975), 0.095), ((-0.12, 0.13, 0.985), 0.066),
       ((-0.19, 0.17, 0.93), 0.040), ((-0.23, 0.19, 0.86), 0.020)]
POM_R = 0.050
# beard: centre, radii; how flat its top hugs the face; how far its tip comes forward onto the belly; strand grooves (count, depth)
BEARD_C, BEARD_R, BEARD_HUG, BEARD_FWD, STRANDS = (0.0, -0.11, 0.50), (0.175, 0.13, 0.20), 0.40, 0.16, (14, 0.010)
# face details: eye bead radius and spacing/height; nose ball radius and height; cheek dome
EYE_R, EYE_X, EYE_Z = 0.019, 0.058, 0.695
NOSE_R, NOSE_Z = 0.038, 0.664
CHEEK = (0.105, 0.655, (0.042, 0.016, 0.032))
# arm path shoulder -> elbow -> wrist and sleeve radii; mitten centre and radii
ARM, ARM_R = [(0.235, -0.01, 0.45), (0.30, -0.20, 0.36), (0.16, -0.37, 0.32)], [0.072, 0.068, 0.062]
MIT_C, MIT_R = (0.135, -0.415, 0.31), (0.055, 0.07, 0.06)
# leg path hip -> knee -> ankle, trouser radii; boot centre and radii
# (hip -> knee -> ankle: thigh and shin are separate parts so he can stand)
LEG, LEG_R = [(0.12, -0.05, 0.09), (0.13, -0.34, 0.07), (0.13, -0.40, -0.09)], [0.085, 0.076, 0.06]
BOOT_C, BOOT_R = (0.13, -0.44, -0.14), (0.07, 0.11, 0.065)
# standing pose for the select screen (owner 2026-12-12: every rider stands, each with its own posture).
# Santa: jolly heavy stance. Where his mittens rest on the belly (x from the middle, height on the coat)
STAND_HAND = (0.17, 0.26)
# upper body leans back to carry the belly (degrees); head nods forward so he still looks ahead (degrees, net)
STAND_LEAN, STAND_NOD = 4.0, 1.5
# soft knees (degrees each way from vertical), legs a little apart (degrees), toes turned out (degrees)
STAND_KNEE, STAND_SPLAY, STAND_TOE = 5.0, 3.0, 14.0
# elbows point out and back (pole direction for the arm solve, his left side)
STAND_POLE = (1.0, 0.7, -0.2)
# how far the thighs slide up inside the coat when standing, so the legs read short like A
STAND_TUCK = 0.12
# baked contact shade: rays per vertex, ray length, strength
AO_RAYS, AO_LEN, AO_K = 20, 0.22, 0.95
# ---------------- end CONFIG ----------------
random.seed(1212)
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS, PARTS = {}, {}
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n)
    return MATS[n]
def make(name, verts, faces, m, bone):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat(m))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); PARTS[name] = (o, bone); return o
def rings_mesh(rings, cap0=None, cap1=None, loop=False):
    """rings: list of vertex rings (same length). Optional pole points close the ends; loop joins last ring to first."""
    V, F, n = [], [], len(rings[0])
    for r in rings: V += r
    nr = len(rings) + (1 if loop else 0)
    for i in range(nr - 1):
        a, b = (i % len(rings)) * n, ((i + 1) % len(rings)) * n
        for j in range(n): F.append((a + j, a + (j + 1) % n, b + (j + 1) % n, b + j))
    if cap0 is not None:
        V.append(cap0); p = len(V) - 1; F += [(p, (j + 1) % n, j) for j in range(n)]
    if cap1 is not None:
        V.append(cap1); p = len(V) - 1; b = (len(rings) - 1) * n; F += [(p, b + j, b + (j + 1) % n) for j in range(n)]
    return V, F
def ellipsoid(name, c, r, m, bone, seg=SEG, ring=RING, fn=None, R=None):
    c = Vector(c); rings = []
    for i in range(1, ring):
        ph = math.pi * i / ring; ring_v = []
        for j in range(seg):
            th = 2 * math.pi * j / seg; p = Vector((r[0] * math.sin(ph) * math.cos(th), r[1] * math.sin(ph) * math.sin(th), r[2] * math.cos(ph)))
            if fn: p = fn(p)
            ring_v.append(c + (R @ p if R else p))
        rings.append(ring_v)
    top, bot = Vector((0, 0, r[2])), Vector((0, 0, -r[2]))
    if fn: top, bot = fn(top), fn(bot)
    top, bot = c + (R @ top if R else top), c + (R @ bot if R else bot)
    V, F = rings_mesh(rings, top, bot)
    # rings_mesh caps: cap0 winds for the first ring (top); flip to keep outward normals
    return make(name, V, F, m, bone)
def lathe_loop(name, prof, m, bone, seg=SEG + 6, depth=1.0, belly=None, tilt=0, c=(0, 0, 0)):
    """prof: closed loop of (radius, z); each ring is an ellipse x=r, y=r*depth, with an optional belly push forward."""
    rings, rot = [], Matrix.Rotation(math.radians(tilt), 3, 'X')
    for (r, z) in prof:
        ring_v = []
        for j in range(seg):
            th = 2 * math.pi * j / seg; x, y = r * math.cos(th), r * depth * math.sin(th)
            if belly and y < 0: y *= 1 + belly(z) * (-math.sin(th))
            ring_v.append(Vector(c) + rot @ Vector((x, y, z)))
        rings.append(ring_v)
    V, F = rings_mesh(rings, loop=True); return make(name, V, F, m, bone)
def lathe(name, prof, m, bone, seg=SEG + 6, depth=1.0, belly=None):
    rings = []
    for (z, r) in prof:
        ring_v = []
        for j in range(seg):
            th = 2 * math.pi * j / seg; x, y = r * math.cos(th), r * depth * math.sin(th)
            if belly and y < 0: y *= 1 + belly(z) * (-math.sin(th))
            ring_v.append(Vector((x, y, z)))
        rings.append(ring_v)
    V, F = rings_mesh(rings[::-1], Vector((0, 0, prof[-1][0] + 0.02)), Vector((0, 0, prof[0][0])))
    return make(name, V, F, m, bone)
def spline(pts, n):
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for i in range(1, len(P) - 2):
        for k in range(n):
            t = k / n; p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2]); return out
def sweep(name, pts, radii, m, bone, seg=14, n=5, caps=True):
    C = spline(pts, n); R = [radii[0]]
    for i in range(len(radii) - 1): R += [radii[i] + (radii[i + 1] - radii[i]) * (k + 1) / n for k in range(n)]
    T = [(C[min(i + 1, len(C) - 1)] - C[max(i - 1, 0)]).normalized() for i in range(len(C))]
    nrm = T[0].orthogonal().normalized(); rings = []
    for i, (p, t) in enumerate(zip(C, T)):
        if i: nrm = (nrm - t * nrm.dot(t)).normalized()
        b = t.cross(nrm); rings.append([p + (nrm * math.cos(2 * math.pi * j / seg) + b * math.sin(2 * math.pi * j / seg)) * R[i] for j in range(seg)])
    V, F = rings_mesh(rings, C[0] - T[0] * R[0] * 0.6 if caps else None, C[-1] + T[-1] * R[-1] * 0.6 if caps else None)
    return make(name, V, F, m, bone)
def mirror_x(pts): return [(-p[0], p[1], p[2]) for p in pts]
def look(nrm):
    """rotation taking local -Y onto nrm (for domes and beads facing out of a surface)"""
    return Vector((0, -1, 0)).rotation_difference(nrm).to_matrix()
def bvh_of(objs):
    V, F = [], []
    for o in objs:
        k = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]; F += [[k + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(V, F)
def stick(objs, x, z, frm=-1.0):
    """first surface point of objs hit by a ray from the front along +y at (x, z); returns point and normal"""
    hit = bvh_of(objs).ray_cast(Vector((x, frm, z)), Vector((0, 1, 0)))
    if hit[0] is None: sys.exit('stick missed at %.3f %.3f' % (x, z))
    return hit[0], hit[1]

# ---- coat, hem band, buttons (bone: body) ----
belly = lambda z: BELLY * math.sin(math.pi * min(max(z / 0.45, 0), 1))
body = lathe('coat', BODY, 'felt_santa_red', 'body', depth=BODY_DEPTH, belly=belly)
def body_r(z):
    for (z0, r0), (z1, r1) in zip(BODY, BODY[1:]):
        if z0 <= z <= z1: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return BODY[-1][1]
hem = [(body_r(z) + d, z) for z, d in [(0.015, -0.03), (0.015, 0.0), (0.03, 0.022), (0.065, 0.034), (0.10, 0.022), (0.115, 0.0), (0.115, -0.03)]]
lathe_loop('hem', hem, 'wool_santa_cream', 'body', depth=BODY_DEPTH, belly=belly)
for i, z in enumerate((0.27, 0.19)):
    p, nrm = stick([body], 0.0, z); ellipsoid('button_%d' % i, p + nrm * 0.004, (0.018, 0.009, 0.018), 'bead_grey', 'body', 8, 5, R=look(nrm))
# ---- head, hair, hat (bone: head; hat: hat) ----
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_santa_skin', 'head')
def hair_fn(p):
    # one hair mass behind the face, ear to ear, hanging to the collar; front half tucked inside the head; vertical strands
    y = p.y * 0.25 if p.y < 0 else p.y; z = p.z * (HAIR_HANG if p.z < 0 else 1.0)
    if p.y > -0.02:
        a = math.atan2(p.x, p.y); w = math.sin(a * LOCKS[0]) * LOCKS[1] * (0.35 + 0.65 * min(1.0, max(0.0, 0.6 - p.z / HAIR_R[2])))
        return Vector((p.x + math.sin(a) * w, y + math.cos(a) * w, z))
    return Vector((p.x, y, z))
ellipsoid('hair', HAIR_C, HAIR_R, 'yarn_santa_beard', 'head', seg=20, ring=10, fn=hair_fn)
SB = []
for s in (1, -1):
    SB += [None]; SB[-1] = ellipsoid('sideburn_%s' % 'lr'[s < 0], (s * 0.150, -0.045, 0.655), (0.034, 0.085, 0.112), 'yarn_santa_beard', 'head', 12, 8,
              R=Matrix.Rotation(math.radians(-s * 12), 3, 'Z'))
band = [(BAND_R + BAND_T[0] * math.cos(a), BAND_T[1] * math.sin(a)) for a in [2 * math.pi * k / 8 for k in range(8)]]
lathe_loop('hat_band', band, 'wool_santa_cream', 'head', tilt=BAND_TILT, c=(0, -0.02, BAND_Z), depth=0.98)
sweep('hat', [p for p, r in HAT], [r for p, r in HAT], 'felt_santa_red', 'hat', seg=SEG, n=4)
ellipsoid('pompom', Vector(HAT[-1][0]) + Vector((-0.015, 0.01, -0.035)), (POM_R,) * 3, 'wool_santa_cream', 'hat', 14, 9)
# ---- beard: hugs the face at the top, wide over the jaw, comes forward onto the belly and tapers to a soft point ----
def beard_fn(p):
    zn = p.z / BEARD_R[2]; hug = BEARD_HUG + (1 - BEARD_HUG) * min(max((0.55 - zn) / 0.4, 0), 1)
    y = p.y * hug if p.y < 0 else p.y * 0.30
    x = p.x * (1 - 0.45 * max(-zn, 0) ** 1.5)
    if zn < 0: y -= BEARD_FWD * (-zn)
    if p.y < 0:
        a = math.atan2(p.x, -p.y); front = min(1, -p.y / (BEARD_R[1] * 0.5))
        w = math.sin(a * STRANDS[0] + zn * 2.5) * STRANDS[1] * front * (0.4 + 0.6 * min(1, (0.8 - zn)))
        x += math.sin(a) * w; y -= math.cos(a) * w
    return Vector((x, y, p.z))
beard = ellipsoid('beard', BEARD_C, BEARD_R, 'yarn_santa_beard', 'head', seg=24, ring=14, fn=beard_fn)
# ---- face details on the face and beard surfaces ----
for s in (1, -1):
    p, nrm = stick([head], s * EYE_X, EYE_Z); ellipsoid('eye_%s' % 'lr'[s < 0], p + nrm * 0.004, (EYE_R,) * 3, 'bead', 'head', 10, 6)
    p, nrm = stick([head], s * EYE_X * 1.12, EYE_Z + 0.036)
    ellipsoid('brow_%s' % 'lr'[s < 0], p + nrm * 0.006, (0.036, 0.013, 0.014), 'yarn_santa_beard', 'head', 10, 5,
              R=look(nrm) @ Matrix.Rotation(math.radians(s * 10), 3, 'Y'))
    p, nrm = stick([head], s * CHEEK[0], CHEEK[1]); ellipsoid('cheek_%s' % 'lr'[s < 0], p + nrm * 0.002, CHEEK[2], 'felt_santa_cheek', 'head', 10, 5, R=look(nrm))
p, nrm = stick([head], 0.0, NOSE_Z); ellipsoid('nose', p + nrm * 0.022, (NOSE_R, NOSE_R * 0.95, NOSE_R * 0.9), 'felt_santa_nose', 'head', 12, 7)
for s in (1, -1):
    tips = [(0.0, 0.637, 0.030), (0.05, 0.628, 0.033), (0.10, 0.612, 0.027), (0.145, 0.615, 0.019), (0.165, 0.645, 0.011)]
    pts = []
    for x, z, r in tips:
        p, nrm = stick([head, beard] + SB, s * x, z); pts.append(p + nrm * r * 0.55)
    sweep('moustache_%s' % 'lr'[s < 0], pts, [t[2] for t in tips], 'yarn_santa_beard', 'head', seg=8, n=3)
# ---- arms with cream cuffs and knit mittens (bones: arm_l, arm_r) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (ARM_R[0] * 1.02,) * 3, 'felt_santa_red', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], ARM_R[:2], 'felt_santa_red', 'upper_' + k, seg=14, n=3)
    ellipsoid('elbow_' + k, A[1], (ARM_R[1] * 0.98,) * 3, 'felt_santa_red', 'upper_' + k, 12, 7)
    sweep('fore_' + k, A[1:], ARM_R[1:], 'felt_santa_red', 'fore_' + k, seg=14, n=3)
    a, b = Vector(A[-1]), Vector(A[-1]) + (Vector(A[-1]) - Vector(A[-2])).normalized() * 0.03
    sweep('cuff_' + k, [a - (b - a) * 0.6, a, b], [0.070, 0.071, 0.066], 'wool_santa_cream', 'fore_' + k, seg=14, n=2)
    mc = Vector((s * MIT_C[0], MIT_C[1], MIT_C[2]))
    ellipsoid('mitten_' + k, mc, MIT_R, 'wool_santa_cream', 'fore_' + k, 14, 8)
    ellipsoid('thumb_' + k, mc + Vector((-s * 0.028, -0.012, 0.045)), (0.022, 0.032, 0.022), 'wool_santa_cream', 'fore_' + k, 10, 7,
              R=Matrix.Rotation(math.radians(-25), 3, 'X'))
# ---- legs and grey felt boots (bone: root) ----
for s in (1, -1):
    k = 'lr'[s < 0]; L = LEG if s > 0 else mirror_x(LEG)
    sweep('thigh_' + k, L[:2], LEG_R[:2], 'felt_santa_trouser', 'thigh_' + k, seg=12, n=3)
    ellipsoid('knee_' + k, L[1], (LEG_R[1] * 0.98,) * 3, 'felt_santa_trouser', 'thigh_' + k, 10, 6)
    sweep('shin_' + k, L[1:], LEG_R[1:], 'felt_santa_trouser', 'shin_' + k, seg=12, n=3)
    ellipsoid('boot_' + k, (s * BOOT_C[0], BOOT_C[1], BOOT_C[2]), BOOT_R, 'felt_santa_boot', 'foot_' + k, 12, 8,
              fn=lambda p: Vector((p.x, p.y, p.z * (0.75 if p.z < 0 else 1.0))))
    cuff = [(0.068 + 0.022 * math.cos(a), 0.024 * math.sin(a)) for a in [2 * math.pi * q / 6 for q in range(6)]]
    lathe_loop('bootcuff_' + k, cuff, 'felt_santa_boot', 'foot_' + k, seg=12, c=(s * 0.13, -0.405, -0.075))

# ---- checks: every part closed; triangles ----
tris, per_mat, bad = 0, {}, []
for n, (o, b) in PARTS.items():
    bm = bmesh.new(); bm.from_mesh(o.data)
    if any(not e.is_manifold for e in bm.edges): bad.append(n)
    t = sum(len(p.vertices) - 2 for p in o.data.polygons); tris += t; per_mat[o.data.materials[0].name] = per_mat.get(o.data.materials[0].name, 0) + t; bm.free()
# ---- baked contact shade in vertex colour r (deep tone in seams), g = 0 (press, unused here) ----
allo = [o for o, b in PARTS.values()]; tree = bvh_of(allo)
dirs = []
for i in range(AO_RAYS):
    u, v = (i + 0.5) / AO_RAYS, (i * 0.618034) % 1; r = math.sqrt(u); dirs.append((r * math.cos(2 * math.pi * v), r * math.sin(2 * math.pi * v), math.sqrt(1 - u)))
for o in allo:
    me = o.data; ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); vals = []
    for v in me.vertices:
        n = v.normal; t = n.orthogonal().normalized(); b = n.cross(t); occ = 0
        for dx, dy, dz in dirs:
            d = t * dx + b * dy + n * dz
            h = tree.ray_cast(v.co + n * 0.003, d, AO_LEN)
            if h[0] is not None: occ += 1 - h[3] / AO_LEN
        a = max(0.0, 1 - AO_K * occ / AO_RAYS); vals += [a, 0.0, 0.0, 1.0]
    ca.data.foreach_set('color', vals); me.color_attributes.active_color = ca
# ---- rigid rig: one bone per moving part, every vertex weight 1 ----
arm = bpy.data.armatures.new('santa_rig'); rig = bpy.data.objects.new('santa_rig', arm); bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
BONES = [('root', (0, 0, -0.2), (0, 0, -0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.50), 'root'),
         ('head', (0, -0.05, 0.56), (0, -0.05, 0.80), 'body'), ('hat', (0, -0.01, 0.84), (-0.12, 0.13, 0.98), 'head'),
         ]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], BOOT_C[1] - 0.08, BOOT_C[2]), 'shin_' + k)]
for n, h, t, p in BONES:
    e = arm.edit_bones.new(n); e.head, e.tail = h, t
    if p: e.parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
for n, (o, b) in PARTS.items():
    g = o.vertex_groups.new(name=b); g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    md = o.modifiers.new('rig', 'ARMATURE'); md.object = rig; o.parent = rig
# ---- standing posture, solved in pose mode before the parts are merged (needs the separate parts) ----
from mathutils import Quaternion
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE')
PB = rig.pose.bones; DQ = {}
for pb in PB: pb.rotation_mode = 'QUATERNION'
def setq(n, D):
    pb = PB[n]; DQ[n] = D; Bq = pb.bone.matrix_local.to_quaternion(); Dp = DQ.get(pb.parent.name, Quaternion()) if pb.parent else Quaternion()
    pb.rotation_quaternion = Bq.inverted() @ Dp.inverted() @ D @ Bq
def setloc(n, t):
    pb = PB[n]; Bq = pb.bone.matrix_local.to_quaternion(); Dp = DQ.get(pb.parent.name, Quaternion()) if pb.parent else Quaternion()
    pb.location = Bq.inverted() @ Dp.inverted() @ t
def deform(n): pb = PB[n]; return pb.matrix @ pb.bone.matrix_local.inverted()
def upd(): bpy.context.view_layer.update()
FLOOR = min(v.co.z for k in 'lr' for v in PARTS['boot_' + k][0].data.vertices)
setq('body', Quaternion((1, 0, 0), math.radians(-STAND_LEAN))); setq('head', Quaternion((1, 0, 0), math.radians(STAND_NOD))); setq('hat', DQ['head'])
kb = math.radians(STAND_KNEE); sp = math.radians(STAND_SPLAY)
for k, sg in (('l', 1), ('r', -1)):
    L = [Vector(p) for p in (LEG if sg > 0 else mirror_x(LEG))]
    setq('thigh_' + k, (L[1] - L[0]).rotation_difference(Vector((sg * math.sin(sp), -math.sin(kb), -math.cos(kb)))))
    setq('shin_' + k, (L[2] - L[1]).rotation_difference(Vector((sg * math.sin(sp), math.sin(kb), -math.cos(kb)))))
    setq('foot_' + k, Quaternion((0, 0, 1), math.radians(sg * STAND_TOE)))
    setloc('thigh_' + k, DQ['body'] @ Vector((0, 0, STAND_TUCK)))
upd()
sole = min((deform('foot_' + k) @ v.co).z for k in 'lr' for v in PARTS['boot_' + k][0].data.vertices)
setloc('body', Vector((0, 0, FLOOR - sole))); upd()
coat_bvh = bvh_of([PARTS['coat'][0]]); ARMREP = {}
for k, sg in (('l', 1), ('r', -1)):
    A = [Vector(p) for p in (ARM if sg > 0 else mirror_x(ARM))]; mc = Vector((sg * MIT_C[0], MIT_C[1], MIT_C[2]))
    hit = coat_bvh.ray_cast(Vector((sg * STAND_HAND[0], -1, STAND_HAND[1])), Vector((0, 1, 0)))
    T = deform('body') @ (hit[0] + hit[1] * MIT_R[1] * 1.0); S = PB['upper_' + k].head.copy()
    Lu, Lf = (A[1] - A[0]).length, (mc - A[1]).length; d = T - S; dl = min(d.length, (Lu + Lf) * 0.999); dn = d.normalized()
    pole = Vector((sg * STAND_POLE[0], STAND_POLE[1], STAND_POLE[2])); perp = (pole - dn * pole.dot(dn)).normalized()
    ca = (Lu * Lu + dl * dl - Lf * Lf) / (2 * Lu * dl); E = S + dn * Lu * ca + perp * Lu * math.sqrt(max(0, 1 - ca * ca))
    setq('upper_' + k, (A[1] - A[0]).rotation_difference(E - S)); setq('fore_' + k, (mc - A[1]).rotation_difference(S + dn * dl - E))
    ARMREP[k] = round((d.length - dl), 4)
upd()
# posture checks: balance, soles flat on the floor, knees ahead of ankles, mittens resting on (not sunk into) the coat
VOL = {}
for n, (o, b) in PARTS.items():
    bm = bmesh.new(); bm.from_mesh(o.data); VOL[n] = (bm.calc_volume(signed=False), sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)); bm.free()
def balance():
    m, c = 0.0, Vector()
    for n, (vol, cen) in VOL.items(): c += (deform(PARTS[n][1]) @ cen) * vol; m += vol
    ft = [deform('foot_' + k) @ v.co for k in 'lr' for v in PARTS['boot_' + k][0].data.vertices]
    return c / m, ft, [p for p in ft if p.z < min(q.z for q in ft) + 0.02]
hip_back = 0.0
for it in range(3):
    com, foot, pad = balance(); ys = [p.y for p in pad]; hip_back += com.y - (min(ys) + max(ys)) / 2
    for k in 'lr': setloc('thigh_' + k, DQ['body'] @ Vector((0, hip_back, STAND_TUCK)))
    upd(); sole = min((deform('foot_' + k) @ v.co).z for k in 'lr' for v in PARTS['boot_' + k][0].data.vertices)
    setloc('body', PB['body'].location.copy() * 0 + (PB['body'].bone.matrix_local.to_quaternion() @ PB['body'].location) + Vector((0, 0, FLOOR - sole))); upd()
mass, com = 0.0, Vector()
for n, (o, b) in []:
    bm = bmesh.new(); bm.from_mesh(o.data); vol = bm.calc_volume(signed=False); bm.free()
    c = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices); com += (deform(b) @ c) * vol; mass += vol
com, foot, pad = balance()
ys, xs = [p.y for p in pad], [p.x for p in pad]
inside = lambda o, M: max([0.0] + [-(Mi @ (M @ v.co) - h[0]).dot(h[1]) for v in o.data.vertices for Mi in [deform('body').inverted()]
                                   for h in [coat_bvh.find_nearest(Mi @ (M @ v.co))] if (Mi @ (M @ v.co) - h[0]).dot(h[1]) < 0])
sink = {k: round(max(inside(PARTS[p + k][0], deform(PARTS[p + k][1])) for p in ('mitten_', 'thumb_', 'cuff_', 'fore_', 'elbow_')), 4) for k in 'lr'}
knee = {k: round(PB['shin_' + k].tail.y - PB['shin_' + k].head.y, 4) for k in 'lr'}
STAND_CHECK = {'hip_back': round(hip_back, 4), 'com': [round(v, 4) for v in com], 'support_y': [round(min(ys), 4), round(max(ys), 4)], 'support_x': [round(min(xs), 4), round(max(xs), 4)],
               'balanced': min(ys) + 0.02 <= com.y <= max(ys) - 0.02 and min(xs) <= com.x <= max(xs),
               'soles_on_floor': round(max(abs(min(p.z for p in foot[:len(foot) // 2]) - FLOOR), abs(min(p.z for p in foot[len(foot) // 2:]) - FLOOR)), 4),
               'knee_ahead_of_ankle': knee, 'mitten_sink': sink, 'hand_short_of_target': ARMREP}
STAND_CHECK['pass'] = STAND_CHECK['balanced'] and STAND_CHECK['soles_on_floor'] < 0.003 and all(v > 0 for v in knee.values()) and all(v < 0.02 for v in sink.values()) and all(v < 0.005 for v in ARMREP.values())
STAND = {pb.name: (pb.location.copy(), pb.rotation_quaternion.copy()) for pb in PB}
for pb in PB: pb.location = (0, 0, 0); pb.rotation_quaternion = Quaternion()
bpy.ops.object.mode_set(mode='OBJECT'); print('STAND', json.dumps(STAND_CHECK))
# ---- one mesh per material (draw calls); vertex groups keep each part on its own bone ----
bymat = {}
for n, (o, bn) in PARTS.items(): bymat.setdefault(o.data.materials[0].name, []).append(o)
for m, objs in bymat.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    objs[0].name = objs[0].data.name = 'santa_' + m
JOINED = [objs[0] for objs in bymat.values()]
# ---- clips: 'seat' (the rest pose, racing) and 'stand' (select screen); every bone keyed in both ----
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE'); rig.animation_data_create()
for clip in ('seat', 'stand'):
    act = bpy.data.actions.new(clip); rig.animation_data.action = act
    for pb in rig.pose.bones:
        pb.location, pb.rotation_quaternion = STAND[pb.name] if clip == 'stand' else ((0, 0, 0), (1, 0, 0, 0))
        for f in (0, 1): pb.keyframe_insert('location', frame=f); pb.keyframe_insert('rotation_quaternion', frame=f)
    tr = rig.animation_data.nla_tracks.new(); tr.name = clip; tr.strips.new(clip, 0, act); rig.animation_data.action = None
for pb in rig.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True)
info = {'stand': STAND_CHECK, 'meshes': len(bymat), 'triangles': tris, 'budget': BUDGET, 'parts': len(PARTS), 'materials': per_mat, 'not_closed': bad,
        'bbox_z': [min((o.matrix_world @ v.co).z for o in JOINED for v in o.data.vertices), max((o.matrix_world @ v.co).z for o in JOINED for v in o.data.vertices)]}
json.dump(info, open(os.path.join(HERE, 'out', 'santa_info.json'), 'w'), indent=1); print(json.dumps(info))
print('PASS' if tris <= BUDGET and not bad else 'FAIL', 'triangles %d of %d' % (tris, BUDGET), 'open parts', bad)
