"""Seat fit: how deep the rider's seated pose (rest pose = clip 'seat') pushes into each closed vehicle part.
python3 -I seat_fit.py ../riders/out/<rider>.glb out/<vehicle>_raw.glb
PASS when no rider vertex is deeper than LIMIT inside any part except the ones it is meant to touch (TOUCH)."""
import sys, bpy, bmesh
from mathutils.bvhtree import BVHTree
from mathutils import Vector
# ---------------- CONFIG ----------------
# deepest allowed sink into a part, metres (felt pressed on a seat, mittens round the wheel)
LIMIT = 0.02
# parts the rider is meant to touch; sink up to TOUCH_LIMIT there
TOUCH = {'seat', 'seat_back', 'wreath', 'body', 'seat_base'}
TOUCH_LIMIT = 0.035
# ---------------- end CONFIG ----------------
rider, veh = sys.argv[1], sys.argv[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=veh)
parts = {}
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
    parts[o.name] = (BVHTree.FromBMesh(bm), bm)
before = set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=rider)
pts = []
for o in set(bpy.context.scene.objects) - before:
    # only the rider's skinned meshes: the importer adds an unskinned Icosphere as a bone shape
    if o.type != 'MESH' or not any(m.type == 'ARMATURE' for m in o.modifiers):
        continue
    dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg)
    for v in ev.data.vertices:
        pts.append((o.name, ev.matrix_world @ v.co))
D = Vector((0.0, 0.0, 1.0))
fail = []
for name, (bvh, bm) in parts.items():
    deep, n, who = 0.0, 0, set()
    for rn, p in pts:
        hits, q = 0, p.copy()
        while True:
            h = bvh.ray_cast(q, D)
            if h[0] is None:
                break
            hits += 1; q = h[0] + D * 1e-5
        if hits % 2 == 1:
            d = bvh.find_nearest(p)[3]
            n += 1; who.add(rn); deep = max(deep, d)
    lim = TOUCH_LIMIT if (name in TOUCH or name.startswith('steer')) else LIMIT
    ok = deep <= lim
    if n:
        print(f"{'PASS' if ok else 'FAIL'} {name}: {n} rider verts inside, deepest {deep*100:.1f} cm (limit {lim*100:.1f}), {sorted(who)}")
    if not ok:
        fail.append(name)
print('SEAT_FIT', 'PASS' if not fail else 'FAIL ' + ','.join(fail), 'rider verts', len(pts), 'parts', len(parts))
