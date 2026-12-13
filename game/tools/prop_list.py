# b63 design helper: solid prop blobs of a globe in a box (units): centre, size, height.
# Usage (from game/): python3 -I tools/prop_list.py /tmp/t.json <id> x0,x1,z0,z1
# list solid prop blobs (a kart cannot pass under) of a globe inside a box, in units: centroid, size, height
import sys, os, numpy as np, cv2
CHK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'track_check.py')
tj, tid = sys.argv[1], sys.argv[2]; x0, x1, z0, z1 = map(float, sys.argv[3].split(','))
sys.argv = [sys.argv[0], tj]; src = open(CHK).read(); ns = {'__name__': 'p', 'sys': sys, '__file__': CHK}
exec(src[:src.index('res = {}; diffs = []')], ns); C, U = ns['C'], ns['U']
top, low = ns['MAPS'][tid]; solid = ((top > C['propMinH']) & (low < C['kartClear'])).astype(np.uint8)
n, lab, st, cen = cv2.connectedComponentsWithStats(solid, 8)
for k in range(1, n):
    cx, cz = (cen[k][0] - 230) * 0.001 / U, (cen[k][1] - 230) * 0.001 / U
    if x0 <= cx <= x1 and z0 <= cz <= z1:
        w, h = st[k][2] * 0.001 / U, st[k][3] * 0.001 / U; ht = top[lab == k].max() * 1000
        print(f'({cx:+.2f},{cz:+.2f}) size {w:.2f}x{h:.2f} u  top {ht:.0f} mm')
