"""The Kid (Globe Shakers GP): woolly mittens, felt brow and big eyes over the globe's rim.
Mittens come from character01's left-hand mesh; eye picture from character01; felt values from prismatic-rancher.
Run: python3 -I build_kid.py   -> out/kid.glb"""
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
# ---------------- CONFIG ----------------
HAND_GLB = '/home/claude/ref/lessons/character01/character01.glb'
OUT = '/home/claude/gs-work/kid/out/kid.glb'
# mitten length in units, and how much chubbier than the real hand (width, thickness)
MIT_LEN, MIT_W, MIT_T = 1.50, 1.30, 1.25
# mitten padding, and how far the fingers curl over the rim (degrees)
MIT_PAD, MIT_BEND = 0.08, 14
# how much bigger the thumb is than the real one, and how far it sticks out
THUMB_BIG, THUMB_OUT = 1.30, 0.10
# where each mitten rests: sideways, front-back, height
MIT_X, MIT_Y, MIT_Z = 2.02, 0.10, 0.62
# eyes: radius, half-gap, height above the rim
EYE_R, EYE_X, EYE_Z = 0.62, 0.66, 1.14
# how deep the eyes sit in the face (bigger = deeper)
EYE_Y = 0.74
# where the lid edges sit, in degrees above and below the eye's middle (bigger = wider open)
LID_UP, LID_LOW = 54, 47
# ---------------- end CONFIG ----------------
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=HAND_GLB)
body = bpy.data.objects['body']; rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
bone = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
w, m1, i1, p1 = bone('hand_l'), bone('middle_01_l'), bone('index_01_l'), bone('pinky_01_l')
y = (m1 - w).normalized(); x = (i1 - p1); x = (x - y * x.dot(y)).normalized(); z = x.cross(y)
F = Matrix((x, y, z))
names = {g.index: g.name for g in body.vertex_groups}
palm, thumb = [], []
for v in body.data.vertices:
    d = {names[g.group]: g.weight for g in v.groups}
    th = sum(s for n, s in d.items() if n.startswith('thumb') and n.endswith('_l'))
    ha = sum(s for n, s in d.items() if n.endswith('_l') and n.startswith(('hand', 'index', 'middle', 'ring', 'pinky')))
    q = F @ (body.matrix_world @ v.co - w)
    if th > 0.45: thumb.append(q)
    elif ha > 0.5: palm.append(q)
L = max(q.y for q in palm); S = MIT_LEN / L
print('hand verts', len(palm), 'thumb', len(thumb), 'hand length m %.3f' % L)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
MATS = {}
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n)
    return MATS[n]
def obj(name, bm, m, smooth=True):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat(m))
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
def apply(o):
    bpy.context.view_layer.objects.active = o
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
def sphere(name, r, m, scale=(1, 1, 1), loc=(0, 0, 0), seg=32, rings=20):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(loc)
    return obj(name, bm, m)
def tube(name, pts, rad, m, seg=10, close=False):
    bm = bmesh.new(); rings = []; n = len(pts)
    for i, p in enumerate(pts):
        a, b = (pts[(i - 1) % n], pts[(i + 1) % n]) if close else (pts[max(0, i - 1)], pts[min(n - 1, i + 1)])
        t = (b - a).normalized(); u = t.cross(Vector((0, 1, 0.01))).normalized(); v_ = t.cross(u)
        r = rad(i / (n - 1 or 1)) if callable(rad) else rad
        rings.append([bm.verts.new(p + (u * math.cos(k / seg * 2 * math.pi) + v_ * math.sin(k / seg * 2 * math.pi)) * r) for k in range(seg)])
    for i in range(n if close else n - 1):
        A, B = rings[i], rings[(i + 1) % n]
        for k in range(seg): bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    if not close: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj(name, bm, m)
# ---------------- mitten from the real hand
def hull(bm, pts):
    vs = [bm.verts.new(p) for p in pts]; g = bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=list({e for e in g['geom_interior'] + g['geom_unused'] if isinstance(e, bmesh.types.BMVert)}), context='VERTS')
fit = lambda q: Vector((q.x * S * MIT_W, q.y * S, q.z * S * MIT_T))
bm = bmesh.new(); hull(bm, [fit(q) for q in palm]); tb = min(thumb, key=lambda q: q.y); hull(bm, [fit(tb + (q - tb) * THUMB_BIG) + Vector((THUMB_OUT, 0, 0.04)) for q in thumb])
mit = obj('mitten', bm, 'wool_blue')
m_ = mit.modifiers.new('r', 'REMESH'); m_.mode = 'VOXEL'; m_.voxel_size = 0.035
m_ = mit.modifiers.new('s', 'SMOOTH'); m_.factor = 0.5; m_.iterations = 14
m_ = mit.modifiers.new('d', 'DISPLACE'); m_.strength = MIT_PAD; m_.mid_level = 0
m_ = mit.modifiers.new('s2', 'SMOOTH'); m_.factor = 0.5; m_.iterations = 8
apply(mit)
ys, ye = MIT_LEN * 0.40, MIT_LEN * 0.85
A = math.radians(MIT_BEND)
def bend(p):
    if p.y <= ys: return p
    t = min(1, (p.y - ys) / (ye - ys)); a = A * t; R = (ye - ys) / A
    c = Vector((p.x, ys + R * math.sin(a), -R + R * math.cos(a)))
    rest = max(0, p.y - ye)
    return c + Vector((0, math.cos(a), -math.sin(a))) * rest + Vector((0, math.sin(a), math.cos(a))) * p.z
