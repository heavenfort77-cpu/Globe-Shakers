# b72 (owner 2026-12-14 17:11 "fix it": the chase camera brushed and clipped props): a height grid of every globe's props for
# the race camera's spring arm (race.js camArm). Per CELL-metre cell of the floor plan: the lowest and the highest prop surface
# over it (mm above the snow), from the baked props (assets/interiors.json). Each triangle counts over its whole outline
# (safe side), then the grid is widened by GROW cells so the camera keeps its distance sideways too. Not in the grid: the
# snow floor and the base, and the fading shell of a drive-through building (<gid>__fade_*: it fades instead).
# Writes assets/camgrid.json: { cell, n, globes: { id: { low: <gzip base64 uint16 n*n>, top: ... } } }; empty cell: low 999, top 0.
# Usage (from game/, after tools/bake_ao.py): python3 -I tools/camgrid.py
import json, gzip, base64, os, numpy as np, cv2
# cell size (m) and cells across (covers the globe floor, radius 0.23 m)
CELL, N = 0.002, 230
# cells the grid is widened by on every side (2 cells = 4 mm sideways clearance)
GROW = 2
J = json.load(open('assets/interiors.json')); RAW = gzip.decompress(base64.b64decode(J['buffers'][0]['uri'].split(',', 1)[1]))
def acc(i):
    a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]
    dt = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]; nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    st = bv.get('byteStride', np.dtype(dt).itemsize * nc); off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.ndarray((a['count'], nc), dt, RAW, off, (st, np.dtype(dt).itemsize)).astype(np.float64)
    if a.get('normalized'): arr /= {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[a['componentType']]
    return arr
MP = [(0, 0.016), (0.1, 0.014), (0.18, 0.009), (0.224, 0.002)]
def mound(r): return np.interp(r, [p[0] for p in MP], [p[1] for p in MP])
out = {}
for gid in dict.fromkeys(n['name'].split('__')[0] for n in J['nodes']):
    T = []
    for n in J['nodes']:
        if not n['name'].startswith(gid + '__') or '__fade_' in n['name']: continue
        pr = J['meshes'][n['mesh']]['primitives'][0]; P = acc(pr['attributes']['POSITION']) * n['scale'] + n['translation']; P[:, 1] -= 0.14
        T.append(P[acc(pr['indices']).astype(int).reshape(-1, 3)])
    T = np.concatenate(T); H = T[:, :, 1] - mound(np.hypot(T[:, :, 0], T[:, :, 2]))
    keep = (H.max(1) > 0.002) & (T[:, :, 1].min(1) > -0.005); T, H = T[keep], H[keep]
    top = np.zeros((N, N), np.float32); low = np.full((N, N), 0.999, np.float32)
    px = np.round(T[:, :, [0, 2]] / CELL + N / 2).astype(np.int32)
    for i in np.argsort(H.max(1)): cv2.fillConvexPoly(top, px[i], float(H[i].max()))
    for i in np.argsort(-H.min(1)): cv2.fillConvexPoly(low, px[i], float(max(H[i].min(), 0)))
    k = np.ones((2 * GROW + 1, 2 * GROW + 1), np.uint8)
    top = cv2.dilate(top, k); low = cv2.erode(low, k)
    # b108: 16 bits (little endian). In 8 bits everything stopped at 255 mm: New Year's and Halloween's high decorations (up to
    # 404 mm) were not there for the camera, nor for the flights to the ceiling (suite-b102, b104: camera in a prop, nye/B)
    t8 = np.clip(np.ceil(top * 1000), 0, 999).astype('<u2'); l8 = np.clip(np.floor(low * 1000), 0, 999).astype('<u2'); l8[t8 == 0] = 999
    out[gid] = {k2: base64.b64encode(gzip.compress(v.tobytes(), 9, mtime=0)).decode() for k2, v in (('low', l8), ('top', t8))}
json.dump({'cell': CELL, 'n': N, 'globes': out}, open('assets/camgrid.json', 'w'), separators=(',', ':'))
print('camgrid:', len(out), 'globes |', os.path.getsize('assets/camgrid.json'), 'bytes')
