"""Shared kit for the Globe Shakers riders (Globe Shakers Felt): mesh helpers, standing-posture tools, merge, clips, export.
Taken from build_santa.py (Santa keeps his own copy so his approved model never changes). Used by build_elf.py onwards."""
import bpy, bmesh, math, random, json, sys, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
# round parts: segments around, rings top to bottom (defaults)
SEG, RING = 18, 10
# common standing floor (z, m): mean sole height of the four approved riders (Santa -0.189, Elf -0.198, Frost -0.192, Time -0.203); riders after b37 stand on it
STAND_FLOOR = -0.1955
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); PARTS.clear()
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


def lathe_fn(name, prof, m, bone, seg=SEG + 6, depth=1.0, fn=None):
    """closed lathe from (z, r) points, bottom to top; fn(x, y, z, th) -> (x, y) shapes each point (pleats, belly)"""
    rings = []
    for (z, r) in prof:
        rv = []
        for j in range(seg):
            th = 2 * math.pi * j / seg; x, y = r * math.cos(th), r * depth * math.sin(th)
            if fn: x, y = fn(x, y, z, th)
            rv.append(Vector((x, y, z)))
        rings.append(rv)
    V, F = rings_mesh(rings[::-1], Vector((0, 0, prof[-1][0] + 0.01)), Vector((0, 0, prof[0][0])))
    return make(name, V, F, m, bone)
def shell_arc(name, prof, m, bone, a0, a1, na=20, depth=1.0):
    """closed solid part of a lathe between angles a0..a1 (degrees; -90 is the front): prof = [(z, r_in, r_out)], for open-front jackets"""
    nz, n = len(prof), na + 1; V = []
    for side in (2, 1):
        for (z, ri, ro) in prof:
            r = (ri, ro)[side - 1]
            V += [Vector((r * math.cos(math.radians(a0 + (a1 - a0) * k / na)), r * depth * math.sin(math.radians(a0 + (a1 - a0) * k / na)), z)) for k in range(n)]
    O = lambda zi, k: zi * n + k; I = lambda zi, k: nz * n + zi * n + k; F = []
    for zi in range(nz - 1):
        for k in range(na):
            F.append((O(zi, k), O(zi, k + 1), O(zi + 1, k + 1), O(zi + 1, k))); F.append((I(zi, k), I(zi + 1, k), I(zi + 1, k + 1), I(zi, k + 1)))
        F.append((O(zi, 0), O(zi + 1, 0), I(zi + 1, 0), I(zi, 0))); F.append((O(zi, na), I(zi, na), I(zi + 1, na), O(zi + 1, na)))
    for k in range(na):
        F.append((O(0, k), I(0, k), I(0, k + 1), O(0, k + 1))); t = nz - 1; F.append((O(t, k), O(t, k + 1), I(t, k + 1), I(t, k)))
    return make(name, V, F, m, bone)
def stick_dir(objs, origin, direction):
    hit = bvh_of(objs).ray_cast(Vector(origin), Vector(direction).normalized())
    if hit[0] is None: sys.exit('stick_dir missed at %s' % (tuple(origin),))
    return hit[0], hit[1]