for v in mit.data.vertices: v.co = bend(v.co)
m_ = mit.modifiers.new('dec', 'DECIMATE'); m_.ratio = min(1, 1500 / max(1, sum(len(p.vertices) - 2 for p in mit.data.polygons))); apply(mit)
# cuff: ribbed tube rings at the wrist
bm = bmesh.new(); ribs, seg, prof = 16, 64, [(.16, .02), (.16, .30), (.17, .40), (.06, .45), (-.30, .46), (-.62, .44), (-.66, .30)]
rr = []
for yy, r in prof:
    ring = []
    for k in range(seg):
        a = k / seg * 2 * math.pi; q = r * (1 + 0.045 * math.cos(a * ribs)); ring.append(bm.verts.new((math.cos(a) * q * 1.12, yy, math.sin(a) * q * 0.86 + 0.02)))
    rr.append(ring)
for i in range(len(rr) - 1):
    for k in range(seg): bm.faces.new((rr[i][k], rr[i][(k + 1) % seg], rr[i + 1][(k + 1) % seg], rr[i + 1][k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
cuff = obj('cuff', bm, 'wool_cream')
base = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0))).to_4x4()
def place(o, side):
    mw = Matrix.Translation((MIT_X, MIT_Y, MIT_Z)) @ Matrix.Rotation(math.radians(14), 4, 'Y') @ Matrix.Rotation(math.radians(-6), 4, 'X') @ base
    if side < 0: mw = Matrix.Scale(-1, 4, Vector((1, 0, 0))) @ mw
    c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); c.data.transform(mw)
    if side < 0: c.data.flip_normals()
    c.name = o.name + ('_l' if side > 0 else '_r'); return c
parts = []
for s in (1, -1): place(mit, s); place(cuff, s)
bpy.data.objects.remove(mit); bpy.data.objects.remove(cuff)
# ---------------- felt head, hat, eyes
HC = Vector((0, 1.75, 0.80))
sphere('head', 1.75, 'felt_cream', (1.02, 0.86, 0.98), HC, 32, 20)
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=22, radius=1.86)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 1.02], context='VERTS')
for v in bm.verts:
    k = (v.co.z - 1.02) / .84
    v.co = Vector((v.co.x * 1.04, v.co.y * .9, 1.02 + (v.co.z - 1.02) * 1.75)) + HC + Vector((0.16 * k * k, 0, 0.30))
obj('hat', bm, 'felt_lilac')
pts = [HC + Vector((math.cos(a) * 1.62, math.sin(a) * 1.50, 1.56)) for a in [k / 60 * 2 * math.pi for k in range(60)]]
br = tube('hat_brim', pts, 0.25, 'wool_cream', 10, True)
for i, v in enumerate(br.data.vertices):
    c = pts[i // 10]; v.co = c + (v.co - c) * (1 + 0.10 * math.cos((i // 10) * math.pi))
for s in (1, -1):
    c = Vector((s * EYE_X, EYE_Y, EYE_Z))
    e = sphere('eye_' + ('l' if s > 0 else 'r'), EYE_R, 'eye', loc=c, seg=24, rings=16)
    uv = e.data.uv_layers.new(name='UVMap')
    for lp in e.data.loops:
        d = (e.data.vertices[lp.vertex_index].co - c) / EYE_R; uv.data[lp.index].uv = (0.5 + 0.5 * d.x + s * 0.022, 0.5 + 0.5 * d.z + 0.022)
    for nm, up in (('lid_up', 1), ('lid_low', -1)):
        bm = bmesh.new(); grid = []; R_ = EYE_R * 1.09; NP, NT = 7, 20
        for i in range(NP + 1):
            lo = math.radians(LID_UP if up > 0 else LID_LOW); a = (lo + (math.radians(165) - lo) * i / NP) * up; row_ = []
            for j in range(NT + 1):
                th = -math.pi / 2 + math.pi * j / NT; ct = math.cos(th)
                row_.append(bm.verts.new(c + Vector((math.sin(th), -math.cos(a) * ct, math.sin(a) * ct)) * R_))
            grid.append(row_)
        for i in range(NP):
            for j in range(NT): bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j])[::up])
        edge = [v.co.copy() for v in grid[0]]
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        obj(nm + str(s), bm, 'felt_lid')
        if up > 0: tube('lash%s%d' % (nm, s), edge[3:-3], lambda t: 0.010 + 0.020 * math.sin(math.pi * t), 'lash', 6)
    n = 14; bp = []
    for i in range(n):
        t = i / (n - 1) - 0.5
        bp.append(c + Vector((s * (t * 0.85 + 0.04), -0.50 + abs(t) * .30, 0.76 - 0.50 * t * t - 0.04 * t)))
    tube('brow%d' % s, bp, lambda t: 0.03 + 0.05 * math.sin(math.pi * min(1, max(0, t))) ** .6, 'felt_deep', 10)
    sphere('cheek%d' % s, 0.30, 'felt_blush', (1, .35, .75), (s * 1.02, 0.42, 0.52), 14, 8)
    sphere('ear%d' % s, 0.36, 'felt_cream', (.55, .40, 1), (s * 1.84, 1.45, 1.12), 14, 10)
    sphere('earin%d' % s, 0.22, 'felt_blush', (.55, .40, 1), (s * 1.90, 1.26, 1.12), 12, 8)
    # side hair, then the fringe
    for k, (x0, z0, x1, z1, yy) in enumerate(((1.28, 2.16, 1.52, 1.52, .62), (1.48, 2.16, 1.70, 1.30, .86), (1.60, 2.10, 1.76, 1.72, 1.08))):
        tube('hair%d%d' % (s, k), [Vector((s * (x0 + (x1 - x0) * t + .10 * math.sin(t * 3.1)), yy - .10 * math.sin(t * 3.1), z0 + (z1 - z0) * t)) for t in [j / 6 for j in range(7)]], lambda t: 0.02 + 0.15 * max(0, 1 - t) ** .7, 'yarn_hair', 8)
