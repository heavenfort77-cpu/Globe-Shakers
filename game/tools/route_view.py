# b63 design helper: top view of a globe's props by height, lane-blocked floor, 0.1 u grid; ROUTE=1 draws layouts A and B.
# Usage (from game/): ROUTE=1 python3 -I tools/route_view.py /tmp/t.json <id[,id]> out.png
# design view: props by height (dark->bright), lane-blocked tint, floor edge, 0.1 u grid; current route A in cyan
import sys, os, json, math, numpy as np, cv2
CHK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'track_check.py')
TJ = sys.argv[1]; ids = sys.argv[2].split(','); out = sys.argv[3]
sys.argv = [sys.argv[0], TJ]
src = open(CHK).read(); ns = {'__name__': 'plan', 'sys': sys, '__file__': CHK}
exec(src[:src.index('res = {}; diffs = []')], ns)
C, U, W, MAPS, D = ns['C'], ns['U'], ns['WALL'], ns['MAPS'], ns['D']
FLOOR_U = W['sFloor'] / U; NEED = (C['laneW'] * U / 2 + C['propMargin']) * 1000 + 2.0
Px = 760; RNG = 1.05; S = Px / 2 / RNG; ims = []
for tid in ids:
    top, low = MAPS[tid]; T = [t for t in D['tracks'] if t['id'] == tid][0]
    solid = ((top > C['propMinH']) & (low < C['kartClear'])).astype(np.uint8)
    clear = cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5)
    img = np.full((Px, Px, 3), 30, np.uint8)
    yy, xx = np.mgrid[0:Px, 0:Px]; ux = (xx - Px / 2) / S; uz = (yy - Px / 2) / S
    mx = np.clip((ux * U * 1000 + 230).round().astype(int), 0, 459); mz = np.clip((uz * U * 1000 + 230).round().astype(int), 0, 459)
    r = np.hypot(ux, uz); fl = r < FLOOR_U
    img[fl] = (70, 95, 70)
    blk = fl & (clear[mz, mx] < NEED); img[blk] = (60, 60, 110)
    h = top[mz, mx]; pr = fl & (h > C['propMinH'])
    v = np.clip(h / 0.08, 0, 1)
    img[pr & solid[mz, mx].astype(bool)] = 0
    col = np.stack([60 + 195 * v, 60 + 195 * v, 120 + 135 * v], -1).astype(np.uint8)
    img[pr & solid[mz, mx].astype(bool)] = col[pr & solid[mz, mx].astype(bool)]
    img[pr & ~solid[mz, mx].astype(bool)] = (200, 150, 60)
    for k in range(-10, 11):
        p = int(Px / 2 + k / 10 * S); c = (90, 90, 90) if k % 5 else (160, 160, 160)
        cv2.line(img, (p, 0), (p, Px), c, 1); cv2.line(img, (0, p), (Px, p), c, 1)
        if k % 2 == 0: cv2.putText(img, f'{k/10:g}', (p + 2, 12), 0, 0.38, (0, 255, 255), 1); cv2.putText(img, f'{k/10:g}', (2, p - 2), 0, 0.38, (0, 255, 255), 1)
    cv2.circle(img, (Px // 2, Px // 2), int(FLOOR_U * S), (200, 200, 200), 1)
    for z in T['zones']:
        if 'r' in z: cv2.circle(img, (int(Px/2 + z['x'] * S), int(Px/2 + z['z'] * S)), int(z['r'] * S), (0, 220, 0), 1)
        else: cv2.rectangle(img, (int(Px/2 + z['x0'] * S), int(Px/2 + z['z0'] * S)), (int(Px/2 + z['x1'] * S), int(Px/2 + z['z1'] * S)), (0, 220, 0), 1)
    if os.environ.get('ROUTE'):
        for lay, c, th in (('B', (255, 255, 255), 1), ('A', (255, 255, 0), 2)):
            a = ns['analyse'](T, lay); uv = a['UV']
            pts = np.stack([Px / 2 + uv[:, 0] * S, Px / 2 + uv[:, 1] * S], 1).astype(np.int32)
            cv2.polylines(img, [pts], True, c, th, cv2.LINE_AA)
            if lay == 'A':
                cv2.circle(img, tuple(pts[0]), 6, (0, 255, 0), 2); cv2.arrowedLine(img, tuple(pts[0]), tuple(pts[min(15, len(pts)-1)]), (0, 255, 0), 2)
                for ci, cc in enumerate(T['ctrlA']): cv2.putText(img, str(ci), (int(Px/2 + cc[0]*S)+3, int(Px/2 + cc[1]*S)-3), 0, 0.35, (0, 255, 255), 1)
    cv2.putText(img, tid, (6, Px - 8), 0, 0.7, (255, 255, 255), 2); ims.append(img)
cv2.imwrite(out, np.hstack(ims))
