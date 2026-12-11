"""Stage for the Kid: felt pine trees (out/tree.glb) and a blurred living room picture (out/room.png, front half of a 360 view).
Run: python3 -I build_set.py tree | room"""
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
random.seed(11); WHAT = sys.argv[1]
OUT = '/home/claude/gs-work/kid/out/'
# ---------------- CONFIG ----------------
# tree: tiers as (bottom radius, bottom height, top radius, top height), points round each skirt
TIERS, POINTS, SEG = [(.40, .16, .10, .62), (.32, .46, .07, .86), (.22, .74, .012, 1.14)], 8, 24
# room: samples per dot, blur size in metres, how bright the fairy lights are
SAMPLES, BLUR, BULB = 160, 0.0085, 34
# ---------------- end CONFIG ----------------
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def link(name, bm, m, smooth=True):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
if WHAT == 'tree':
    M = {n: bpy.data.materials.new(n) for n in ('tree', 'snow_felt', 'trunk')}
    def skirt(rows, m, name):
        bm = bmesh.new(); rr = []
        for r, z, sc_ in rows:
            rr.append([bm.verts.new((math.cos(a) * r * (1 + sc_ * math.cos(a * POINTS)), math.sin(a) * r * (1 + sc_ * math.cos(a * POINTS)), z - sc_ * .28 * r * (1 + math.cos(a * POINTS)))) for a in [k / SEG * 2 * math.pi for k in range(SEG)]])
        for i in range(len(rr) - 1):
            for k in range(SEG): bm.faces.new((rr[i][k], rr[i][(k + 1) % SEG], rr[i + 1][(k + 1) % SEG], rr[i + 1][k]))
        link(name, bm, m)
    for i, (r0, z0, r1, z1) in enumerate(TIERS):
        L = lambda t: (r0 + (r1 - r0) * t ** .75, z0 + (z1 - z0) * t)
        skirt([(r0 * .5, z0 + .05, 0), (r0 * .97, z0 + .01, .12), (r0, z0 + .03, .12)] + [(*L(t), .12 * (1 - t) ** 2) for t in (.2, .45, .75, 1)], M['tree'], 'green%d' % i)
        t0 = .42; a, b = L(t0)
        skirt([(a * 1.00, b - .012, .16), (a * 1.10, b + .012, .16)] + [(L(t)[0] * 1.10 + .008, L(t)[1] + .02, .10 * (1 - t)) for t in (.6, .8)] + [(L(1)[0] * 1.02 + .003, L(1)[1] + .03, 0)], M['snow_felt'], 'snow%d' % i)
    skirt([(.07, 0, 0), (.06, .2, 0)], M['trunk'], 'trunk')
    all_ = list(sc.objects); vs, fs = [], []
    for o in all_:
        k = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [[k + i for i in p.vertices] for p in o.data.polygons]
    vs += [Vector((x, y, 0)) for x, y in ((-2, -2), (2, -2), (2, 2), (-2, 2))]; fs.append([len(vs) - 4, len(vs) - 3, len(vs) - 2, len(vs) - 1]); bvh = BVHTree.FromPolygons(vs, fs)
    for o in all_:
        ca = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        for v in o.data.vertices:
            q = v.normal.to_track_quat('Z', 'Y'); hit = 0
            for i in range(28):
                r = math.sqrt((i + .5) / 28); a = i * 2.39996; h = bvh.ray_cast(v.co + v.normal * .006, q @ Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r))), .35)
                if h[0]: hit += 1 - h[3] / .35
            g = 1 - hit / 28; ca.data[v.index].color = (g, g, g, 1)
    g = {}
    for o in all_: g.setdefault(o.data.materials[0].name, []).append(o)
    for n, os_ in g.items():
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
        if len(os_) > 1: bpy.ops.object.join()
        os_[0].name = n
    print('TREE', sum(len(p.vertices) - 2 for o in sc.objects for p in o.data.polygons), 'tris')
    bpy.ops.export_scene.gltf(filepath=OUT + 'tree.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_animations=False); sys.exit()
# ---------------- living room, in metres, seen from the globe on its table; the Kid is toward +y
lin = lambda h: [((int(h[i:i + 2], 16) / 255) / 12.92 if int(h[i:i + 2], 16) < 11 else ((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4) for i in (1, 3, 5)] + [1]
MC = {}
def mat(h, rough=.6, emit=0, metal=0):
    k = (h, rough, emit, metal)
    if k in MC: return MC[k]
    m = bpy.data.materials.new('m%d' % len(MC)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = lin(h); b.inputs['Emission Strength'].default_value = emit
    MC[k] = m; return m
def box(c, d, m, rot=0, bev=.02):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * d[0], v.co.y * d[1], v.co.z * d[2]))
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(d) * .4), segments=3, affect='EDGES')
    o = link('b', bm, m); o.location = c; o.rotation_euler.z = rot; return o
