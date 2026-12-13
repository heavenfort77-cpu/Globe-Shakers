# b63 design helper: where a layout passes a solid prop at LO-HI mm (candidate pinches).
# Usage (from game/): python3 -I tools/route_near.py /tmp/t.json <id> [lo,hi]
# where does a layout pass a solid prop at 5.5-11 mm (inside lane + margin, outside pinch clearance)? candidate pinches
import sys, os, json, math, numpy as np, cv2
CHK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'track_check.py')
tj, tid = sys.argv[1], sys.argv[2]; LO, HI = (float(v) for v in (sys.argv[3] if len(sys.argv) > 3 else "6,10.5").split(","))
sys.argv = [sys.argv[0], tj]; src = open(CHK).read(); ns = {'__name__': 'p', 'sys': sys, '__file__': CHK}
exec(src[:src.index('res = {}; diffs = []')], ns); C, U = ns['C'], ns['U']
T = [t for t in ns['D']['tracks'] if t['id'] == tid][0]
top, low = ns['MAPS'][tid]; solid = ((top > C['propMinH']) & (low < C['kartClear'])).astype(np.uint8)
DT = cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5)
for lay in 'AB':
    a = ns['analyse'](T, lay); uv = a['UV']; n = a['n']
    d = np.array([DT[min(max(int(a['P'][i][2] / 0.001 + 230), 0), 459), min(max(int(a['P'][i][0] / 0.001 + 230), 0), 459)] if not a['glass'][i] else 99 for i in range(n)])
    out = []
    for i in range(n):
        if LO <= d[i] <= HI and d[i] <= d[max(0, i - 8):i + 9].min() + 1e-6:
            if not out or math.hypot(uv[i, 0] - out[-1][0], uv[i, 1] - out[-1][1]) > 0.15: out.append((uv[i, 0], uv[i, 1], d[i]))
    print(lay, ' '.join(f'({x:+.2f},{z:+.2f}) {dd:.1f}mm' for x, z, dd in out))
