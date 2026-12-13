# Design helper: fits each track's control points to the track gate (props, bends, start grid, lap time, layout gap)
# while staying close to the designed shape. A Python copy of track_geom.js is used only to search; the gate
# (tests/track_check.py on the JS geometry) is the judge. Writes tracks.js with --write.
# Usage (from game/): node tests/track_sample.mjs /tmp/t.json && python3 -I tools/track_fit.py /tmp/t.json [ids] [--write]
import sys, os, json, math, numpy as np, cv2
from scipy.optimize import minimize
HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(sys.argv[1])); C = D['config']; U = C['unit']; W = D['wall']
src = open(os.path.join(HERE, '..', 'tests', 'track_check.py')).read()
ns = {'__name__': 'fit', 'sys': sys, '__file__': os.path.join(HERE, '..', 'tests', 'track_check.py')}
exec(src[:src.index('MAPS = prop_maps()')], ns)
MAPS = ns['prop_maps']()
M = np.array(C['mound']); R_G, LIFT, FR = C['globeR'], C['domeLift'], C['filletR']
k = len(M) - 1; slope = (M[k][1] - M[k - 1][1]) / (M[k][0] - M[k - 1][0]); nl = math.hypot(slope, 1); NX, NY = -slope / nl, 1 / nl
mound = lambda r: np.interp(r, M[:, 0], M[:, 1])
sF, sFi, phiC = W['sFloor'], W['sFillet'], W['phiC']
FX, FY = sF + FR * NX, mound(sF) + FR * NY; FA0 = math.atan2(-NY, -NX)

def meridian(s):
    rho = np.where(s <= sF, s, 0.0); y = mound(np.minimum(s, sF)); nr = np.zeros_like(s); ny = np.ones_like(s)  # floor normal straight up, as in track_geom.js
    f = (s > sF) & (s <= sFi); a = FA0 + (s - sF) / FR
    rho = np.where(f, FX + FR * np.cos(a), rho); y = np.where(f, FY + FR * np.sin(a), y); nr = np.where(f, -np.cos(a), nr); ny = np.where(f, -np.sin(a), ny)
    g = s > sFi; ph = phiC + (s - sFi) / R_G
    rho = np.where(g, R_G * np.cos(ph), rho); y = np.where(g, LIFT + R_G * np.sin(ph), y); nr = np.where(g, -np.cos(ph), nr); ny = np.where(g, -np.sin(ph), ny)
    return rho, y, nr, ny

def world(Q):
    s = np.hypot(Q[:, 0], Q[:, 1]) * U; th = np.arctan2(Q[:, 1], Q[:, 0]); rho, y, nr, ny = meridian(s); h = Q[:, 2] * U
    c, sn = np.cos(th), np.sin(th)
    return np.stack([rho * c + h * nr * c, y + h * ny, rho * sn + h * nr * sn], 1), np.stack([nr * c, ny, nr * sn], 1)

def spline(P, per=14):
    P = np.asarray(P, float); n = len(P); out = []
    for i in range(n):
        p0, p1, p2, p3 = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        d = lambda a, b: max(1e-6, np.linalg.norm(b - a) ** 0.5)
        t1 = d(p0, p1); t2 = t1 + d(p1, p2); t3 = t2 + d(p2, p3); t = np.linspace(t1, t2, per, endpoint=False)[:, None]
        a1 = (t1 - t) / t1 * p0 + t / t1 * p1; a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        b1 = (t2 - t) / t2 * a1 + t / t2 * a2; b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
        out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    return np.concatenate(out)

STEP = 0.004
def sample(P):
    F = spline(P); Wp, _ = world(F); seg = np.linalg.norm(np.roll(Wp, -1, 0) - Wp, axis=1); cum = np.concatenate([[0], np.cumsum(seg)])
    L = cum[-1]; n = int(L / STEP); want = np.arange(n) * L / n
    idx = np.clip(np.searchsorted(cum, want, 'right') - 1, 0, len(F) - 1); f = ((want - cum[idx]) / np.maximum(seg[idx], 1e-12))[:, None]
    Q = F[idx] + (F[(idx + 1) % len(F)] - F[idx]) * f; Pw, N = world(Q)
    return Q, Pw, N, L / n, L