def ball(c, r, m, seg=14): bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 1, radius=r); o = link('s', bm, m); o.location = c; return o
def cone(c, r0, r1, h, m, seg=32): bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=seg, radius1=r0, radius2=r1, depth=h, cap_ends=True); o = link('c', bm, m); o.location = c; return o
F, W, CE = -.95, 3.2, 1.85
box((0, 1, F - .05), (9, 9, .1), mat('#7a4a2c', .35), bev=0); box((0, W + .05, .5), (9, .1, 4), mat('#8c3f36', .85), bev=0); box((-3.7, 1, .5), (.1, 9, 4), mat('#8c3f36', .85), bev=0); box((3.7, 1, .5), (.1, 9, 4), mat('#8c3f36', .85), bev=0); box((0, 1, CE + .05), (9, 9, .1), mat('#e8d6bd', .9), bev=0)
for i in range(-24, 25): box((i * .18, W - .004, .6), (.05, .012, 3), mat('#a4534a', .8), bev=0)
box((0, W - .03, F + .45), (9, .06, .9), mat('#e9dcc6', .5), bev=.01); box((0, W - .05, F + .92), (9, .1, .05), mat('#f4ead8', .4)); box((0, W - .05, CE - .06), (9, .12, .12), mat('#f4ead8', .4))
# window, snow outside, curtains
wx, wz = -1.62, .62
box((wx, W - .02, wz), (1.16, .04, 1.34), mat('#f4ead8', .4)); box((wx, W - .045, wz), (1.02, .02, 1.2), mat('#3f6fd0', .5, 1.25), bev=0); box((wx, W - .05, wz - .5), (1.02, .02, .22), mat('#b9d2ff', .5, 1.3), bev=0)
for dx in (-.25, 0, .25): box((wx + dx, W - .07, wz), (.03 if dx else .05, .03, 1.2), mat('#f4ead8', .4), bev=0)
for dz in (-.2, .2): box((wx, W - .07, wz + dz), (1.02, .03, .03), mat('#f4ead8', .4), bev=0)
for i in range(26): ball((wx + random.uniform(-.5, .5), W - .06, wz + random.uniform(-.58, .58)), .012, mat('#ffffff', .5, 5), 8)
for s in (-1, 1):
    for k in range(6): cone((wx + s * (.50 + k * .055), W - .16 - .02 * (k % 2), wz - .18), .055, .04, 1.95, mat('#b3202c', .8), 12)
box((wx, W - .14, wz + .84), (1.8, .05, .05), mat('#c9a24a', .3, 0, 1))
# mantel, picture and stockings behind the Kid
box((.15, W - .16, F + .62), (1.5, .32, 1.24), mat('#d8c4a6', .6)); box((.15, W - .2, F + 1.27), (1.75, .42, .08), mat('#6b3a22', .35)); box((.15, W - .02, 1.2), (.95, .05, .7), mat('#c9a24a', .3, 0, 1)); box((.15, W - .05, 1.2), (.82, .03, .57), mat('#2f5a55', .6), bev=0); ball((.25, W - .07, 1.25), .13, mat('#e9c46a', .6)); box((.15, W - .07, 1.0), (.8, .01, .16), mat('#8fb58c', .7), bev=0)
for i, h in enumerate(('#c23040', '#3c8a5c', '#e9dcc6', '#c23040')): box((-.35 + i * .33, W - .42, F + 1.05), (.14, .06, .36), mat(h, .9), bev=.05)
# armchair and lamp
cx, cy = -1.75, 2.15
box((cx, cy, F + .28), (.85, .8, .34), mat('#d39a35', .9), .35, .1); box((cx - .1, cy + .34, F + .68), (.85, .24, .86), mat('#d39a35', .9), .35, .1)
for s in (-1, 1): box((cx + s * .42, cy + s * .15, F + .48), (.2, .75, .5), mat('#c68a28', .9), .35, .09)
box((cx + .02, cy + .02, F + .56), (.4, .2, .34), mat('#4f86b5', .9), .5, .08)
cone((-2.75, 2.75, F + .85), .02, .02, 1.7, mat('#c9a24a', .3, 0, 1), 10); cone((-2.75, 2.75, F + 1.85), .30, .17, .36, mat('#ffcf8a', .8, 3.2))
# Christmas tree
tx, ty = 1.62, 2.3; TB, TH = F + .28, 2.05
cone((tx, ty, F + .15), .13, .16, .3, mat('#8a2b2b', .5)); gm = [mat('#1f5a38', .95), mat('#2a6f45', .95), mat('#194a2f', .95)]
rad = lambda t: .78 * (1 - t) + .02
for i in range(900):
    t = random.random() ** 1.35; a = random.uniform(0, 6.283); r = rad(t) * random.uniform(.72, 1.0); z = TB + TH * t; d = Vector((math.cos(a), math.sin(a), -.35)).normalized()
    bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=5, radius1=.06 * (1.15 - t), radius2=.004, depth=.34 * (1.1 - t) + .06, cap_ends=True); q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); bm.transform(q); o = link('n', bm, gm[i % 3], False); o.location = (tx + math.cos(a) * r * .8, ty + math.sin(a) * r * .8, z)
