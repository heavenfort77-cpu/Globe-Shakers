# Design helper: pushes floor control points of the tracks away from props until the road clears them.
# Reads the prop maps the gate uses (tests/track_check.py), moves only points on the floor, at most MAXMOVE units each,
# and prints the new control lists to paste into tracks.js (it never edits tracks.js itself).
# Usage (from game/): node tests/track_sample.mjs /tmp/t.json && python3 -I tools/track_nudge.py /tmp/t.json [track ids]
import sys, os, json, importlib.util, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv = [sys.argv[0], sys.argv[1]] + sys.argv[2:]
D = json.load(open(sys.argv[1])); C = D['config']; U = C['unit']
spec = importlib.util.spec_from_file_location('tc', os.path.join(HERE, '..', 'tests', 'track_check.py'))
src = open(os.path.join(HERE, '..', 'tests', 'track_check.py')).read()
ns = {'__name__': 'tc', 'sys': sys, '__file__': os.path.join(HERE, '..', 'tests', 'track_check.py')}
exec(src[:src.index('MAPS = prop_maps()')], ns)  # only the map builder
ns['D'] = D; ns['C'] = C; ns['HERE'] = os.path.join(HERE, '..', 'tests')
MAPS = ns['prop_maps']()
MAXMOVE, STEP, ITERS = 0.18, 0.006, 300

def cr(P, per=24):
    n = len(P); out = []; seg = []
    for i in range(n):
        p0, p1, p2, p3 = (np.array(P[(i + k) % n], float) for k in (-1, 0, 1, 2))
        d = lambda a, b: max(1e-6, np.linalg.norm(b - a) ** 0.5)
        t1 = d(p0, p1); t2 = t1 + d(p1, p2); t3 = t2 + d(p2, p3)
        for k in range(per):
            t = t1 + (t2 - t1) * k / per
            a1 = (t1 - t) / t1 * p0 + t / t1 * p1; a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / t2 * a1 + t / t2 * a2; b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2); seg.append(i)
    return np.array(out), np.array(seg)

WRITE = '--write' in sys.argv
ids = [a for a in sys.argv[2:] if a != '--write'] or [t['id'] for t in D['tracks']]
JS = os.path.join(HERE, '..', 'tracks.js'); jtxt = open(JS).read()
def put(tid, key, txt):  # replace the A list or the B pts list of one track in tracks.js (design tool only)
    global jtxt
    i = jtxt.index(f"id: '{tid}'"); j = jtxt.index('A: [' if key == 'A' else 'pts: [', i) + (4 if key == 'A' else 6)
    k = jtxt.index(']],' if key == 'A' else ']] }', j) + 1
    jtxt = jtxt[:j] + txt + jtxt[k:]
for t in D['tracks']:
    if t['id'] not in ids: continue
    top, low = MAPS[t['id']]
    need = t['layouts']['A']['width'] / 2 + C['propMargin'] + 0.002
    for lay in ('A', 'B'):
        blocked = ((top > C['propMinH']) & (low < C['kartClear'])).astype(np.uint8)
        cell = lambda v: int(v * U / 0.001 + 230)
        for z in t['zones']:
            if 'lay' in z and z['lay'] != lay: continue
            if 'r' in z: cv2.circle(blocked, (cell(z['x']), cell(z['z'])), int(z['r'] * U / 0.001), 0, -1)
            else: cv2.rectangle(blocked, (cell(z['x0']), cell(z['z0'])), (cell(z['x1']), cell(z['z1'])), 0, -1)
        dist = cv2.distanceTransform(1 - blocked, cv2.DIST_L2, 5) * 0.001
        gx = cv2.Sobel(dist, cv2.CV_32F, 1, 0, ksize=5); gz = cv2.Sobel(dist, cv2.CV_32F, 0, 1, ksize=5)
        if lay == 'A': P = [list(p) for p in t['ctrlA']]
        else: b = t['ctrlB']; P = [list(p) for p in t['ctrlA'][:b['from'] + 1] + b['pts'] + t['ctrlA'][b['to']:]]
        orig = [p[:] for p in P]
        own = [lay == 'A' or b['from'] < i < b['from'] + 1 + len(b['pts']) for i in range(len(P))]
        movable = [own[i] and np.hypot(p[0], p[1]) < 0.9 and i not in (0, 1, len(P) - 1) for i, p in enumerate(P)]  # the start grid stays
        for it in range(ITERS):
            S, seg = cr(P); bad = 0
            push = np.zeros((len(P), 2))
            for (x, z, h), si in zip(S, seg):
                if np.hypot(x, z) > 0.9: continue
                cx, cz = int(x * U / 0.001 + 230), int(z * U / 0.001 + 230)
                hh = h * U
                if hh > top[cz, cx] + 0.002: continue
                d = dist[cz, cx]
                if d >= need: continue
                bad += 1; g = np.array([gx[cz, cx], gz[cz, cx]]); g /= np.linalg.norm(g) + 1e-9
                for k, w in ((si, 0.6), ((si + 1) % len(P), 0.6), ((si - 1) % len(P), 0.25), ((si + 2) % len(P), 0.25)):
                    push[k] += g * w * (need - d) / need
            if not bad: break
            for k in range(len(P)):
                if not movable[k] or not push[k].any(): continue
                m = push[k] / (np.linalg.norm(push[k]) + 1e-9) * STEP
                nx, nz = P[k][0] + m[0], P[k][1] + m[1]
                if np.hypot(nx - orig[k][0], nz - orig[k][1]) <= MAXMOVE: P[k][0], P[k][1] = nx, nz
        txt = ', '.join(f'[{p[0]:.3f}, {p[1]:.3f}, {p[2]:g}]' for p in P)
        print(f"{t['id']} {lay}: {'clear' if not bad else f'{bad} samples still close'} after {it + 1} steps")
        if lay == 'A':
            print('  A:', txt)
            if WRITE: put(t['id'], 'A', txt); t['ctrlA'] = [p[:] for p in P]
        else:
            bt = ', '.join(f'[{p[0]:.3f}, {p[1]:.3f}, {p[2]:g}]' for p in P[b['from'] + 1:b['from'] + 1 + len(b['pts'])])
            print('  B pts:', bt)
            if WRITE: put(t['id'], 'B', bt)
if WRITE: open(JS, 'w').write(jtxt)
