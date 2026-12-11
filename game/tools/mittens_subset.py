# Copy only the mitten nodes (hand_*) out of the approved Kid GLB into a glTF JSON with the buffer inside.
# Geometry, morph targets and materials are copied byte for byte; nothing is reshaped.
# Usage: python3 -I tools/mittens_subset.py ../art/kid/out/kid.glb assets/mittens.json
import json, struct, sys, base64
src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); binc = b[20 + n + 8:]
keep = [i for i, nd in enumerate(j['nodes']) if nd['name'].startswith('hand_')]
acc_map, bv_map, mat_map, mesh_map, accs, bvs, mats, meshes, blob = {}, {}, {}, {}, [], [], [], [], bytearray()
def bv(i):
    if i not in bv_map:
        v = dict(j['bufferViews'][i]); o = v.get('byteOffset', 0); data = binc[o:o + v['byteLength']]
        while len(blob) % 4: blob.append(0)
        v['byteOffset'] = len(blob); v['buffer'] = 0; blob.extend(data); bv_map[i] = len(bvs); bvs.append(v)
    return bv_map[i]
def acc(i):
    if i not in acc_map:
        a = dict(j['accessors'][i]); a['bufferView'] = bv(a['bufferView']); acc_map[i] = len(accs); accs.append(a)
    return acc_map[i]
def mat(i):
    if i not in mat_map: mat_map[i] = len(mats); mats.append(j['materials'][i])
    return mat_map[i]
nodes = []
for i in keep:
    nd = dict(j['nodes'][i]); m = json.loads(json.dumps(j['meshes'][nd['mesh']]))
    for p in m['primitives']:
        p['attributes'] = {k: acc(v) for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = acc(p['indices'])
        if 'material' in p: p['material'] = mat(p['material'])
        for t in p.get('targets', []):
            for k in t: t[k] = acc(t[k])
    nd['mesh'] = len(meshes); meshes.append(m); nodes.append(nd)
g = {'asset': j['asset'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes,
     'materials': mats, 'accessors': accs, 'bufferViews': bvs,
     'buffers': [{'byteLength': len(blob), 'uri': 'data:application/octet-stream;base64,' + base64.b64encode(bytes(blob)).decode()}]}
if 'textures' in j and any('baseColorTexture' in m.get('pbrMetallicRoughness', {}) for m in mats): raise SystemExit('textures not handled')
for m in mats: m.get('pbrMetallicRoughness', {}).pop('baseColorTexture', None); m.pop('normalTexture', None)
open(out, 'w').write(json.dumps(g, separators=(',', ':')))
print(out, len(nodes), 'nodes', len(blob), 'bytes of geometry')
