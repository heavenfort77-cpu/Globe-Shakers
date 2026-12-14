# Bakes contact shadows (ambient occlusion) into each globe's interior and writes assets/interiors.json.
# Usage (from game/, after tools/interiors.py): python3 -I tools/bake_ao.py [gid ...]
# With globe ids (b71) only those globes are baked; every other globe is copied byte for byte from the committed file (git HEAD).
# Per globe: a fine floor grid is added, Cycles bakes AO to vertex colours on every lit part (all parts block light),
# colour = material colour x AO, then the parts are written as three meshes: <gid>__matte, <gid>__gloss, <gid>__glow.
# Parts whose material is fade_<mat> (b71: the Valentine shop shell) go to <gid>__fade_matte/gloss/glow, which the race fades.
import bpy, json, math, time, base64, struct, sys, gzip, subprocess
import numpy as np

# ---- CONFIG ----
# how far (m) a surface looks for nearby geometry: the size of the contact shadow
AO_DIST = 0.035
# write the outline normals (_ONORMAL) for the game's outline option; off while the outline is off (owner 2026-12-11 did not pick it)
OUTLINE_NORMALS = False
# Cycles samples per vertex
SAMPLES = 48
# AO is applied as mix(1, ao, AO_STRENGTH) so the darkest corner keeps some colour
AO_STRENGTH = 0.8
# undersides of parts standing on the floor within this height (m) are dropped (never seen; b71: keeps the file under 2 MB); 0 = keep.
# Solid parts only: every part is watertight, so a face pressed on another part is always behind that part
DROP_UNDER = 0.0015
# a face within this distance (m) of another part's face that faces it, fully covered by it, is dropped too
DROP_REST = 0.0004
def covered(p, tri):  # is 2D point p inside any of the triangles (given in the same two coordinates)?
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    cr = lambda o, q: (q[:, 0] - o[:, 0]) * (p[1] - o[:, 1]) - (q[:, 1] - o[:, 1]) * (p[0] - o[:, 0])
    d1, d2, d3 = cr(a, b), cr(b, c), cr(c, a); return bool((~(((d1 < 0) | (d2 < 0) | (d3 < 0)) & ((d1 > 0) | (d2 > 0) | (d3 > 0)))).any())
# how far down a face must point to count as an underside (z of its normal; -1 = straight down)
DROP_NZ = -0.9
# floor grid: ring spacing (m) and segments round the globe
FLOOR_STEP, FLOOR_SEGS = 0.008, 64