# ---------------- finish: checks, baked shade, rig, standing posture, merge, clips, export ----------------
from mathutils import Quaternion
class Poser:
    """pose helpers in armature space; D = rotation of a bone about its head relative to rest, in armature axes"""
    def __init__(self, rig, foot_parts):
        self.rig, self.PB, self.DQ, self.feet = rig, rig.pose.bones, {}, foot_parts
        for pb in self.PB: pb.rotation_mode = 'QUATERNION'
        self.FLOOR = min(v.co.z for n in foot_parts for v in PARTS[n][0].data.vertices)
        self.VOL = {}
        for n, (o, b) in PARTS.items():
            bm = bmesh.new(); bm.from_mesh(o.data); self.VOL[n] = (bm.calc_volume(signed=False), sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)); bm.free()
    def setq(self, n, D):
        pb = self.PB[n]; self.DQ[n] = D; Bq = pb.bone.matrix_local.to_quaternion(); Dp = self.DQ.get(pb.parent.name, Quaternion()) if pb.parent else Quaternion()
        pb.rotation_quaternion = Bq.inverted() @ Dp.inverted() @ D @ Bq
    def setloc(self, n, t):
        pb = self.PB[n]; Bq = pb.bone.matrix_local.to_quaternion(); Dp = self.DQ.get(pb.parent.name, Quaternion()) if pb.parent else Quaternion()
        pb.location = Bq.inverted() @ Dp.inverted() @ t
    def deform(self, n): pb = self.PB[n]; return pb.matrix @ pb.bone.matrix_local.inverted()
    def upd(self): bpy.context.view_layer.update()
    def posed(self, part): o, b = PARTS[part]; M = self.deform(b); return [M @ v.co for v in o.data.vertices]
    def sole(self, parts): return min(p.z for n in parts for p in self.posed(n))
    def floor_fix(self, parts):
        pb = self.PB['body']; t = pb.bone.matrix_local.to_quaternion() @ pb.location
        self.setloc('body', t + Vector((0, 0, self.FLOOR - self.sole(parts)))); self.upd()
    def balance(self):
        m, c = 0.0, Vector()
        for n, (vol, cen) in self.VOL.items(): c += (self.deform(PARTS[n][1]) @ cen) * vol; m += vol
        pads = {}
        for n in self.feet:
            pts = self.posed(n); lo = min(p.z for p in pts); pads[n] = [p for p in pts if p.z < lo + 0.02]
        return c / m, pads
    def arm_ik(self, k, A, hand_c, T, pole, thumb_up=None):
        """two-bone IK: upper_k and fore_k reach so the hand centre lands on T (armature space); pole = where the elbow points;
        thumb_up = rest direction of the thumb, rolled about the forearm so it points up"""
        A = [Vector(p) for p in A]; hc = Vector(hand_c); S = self.PB['upper_' + k].head.copy()
        Lu, Lf = (A[1] - A[0]).length, (hc - A[1]).length; d = T - S; dl = min(d.length, (Lu + Lf) * 0.999); dn = d.normalized()
        pole = Vector(pole); perp = (pole - dn * pole.dot(dn)).normalized()
        ca = (Lu * Lu + dl * dl - Lf * Lf) / (2 * Lu * dl); E = S + dn * Lu * ca + perp * Lu * math.sqrt(max(0, 1 - ca * ca))
        self.setq('upper_' + k, (A[1] - A[0]).rotation_difference(E - S))
        H = S + dn * dl; arc = (hc - A[1]).rotation_difference(H - E)
        if thumb_up:
            ax = (H - E).normalized(); t = arc @ Vector(thumb_up); tp = t - ax * t.dot(ax); up = Vector((0, 0, 1)) - ax * ax.z
            if tp.length > 1e-6 and up.length > 1e-6:
                ang = tp.angle(up); sgn = 1 if ax.dot(tp.cross(up)) >= 0 else -1; arc = Quaternion(ax, sgn * ang) @ arc
        self.setq('fore_' + k, arc); self.upd(); return round(d.length - dl, 4)
    def sink(self, parts, targets):
        """deepest point of parts inside the target parts (each target in its own rest space), metres"""
        worst = 0.0
        for tn in targets:
            to, tb = PARTS[tn]; tree = bvh_of([to]); Mi = self.deform(tb).inverted()
            for n in parts:
                for p in self.posed(n):
                    q = Mi @ p; h = tree.find_nearest(q)
                    if h[0] is not None and (q - h[0]).dot(h[1]) < 0: worst = max(worst, (q - h[0]).length)
        return round(worst, 4)