def measure(t, P, lay):
    Q, Pw, N, ds, L = sample(P); n = len(Q)
    Tg = np.roll(Pw, -1, 0) - np.roll(Pw, 1, 0); Tg /= np.linalg.norm(Tg, axis=1)[:, None]
    kw = C['curvWin']; K = (np.roll(Tg, -kw, 0) - np.roll(Tg, kw, 0)) / (2 * kw * ds); K -= (K * N).sum(1)[:, None] * N
    kg = np.linalg.norm(K, axis=1)
    vmax = C['vMax']; alat = vmax ** 2 / C['fullSpeedR'] * t['grip']; acc = vmax / C['accelTime']; brk = acc * C['brakeMul']
    cap = np.minimum(vmax, np.sqrt(alat / np.maximum(kg, 1e-6))); v = cap.copy()
    for _ in range(2):
        for i in range(n): v[i] = min(cap[i], math.sqrt(v[i - 1] ** 2 + 2 * acc * ds))
        for i in range(n - 1, -1, -1): v[i] = min(v[i], math.sqrt(v[(i + 1) % n] ** 2 + 2 * brk * ds))
    return Q, Pw, N, Tg, kg, float((ds / v).sum()), ds

def blocked_dist(t, lay):
    top, low = MAPS[t['id']]; b = ((top > C['propMinH']) & (low < C['kartClear'])).astype(np.uint8)
    cell = lambda v: int(v * U / 0.001 + 230)
    for z in t['zones']:
        if 'lay' in z and z['lay'] != lay: continue
        if 'r' in z: cv2.circle(b, (cell(z['x']), cell(z['z'])), int(z['r'] * U / 0.001), 0, -1)
        else: cv2.rectangle(b, (cell(z['x0']), cell(z['z0'])), (cell(z['x1']), cell(z['z1'])), 0, -1)
    return cv2.distanceTransform(1 - b, cv2.DIST_L2, 5) * 0.001, top

def pinch_list(t, lay): return [p for p in t.get('pinches', []) if p.get('lay', lay) == lay]

def penalty(t, P, P0, lay, dist, top, lapA=None, verbose=False):
    Q, Pw, N, Tg, kg, lap, ds = measure(t, P, lay)
    w = C['laneW'] * U; need = w / 2 + C['propMargin'] + 0.003
    floor = np.hypot(Q[:, 0], Q[:, 1]) * U < sFi + 0.01  # b63: fillet included (props at the floor's edge)
    cx = np.clip((Pw[:, 0] / 0.001 + 230).astype(int), 0, 459); cz = np.clip((Pw[:, 2] / 0.001 + 230).astype(int), 0, 459)
    over = Q[:, 2] * U > top[cz, cx] + 0.002
    dd = dist[cz, cx]
    # b63 pinches: inside one the centre line may come to pinchClear (+1.5 mm) of the prop, and must come inside the
    # lane edge plus margin somewhere (the gate's "real"), so the prop stands in the lane
    needv = np.full(len(Q), need); preal = 0.0
    for p in pinch_list(t, lay):
        zn = floor & (np.hypot(Q[:, 0] - p['x'], Q[:, 1] - p['z']) < C['pinchR'])
        needv[zn] = C['pinchClear'] + 0.0015
        if zn.any(): preal += (max(0, dd[zn].min() - (w / 2 + C['propMargin'] - 0.0015)) / need) ** 2
        else: preal += 1.0
    pp = np.where(floor & ~over, np.maximum(0, needv - dd) / need, 0)
    kmax = 1 / (C['minR'] * 1.25); pb = np.maximum(0, kg - kmax) / kmax
    m = int(C['gridLen'] / ds) + 2; ks = np.concatenate([kg[-m:], kg[:m]]); ps = np.maximum(0, ks - 1 / (C['startR'] * 1.4)) * C['startR']
    lo, hi = C['lapRange'][0] + float(os.environ.get('FITLO', 1.5)), C['lapRange'][1] - 1.5; pl = max(0, lo - lap) + max(0, lap - hi)
    pg = 0 if lapA is None else max(0, abs(lap / lapA - 1) - C['layoutLapGap'] * 0.7) * 20
    keep = np.sum((np.asarray(P)[:, :2] - np.asarray(P0)[:, :2]) ** 2)
    terms = dict(props=40 * np.sum(pp ** 2), pinch=40 * preal, bends=8 * np.sum(pb ** 2), start=30 * np.sum(ps ** 2), lap=4 * pl ** 2, gap=pg ** 2, keep=0.5 * keep)
    if verbose: return terms, lap
    return sum(terms.values())

