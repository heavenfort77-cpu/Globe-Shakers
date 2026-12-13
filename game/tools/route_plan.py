# Design helper (b52): draws a route through waypoints with a shortest-path search that keeps a lane (TRACK_CONFIG
# laneW plus propMargin) clear of solid props and charges extra for glass, so the road weaves between props on the floor.
# Drive-under props (canopies, arches) count as free. It never judges; the gate (tests/track_check.py) does.
# Usage (from game/): node tests/track_sample.mjs /tmp/t.json && python3 -I tools/route_plan.py /tmp/t.json <id> '<waypoints json>' [glassCost]
#   waypoints: [[x, z], ...] in units, in race order, first = start line; prints control points for tracks.js
import sys, os, json, heapq, math, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); CHK = os.path.join(HERE, '..', 'tests', 'track_check.py')
TJ, TID, WP = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); GLASS = float(sys.argv[4]) if len(sys.argv) > 4 else 3.0
sys.argv = [sys.argv[0], TJ]
src = open(CHK).read(); ns = {'__name__': 'plan', 'sys': sys, '__file__': CHK}
exec(src[:src.index('res = {}; diffs = []')], ns)
C, U, W, MAPS = ns['C'], ns['U'], ns['WALL'], ns['MAPS']
T = [t for t in ns['D']['tracks'] if t['id'] == TID][0]
# solid props at 1 mm: a kart cannot pass under them
top, low = MAPS[TID]
solid = ((top > C['propMinH']) & (low < C['kartClear'])).astype(np.uint8)
clear_mm = cv2.distanceTransform((1 - solid).astype(np.uint8), cv2.DIST_L2, 5)
NEED = (C['laneW'] * U / 2 + C['propMargin']) * 1000 + 2.0
FLOOR_U = W['sFloor'] / U
# search grid in units
G = 0.01; R = 1.6; N = int(2 * R / G) + 1
xs = np.linspace(-R, R, N)
X, Z = np.meshgrid(xs, xs); RU = np.hypot(X, Z)
cx = np.clip((X * U * 1000 + 230).round().astype(int), 0, 459); cz = np.clip((Z * U * 1000 + 230).round().astype(int), 0, 459)
FILLET_U = (W['sFillet'] + 0.01) / U  # b63: props at the floor's edge reach the fillet (the gate checks there too)
cl = np.where(RU < FILLET_U, clear_mm[cz, cx], 99.0)
for z in ([] if os.environ.get('NOZONE') else T['zones']):
    if 'r' in z: cl[np.hypot(X - z['x'], Z - z['z']) < z['r']] = 99.0
    else: cl[(X >= z['x0']) & (X <= z['x1']) & (Z >= z['z0']) & (Z <= z['z1'])] = 99.0
# b63: zones are skipped with NOZONE=1 (a new route that does not ride a zone); pinches (the track's, for layout LAY)
# narrow the need to the pinch clearance within pinchR, so the road may brush an approved prop there
NEEDMAP = np.full(cl.shape, NEED)
for p in [p for p in T.get('pinches', []) if p.get('lay', os.environ.get('LAY', 'A')) == os.environ.get('LAY', 'A')]:
    NEEDMAP[np.hypot(X - p['x'], Z - p['z']) < C['pinchR']] = C['pinchClear'] * 1000 + 4.5
block = (cl < NEEDMAP) | (RU > 1.45)
def idx(p): return int(round((p[1] + R) / G)), int(round((p[0] + R) / G))
if os.environ.get('PLANPNG'):  # design view: lane-feasible area green, blocked red, floor edge, waypoints, 0.1 u grid
    im = np.zeros((N, N, 3), np.uint8); im[~block] = (60, 140, 60); im[block & (RU < 1.45)] = (40, 40, 170); im[(RU >= FLOOR_U) & ~block] = (110, 90, 60)
    im = cv2.resize(im, (N * 3, N * 3), interpolation=cv2.INTER_NEAREST)
    for k in range(-16, 17):
        p = int((k / 10 + R) / G * 3); c = (120, 120, 120) if k else (230, 230, 230)
        cv2.line(im, (p, 0), (p, N * 3), c, 1); cv2.line(im, (0, p), (N * 3, p), c, 1)
        if k % 2 == 0: cv2.putText(im, f'{k/10:.1f}', (p + 2, 10), 0, 0.33, (255, 255, 255), 1); cv2.putText(im, f'{k/10:.1f}', (2, p - 2), 0, 0.33, (255, 255, 255), 1)
    for k, w in enumerate(WP): i, j = idx(w); cv2.circle(im, (j * 3, i * 3), 5, (0, 255, 255), -1); cv2.putText(im, str(k), (j * 3 + 6, i * 3), 0, 0.45, (0, 255, 255), 1)
    PLANIM = im
    cv2.imwrite(os.environ['PLANPNG'], im[int((R - 1.25) / G * 3):int((R + 1.25) / G * 3), int((R - 1.25) / G * 3):int((R + 1.25) / G * 3)])
