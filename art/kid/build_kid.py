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
MIT_LEN, MIT_W, MIT_T = 1.42, 1.30, 1.25
# mitten padding, and how far the fingers curl over the rim (degrees)
MIT_PAD, MIT_BEND = 0.08, 14
# how much bigger the thumb is than the real one, and how far it sticks out
THUMB_BIG, THUMB_OUT = 1.30, 0.10
# the globe's glass: its radius; each mitten's angle round it, height of the wrist (degrees), inward lean, extra finger curl
GLASS_R, HAND_AZ, HAND_EL, HAND_LEAN, CURL = 2.8, 49, 10, 6, 1.0
# eyes: radius, half-gap, height above the rim
EYE_R, EYE_X, EYE_Z = 0.72, 0.95, 0.60
# how deep the eyes sit in the face (bigger = deeper)
EYE_Y = 0.64
# where the lid edges sit, in degrees above and below the eye's middle (bigger = wider open)
LID_UP, LID_LOW = 54, 47
# hair: thick locks, thin frays, loose flyaways; how high the fringe ends; how far it sweeps sideways (degrees)
LOCKS, FRAYS, FLY, FRINGE, SWEEP = 48, 64, 34, 22, 13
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
m_ = mit.modifiers.new('dec', 'DECIMATE'); m_.ratio = min(1, 1050 / max(1, sum(len(p.vertices) - 2 for p in mit.data.polygons))); apply(mit)
# cuff: ribbed tube rings at the wrist
bm = bmesh.new(); ribs, seg, prof = 12, 48, [(.16, .02), (.16, .30), (.17, .40), (.06, .45), (-.30, .46), (-.62, .44), (-.66, .30)]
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
bm = bmesh.new(); rr = [[bm.verts.new((math.cos(k / 16 * 6.2832) * r, yy, math.sin(k / 16 * 6.2832) * r * .9 + .02)) for k in range(16)] for yy, r in ((-.5, .36), (-.9, .42), (-1.4, .47), (-1.9, .50))]
for i in range(3):
    for k in range(16): bm.faces.new((rr[i][k], rr[i][(k + 1) % 16], rr[i + 1][(k + 1) % 16], rr[i + 1][k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
sleeve = obj('sleeve', bm, 'felt_lilac')
palm_z = sorted(v.co.z for v in mit.data.vertices)[len(mit.data.vertices) // 12]
cl, sl = math.cos(math.radians(HAND_LEAN)), math.sin(math.radians(HAND_LEAN))
def on_glass(q, R, curl, gap, peel):
    """wrap a flat hand point round the glass: x thumb side, y fingers, z back of the hand"""
    qx, qy = q.x * cl + q.y * sl, q.y * cl - q.x * sl
    e = math.radians(HAND_EL) + qy / R * (curl if qy > 0 else 1); a_ = math.radians(HAND_AZ) - qx / R
    d = GLASS_R + max(q.z - palm_z, -.02) + gap + peel * max(0, qy) ** 2
    if R != GLASS_R: e = math.radians(HAND_EL) + qy / R * curl; a_ = math.radians(HAND_AZ) - qx / R
    return Vector((math.sin(a_) * math.cos(e) * d, -GLASS_R + math.cos(a_) * math.cos(e) * d, math.sin(e) * d))
def place(o, side):
    c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); m = Vector((side, 1, 1))
    flat = [v.co.copy() for v in c.data.vertices]
    for v, q in zip(c.data.vertices, flat): v.co = on_glass(q, GLASS_R, CURL, .015, 0) * m
    uv = c.data.uv_layers.new(name='knit'); rnd = o.name != 'mitten'
    for lp in c.data.loops:
        q = flat[lp.vertex_index]; uv.data[lp.index].uv = ((abs(math.atan2(q.z, -q.x)) * .46 if rnd else q.x), q.y)
    if side < 0: c.data.flip_normals()
    c.shape_key_add(name='Basis'); k = c.shape_key_add(name='open')
    for d, q in zip(k.data, flat): d.co = on_glass(q, GLASS_R * 1.12, .80, .22, .16) * m
    c.name = o.name + ('_l' if side > 0 else '_r'); return c
for s in (1, -1): place(mit, s); place(cuff, s); place(sleeve, s)
for o in (mit, cuff, sleeve): bpy.data.objects.remove(o)
# ---------------- eye strip: felt face, eyes
HC = Vector((0, 1.5, 0.25))
sphere('face', 1, 'felt_cream', (2.6, 1.4, 1.9), HC, 28, 16)
for s in (1, -1):
    c = Vector((s * EYE_X, EYE_Y, EYE_Z))
    e = sphere('eye_' + ('l' if s > 0 else 'r'), EYE_R, 'eye', loc=c, seg=22, rings=14)
    uv = e.data.uv_layers.new(name='UVMap')
    for lp in e.data.loops:
        d = (e.data.vertices[lp.vertex_index].co - c) / EYE_R; uv.data[lp.index].uv = (0.5 + 0.5 * d.x + s * 0.022, 0.5 + 0.5 * d.z + 0.022)
    for nm, up in (('lid_up', 1), ('lid_low', -1)):
        bm = bmesh.new(); grid = []; R_ = EYE_R * 1.09; NP, NT = 5, 16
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
        if up > 0: tube('lash%s%d' % (nm, s), edge[2:-2], lambda t: 0.010 + 0.020 * math.sin(math.pi * t), 'lash', 6)
# ---------------- frayed yarn hair
def hp(phi, el, off=0.0):
    a, b = math.radians(phi), math.radians(el)
    return HC + Vector((math.sin(a) * math.cos(b) * 2.70, -math.cos(a) * math.cos(b) * 1.56, math.sin(b) * 2.02)) * (1 + off)
def line(phi):
    k = min(1, max(0, (abs(phi) - 28) / 42)); k = k * k * (3 - 2 * k); return FRINGE * (1 - k) - 12 * k
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=26, v_segments=16, radius=1)
for v in bm.verts: v.co = HC + Vector((v.co.x * 2.66, v.co.y * 1.50, v.co.z * 1.97))
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < HC.y and v.co.z < HC.z + 2.0 * math.sin(math.radians(line(math.degrees(math.atan2((v.co.x) / 2.66, (HC.y - v.co.y) / 1.5))) + 8))], context='VERTS')
obj('scalp', bm, 'yarn_hair')
for i in range(LOCKS):
    f = -120 + 224 * i / (LOCKS - 1) + random.uniform(-1.5, 1.5); en = line(f + SWEEP) + random.uniform(-5, 4); off = random.uniform(.0, .05); sw = SWEEP + random.uniform(-6, 6); wb = random.uniform(0, 6)
    pts = [hp(f + sw * t * t + 2.0 * math.sin(wb + t * 5) * t, 84 + (en - 84) * t, off) for t in [j / 8 for j in range(9)]]
    tube('lock%d' % i, pts, lambda t: 0.035 + 0.15 * math.sin(math.pi * min(1, .12 + t * .86)) ** .8 * (1 - .55 * t), 'yarn_hair', 5)