def finish(rider, bones, stand, budget, out_dir, ao=(20, 0.22, 0.95), hide=None, scale=1.0):
    """hide = {clip: [bone, ...]}: those bones scale to 0.001 in that clip (props shown in one pose only)"""
    hide = hide or {}
    # scale = uniform size of the whole rider about the root bone's head (put it on STAND_FLOOR), stand clip only: the seated pose stays fitted to the kart
    tris, per_mat, bad = 0, {}, []
    for n, (o, b) in PARTS.items():
        bm = bmesh.new(); bm.from_mesh(o.data)
        if any(not e.is_manifold for e in bm.edges): bad.append(n)
        t = sum(len(p.vertices) - 2 for p in o.data.polygons); tris += t; m = o.data.materials[0].name; per_mat[m] = per_mat.get(m, 0) + t; bm.free()
    # baked shade: limbs move between the seat and stand poses, so the body and head ignore them, and each limb sees only itself and the body
    allo = [o for o, b in PARTS.values()]; rays, length, kk = ao; dirs = []
    LIMB = ('upper_', 'fore_', 'thigh_', 'shin_', 'foot_'); core = [o for o, b in PARTS.values() if not b.startswith(LIMB)]
    trees = {None: bvh_of(core)}
    for o, b in PARTS.values():
        if b.startswith(LIMB) and b not in trees: trees[b] = bvh_of(core + [q for q, c in PARTS.values() if c == b])
    bone_of = {o.name: b for o, b in PARTS.values()}
    for i in range(rays):
        u, v = (i + 0.5) / rays, (i * 0.618034) % 1; r = math.sqrt(u); dirs.append((r * math.cos(2 * math.pi * v), r * math.sin(2 * math.pi * v), math.sqrt(1 - u)))
    for o in allo:
        b = bone_of[o.name]; tree = trees[b if b.startswith(LIMB) else None]
        me = o.data; ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); vals = []
        for v in me.vertices:
            nn = v.normal; t = nn.orthogonal().normalized(); bb = nn.cross(t); occ = 0
            for dx, dy, dz in dirs:
                h = tree.ray_cast(v.co + nn * 0.003, t * dx + bb * dy + nn * dz, length)
                if h[0] is not None: occ += 1 - h[3] / length
            vals += [max(0.0, 1 - kk * occ / rays), 0.0, 0.0, 1.0]
        ca.data.foreach_set('color', vals); me.color_attributes.active_color = ca
    arm = bpy.data.armatures.new(rider + '_rig'); rig = bpy.data.objects.new(rider + '_rig', arm); bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
    for n, h, t, p in bones:
        e = arm.edit_bones.new(n); e.head, e.tail = h, t
        if p: e.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    for n, (o, b) in PARTS.items():
        g = o.vertex_groups.new(name=b); g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        md = o.modifiers.new('rig', 'ARMATURE'); md.object = rig; o.parent = rig
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE')
    check = stand(rig)
    POSE = {pb.name: (pb.location.copy(), pb.rotation_quaternion.copy()) for pb in rig.pose.bones}
    for pb in rig.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = Quaternion()
    bpy.ops.object.mode_set(mode='OBJECT'); print('STAND', json.dumps(check))
    bymat = {}
    for n, (o, b) in PARTS.items(): bymat.setdefault(o.data.materials[0].name, []).append(o)
    for m, objs in bymat.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        objs[0].name = objs[0].data.name = rider + '_' + m
    joined = [objs[0] for objs in bymat.values()]
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='POSE'); rig.animation_data_create()
    for clip in ('seat', 'stand'):
        act = bpy.data.actions.new(clip); rig.animation_data.action = act
        for pb in rig.pose.bones:
            pb.location, pb.rotation_quaternion = POSE[pb.name] if clip == 'stand' else ((0, 0, 0), (1, 0, 0, 0))
            pb.scale = (0.001,) * 3 if pb.name in hide.get(clip, []) else ((scale,) * 3 if pb.name == 'root' and clip == 'stand' else (1, 1, 1))
            for f in (0, 1):
                pb.keyframe_insert('location', frame=f); pb.keyframe_insert('rotation_quaternion', frame=f)
                if hide or scale != 1.0: pb.keyframe_insert('scale', frame=f)
        tr = rig.animation_data.nla_tracks.new(); tr.name = clip; tr.strips.new(clip, 0, act); rig.animation_data.action = None
    for pb in rig.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)
    bpy.ops.object.mode_set(mode='OBJECT')
    out = os.path.join(out_dir, rider + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True)
    info = {'scale': scale, 'stand': check, 'meshes': len(bymat), 'triangles': tris, 'budget': budget, 'parts': len(PARTS), 'bones': len(bones), 'materials': per_mat, 'not_closed': bad,
            'bbox_z': [min(v.co.z for o in joined for v in o.data.vertices), max(v.co.z for o in joined for v in o.data.vertices)]}
    json.dump(info, open(os.path.join(out_dir, rider + '_info.json'), 'w'), indent=1); print(json.dumps(info))
    print('PASS' if tris <= budget and not bad and check.get('pass') else 'FAIL', 'triangles %d of %d' % (tris, budget), 'open parts', bad, 'stand', check.get('pass'))
