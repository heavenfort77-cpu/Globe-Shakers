# Prop colliders for the race (owner rule: collide against simple shapes, not render meshes).
# From the approved interiors (assets/interiors.json) it marks every 2 mm cell of each globe floor that holds a prop
# a kart cannot pass under, merges the cells into axis-aligned boxes, and writes assets/colliders.json:
# { globe: [[cx, cz, hx, hz, top], ...] } in world units (floor frame: base top = 0, heights above the mound).
# Usage (from game/): node tests/track_sample.mjs /tmp/t.json && python3 -I tools/colliders.py /tmp/t.json
import sys, os, json, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(sys.argv[1])); C = D['config']
src = open(os.path.join(HERE, '..', 'tests', 'track_check.py')).read()
ns = {'__name__': 'col', 'sys': sys, '__file__': os.path.join(HERE, '..', 'tests', 'track_check.py')}
exec(src[:src.index('MAPS = prop_maps()')], ns)
MAPS = ns['prop_maps'](erode=False)
CELL = 2  # mm per collider cell
out = {}
ZONES = {t['id']: t['zones'] for t in D['tracks']}
U = C['unit']
for gid, (top, low) in MAPS.items():
    blocked = (top > C['propMinH']) & (low < C['kartClear'])
    # props the route drives on or through (belt, dance floor, dragon's back, haunted house: the tracks' zones, any
    # layout) are not walls: karts race across them
    for z in ZONES.get(gid, []):
        cell = lambda v: int(v * U / 0.001 + 230)
        if 'r' in z: cv2.circle(blocked.view(np.uint8), (cell(z['x']), cell(z['z'])), int(z['r'] * U / 0.001), 0, -1)
        else: blocked[cell(z['z0']):cell(z['z1']) + 1, cell(z['x0']):cell(z['x1']) + 1] = False
    n = blocked.shape[0] // CELL
    b = blocked[:n * CELL, :n * CELL].reshape(n, CELL, n, CELL).any(axis=(1, 3)).astype(np.uint8)
    t = top[:n * CELL, :n * CELL].reshape(n, CELL, n, CELL).max(axis=(1, 3))
    used = np.zeros_like(b); boxes = []
    for z in range(n):
        x = 0
        while x < n:
            if not b[z, x] or used[z, x]: x += 1; continue
            x1 = x
            while x1 + 1 < n and b[z, x1 + 1] and not used[z, x1 + 1]: x1 += 1
            z1 = z
            while z1 + 1 < n and b[z1 + 1, x:x1 + 1].all() and not used[z1 + 1, x:x1 + 1].any(): z1 += 1
            used[z:z1 + 1, x:x1 + 1] = 1
            c0 = (np.array([x, z]) * CELL - 230) * 0.001; c1 = (np.array([x1 + 1, z1 + 1]) * CELL - 230) * 0.001
            boxes.append([round((c0[0] + c1[0]) / 2, 4), round((c0[1] + c1[1]) / 2, 4), round((c1[0] - c0[0]) / 2, 4), round((c1[1] - c0[1]) / 2, 4), round(float(t[z:z1 + 1, x:x1 + 1].max()), 4)])
            x = x1 + 1
    out[gid] = boxes
json.dump(out, open(os.path.join(HERE, '..', 'assets', 'colliders.json'), 'w'), separators=(',', ':'))
print('colliders:', ' '.join(f'{g} {len(v)}' for g, v in out.items()), '| bytes', os.path.getsize(os.path.join(HERE, '..', 'assets', 'colliders.json')))
