# b121 (owner 2026-12-26 11:30 "load only the globe being raced"): writes assets/interiors/<globe>.json from the approved assets/interiors.json (the source; every
# tool reads that one). Same triangles, same numbers, only cut per globe. Usage (from game/): python3 -I tools/split_interiors.py [--check]
import json, base64, gzip, os, sys, copy
SRC = 'assets/interiors.json'; OUT = 'assets/interiors'
J = json.load(open(SRC)); RAW = gzip.decompress(base64.b64decode(J['buffers'][0]['uri'].split(',', 1)[1])); ids = []
for n in J['nodes']:
    if 'mesh' in n and n['name'].split('__')[0] not in ids: ids.append(n['name'].split('__')[0])
def cut(g):
    nodes = [n for n in J['nodes'] if 'mesh' in n and n['name'].startswith(g + '__')]; acc, bv, amap, vmap, blob = [], [], {}, {}, bytearray()
    def A(i):
        if i in amap: return amap[i]
        a = copy.deepcopy(J['accessors'][i]); v = a['bufferView']
        if v not in vmap:
            b = copy.deepcopy(J['bufferViews'][v]); o = b.get('byteOffset', 0); blob.extend(b'\0' * (-len(blob) % 4)); b['byteOffset'] = len(blob); blob.extend(RAW[o:o + b['byteLength']]); vmap[v] = len(bv); bv.append(b)
        a['bufferView'] = vmap[v]; amap[i] = len(acc); acc.append(a); return amap[i]
    meshes, out = [], []
    for n in nodes:
        m = copy.deepcopy(J['meshes'][n['mesh']])
        for p in m['primitives']:
            p['attributes'] = {k: A(i) for k, i in p['attributes'].items()}
            if 'indices' in p: p['indices'] = A(p['indices'])
        q = dict(n); q['mesh'] = len(meshes); meshes.append(m); out.append(q)
    sc = {k: v for k, v in J['scenes'][0].items() if k != 'nodes'}; sc['nodes'] = list(range(len(out)))
    d = {k: J[k] for k in ('asset', 'extensionsUsed', 'extensionsRequired', 'materials') if k in J}
    d.update(scene=0, scenes=[sc], nodes=out, meshes=meshes, accessors=acc, bufferViews=bv, buffers=[{'byteLength': len(blob), 'uri': 'data:application/gzip;base64,' + base64.b64encode(gzip.compress(bytes(blob), 9, mtime=0)).decode()}])
    return json.dumps(d, separators=(',', ':'))
os.makedirs(OUT, exist_ok=True); bad = 0
for g in ids:
    s = cut(g); p = f'{OUT}/{g}.json'
    if '--check' in sys.argv:
        ok = os.path.exists(p)
        if ok: a, b = json.loads(s), json.load(open(p)); un = lambda d: gzip.decompress(base64.b64decode(d['buffers'][0]['uri'].split(',', 1)[1])); ok = un(a) == un(b) and all(a[k] == b[k] for k in ('nodes', 'meshes', 'accessors', 'bufferViews', 'scenes'))
        bad += not ok; print(('PASS ' if ok else 'FAIL ') + f'{g}: its own file holds the approved interior')
    else: open(p, 'w').write(s); print(g, len(s) // 1024, 'KB')
if '--check' in sys.argv: print(f"interiors split: {'FAIL' if bad else 'PASS'} ({len(ids) - bad} of {len(ids)})"); sys.exit(1 if bad else 0)