meta = json.load(open('/tmp/interiors_meta.json'))
PAL, GLOSS, GLOW, FLOORS, BASE_H = meta['pal'], set(meta['gloss']), set(meta['glow']), meta['floors'], meta['base_h']
def rgb(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
def lin(c): return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
PROF = [(0, 0.016), (0.1, 0.014), (0.18, 0.009), (0.224, 0.002)]
def fz(r):
    for (r0, z0), (r1, z1) in zip(PROF, PROF[1:]):
        if r <= r1: return BASE_H + z0 + (z1 - z0) * (r - r0) / (r1 - r0)
    return BASE_H + 0.002

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/tmp/interiors.glb')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
sc.render.bake.target = 'VERTEX_COLORS'
if not sc.world: sc.world = bpy.data.worlds.new('w')
sc.world.light_settings.distance = AO_DIST

def floor_obj(gid):  # top surface only (the base hides the underside); Forma Z-up = Blender Z-up after import
    verts, faces = [(0, 0, fz(0))], []
    rings = int(0.224 / FLOOR_STEP)
    for k in range(1, rings + 1):
        r = 0.224 * k / rings
        for s in range(FLOOR_SEGS):
            a = 2 * math.pi * s / FLOOR_SEGS; verts.append((r * math.cos(a), r * math.sin(a), fz(r)))
    for s in range(FLOOR_SEGS): faces.append((0, 1 + s, 1 + (s + 1) % FLOOR_SEGS))
    for k in range(1, rings):
        b0, b1 = 1 + (k - 1) * FLOOR_SEGS, 1 + k * FLOOR_SEGS
        for s in range(FLOOR_SEGS):
            t = (s + 1) % FLOOR_SEGS; faces.append((b0 + s, b1 + s, b1 + t, b0 + t))
    e0 = len(verts); b1 = 1 + (rings - 1) * FLOOR_SEGS  # a short skirt down to the base so no gap shows at the rim
    for s in range(FLOOR_SEGS):
        a = 2 * math.pi * s / FLOOR_SEGS; verts.append((0.224 * math.cos(a), 0.224 * math.sin(a), BASE_H - 0.004))
    for s in range(FLOOR_SEGS):
        t = (s + 1) % FLOOR_SEGS; faces.append((b1 + s, e0 + s, e0 + t, b1 + t))
    me = bpy.data.meshes.new(f'{gid}__floor'); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(f'{gid}__floor_{gid}', me); sc.collection.objects.link(ob)
    ob['mat'] = 'floor_' + gid; return ob

ONLY = sys.argv[1:]  # globe ids to bake; empty = all
objs = [o for o in sc.objects if o.type == 'MESH']
if ONLY:
    for o in [o for o in objs if o.name.split('__')[0] not in ONLY]: bpy.data.objects.remove(o)
    objs = [o for o in sc.objects if o.type == 'MESH']
for o in objs:
    o['mat'] = o.material_slots[0].material.name.split('.')[0] if o.material_slots and o.material_slots[0].material else o.name.split('__')[1].replace('glow_', '')
BAKE = [g for g in FLOORS if not ONLY or g in ONLY]
for gid in BAKE: objs.append(floor_obj(gid))
base_of = lambda m: m[5:] if m.startswith('fade_') else m  # b71 fade parts: colour and finish from the base material
# bake material on every object (needed by the bake; AO ignores its colour)
bm = bpy.data.materials.new('bake'); bm.use_nodes = True
for o in objs:
    o.data.materials.clear(); o.data.materials.append(bm)
    bpy.context.view_layer.objects.active = o; o.select_set(False)
    ca = o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = ca

out, report, t0 = {}, {}, time.time()
for gid in BAKE:
    mine = [o for o in objs if o.name.split('__')[0] == gid]
    for o in objs: o.hide_render = o not in mine; o.select_set(False)
    lit = [o for o in mine if base_of(o['mat']) not in GLOW]
    for o in lit: o.select_set(True)
    bpy.context.view_layer.objects.active = lit[0]
    bpy.ops.object.bake(type='AO')
    groups = {'matte': [], 'gloss': [], 'glow': [], 'fade_matte': [], 'fade_gloss': [], 'fade_glow': []}
    # b71: every axis-facing face of this globe's parts (world, Z up) with its fade class, for dropping faces pressed flat
    # against another part's face (never seen); only within one fade class, so nothing opens up when the shell fades
    FACES = {}
    if DROP_UNDER:
        for o in mine:
            me = o.data; me.calc_loop_triangles(); nv = len(me.vertices); c3 = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', c3)
            c3 = (np.array(o.matrix_world, np.float32)[:3, :3] @ c3.reshape(-1, 3).T).T + np.array(o.matrix_world.translation, np.float32)
            vt = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', vt); T3 = c3[vt.reshape(-1, 3)]
            fn = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
            fc = o['mat'].startswith('fade_')
            for ax in range(3):
                for sg in (1, -1):
                    sel = fn[:, ax] * sg > 0.9
                    if sel.any(): FACES.setdefault((fc, ax, sg), []).append(T3[sel])
        FACES = {k: (np.concatenate(v), np.concatenate(v)[:, :, k[1]].mean(1)) for k, v in FACES.items()}
    for o in mine:
        me = o.data; me.calc_loop_triangles(); n = len(me.vertices); fd = 'fade_' if o['mat'].startswith('fade_') else ''; m = base_of(o['mat'])
        co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        co = (np.array(o.matrix_world, np.float32)[:3, :3] @ co.T).T + np.array(o.matrix_world.translation, np.float32)
        ao = np.ones(n, np.float32)
        if m not in GLOW:
            a = np.empty(n * 4, np.float32); me.color_attributes['ao'].data.foreach_get('color', a); ao = 1 - AO_STRENGTH * (1 - a.reshape(-1, 4)[:, 0])
        lt = len(me.loop_triangles); tl = np.empty(lt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
        # b71: undersides of parts standing on the floor (facing straight down within DROP_UNDER m of the snow) are never seen: dropped
        # the fading shell keeps every face: at low opacity its parts do not hide each other
        if DROP_UNDER and not o['mat'].startswith('fade_'):
            T3 = co[lv[tl].reshape(-1, 3)]; fn = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
            rr = np.hypot(T3[:, :, 0], T3[:, :, 1]); fzz = np.vectorize(fz)(rr)
            keep = ~((fn[:, 2] < DROP_NZ) & (np.abs(T3[:, :, 2] - fzz).max(1) < DROP_UNDER))
            # and faces pressed flat against another part's face, facing it (all four sample points covered within DROP_REST m)
            fc = o['mat'].startswith('fade_')
            for ax in range(3):
                for sg in (1, -1):
                    other = FACES.get((fc, ax, -sg))
                    if other is None: continue
                    OT, OP = other; pl = [q for q in range(3) if q != ax]
                    for i in np.where(keep & (fn[:, ax] * sg > 0.9))[0]:
                        near = np.abs(OP - T3[i, :, ax].mean()) < DROP_REST
                        if near.any() and all(covered(pt[pl], OT[near][:, :, pl]) for pt in [T3[i].mean(0)] + [T3[i, k] * 0.9 + T3[i].mean(0) * 0.1 for k in range(3)]): keep[i] = False
            if not o['mat'].startswith('floor_'): tl = tl.reshape(-1, 3)[keep].ravel()
        nr = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        nr = (np.array(o.matrix_world, np.float32)[:3, :3] @ nr.T).T; nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
        # one output vertex per (vertex, rounded normal): keeps hard edges, shares smooth ones
        key = np.concatenate([lv[:, None].astype(np.float64), np.round(nr * 1000)], 1)
        uk, inv = np.unique(key[tl], axis=0, return_inverse=True)
        first = np.zeros(len(uk), np.int64); first[inv.ravel()] = tl
        vi = lv[first]
        # shadow applied to the sRGB colour, then converted to linear (multiplying linear colour reads too weak on screen)
        srgb = np.clip(np.array(rgb(PAL[m]), np.float32)[None, :] * ao[vi, None], 0, 1)
        col = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
        groups[fd + ('glow' if m in GLOW else 'gloss' if m in GLOSS else 'matte')].append((co[vi], nr[first], col, inv.ravel().astype(np.uint32)))
        report.setdefault(gid, {})
    for fin, parts in groups.items():
        if not parts: continue
        P, N, Cc, I, ON, off = [], [], [], [], [], 0
        for p, nn, c, ii in parts:
            key = np.round(p * 20000).astype(np.int64); uk, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
            acc = np.zeros((len(uk), 3)); np.add.at(acc, inv, nn); acc /= np.linalg.norm(acc, axis=1, keepdims=True) + 1e-12
            P.append(p); N.append(nn); Cc.append(c); I.append(ii + off); ON.append(acc[inv]); off += len(p)
        out[f'{gid}__{fin}'] = (np.concatenate(P), np.concatenate(N), np.concatenate(Cc), np.concatenate(I), np.concatenate(ON))
    fl = [o for o in mine if o['mat'].startswith('floor_')][0]
    a = np.empty(len(fl.data.vertices) * 4, np.float32); fl.data.color_attributes['ao'].data.foreach_get('color', a)
    report[gid] = {'tris': int(sum(len(v[3]) // 3 for k, v in out.items() if k.startswith(gid + '__'))), 'floor_ao_min': round(float(a[0::4].min()), 3), 'floor_ao_mean': round(float(a[0::4].mean()), 3)}

# ---- write glTF JSON with an embedded buffer (Z-up metres -> Y-up: x, z, -y) ----
buf, views, accs, meshes, nodes = bytearray(), [], [], [], []
def add(arr, target, comp, typ, norm=False, mm=False, stride=None, count=None, mn=None, mx=None):
    while len(buf) % 4: buf.append(0)
    v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': arr.nbytes, **({'target': target} if target else {})}
    if stride: v['byteStride'] = stride
    views.append(v); buf.extend(arr.tobytes())
    a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': count or len(arr), 'type': typ}
    if norm: a['normalized'] = True
    if mm: a['min'] = (mn if mn is not None else arr.min(0)).tolist(); a['max'] = (mx if mx is not None else arr.max(0)).tolist()
    accs.append(a); return len(accs) - 1
def write_mesh(name, p, n, c, i, on):
    p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype(np.float32); n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1).astype(np.float32)
    on = np.stack([on[:, 0], on[:, 2], -on[:, 1]], 1).astype(np.float32)
    c8 = np.concatenate([np.round(c * 255), np.full((len(c), 1), 255)], 1).astype(np.uint8)
    # KHR_mesh_quantization (no big inlined base64, owner rule 43): positions as normalized int16 in the mesh's own box (node
    # translation and scale undo it), normals as normalized int8 bent by that scale so lighting stays the same; 16 bytes a vertex instead of 28
    lo, hi = p.min(0), p.max(0); cen = (lo + hi) / 2; half = np.maximum((hi - lo) / 2, 1e-6)
    q = np.zeros((len(p), 4), np.int16); q[:, :3] = np.round((p - cen) / half * 32767)
    nq = n * half; nq /= np.linalg.norm(nq, axis=1, keepdims=True) + 1e-12
    n8 = np.zeros((len(n), 4), np.int8); n8[:, :3] = np.round(nq * 127)
    ia = add(q, 34962, 5122, 'VEC3', norm=True, mm=True, stride=8, mn=q[:, :3].min(0), mx=q[:, :3].max(0))
    na = add(n8, 34962, 5120, 'VEC3', norm=True, stride=4); ca = add(c8, 34962, 5121, 'VEC4', norm=True)
    oq = on * half; oq /= np.linalg.norm(oq, axis=1, keepdims=True) + 1e-12; o8 = np.zeros((len(on), 4), np.int8); o8[:, :3] = np.round(oq * 127)
    oa = add(o8, 34962, 5120, 'VEC3', norm=True, stride=4) if OUTLINE_NORMALS else None  # _ONORMAL: averaged normal for the outline hull (game: C.outline)
    ii = add(i.astype(np.uint16 if len(p) < 65536 else np.uint32), 34963, 5123 if len(p) < 65536 else 5125, 'SCALAR')
    meshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': ia, 'NORMAL': na, 'COLOR_0': ca, **({'_ONORMAL': oa} if OUTLINE_NORMALS and not name.endswith('__glow') else {})}, 'indices': ii}]})
    nodes.append({'name': name, 'mesh': len(meshes) - 1, 'translation': cen.astype(float).tolist(), 'scale': half.astype(float).tolist()})
# b71: one-globe bake keeps the other globes' meshes from the committed file, in the same order
def keep_mesh(old, raw, nd):
    pr = old['meshes'][nd['mesh']]['primitives'][0]; attrs = {}
    def copy(ai, target):
        a = dict(old['accessors'][ai]); bv = old['bufferViews'][a['bufferView']]
        while len(buf) % 4: buf.append(0)
        v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': bv['byteLength'], **({'target': target} if target else {})}
        if 'byteStride' in bv: v['byteStride'] = bv['byteStride']
        views.append(v); buf.extend(raw[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]); a['bufferView'] = len(views) - 1
        accs.append(a); return len(accs) - 1
    for k in ('POSITION', 'NORMAL', 'COLOR_0', '_ONORMAL'):
        if k in pr['attributes']: attrs[k] = copy(pr['attributes'][k], 34962)
    ii = copy(pr['indices'], 34963)
    meshes.append({'name': nd['name'], 'primitives': [{'attributes': attrs, 'indices': ii}]})
    nodes.append({k: v for k, v in nd.items() if k != 'mesh'} | {'mesh': len(meshes) - 1})
if ONLY:
    old = json.loads(subprocess.run(['git', 'show', 'HEAD:game/assets/interiors.json'], capture_output=True, check=True).stdout)
    raw = gzip.decompress(base64.b64decode(old['buffers'][0]['uri'].split(',', 1)[1])); done = set()
    for nd in old['nodes']:
        g = nd['name'].split('__')[0]
        if g not in ONLY: keep_mesh(old, raw, nd); continue
        if g in done: continue
        done.add(g)
        for name, v in out.items():
            if name.split('__')[0] == g: write_mesh(name, *v)
else:
    for name, v in out.items(): write_mesh(name, *v)
j = {'asset': {'version': '2.0', 'generator': 'globe-shakers bake_ao.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes))), 'extras': {'ownBase': meta.get('own_base', [])}}], 'nodes': nodes, 'meshes': meshes,
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf), 'uri': 'data:application/gzip;base64,' + base64.b64encode(gzip.compress(bytes(buf), 9, mtime=0)).decode()}]}  # gzip: the game unpacks it with the browser's DecompressionStream (no WebAssembly)
open('assets/interiors.json', 'w').write(json.dumps(j, separators=(',', ':')))
print(json.dumps({'s': round(time.time() - t0, 1), 'meshes': len(meshes), 'tris': sum(v['tris'] for v in report.values()), 'bytes': len(json.dumps(j)), 'globes': report}))