for k, (x0, x1, z1) in enumerate(((-.95, -.62, 1.92), (-.55, -.18, 1.84), (-.10, .20, 1.80), (.35, .58, 1.90), (.80, .98, 1.94))):
    tube('fringe%d' % k, [Vector((x0 + (x1 - x0) * t * t, .40 - .14 * math.sin(t * 2.4), 2.24 + (z1 - 2.24) * t)) for t in [j / 6 for j in range(7)]], lambda t: 0.02 + 0.15 * max(0, 1 - t) ** .6, 'yarn_hair', 8)
sphere('nose', 0.24, 'felt_nose', (1.1, .8, .85), (0, 0.18, 0.62), 18, 12)
# rainbow yarn pom-pom
for i in range(34):
    k = i + .5; ph = math.acos(1 - 2 * k / 34); th = math.pi * (1 + 5 ** .5) * k
    d = Vector((math.cos(th) * math.sin(ph), math.sin(th) * math.sin(ph), math.cos(ph)))
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
    q = d.to_track_quat('Z', 'Y').to_matrix()
    for v in bm.verts: v.co = q @ Vector((v.co.x * .175, v.co.y * .175, v.co.z * .26)) + d * (.33 + random.random() * .05) + HC + Vector((0.18, 0, 3.06))
    obj('yarn%d' % i, bm, 'yarn_' + ['purple', 'magenta', 'yellow', 'mint', 'blue'][i % 5])
# stitches: one hat seam and a row above the brim
def stitch(a, b, n):
    d = (b - a) * 0.5
    tube('st', [a, (a + b) / 2 + n * 0.02, b], 0.026, 'stitch', 5)
hat = bpy.data.objects['hat']; hb = BVHTree.FromPolygons([v.co for v in hat.data.vertices], [p.vertices for p in hat.data.polygons])
def onhat(p):
    c = HC + Vector((0, 0, 1.0)); d = (p - c).normalized(); h = hb.ray_cast(c, d); return (h[0] + d * 0.012, d) if h[0] else (None, None)
row = [HC + Vector((math.cos(a) * 3, math.sin(a) * 3, 1.0 + 2.75)) for a in [math.radians(180 + k * 4) for k in range(46)]]
seam = [HC + Vector((-0.1, -3 * math.cos(a), 1.0 + 3 * math.sin(a))) for a in [math.radians(14 + k * 3) for k in range(26)]]
for line in (row, seam):
    for i in range(0, len(line) - 1, 2):
        a, n = onhat(line[i]); b, _ = onhat(line[i + 1])
        if a is not None and b is not None: stitch(a, b, n)
# ---------------- join by material, bake contact shade into vertex colour, export
all_ = [o for o in bpy.data.objects if o.type == 'MESH']
vs, fs = [], []
for o in all_:
    k = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [[k + i for i in p.vertices] for p in o.data.polygons]
bvh = BVHTree.FromPolygons(vs, fs)
RAYS = []
for i in range(28):
    r = math.sqrt((i + .5) / 28); a = i * 2.39996; RAYS.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r))))
for o in all_:
    me = o.data; ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        q = v.normal.to_track_quat('Z', 'Y'); hit = 0
        for r in RAYS:
            h = bvh.ray_cast(v.co + v.normal * 0.015, q @ r, 0.75)
            if h[0]: hit += 1 - h[3] / 0.75
        g = 1 - hit / len(RAYS); ca.data[v.index].color = (g, g, g, 1)
groups = {}
for o in all_: groups.setdefault((o.data.materials[0].name), []).append(o)
tot = 0
for n, os_ in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    os_[0].name = n; t = sum(len(p.vertices) - 2 for p in os_[0].data.polygons); tot += t; print('%-14s %6d tris' % (n, t))
print('TOTAL', tot, 'tris', len(groups), 'draws')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_animations=False)
