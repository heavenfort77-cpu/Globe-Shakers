# b72 (owner 2026-12-14 17:11 "fix it", "existing fault should be found and eliminated"): snow-current rides must not fly
# through props. Builds every ride (tests/ride_dump.mjs, the game's own code), tests each segment exactly against the baked
# prop triangles (assets/interiors.json, parts above PROP_MIN_Y; the floor and the base are not props for a ride), bans each
# crossing arc in ride_bans.js and rebuilds, until no built ride crosses a prop. The ride builder then tries the next height
# (higher arcs keep the ring in place) or the next spot.
# b72: the independent check of ride_picks.js (written by tools/ride_picks.mjs): every ride the game builds stays CLEAR of
# every prop triangle (exact segment crossing, and point-to-triangle distance at 5 points a segment), and every globe and
# layout uses its picks (a stale list falls back to the old search).
# Usage (from game/): python3 -I tools/ride_picks.py --check
import json, gzip, base64, subprocess, sys, os, numpy as np
GLOBES = ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']
# triangles reaching above this height (m over the base top) are props a ride can hit; lower ones are the snow floor
PROP_MIN_Y = 0.02
# a ride must stay this far (m) from any prop triangle: the kart's bounding sphere is 4.7 mm (race_config kartHalfW/H/L 2.3, 2.5, 3.2 mm)
CLEAR = 0.005
# the chase camera during a ride (race.js: camBack behind along the chord, camUp above the mean normal) stays this far from
# every prop and sees the kart (race_config camBack 0.026 since b120, camUp 0.011)
CAM_CLEAR, CAM_BACK, CAM_UP = 0.004, 0.026, 0.011
J = json.load(open('assets/interiors.json')); RAW = gzip.decompress(base64.b64decode(J['buffers'][0]['uri'].split(',', 1)[1]))
def acc(i):
    a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]
    dt = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]; nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    st = bv.get('byteStride', np.dtype(dt).itemsize * nc); off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.ndarray((a['count'], nc), dt, RAW, off, (st, np.dtype(dt).itemsize)).astype(np.float64)
    if a.get('normalized'): arr /= {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[a['componentType']]
    return arr
def tris(g):
    out = []
    for n in J['nodes']:
        if not n['name'].startswith(g + '__'): continue
        pr = J['meshes'][n['mesh']]['primitives'][0]; P = acc(pr['attributes']['POSITION']) * n['scale'] + n['translation']; P[:, 1] -= 0.14
        out.append(P[acc(pr['indices']).astype(int).reshape(-1, 3)])
    T = np.concatenate(out); return T[T[:, :, 1].max(1) > PROP_MIN_Y]
def seg_tri_dist(T, a, b):  # crossing (exact) or closest approach under CLEAR (sampled along the segment, point to triangle)
    d = b - a; e1 = T[:, 1] - T[:, 0]; e2 = T[:, 2] - T[:, 0]; p = np.cross(d, e2); det = (e1 * p).sum(1); ok = np.abs(det) > 1e-12; inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = a - T[:, 0]; u = (s * p).sum(1) * inv; q = np.cross(s, e1); v = (q * d).sum(1) * inv; t = (q * e2).sum(1) * inv
    if (ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t >= 0) & (t <= 1)).any(): return 0.0
    near = T[(np.abs(T.mean(1) - (a + b) / 2).max(1) < 0.03)]
    if not len(near): return 1.0
    best = 1.0
    for f in np.linspace(0, 1, 5): best = min(best, pt_tri(a + d * f, near))
    return best
def pt_tri(p, T):  # distance from point p to the nearest triangle (Ericson, vectorised)
    a, b, c = T[:, 0], T[:, 1], T[:, 2]; ab, ac, ap = b - a, c - a, p - a
    d1, d2 = (ab * ap).sum(1), (ac * ap).sum(1); bp = p - b; d3, d4 = (ab * bp).sum(1), (ac * bp).sum(1); cp = p - c; d5, d6 = (ab * cp).sum(1), (ac * cp).sum(1)
    va = d3 * d6 - d5 * d4; vb = d5 * d2 - d1 * d6; vc = d1 * d4 - d3 * d2
    den = np.where(va + vb + vc == 0, 1e-30, va + vb + vc); v = vb / den; w = vc / den
    res = a + ab * v[:, None] + ac * w[:, None]
    m = (d1 <= 0) & (d2 <= 0); res[m] = a[m]
    m = (d3 >= 0) & (d4 <= d3); res[m] = b[m]
    m = (d6 >= 0) & (d5 <= d6); res[m] = c[m]
    m = (vc <= 0) & (d1 >= 0) & (d3 <= 0) & ~((d1 <= 0) & (d2 <= 0)); t = d1 / np.where(d1 - d3 == 0, 1e-30, d1 - d3); res[m] = (a + ab * t[:, None])[m]
    m = (vb <= 0) & (d2 >= 0) & (d6 <= 0); t = d2 / np.where(d2 - d6 == 0, 1e-30, d2 - d6); res[m] = (a + ac * t[:, None])[m]
    m = (va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0); t = (d4 - d3) / np.where((d4 - d3) + (d5 - d6) == 0, 1e-30, (d4 - d3) + (d5 - d6)); res[m] = (b + (c - b) * t[:, None])[m]
    return float(np.linalg.norm(res - p, axis=1).min())
TR = {g: tris(g) for g in GLOBES}
def audit():
    rides = json.loads(subprocess.run(['node', 'tests/ride_dump.mjs', ','.join(GLOBES)], capture_output=True, text=True, check=True).stdout)
    bad = []
    for g, lay, k, key, pts, used, n0, n1 in rides:
        if not used: bad.append((g, lay, k, key + ' (picks not used: stale list)', 0.0)); continue
        P = np.array(pts); worst = min(seg_tri_dist(TR[g], P[q], P[q + 1]) for q in range(1, len(P) - 2))
        if worst < CLEAR: bad.append((g, lay, k, key, worst)); continue
        F = P[-1] - P[0]; F /= np.linalg.norm(F); N = np.array(n0, float) + np.array(n1, float); N -= F * N.dot(F); N /= np.linalg.norm(N)
        T = TR[g]; cw = 1.0; seen = True
        for q in range(len(P)):
            c = P[q] - F * CAM_BACK + N * CAM_UP; kk = P[q] + N * 0.003
            nb = (T.max(1) >= c - 0.01).all(1) & (T.min(1) <= c + 0.01).all(1)
            if nb.any(): cw = min(cw, pt_tri(c, T[nb]))
            box = (T.max(1) >= np.minimum(c, kk) - 0.001).all(1) & (T.min(1) <= np.maximum(c, kk) + 0.001).all(1)
            if box.any() and seg_tri_dist(T[box], kk, c) == 0.0: seen = False
        if cw < CAM_CLEAR or not seen: bad.append((g, lay, k, key + f' (ride camera {cw * 1000:.1f} mm from a prop, sees the kart {seen})', cw))
    return rides, bad
if '--check' in sys.argv:
    rides, bad = audit()
    for g, lay, k, key, w in bad: print(f'FAIL {g}/{lay} ride {k} ({key}) passes {w * 1000:.1f} mm from a prop (need {CLEAR * 1000:.0f})')
    print(f'ride props: {"PASS" if not bad else "FAIL"} ({len(rides) - len(bad)} of {len(rides)} rides clear by {CLEAR * 1000:.0f} mm, their camera by {CAM_CLEAR * 1000:.0f} mm and in sight of the kart)'); sys.exit(1 if bad else 0)
print('usage: python3 -I tools/ride_picks.py --check (node tools/ride_picks.mjs writes the picks)')