cone((tx, ty, TB + TH / 2), .55, .01, TH, gm[2])
cols = ['#ffc257', '#ff6a4d', '#ff4f74', '#69e08f', '#6db4ff']
for i in range(150):
    t = (i + .5) / 150; a = i * 2.39996; t = 1 - math.sqrt(1 - t) if i % 2 else t * .95; r = rad(t) * 1.03; ball((tx + math.cos(a) * r, ty + math.sin(a) * r, TB + TH * t - .03), .017, mat(cols[i % 5], .4, BULB), 8)
for i in range(46):
    t = ((i + .5) / 46) ** 1.3; a = i * 2.39996 + 1; r = rad(t) * 1.06; ball((tx + math.cos(a) * r, ty + math.sin(a) * r, TB + TH * t - .07), .045, mat(['#d4263a', '#e2b850', '#5c9beb', '#b481af'][i % 4], .15, 0, .6), 16)
bm = bmesh.new(); pts = [bm.verts.new((math.sin(k * math.pi / 5) * (.15 if k % 2 == 0 else .065), 0, math.cos(k * math.pi / 5) * (.15 if k % 2 == 0 else .065))) for k in range(10)]; bm.faces.new(pts); g = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:]); bmesh.ops.translate(bm, verts=[e for e in g['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, .05, 0)); o = link('star', bm, mat('#ffd56a', .4, 7), False); o.location = (tx, ty, TB + TH + .10)
for i, (dx, dy, s, h) in enumerate(((-.55, -.5, .3, '#c23040'), (-.2, -.7, .24, '#5c9beb'), (.3, -.65, .34, '#e2b850'), (-.8, -.15, .26, '#8c63cf'), (.65, -.45, .28, '#3c8a5c'))):
    box((tx + dx, ty + dy, F + s / 2), (s, s, s), mat(h, .5), i * .5, .015); box((tx + dx, ty + dy, F + s / 2), (s * 1.02, s * .18, s * 1.02), mat('#fff3e0', .5), i * .5, 0)
# fairy lights along the wall
for i in range(64):
    x = -3.3 + 6.6 * i / 63; u = (x + 3.3) / 1.1 % 1; ball((x, W - .12, 1.62 - .20 * math.sin(math.pi * u)), .014, mat('#ffb45a', .4, BULB * .9), 8)
def area(c, rot, size, e, col): l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = e; l.color = col; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = c; o.rotation_euler = rot
area((0, 0, CE - .1), (0, 0, 0), 3, 34, (1, .74, .48)); area((-2.75, 2.6, .9), (math.radians(-70), 0, 0), .4, 14, (1, .7, .4)); area((.2, 2.4, -.5), (math.radians(90), 0, 0), .8, 10, (1, .45, .18))
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.02, .015, .02, 1)
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cam.rotation_euler = (math.pi / 2, 0, 0); cd.type = 'PANO'
tgt = cd if hasattr(cd, 'panorama_type') else cd.cycles
tgt.panorama_type = 'EQUIRECTANGULAR'; tgt.latitude_min, tgt.latitude_max, tgt.longitude_min, tgt.longitude_max = -math.pi / 4, math.pi / 4, -math.pi / 2, math.pi / 2
cd.dof.use_dof = True; cd.dof.focus_distance = .30
(cd.cycles if hasattr(cd.cycles, 'aperture_type') else cd).__setattr__('aperture_type', 'RADIUS') if hasattr(getattr(cd, 'cycles', None), 'aperture_type') else None
if hasattr(getattr(cd, 'cycles', None), 'aperture_size'): cd.cycles.aperture_size = BLUR
else: cd.lens = 50; cd.dof.aperture_fstop = cd.lens * 1e-3 / (2 * BLUR)
sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = SAMPLES; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.max_bounces = 4; c.sample_clamp_indirect = 4
sc.render.resolution_x, sc.render.resolution_y = 1024, 512; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .55; sc.render.filepath = OUT + 'room.png'
bpy.ops.render.render(write_still=True)
