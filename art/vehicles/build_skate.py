"""Jack Frost's giant ice skate (ice palace), batch 41: a double-runner skate boot. python3 -I build_skate.py [-v]"""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vkit import *
# ---------------- CONFIG ----------------
# boot side profile (y, z): heel, tall cuff behind the seat, low sides, rising tongue, rounded toe
PROF = [(0.50,-0.25),(0.56,-0.16),(0.57,0.05),(0.54,0.30),(0.49,0.46),(0.40,0.53),(0.30,0.51),(0.25,0.32),(0.18,0.17),(-0.40,0.16),(-0.58,0.21),(-0.70,0.21),(-0.82,0.16),(-0.93,0.08),(-1.00,-0.04),(-1.02,-0.16),(-0.98,-0.22),(-0.90,-0.25)]
# white rolled cuff along the top edge (y, z)
CUFF = [(0.57,0.05),(0.54,0.30),(0.49,0.46),(0.40,0.535),(0.30,0.515),(0.25,0.325),(0.18,0.175),(-0.40,0.165),(-0.58,0.215),(-0.70,0.215),(-0.82,0.165),(-0.93,0.085),(-1.00,-0.04)]
# blade profile (y, z): runner with a front curl, posts at toe and heel
BLADE = [(0.50,-0.27),(0.50,-0.42),(0.45,-0.47),(-0.70,-0.47),(-0.86,-0.455),(-0.98,-0.41),(-1.06,-0.33),(-1.09,-0.26),(-1.03,-0.24),(-0.96,-0.28),(-0.86,-0.28),(-0.78,-0.35),(0.24,-0.35),(0.34,-0.27)]
# boot half-width, blade x (double runner), blade thickness
HW = 0.41; BX = 0.25; BT = 0.07
# top-view rounding: heel circle centre y, toe circle centre y (radius = HW)
HEEL_C = 0.20; TOE_C = -0.62
# lace crossings: y of each crossing pair on the toe top, lace half-spread
LACE_Y = [(-0.64,-0.72),(-0.72,-0.80),(-0.80,-0.88)]; LACE_X = 0.12
# ---------------- end CONFIG ----------------
BO = M('paint_skate_boot', 0.3); WH = M('paint_skate_white', 0.35); IC = M('paint_skate_ice', 0.25); CH = M('paint_chrome', 0.25); SO = M('paint_tyre', 0.6)
c = COCKPIT
def half_w(y):
    if y > HEEL_C: return math.sqrt(max(0.0, HW*HW - (y-HEEL_C)**2))
    if y < TOE_C: return math.sqrt(max(0.0, HW*HW - (y-TOE_C)**2))
    return HW
TOP = [(HW*math.cos(math.radians(a)), HEEL_C + HW*math.sin(math.radians(a))) for a in range(0, 181, 15)] + [(HW*math.cos(math.radians(a)), TOE_C + HW*math.sin(math.radians(a))) for a in range(180, 361, 15)]
CUFF_TOP = [p for p in CUFF if p[0] <= 0.49]
def cuff_path(sgn):
    return P3([(sgn*(half_w(y)-0.02), y, z) for y, z in catmull(CUFF_TOP, 1)])
def top_z(y):
    pts = sorted([(a, b) for a, b in CUFF if a <= -0.40], key=lambda p: p[0])
    for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
        if y0 <= y <= y1: return z0 + (z1-z0)*(y-y0)/(y1-y0) + 0.02
    return 0.2
laces = []
for k, (ya, yb) in enumerate(LACE_Y):
    laces.append(f'tube({P3([(-LACE_X, ya, top_z(ya)), (LACE_X, yb, top_z(yb))])}, r=0.012,segs=6)')
    laces.append(f'tube({P3([(LACE_X, ya, top_z(ya)), (-LACE_X, yb, top_z(yb))])}, r=0.012,segs=6)')
lace = laces[0] + ''.join(f' | add({l})' for l in laces[1:])
eyelets = ' | '.join([f'cyl(0.018,0.02,segs=8) | move({LACE_X},{LACE_Y[0][0]},{top_z(LACE_Y[0][0])-0.008})'] +
                     [f'add(cyl(0.018,0.02,segs=8), at=({sx},{y},{top_z(y)-0.008}))' for y in [p[1] for p in LACE_Y] + [LACE_Y[0][0]] for sx in (LACE_X, -LACE_X) if not (sx == LACE_X and y == LACE_Y[0][0])])
def flake(at, plane):
    if plane == 'x':
        return ' | '.join([f'box(0.006,0.20,0.024) | move({at[0]},{at[1]},{at[2]})'] + [f'add(box(0.006,0.20,0.024) | rot({a},0,0) | move({at[0]},{at[1]},{at[2]}))' for a in (60, 120)])
    return ' | '.join([f'box(0.18,0.006,0.022) | move({at[0]},{at[1]},{at[2]})'] + [f'add(box(0.18,0.006,0.022) | rot(0,{a},0) | move({at[0]},{at[1]},{at[2]}))' for a in (60, 120)])
y0 = (LACE_Y[0][0])
src = f'''body = extrude2d({P2(PROF)}, -{HW}, {HW}) | rot(90,0,90) | intersect(extrude2d({P2(TOP)}, -1, 1)) | cut(box({2*(c['hw']-0.01)},{c['y1']-c['y0']},1.2), at=(0,{(c['y0']+c['y1'])/2},{c['floor']+0.6})) | {BO}
cuff = tube({cuff_path(1)}, r=0.036,segs=8) | add(tube({cuff_path(-1)}, r=0.036,segs=8)) | add(torus(0.055,0.018,segs=12) | rot(0,90,0) | move(0,0.50,0.575)) | add(tube({P3([(0,0.578,-0.22),(0,0.578,0.05),(0,0.548,0.30),(0,0.498,0.46)])}, r=0.018,segs=6)) | {WH}
sole = extrude2d({P2([(x*1.03, y*1.0+0.0) for x, y in TOP])}, -0.29, -0.24) | {SO}
blades = extrude2d({P2(BLADE)}, {BX-BT/2}, {BX+BT/2}) | rot(90,0,90) | mirror(x) | {CH}
lace = {lace} | add(sphere(0.03,segs=4) | scale(1.6,0.7,0.6) | move(-0.035,-0.60,{top_z(-0.60)+0.01})) | add(sphere(0.03,segs=4) | scale(1.6,0.7,0.6) | move(0.035,-0.60,{top_z(-0.60)+0.01})) | {WH}
eyelets = {eyelets} | {CH}
flakes = {flake((HW+0.002,-0.15,-0.02),'x')} | mirror(x) | add({flake((0,0.572,-0.06),'y')}) | {IC}
{seat(IC, BO)}{column(CH)}steer = torus(0.115,0.018,segs=16) | {steer_place()} | {WH}
steer_spokes = box(0.23,0.02,0.012) | add(box(0.23,0.02,0.012) | rot(0,0,60)) | add(box(0.23,0.02,0.012) | rot(0,0,120)) | add(cyl(0.03,0.02,segs=8)) | {steer_place()} | {IC}
'''
run('skate', src)