for i in range(FRAYS):
    f = -104 + 200 * (i + random.random()) / FRAYS; en = line(f + SWEEP) - random.uniform(1, 13); sw = SWEEP + random.uniform(-26, 16); wb = random.uniform(0, 6); am = random.uniform(1.5, 4)
    pts = [hp(f + sw * t * t + am * math.sin(wb + t * 7) * t, 58 + (en - 58) * t, .045 + .05 * t) for t in [j / 6 for j in range(7)]]
    tube('fray%d' % i, pts, lambda t: 0.008 + 0.030 * (1 - t) ** .7, 'yarn_fray' if i % 3 else 'yarn_hair', 3)
for i in range(FLY):
    f = random.uniform(-100, 100); e0 = random.uniform(32, 86); cu = random.uniform(-1, 1); ln = random.uniform(.10, .24)
    pts = [hp(f + cu * 14 * t * t, e0 - 10 * t * t, .02 + ln * t) for t in [j / 5 for j in range(6)]]
    tube('fly%d' % i, pts, lambda t: 0.006 + 0.026 * (1 - t), 'yarn_fray', 3)
# ---------------- join by material, bake contact shade into vertex colour, export
all_ = [o for o in bpy.data.objects if o.type == 'MESH']
HAND = lambda o: o.name.startswith(('mitten', 'cuff', 'sleeve'))
def tree_of(objs):
  vs, fs = [], []
  for o in objs:
    k = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [[k + i for i in p.vertices] for p in o.data.polygons]
  return BVHTree.FromPolygons(vs, fs)
BV = {h: tree_of([o for o in all_ if HAND(o) == h]) for h in (True, False)}
RAYS = []
for i in range(28):
    r = math.sqrt((i + .5) / 28); a = i * 2.39996; RAYS.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r))))
for o in all_:
    bvh = BV[HAND(o)]; me = o.data; ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        q = v.normal.to_track_quat('Z', 'Y'); hit = 0
        for r in RAYS:
            h = bvh.ray_cast(v.co + v.normal * 0.015, q @ r, 0.75)
            if h[0]: hit += 1 - h[3] / 0.75
        g = 1 - hit / len(RAYS)
        # green = pressed against the glass, for hands only
        pr = max(0, 1 - ((Vector((abs(v.co.x), v.co.y, v.co.z)) - Vector((0, -GLASS_R, 0))).length - GLASS_R) / .16) if HAND(o) else g
        if o.name.startswith('lid'): g = pr = .9 + .1 * g
        ca.data[v.index].color = (g, pr, g, 1)
groups = {}
def key_of(o):
    n = o.name
    if n.startswith('eye_'): return n
    if n.startswith('lid_up'): return 'lids_up'
    if n.startswith('lid_low'): return 'lids_low'
    return ('hand_l_' if HAND(o) and n.endswith('_l') else 'hand_r_' if HAND(o) else '') + o.data.materials[0].name
for o in all_: groups.setdefault(key_of(o), []).append(o)
if 0: groups.setdefault(('hand_l_' if HAND(o) and '_l' in o.name else 'hand_r_' if HAND(o) else '') + o.data.materials[0].name, []).append(o)
tot = 0
for n, os_ in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    os_[0].name = n; t = sum(len(p.vertices) - 2 for p in os_[0].data.polygons); tot += t; print('%-14s %6d tris' % (n, t))
# parts that turn get their pivot at the eye's middle
for n, pv in (('eye_l', (EYE_X, EYE_Y, EYE_Z)), ('eye_r', (-EYE_X, EYE_Y, EYE_Z)), ('lids_up', (0, EYE_Y, EYE_Z)), ('lids_low', (0, EYE_Y, EYE_Z)), ('lash', (0, EYE_Y, EYE_Z))):
    o = bpy.data.objects[n]; o.data.transform(Matrix.Translation(-Vector(pv))); o.location = pv
print('TOTAL', tot, 'tris', len(groups), 'draws')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_animations=False, export_morph=True, export_morph_normal=True)
