# b102 (owner 2026-12-24 10:23 "go" to: open gaps in Easter's fences and move a few flowers for a road on the grass): edits the
# packed globe in place: Easter's right fence loses its middle panel (two rails between the posts at z +-29 mm; the marks on
# the posts are closed) and the three flowers beside it move next to the lilac egg. Nothing else changes (every other mesh
# stays byte for byte; checked at the end). A rebuild with tools/interiors.py must run this again after tools/bake_ao.py.
# Usage (from game/): python3 -I tools/easter_gap.py     (refuses to run twice)
import json, base64, gzip, math, os, sys
import numpy as np
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'interiors.json')
j = json.load(open(P)); uri = j['buffers'][0]['uri']; raw = bytearray(gzip.decompress(base64.b64decode(uri.split(',', 1)[1]))); old = bytes(raw)
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    return np.ndarray((a['count'], n), dt, buffer=raw, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0), strides=(bv.get('byteStride', dt.itemsize * n), dt.itemsize))
MOUND = [[0, 0.016], [0.1, 0.014], [0.18, 0.009], [0.224, 0.002]]
mound = lambda r: float(np.interp(r, [m[0] for m in MOUND], [m[1] for m in MOUND]))
FLOWERS = [((0.170, 0.0605), (0.104, -0.008)), ((0.160, 0.1005), (0.098, -0.030)), ((0.180, 0.0005), (0.113, -0.049))]
moved = rails = 0; touched = []
for nd in j['nodes']:
    if not nd['name'].startswith('easter'): continue
    p = j['meshes'][nd['mesh']]['primitives'][0]; q = acc(p['attributes']['POSITION']); idx = acc(p['indices']); T, S = np.array(nd['translation']), np.array(nd['scale'])
    w = q[:, :3] / 32767.0 * S + T
    for (x0, z0), (x1, z1) in FLOWERS:
        d0 = np.hypot(w[:, 0] - x0, w[:, 2] - z0); m = (d0 < 0.0085) & (w[:, 1] > 0.1475) & ((w[:, 1] > 0.155) | (d0 < 0.0024))   # low down only the stem: the grass has points here too
        if not m.any(): continue
        d = np.array([x1 - x0, mound(math.hypot(x1, z1)) - mound(math.hypot(x0, z0)), z1 - z0]); q[m, :3] = np.round((w[m] + d - T) / S * 32767).astype(np.int16); moved += int(m.sum()); touched.append(nd['name'])
    if nd['name'] == 'easter__matte':
        t = idx.reshape(-1, 3); v = w[t]; near = (v[:, :, 0] > 0.199).all(1) & (np.abs(v[:, :, 2]) < 0.0315).all(1) & (v[:, :, 1] > 0.1548).all(1) & (v[:, :, 1] < 0.1712).all(1)
        cross = near & (v[:, :, 2].max(1) > 0.02) & (v[:, :, 2].min(1) < -0.02); rows = np.where(cross)[0]; rails = len(rows)
        if rails:
            fill = []   # each rail end: its four corners on the post become a flat patch facing the gap
            for side in (1, -1):
                for lo in (0.155, 0.167):
                    c = [k for k in np.unique(t[rows]) if np.sign(w[k, 2]) == side and lo - 0.001 < w[k, 1] < lo + 0.005]
                    corners = {}
                    for k in c: corners.setdefault((round(w[k, 0], 3), round(w[k, 1], 3)), k)
                    ks = sorted(corners); a, b, cc, dd = [corners[k] for k in ks][:4]
                    fill += [(a, b, cc), (b, dd, cc)] if side > 0 else [(a, cc, b), (b, cc, dd)]
            flat = [(int(t[0][0]),) * 3] * rails; flat[:len(fill)] = fill
            base = np.array(idx).reshape(-1, 3); base[rows] = np.array(flat, dtype=base.dtype); idx[:, 0] = base.reshape(-1)
if not moved or not rails: sys.exit('nothing changed: already done?')
ch = np.frombuffer(bytes(raw), np.uint8) != np.frombuffer(old, np.uint8); lim = [(b.get('byteOffset', 0), b.get('byteOffset', 0) + b['byteLength']) for i, b in enumerate(j['bufferViews'])]
ok = {j['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION'] for n in j['nodes'] if n['name'].startswith('easter')} | {j['meshes'][n['mesh']]['primitives'][0]['indices'] for n in j['nodes'] if n['name'] == 'easter__matte'}
ok = {j['accessors'][i]['bufferView'] for i in ok}; other = sum(int(ch[a:b].sum()) for i, (a, b) in enumerate(lim) if i not in ok); assert other == 0, other
j['buffers'][0]['uri'] = 'data:application/gzip;base64,' + base64.b64encode(gzip.compress(bytes(raw), 9, mtime=0)).decode()
text = json.dumps(j, separators=(',', ':')); open(P, 'w').write(text)
print(f'flower vertices moved {moved}, rail triangles taken out {rails}, bytes changed {int(ch.sum())} (all Easter), file {len(text)} bytes')
