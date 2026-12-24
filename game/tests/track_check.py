import re, os
# Track gate: checks every layout of the eight tracks; prints PASS/FAIL per check, failing lines only, and N of N.
# Usage (from game/): node tests/track_sample.mjs /tmp/tracks.json && python3 -I tests/track_check.py /tmp/tracks.json [sheet.png]
# Props come from assets/interiors.json (the approved interiors): a road may pass a prop only over it, under it, or in a listed zone.
import json, base64, gzip, sys, math, os
import numpy as np, cv2

D = json.load(open(sys.argv[1])); C = D['config']; WALL = D['wall']; U = C['unit']
HERE = os.path.dirname(os.path.abspath(__file__))

# ---- prop height maps from the baked interiors (1 mm cells): top = highest prop surface, low = lowest, above the mound ----
def prop_maps(erode=True):
    g = json.load(open(os.path.join(HERE, '..', 'assets', 'interiors.json')))
    raw = gzip.decompress(base64.b64decode(g['buffers'][0]['uri'].split(',', 1)[1]))
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]
        dt = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        st = bv.get('byteStride', np.dtype(dt).itemsize * nc); off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        arr = np.ndarray((a['count'], nc), dt, raw, off, (st, np.dtype(dt).itemsize)).astype(np.float64)
        if a.get('normalized'): arr /= {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[a['componentType']]
        return arr
    mp = np.array(C['mound']); out = {}
    for n in g['nodes']:
        if 'mesh' not in n: continue
        gid = n['name'].split('__')[0]; pr = g['meshes'][n['mesh']]['primitives'][0]
        P = acc(pr['attributes']['POSITION']) * n.get('scale', [1, 1, 1]) + n.get('translation', [0, 0, 0])
        T = P[acc(pr['indices']).astype(int).reshape(-1, 3)]
        rr = np.hypot(T[:, :, 0].mean(1), T[:, :, 2].mean(1))
        base = C['baseTop']
        h = T[:, :, 1] - base - np.interp(rr, mp[:, 0], mp[:, 1])[:, None]
        keep = (h.max(1) > C['propMinH']) & (rr < 0.225)
        out.setdefault(gid, []).append((T[keep], h[keep]))
    N = 460; maps = {}
    for gid, parts in out.items():
        T = np.concatenate([t for t, _ in parts]); H = np.concatenate([h for _, h in parts])
        top = np.zeros((N, N), np.float32); low = np.full((N, N), 9.0, np.float32)
        px = (T[:, :, [0, 2]] / 0.001 + N / 2).astype(np.int32)
        for i in np.argsort(H.max(1)): cv2.fillConvexPoly(top, px[i], float(H[i].max()))
        for i in np.argsort(-H.min(1)): cv2.fillConvexPoly(low, px[i], float(max(H[i].min(), 0)))
        # a kart is not a point: the lowest overhang anywhere under its footprint counts (min filter, kart half-width)
        k = 2 * int(C['kartHalfW'] / 0.001) + 1
        maps[gid] = (top, cv2.erode(low, np.ones((k, k), np.uint8)) if erode else low)
    return maps

MAPS = prop_maps()
ok_n = 0; fail_n = 0; fails = []
def check(name, cond, detail=''):
    global ok_n, fail_n
    if cond: ok_n += 1
    else: fail_n += 1; fails.append(f'FAIL {name} {detail}')

def analyse(t, lay):
    L = t['layouts'][lay]; n = L['count']; ds = L['step']
    P = np.array(L['pos']).reshape(n, 3); N = np.array(L['nrm']).reshape(n, 3); UV = np.array(L['uv']).reshape(n, 3)
    Tg = np.roll(P, -1, 0) - np.roll(P, 1, 0); Tg /= np.linalg.norm(Tg, axis=1)[:, None]
    k = C['curvWin']
    K = (np.roll(Tg, -k, 0) - np.roll(Tg, k, 0)) / (2 * k * ds)
    K -= (K * N).sum(1)[:, None] * N                            # geodesic part: the turn the driver steers
    kg = np.linalg.norm(K, axis=1); R = 1 / np.maximum(kg, 1e-6)
    turn = np.degrees(np.arccos(np.clip((Tg * np.roll(Tg, -1, 0)).sum(1), -1, 1)))
    # lap time at base speed: speed cap from grip in corners, then acceleration and braking passes
    vmax = C['vMax']; alat = vmax ** 2 / C['fullSpeedR'] * t['grip']; acc = vmax / C['accelTime']; brk = acc * C['brakeMul']
    cap = np.minimum(vmax, np.sqrt(alat * R)); v = cap.copy()
    for _ in range(2):
        for i in range(n): v[i] = min(cap[i], math.sqrt(v[i - 1] ** 2 + 2 * acc * ds))
        for i in range(n - 1, -1, -1): v[i] = min(v[i], math.sqrt(v[(i + 1) % n] ** 2 + 2 * brk * ds))
    lap = float((ds / v).sum())
    s = np.hypot(UV[:, 0], UV[:, 1]) * U
    glass = s > WALL['sFloor']
    phi = np.where(s > WALL['sFillet'], WALL['phiC'] + (s - WALL['sFillet']) / C['globeR'], -1.0)
    return dict(n=n, ds=ds, P=P, N=N, UV=UV, Tg=Tg, R=R, turn=turn, v=v, lap=lap, glass=glass, phi=phi, s=s, length=L['length'])

def in_zone(z, x, y, lay):
    if 'lay' in z and z['lay'] != lay: return False
    if 'r' in z: return math.hypot(x - z['x'], y - z['z']) < z['r']
    return z['x0'] <= x <= z['x1'] and z['z0'] <= y <= z['z1']

def pinches_of(t, lay): return [p for p in t.get('pinches', []) if p.get('lay', lay) == lay]

MOUND = np.array(C['mound'])
def prop_at(t, a, i, o):  # True when a prop a kart cannot pass under stands at sideways offset o (world units) of sample i
    top, low = MAPS[t['id']]; B = np.cross(a['N'][i], a['Tg'][i]); q = a['P'][i] + B * o
    cx, cz = int(q[0] / 0.001 + 230), int(q[2] / 0.001 + 230)
    if not (0 <= cx < 460 and 0 <= cz < 460): return False
    tp, lw = top[cz, cx], low[cz, cx]
    # b63: the kart's height above the floor at that spot (a road lift on the floor; on the fillet and glass the wall
    # itself lifts it), so props at the floor's edge count for roads on the fillet too (they were skipped before)
    hgt = max(a['UV'][i, 2] * U, q[1] - C['baseTop'] - float(np.interp(math.hypot(q[0], q[2]), MOUND[:, 0], MOUND[:, 1])))
    return not (tp <= C['propMinH'] or hgt > tp + 0.002 or hgt + C['kartClear'] < lw)

def prop_hits(t, a, w, lay):  # lane samples that touch a prop, except inside a declared pinch (checked by pinch_report)
    hits = []; pins = pinches_of(t, lay)
    for i in range(a['n']):
        if a['s'][i] > WALL['sFillet'] + 0.01: continue   # b63: fillet and the glass foot included (props at the floor edge)
        if any(in_zone(z, a['UV'][i, 0], a['UV'][i, 1], lay) for z in t['zones']): continue
        if any(math.hypot(a['UV'][i, 0] - p['x'], a['UV'][i, 1] - p['z']) < C['pinchR'] for p in pins): continue
        if any(prop_at(t, a, i, o) for o in np.linspace(-w / 2 - C['propMargin'], w / 2 + C['propMargin'], 9)): hits.append(i)
    return hits

def pinch_report(t, a, w, lay):  # per pinch: a prop really stands in the lane (real) and the centre line passes it (open)
    out = []
    for p in pinches_of(t, lay):
        near = [i for i in range(a['n']) if a['s'][i] <= WALL['sFillet'] + 0.01 and math.hypot(a['UV'][i, 0] - p['x'], a['UV'][i, 1] - p['z']) < C['pinchR']]
        real = any(prop_at(t, a, i, o) for i in near for o in np.linspace(-w / 2 - C['propMargin'], w / 2 + C['propMargin'], 17))  # the lane check would flag it
        shut = [i for i in near if any(prop_at(t, a, i, o) for o in np.linspace(-C['pinchClear'], C['pinchClear'], 7))]
        out.append((p, bool(near), real, shut))
    return out

# b119 (owner 2026-12-24 21:55 "go": New Year's figure eight): a declared crossing is a place where the road runs over itself on the level. It
# has to be there and steep enough to read as a crossroads (crossMin degrees); only the samples round it are left out of the overlap check
CROSS_R, CROSS_MIN = 0.13, 50
def crossing_report(t, a, lay):
    out = []
    for p in [q for q in t.get('crossings', []) if q.get('lay', lay) == lay]:
        d = np.hypot(a['UV'][:, 0] - p['x'], a['UV'][:, 1] - p['z']); i = int(d.argmin()); idx = np.arange(a['n']); sep = np.minimum(abs(idx - i), a['n'] - abs(idx - i)); e = np.where(sep > 60, d, 9.0); j = int(e.argmin())
        ang = math.degrees(math.acos(min(1, abs(float(np.dot(a['Tg'][i], a['Tg'][j])))))); out.append((p, d[i], e[j], ang, i, j))
    return out
def overlaps(a, w):
    P = a['P']; n = a['n']; gap = int(3 * w / a['ds']) + 5; bad = []
    for i in range(0, n, 2):
        d = np.linalg.norm(P - P[i], axis=1)
        idx = np.arange(n); sep = np.minimum(abs(idx - i), n - abs(idx - i))
        near = np.nonzero((d < w + C['overlapMargin']) & (sep > gap))[0]
        for j in near:
            vert = abs(np.dot(P[j] - P[i], a['N'][i]))
            if vert < C['bridgeClear']: bad.append(i); break
    return bad

ROAD_SIDE = float(re.search(r'\n  side: ([0-9.]+),', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'race_config.js')).read()).group(1))
res = {}; diffs = []
for t in D['tracks']:
    w = C['laneW'] * U; res[t['id']] = {}
    for lay in ['A', 'B']:
        a = analyse(t, lay); res[t['id']][lay] = a; tag = f"{t['id']}/{lay}"
        ctrl = t['ctrlA'] if lay == 'A' else t['ctrlA'][:t['ctrlB']['from'] + 1] + t['ctrlB']['pts'] + t['ctrlA'][t['ctrlB']['to']:]
        near = lambda i: int(np.argmin([math.hypot(c[0] - a['UV'][i, 0], c[1] - a['UV'][i, 1]) for c in ctrl]))
        check(f'{tag} smooth', a['turn'].max() < C['maxTurnPerStep'], f"kink {a['turn'].max():.1f} deg near point {near(int(a['turn'].argmax()))}")
        check(f'{tag} lap time', C['lapRange'][0] <= a['lap'] <= C['lapRange'][1], f"{a['lap']:.1f} s")
        check(f'{tag} tightest bend', a['R'].min() >= C['minR'], f"R {a['R'].min() / U:.4f} u near point {near(int(a['R'].argmin()))}")
        h = prop_hits(t, a, w, lay); a['hits'] = h
        runs = [i for k, i in enumerate(h) if k == 0 or i - h[k - 1] > 3]
        check(f'{tag} props clear', not h, f"{len(h)} samples hit, runs start at uv " + ' '.join(str(a['UV'][i, :2].round(2).tolist()) for i in runs[:6]))
        # b95 (owner 2026-12-24 "road need to widen"): the drawn road (BORDER.side each side): at least 95% of it free of props
        floor = [i for i in range(a['n']) if a['s'][i] <= WALL['sFillet'] + 0.01]
        free = np.mean([not any(prop_at(t, a, i, sd * o) for o in np.arange(0, ROAD_SIDE + 1e-9, 0.001)) for i in floor for sd in (-1, 1)]) if floor else 1.0
        check(f'{tag} road {ROAD_SIDE * 2000:.0f} mm wide, 95% clear', ROAD_SIDE >= 0.0105 and free >= 0.95, f'{free * 100:.1f}% clear')
        pr = pinch_report(t, a, w, lay)
        check(f'{tag} pinches', len(pr) >= C['pinchMin'], f"{len(pr)} declared, need {C['pinchMin']}")
        for p, onr, real, shut in pr:
            check(f"{tag} pinch {p['x']},{p['z']} on route", onr, 'no floor sample within pinchR')
            check(f"{tag} pinch {p['x']},{p['z']} real", real, 'no prop stands in the lane there')
            check(f"{tag} pinch {p['x']},{p['z']} open", not shut, f"{len(shut)} samples: centre line closer than pinchClear")
        o = overlaps(a, w)
        for p, d1, d2, ang, ci, cj in crossing_report(t, a, lay):
            check(f"{tag} crossing {p['x']},{p['z']}", d1 < 0.04 and d2 < 0.04 and ang >= CROSS_MIN, f'strands {d1:.3f} and {d2:.3f} u away, {ang:.0f} deg')
            o = [i for i in o if math.hypot(a['UV'][i, 0] - p['x'], a['UV'][i, 1] - p['z']) >= CROSS_R]
        a['over'] = o
        check(f'{tag} no overlap', not o, f"{len(o)} samples, at uv " + ' '.join(str(a['UV'][i, :2].round(2).tolist()) for k, i in enumerate(o) if k == 0 or i - o[k - 1] > 6))
        gf = a['glass'].mean(); check(f'{tag} glass run', gf >= C['glassMin'], f'{gf:.0%}')
        check(f'{tag} floor share', 1 - gf >= C['floorMin'], f'{1 - gf:.0%}')
        check(f'{tag} glass top', np.degrees(a['phi'].max()) <= C['phiMax'], f"{np.degrees(a['phi'].max()):.0f} deg")
        m = int(C['gridLen'] / a['ds']); sR = np.concatenate([a['R'][-m:], a['R'][:m]])
        check(f'{tag} start straight', sR.min() >= C['startR'], f"R {sR.min() / U:.2f} u")
        if lay == 'B': check(f'{tag} lap vs A', abs(a['lap'] / res[t['id']]['A']['lap'] - 1) <= C['layoutLapGap'], f"{a['lap']:.1f} vs {res[t['id']]['A']['lap']:.1f} s")
    # difficulty index: time lost to bends (both layouts), scaled by narrowness, grip and missing rails
    loss = np.mean([(res[t['id']][l]['lap'] - res[t['id']][l]['length'] / C['vMax']) / res[t['id']][l]['lap'] for l in 'AB'])
    di = 100 * loss * (C['refWidth'] / t['width']) / t['grip'] * (1 + 0.5 * (1 - t['rails'])) + C['hazardWeight'] * t['hazardLevel']
    diffs.append((t['rank'], t['id'], di))
