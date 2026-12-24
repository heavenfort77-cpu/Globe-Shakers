# b115 (owner 2026-12-24 17:34 "go" to: open Easter's left fence so the road runs on the meadow): takes the left fence (one
# separate piece of easter__matte, box x -203..-170, z -103..87 mm) out of the packed globe in place: its triangles collapse
# to one point under the base, and moves one flower. Nothing outside Easter changes (asserted). The fence is back by checking out assets/interiors.json from
# 75be417. A rebuild with tools/interiors.py must run easter_gap.py and then this, after tools/bake_ao.py.
# Usage (from game/): python3 -I tools/easter_left.py     (refuses to run twice)
import json, base64, gzip, os, sys
import numpy as np
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'interiors.json')
j = json.load(open(P)); raw = bytearray(gzip.decompress(base64.b64decode(j['buffers'][0]['uri'].split(',', 1)[1]))); old = bytes(raw)
CT = {5122: np.int16, 5123: np.uint16, 5125: np.uint32}; NC = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    return np.ndarray((a['count'], n), dt, buffer=raw, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0), strides=(bv.get('byteStride', dt.itemsize * n), dt.itemsize))
nd = [n for n in j['nodes'] if n['name'] == 'easter__matte'][0]; p = j['meshes'][nd['mesh']]['primitives'][0]
q, idx = acc(p['attributes']['POSITION']), acc(p['indices']); w = q[:, :3] / 32767.0 * np.array(nd['scale']) + np.array(nd['translation']); t = np.array(idx).reshape(-1, 3)
_, rep = np.unique(np.round(w * 20000).astype(int), axis=0, return_inverse=True); rep = rep.reshape(-1); par = np.arange(rep.max() + 1)
def f(x):
    while par[x] != x: par[x] = par[par[x]]; x = par[x]
    return x
for a, b, c in rep[t]: r = f(a); par[f(b)] = r; par[f(c)] = r
root = np.array([f(x) for x in range(len(par))])[rep]; hit = []
for r in np.unique(root[t[:, 0]]):
    v = np.unique(t[root[t[:, 0]] == r]); lo, hi = w[v].min(0) * 1000, w[v].max(0) * 1000
    if -204 < lo[0] < -201 and -172 < hi[0] < -169 and -104 < lo[2] < -101 and 86 < hi[2] < 89: hit.append(r)
if len(hit) != 1: sys.exit(f'{len(hit)} pieces match the left fence: already done?')
rows = root[t[:, 0]] == hit[0]; t[rows] = int(w[:, 1].argmin()); idx[:, 0] = t.reshape(-1)
# the flower b102 put at (104, -8) mm stood where karts run wide out of the meadow bend (stuck there 75 s over 40 races):
# back beside the other flowers, off the road
mound = lambda r: float(np.interp(r, [0, 0.1, 0.18, 0.224], [0.016, 0.014, 0.009, 0.002])); (x0, z0), (x1, z1) = (0.104, -0.008), (0.088, -0.040); moved = 0
for n in [n for n in j['nodes'] if n['name'].startswith('easter')]:
    pp = j['meshes'][n['mesh']]['primitives'][0]; qq = acc(pp['attributes']['POSITION']); T, S = np.array(n['translation']), np.array(n['scale']); ww = qq[:, :3] / 32767.0 * S + T
    d0 = np.hypot(ww[:, 0] - x0, ww[:, 2] - z0); m = (d0 < 0.0085) & (ww[:, 1] > 0.1475) & ((ww[:, 1] > 0.155) | (d0 < 0.0024))
    d = np.array([x1 - x0, mound(np.hypot(x1, z1)) - mound(np.hypot(x0, z0)), z1 - z0]); qq[m, :3] = np.round((ww[m] + d - T) / S * 32767).astype(np.int16); moved += int(m.sum())
assert moved > 100, moved
ch = np.frombuffer(bytes(raw), np.uint8) != np.frombuffer(old, np.uint8); own = {j['accessors'][p['indices']]['bufferView']} | {j['accessors'][j['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION']]['bufferView'] for n in j['nodes'] if n['name'].startswith('easter')}
assert ch.sum() == sum(int(ch[b.get('byteOffset', 0):b.get('byteOffset', 0) + b['byteLength']].sum()) for i, b in enumerate(j['bufferViews']) if i in own)
j['buffers'][0]['uri'] = 'data:application/gzip;base64,' + base64.b64encode(gzip.compress(bytes(raw), 9, mtime=0)).decode()
text = json.dumps(j, separators=(',', ':')); open(P, 'w').write(text)
print(f'fence triangles taken out {int(rows.sum())}, flower vertices moved {moved}, bytes changed {int(ch.sum())} (all Easter), file {len(text)} bytes')
