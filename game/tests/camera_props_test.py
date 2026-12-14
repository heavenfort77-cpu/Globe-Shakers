# b72 (owner 2026-12-14 17:11 "fix it": the chase camera brushed and clipped props; 17:13 "existing faults should be found and
# eliminated"): one autopilot race per globe with the camera log on (race.html camlog=1), then per logged frame (every 2nd):
# is a prop between the camera and the player's kart (exact segment test against the baked prop triangles; target 3 mm above
# the kart's base), and how close is the camera to a prop surface (the camera's near plane is 1 mm).
# Gate: no frame with the kart hidden by a prop, and the camera never within CAM_CLEAR of a prop. The shop shell of a
# drive-through building fades and is not a prop here.
# Usage (from game/, server on 8765): python3 -I tests/camera_props_test.py [globes] [seed] [--mutate]
#   --mutate: the same with the spring arm off (camarm=0); it must FAIL
import sys, json, gzip, base64, numpy as np
from playwright.sync_api import sync_playwright
# least distance from the camera to a prop surface (m)
CAM_CLEAR = 0.002
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
GLOBES = (ARGS[0] if ARGS else 'village,workshop,ice,nye,lny,valentine,easter,halloween').split(','); SEED = ARGS[1] if len(ARGS) > 1 else '5'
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
def tris(g):
    out = []
    for n in J['nodes']:
        if not n['name'].startswith(g + '__') or '__fade_' in n['name']: continue
        pr = J['meshes'][n['mesh']]['primitives'][0]; P = acc(pr['attributes']['POSITION']) * n['scale'] + n['translation']; P[:, 1] -= 0.14
        out.append(P[acc(pr['indices']).astype(int).reshape(-1, 3)])
    T = np.concatenate(out); h = T[:, :, 1] - mound(np.hypot(T[:, :, 0], T[:, :, 2]))
    names = []
    return T[(h.max(1) > 0.002) & (T[:, :, 1].min(1) > -0.005)]  # props only: not the snow floor, not the base under it
def cross(T, a, b):
    d = b - a; e1 = T[:, 1] - T[:, 0]; e2 = T[:, 2] - T[:, 0]; p = np.cross(d, e2); det = (e1 * p).sum(1); ok = np.abs(det) > 1e-12; inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = a - T[:, 0]; u = (s * p).sum(1) * inv; q = np.cross(s, e1); v = (q * d).sum(1) * inv; t = (q * e2).sum(1) * inv
    return ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t >= 0) & (t <= 1)
def pt_tri(p, T):
    a, b, c = T[:, 0], T[:, 1], T[:, 2]; ab, ac, ap = b - a, c - a, p - a
    d1, d2 = (ab * ap).sum(1), (ac * ap).sum(1); bp = p - b; d3, d4 = (ab * bp).sum(1), (ac * bp).sum(1); cp = p - c; d5, d6 = (ab * cp).sum(1), (ac * cp).sum(1)
    va = d3 * d6 - d5 * d4; vb = d5 * d2 - d1 * d6; vc = d1 * d4 - d3 * d2
    den = np.where(va + vb + vc == 0, 1e-30, va + vb + vc); v = vb / den; w = vc / den; res = a + ab * v[:, None] + ac * w[:, None]
    m = (d1 <= 0) & (d2 <= 0); res[m] = a[m]; m = (d3 >= 0) & (d4 <= d3); res[m] = b[m]; m = (d6 >= 0) & (d5 <= d6); res[m] = c[m]
    m = (vc <= 0) & (d1 >= 0) & (d3 <= 0) & ~((d1 <= 0) & (d2 <= 0)); t = d1 / np.where(d1 - d3 == 0, 1e-30, d1 - d3); res[m] = (a + ab * t[:, None])[m]
    m = (vb <= 0) & (d2 >= 0) & (d6 <= 0); t = d2 / np.where(d2 - d6 == 0, 1e-30, d2 - d6); res[m] = (a + ac * t[:, None])[m]
    m = (va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0); t = (d4 - d3) / np.where((d4 - d3) + (d5 - d6) == 0, 1e-30, (d4 - d3) + (d5 - d6)); res[m] = (b + (c - b) * t[:, None])[m]
    return np.linalg.norm(res - p, axis=1).min() if len(T) else 1.0
fails = []; lines = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for g in GLOBES:
        errs = []; pg = b.new_page(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); pg.on('pageerror', lambda e: errs.append(str(e)[:150]))
        pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&seed={SEED}&auto=1&tier=lock&hints=0&teach=0&camlog=1&finbanner=0' + ('&camarm=0' if '--mutate' in sys.argv else ''))
        pg.wait_for_function('window.__race', timeout=240000)
        while True:
            st = pg.evaluate('({t: __race.state().t, ph: __race.state().phase, lay: __race.state().layout, lap: __race.motion().plap})')
            if st['ph'] == 'done' or st['t'] > 150 or st['lap'] >= 3: break
            pg.wait_for_timeout(2000)
        L = np.array(pg.evaluate('__race.camlog()')).reshape(-1, 8); snaps = pg.evaluate('__race.arm().snaps'); pg.close()
        T = tris(g); lo = T.min(1); hi = T.max(1); occ = 0; near = 0; worst = 1.0; first = None
        for f in range(0, len(L), 2):
            c, k = L[f, :3], L[f, 3:6] + np.array([0, 0.003, 0])
            box = (hi >= np.minimum(c, k) - 0.002).all(1) & (lo <= np.maximum(c, k) + 0.002).all(1)
            o = bool(cross(T[box], c, k).any()) if box.any() else False
            nb = (hi >= c - 0.01).all(1) & (lo <= c + 0.01).all(1); dd = pt_tri(c, T[nb]) if nb.any() else 1.0
            occ += o; near += dd < CAM_CLEAR; worst = min(worst, dd)
            if (o or dd < CAM_CLEAR) and first is None: first = f'race t {L[f, 6]:.1f} s, camera ({c[0]:.3f}, {c[1]:.3f}, {c[2]:.3f})'
        n = (len(L) + 1) // 2
        ok = n > 200 and occ == 0 and near == 0 and not errs
        lines.append(f"{'PASS' if ok else 'FAIL'} {g}/{st['lay']}: {n} frames, kart hidden by a prop in {occ}, camera within {CAM_CLEAR * 1000:.0f} mm of a prop in {near}, closest {worst * 1000:.1f} mm, hard-arm snaps {snaps}" + (f', first at {first}' if first else '') + (f', page errors {errs[:1]}' if errs else ''))
        print(lines[-1], flush=True)
    b.close()
np_ = sum(l.startswith('PASS') for l in lines)
print(f'camera props: {"PASS" if np_ == len(lines) else "FAIL"} ({np_} of {len(lines)})'); sys.exit(0 if np_ == len(lines) else 1)