cost = np.where(RU < FLOOR_U, 1.0, GLASS) + np.clip((NEEDMAP + 6 - cl) / 6, 0, 1) * 1.5  # a little extra for hugging props
# inside a pinch the search is drawn to the prop: cheapest just outside the pinch clearance
PZ = NEEDMAP < NEED
cost[PZ] = np.where(cl[PZ] < NEEDMAP[PZ] + 2.5, 0.3, 1.0)
def snap(w):  # a blocked waypoint moves to the nearest lane-feasible cell within 0.1 u (reported)
    i, j = idx(w)
    if not block[i, j]: return w
    best = None
    for di in range(-10, 11):
        for dj in range(-10, 11):
            p, q = i + di, j + dj
            if 0 <= p < N and 0 <= q < N and not block[p, q] and (best is None or di * di + dj * dj < best[0]): best = (di * di + dj * dj, p, q)
    if best is None: raise SystemExit(f'waypoint blocked: {w}')
    v = [round(float(xs[best[2]]), 3), round(float(xs[best[1]]), 3)]; print(f'waypoint {w} snapped to {v}'); return v
WP = [snap(w) for w in WP]
def astar(a, b):
    sa, sb = idx(a), idx(b)
    if block[sa] or block[sb]: raise SystemExit(f'waypoint blocked: {a if block[sa] else b}')
    D = np.full((N, N), np.inf); D[sa] = 0; prev = {}; h = [(0, sa)]
    nb = [(-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1), (-1, -1, 1.414), (-1, 1, 1.414), (1, -1, 1.414), (1, 1, 1.414)]
    while h:
        d, (i, j) = heapq.heappop(h)
        if (i, j) == sb: break
        if d > D[i, j] + math.hypot(i - sb[0], j - sb[1]): continue
        for di, dj, w in nb:
            p, q = i + di, j + dj
            if not (0 <= p < N and 0 <= q < N) or block[p, q]: continue
            nd = D[i, j] + w * (cost[i, j] + cost[p, q]) / 2
            if nd < D[p, q]: D[p, q] = nd; prev[(p, q)] = (i, j); heapq.heappush(h, (nd + math.hypot(p - sb[0], q - sb[1]), (p, q)))
    if (sb) not in prev and sa != sb: raise SystemExit(f'no path {a} -> {b}')
    path = [sb]
    while path[-1] != sa: path.append(prev[path[-1]])
    return [(xs[j], xs[i]) for i, j in reversed(path)]
pts = []
for k in range(len(WP)):  # path starts at waypoint 0 (the start line)
    seg = astar(WP[k], WP[(k + 1) % len(WP)]); pts += seg[:-1]
P = np.array(pts)
# light smoothing (closed), then resample every STEP units along the path
# smoothing that keeps the lane clear: a point whose smoothed spot would lose clearance stays put
SMOOTH = int(os.environ.get('SMOOTH', 60))
def ok(Pn):
    i = np.clip(np.round((Pn[:, 1] + R) / G).astype(int), 0, N - 1); j = np.clip(np.round((Pn[:, 0] + R) / G).astype(int), 0, N - 1)
    return ~block[i, j]
# the start grid (first waypoint, +-0.26 u) stays as the search drew it: a straight between waypoints
lock = np.hypot(P[:, 0] - WP[0][0], P[:, 1] - WP[0][1]) < float(os.environ.get('STARTLOCK', 0.26))
if lock.any() and not lock.all():  # the locked stretch (it wraps round index 0) becomes an exact straight chord
    n = len(P); idxs = [i % n for i in range(-n // 2, n // 2) if lock[i % n]]
    a, b = (idxs[0] - 1) % n, (idxs[-1] + 1) % n
    for k, i in enumerate(idxs): f = (k + 1) / (len(idxs) + 1); P[i] = P[a] * (1 - f) + P[b] * f
# a waypoint at a pinch is held where the search put it (smoothing would pull the road off the prop it brushes)
PINS = [p for p in T.get('pinches', []) if p.get('lay', os.environ.get('LAY', 'A')) == os.environ.get('LAY', 'A')]
for _ in range(SMOOTH):
    Pn = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4; m = ok(Pn) & ~lock; P[m] = Pn[m]
seg = np.hypot(*np.diff(np.vstack([P, P[:1]]), axis=0).T); s = np.concatenate([[0], np.cumsum(seg)])
STEP = 0.16; L = s[-1]; ss = np.arange(0, L - STEP * 0.5, STEP)
Q = np.stack([np.interp(ss, s, np.append(P[:, 0], P[0, 0])), np.interp(ss, s, np.append(P[:, 1], P[0, 1]))], 1)
fl = np.mean(np.hypot(P[:, 0], P[:, 1]) < FLOOR_U)
print(f'path {L:.2f} u, floor share of path {fl:.0%}, {len(Q)} control points (lane need {NEED:.1f} mm)')
print(json.dumps([[round(float(x), 3), round(float(z), 3), 0] for x, z in Q]))
if os.environ.get('PLANPNG'):
    for a, b in zip(Q, np.roll(Q, -1, 0)):
        cv2.line(PLANIM, (int((a[0] + R) / G * 3), int((a[1] + R) / G * 3)), (int((b[0] + R) / G * 3), int((b[1] + R) / G * 3)), (255, 255, 255), 2, cv2.LINE_AA)
    for k, q in enumerate(Q[::4]): cv2.putText(PLANIM, str(k * 4), (int((q[0] + R) / G * 3) + 4, int((q[1] + R) / G * 3) + 12), 0, 0.35, (255, 200, 255), 1)
    c0, c1 = int((R - 1.25) / G * 3), int((R + 1.25) / G * 3); cv2.imwrite(os.environ['PLANPNG'], PLANIM[c0:c1, c0:c1])
