# Owner-facing overview of all eight tracks (layout A by speed, layout B dashed, glass run, start and direction).
# Usage (from game/): node tests/track_sample.mjs /tmp/t.json && python3 -I tools/track_sheet.py /tmp/t.json out.png
import json, sys, numpy as np, cv2, math
import os; OUT = sys.argv[2]; HERE = os.path.dirname(os.path.abspath(__file__)); CHK = os.path.join(HERE, '..', 'tests', 'track_check.py'); sys.argv = sys.argv[:2]
src = open(CHK).read()
ns = {'__name__': 'x', 'sys': sys, '__file__': CHK}
exec(src[:src.index('res = {}; diffs = []')], ns)
D, C, U, W, MAPS = ns['D'], ns['C'], ns['U'], ns['WALL'], ns['MAPS']
Pn = 480; RNG = 2.05; S = Pn / 2 / RNG
img = np.full((Pn * 2 + 40, Pn * 4, 3), 24, np.uint8)
names = {'village': 'Christmas Village', 'workshop': 'Toy Workshop', 'easter': 'Easter', 'lny': 'Lunar New Year', 'valentine': "Valentine's", 'nye': "New Year's Eve", 'halloween': 'Halloween', 'ice': 'Ice Palace'}
for k, t in enumerate(sorted(D['tracks'], key=lambda t: t['rank'])):
    ox, oy = (k % 4) * Pn + Pn // 2, (k // 4) * Pn + Pn // 2 + 4
    cv2.circle(img, (ox, oy), int(RNG * S), (64, 50, 38), -1, cv2.LINE_AA)
    cv2.circle(img, (ox, oy), int(W['sFillet'] / U * S), (88, 74, 56), -1, cv2.LINE_AA)
    cv2.circle(img, (ox, oy), int(W['sFloor'] / U * S), (175, 175, 175), -1, cv2.LINE_AA)
    top, low = MAPS[t['id']]; ys, xs = np.nonzero(top > C['propMinH'])
    col = np.where((low[ys, xs] >= C['kartClear'])[:, None], [[120, 160, 200]], [[70, 70, 110]]).astype(np.uint8)
    img[(oy + (ys - 230) * 0.001 / U * S).astype(int), (ox + (xs - 230) * 0.001 / U * S).astype(int)] = col
    for lay in ('B', 'A'):
        a = ns['analyse'](t, lay); uv = a['UV']; pts = np.stack([ox + uv[:, 0] * S, oy + uv[:, 1] * S], 1).astype(np.int32)
        for i in range(a['n']):
            j = (i + 1) % a['n']
            if lay == 'B':
                if (i // 6) % 2: continue
                c, th = (255, 255, 255), 2
            else:
                f = min(1, max(0, (a['v'][i] / C['vMax'] - 0.45) / 0.55)); c, th = (40, int(80 + 175 * f), int(255 - 200 * f)), 4
                c = (int(40 + 60 * (1 - f)), int(60 + 195 * f), int(255 * (1 - f) + 40 * f))
            cv2.line(img, tuple(pts[i]), tuple(pts[j]), c, th, cv2.LINE_AA)
        if lay == 'A':
            g = a['glass']
            for i in range(0, a['n'], 3):
                if g[i]: cv2.circle(img, tuple(pts[i]), 1, (255, 220, 120), -1)
            p0 = tuple(pts[0]); d = pts[3] - pts[0]; n = np.array([-d[1], d[0]], float); n = n / np.linalg.norm(n) * 9
            cv2.line(img, (int(p0[0] - n[0]), int(p0[1] - n[1])), (int(p0[0] + n[0]), int(p0[1] + n[1])), (255, 255, 255), 3, cv2.LINE_AA)
            cv2.arrowedLine(img, tuple(pts[12]), tuple(pts[30]), (255, 255, 255), 2, cv2.LINE_AA, tipLength=0.5)
            lapA = a['lap']
    lapB = ns['analyse'](t, 'B')['lap']
    cv2.putText(img, f"{t['rank']}  {names[t['id']]}", (ox - Pn // 2 + 10, oy - Pn // 2 + 24), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
    cv2.putText(img, f"lap A {lapA:.0f}s  B {lapB:.0f}s", (ox - Pn // 2 + 10, oy + Pn // 2 - 12), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (220, 220, 220), 1, cv2.LINE_AA)
cv2.putText(img, 'Thick line: layout A (red = slow bend, green = full speed).  White dashes: layout B.  Gold dots: glass run.  White bar and arrow: start and direction.  Grey disc: globe floor, dark ring: glass.',
            (10, Pn * 2 + 28), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (230, 230, 230), 1, cv2.LINE_AA)
cv2.imwrite(OUT, img)
print('ok')