WRITE = '--write' in sys.argv
ids = [a for a in sys.argv[2:] if not a.startswith('--')] or [t['id'] for t in D['tracks']]
JS = os.path.join(HERE, '..', 'tracks.js'); jtxt = open(JS).read()
fmt = lambda pts: ', '.join(f'[{q[0]:.3f}, {q[1]:.3f}, {q[2]:g}]' for q in pts)
def put(tid, key, txt):
    global jtxt
    i = jtxt.index(f"id: '{tid}'"); j = jtxt.index('A: [' if key == 'A' else 'pts: [', i) + (4 if key == 'A' else 6)
    kk = jtxt.index(']],' if key == 'A' else ']] }', j) + 1; jtxt = jtxt[:j] + txt + jtxt[kk:]

for t in D['tracks']:
    if t['id'] not in ids: continue
    A0 = np.array(t['ctrlA'], float); b = t['ctrlB']; B0 = np.array(b['pts'], float)
    distA, top = blocked_dist(t, 'A'); distB, _ = blocked_dist(t, 'B')
    fixed = {0}  # the start line stays where it was designed
    freeA = [i for i in range(len(A0)) if i not in fixed]
    def unpackA(x): P = A0.copy(); P[freeA, :2] = x.reshape(-1, 2); return P
    fA = lambda x: penalty(t, unpackA(x), A0, 'A', distA, top)
    def descend(f, x0, steps=(0.016, 0.008, 0.004, 0.002), rounds=6):  # b63: coordinate descent, sturdier than Powell here
        x = x0.copy(); fx = f(x)
        for st in steps:
            for _ in range(rounds):
                better = False
                for i in range(len(x)):
                    for d in (st, -st):
                        x[i] += d; fn = f(x)
                        if fn < fx - 1e-9: fx = fn; better = True; break
                        x[i] -= d
                if not better: break
        return x
    CD = '--cd' in sys.argv
    if CD: rx = descend(fA, A0[freeA, :2].ravel())
    else: rx = minimize(fA, A0[freeA, :2].ravel(), method='Powell', options={'maxfev': 6000, 'xtol': 1e-3, 'ftol': 1e-6}).x
    A = unpackA(rx); termsA, lapA = penalty(t, A, A0, 'A', distA, top, verbose=True)
    def unpackB(x): Bp = B0.copy(); Bp[:, :2] = x.reshape(-1, 2); return np.concatenate([A[:b['from'] + 1], Bp, A[b['to']:]]), Bp
    fB = lambda x: penalty(t, unpackB(x)[0], np.concatenate([A[:b['from'] + 1], B0, A[b['to']:]]), 'B', distB, top, lapA)
    rbx = descend(fB, B0[:, :2].ravel()) if CD else minimize(fB, B0[:, :2].ravel(), method='Powell', options={'maxfev': 4000, 'xtol': 1e-3, 'ftol': 1e-6}).x
    PB, Bp = unpackB(rbx); termsB, lapB = penalty(t, PB, PB, 'B', distB, top, lapA, verbose=True)
    show = lambda d: ' '.join(f'{k} {v:.3f}' for k, v in d.items() if v > 1e-4)
    print(f"{t['id']}: A lap {lapA:.1f} [{show(termsA)}] | B lap {lapB:.1f} [{show(termsB)}]")
    if WRITE: put(t['id'], 'A', fmt(A)); put(t['id'], 'B', fmt(Bp))
if WRITE: open(JS, 'w').write(jtxt)