diffs.sort()
# b74: the select screen's difficulty labels (config.js CONFIG.difficulty.measured) must match the DI measured here (0.1 rounding)
for r, g, d in diffs: check(f'{g} difficulty label', abs(D.get('labelDI', {}).get(g, -99) - d) <= 0.051, f"config {D.get('labelDI', {}).get(g)} vs measured {d:.1f}")
check('difficulty order', all(diffs[i][2] < diffs[i + 1][2] for i in range(len(diffs) - 1)), ' '.join(f'{r}:{g} {d:.1f}' for r, g, d in diffs))

for f in fails: print(f)
print(f'track check: {"PASS" if not fail_n else "FAIL"} ({ok_n} of {ok_n + fail_n})')
print('summary: ' + ' | '.join(f"{t['rank']} {t['id']} A {res[t['id']]['A']['lap']:.1f}s B {res[t['id']]['B']['lap']:.1f}s glass {res[t['id']]['A']['glass'].mean():.0%} Rmin {res[t['id']]['A']['R'].min() / U:.2f}u DI {[d for r, g, d in diffs if g == t['id']][0]:.1f}" for t in sorted(D['tracks'], key=lambda t: t['rank'])))

# ---- optional sheet: each track over its globe's prop map, A solid (speed colour), B section white, hits red ----
if len(sys.argv) > 2:
    Pn = 600; RNG = 1.9; S = Pn / 2 / RNG; order = sorted(D['tracks'], key=lambda t: t['rank'])
    for sheet in range(2):
        img = np.full((Pn * 2, Pn * 2, 3), 28, np.uint8)
        for k, t in enumerate(order[sheet * 4:sheet * 4 + 4]):
            ox, oy = (k % 2) * Pn + Pn // 2, (k // 2) * Pn + Pn // 2
            cv2.circle(img, (ox, oy), int(RNG * S), (70, 55, 40), -1)
            cv2.circle(img, (ox, oy), int(WALL['sFillet'] / U * S), (95, 80, 60), -1)
            cv2.circle(img, (ox, oy), int(WALL['sFloor'] / U * S), (190, 190, 190), -1)
            for g in np.arange(-1.75, 1.76, 0.25):
                c = (110, 110, 110) if abs(g * 2 - round(g * 2)) > 1e-6 else (70, 70, 70)
                cv2.line(img, (int(ox + g * S), oy - Pn // 2), (int(ox + g * S), oy + Pn // 2), c, 1)
                cv2.line(img, (ox - Pn // 2, int(oy + g * S)), (ox + Pn // 2, int(oy + g * S)), c, 1)
                if abs(g * 2 - round(g * 2)) < 1e-6:
                    cv2.putText(img, f'{g:g}', (int(ox + g * S) + 2, oy + Pn // 2 - 4), 0, 0.4, (200, 200, 0), 1)
                    cv2.putText(img, f'{g:g}', (ox - Pn // 2 + 2, int(oy + g * S) - 2), 0, 0.4, (200, 200, 0), 1)
            top, low = MAPS[t['id']]
            ys, xs = np.nonzero(top > C['propMinH'])
            col = np.where((low[ys, xs] >= C['kartClear'])[:, None], [[60, 150, 230]], [[50, 50, 150]]).astype(np.uint8)
            px = (ox + (xs - 230) * 0.001 / U * S).astype(int); py = (oy + (ys - 230) * 0.001 / U * S).astype(int)
            img[py, px] = col
            for z in t['zones']:
                if 'r' in z: cv2.circle(img, (int(ox + z['x'] * S), int(oy + z['z'] * S)), int(z['r'] * S), (0, 200, 0), 1)
                else: cv2.rectangle(img, (int(ox + z['x0'] * S), int(oy + z['z0'] * S)), (int(ox + z['x1'] * S), int(oy + z['z1'] * S)), (0, 200, 0), 1)
            for lay, thick in (('B', 1), ('A', 2)):
                a = res[t['id']][lay]; uv = a['UV']
                pts = np.stack([ox + uv[:, 0] * S, oy + uv[:, 1] * S], 1).astype(np.int32)
                for i in range(a['n']):
                    j = (i + 1) % a['n']
                    if lay == 'A':
                        f = min(1, max(0, (a['v'][i] / C['vMax'] - 0.4) / 0.6)); c = (int(255 * (1 - f)), int(255 * f), 255) if not a['glass'][i] else (255, int(200 * f), 80)
                    else: c = (255, 255, 255)
                    cv2.line(img, tuple(pts[i]), tuple(pts[j]), c, thick, cv2.LINE_AA)
                for i in a['hits'] + a['over']: cv2.circle(img, tuple(pts[i]), 3, (0, 0, 255), -1)
            a = res[t['id']]['A']; p0 = (int(ox + a['UV'][0, 0] * S), int(oy + a['UV'][0, 1] * S))
            cv2.circle(img, p0, 6, (0, 255, 255), 2)
            for ci, c in enumerate(t['ctrlA']): cv2.putText(img, str(ci), (int(ox + c[0] * S) + 3, int(oy + c[1] * S) - 3), 0, 0.4, (255, 255, 0), 1)
            cv2.putText(img, f"{t['rank']} {t['id']}  A {a['lap']:.1f}s  B {res[t['id']]['B']['lap']:.1f}s  glass {a['glass'].mean():.0%}", (ox - Pn // 2 + 5, oy - Pn // 2 + 16), 0, 0.5, (255, 255, 255), 1)
        cv2.imwrite(sys.argv[2].replace('.png', f'_{sheet + 1}.png'), img)
sys.exit(1 if fail_n else 0)
