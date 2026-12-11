"""Join a Forma vehicle GLB into one mesh per material (one draw call each) and check it.
python3 -I vehicle_finish.py out/<name>_raw.glb out/<name>.glb <forma triangle total>
Prints per-material triangles, the total against Forma's, the size (Y-up, metres) and PASS/FAIL lines."""
import sys, json, bpy
src, dst, want = sys.argv[1], sys.argv[2], int(sys.argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in objs:
    if o.data.users > 1:
        o.data = o.data.copy()
    o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
groups = {}
for o in objs:
    groups.setdefault(o.data.materials[0].name, []).append(o)
for name, os_ in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_:
        o.select_set(True)
    bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1:
        bpy.ops.object.join()
    os_[0].name = os_[0].data.name = name
for e in [o for o in bpy.context.scene.objects if o.type == 'EMPTY']:
    bpy.data.objects.remove(e)
info = {}
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles(); info[o.name] = len(o.data.loop_triangles)
tot = sum(info.values())
xs = [(o.matrix_world @ v.co) for o in bpy.context.scene.objects if o.type == 'MESH' for v in o.data.vertices]
mn = [min(v[i] for v in xs) for i in range(3)]; mx = [max(v[i] for v in xs) for i in range(3)]
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_apply=True, export_yup=True)
print(json.dumps({'materials': info, 'meshes': len(info)}))
print('TRIANGLES_MATCH', 'PASS' if tot == want else 'FAIL', tot, 'forma', want)
# Blender is Z-up: size x (width), y (length), z (height); in the GLB y and z swap
print('SIZE_M width %.3f length %.3f height %.3f' % (mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]))
