"""Elf's wind-up tin toy car (toy workshop), batch 41. python3 -I build_tincar.py [-v]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vkit import *
# ---------------- CONFIG ----------------
# side profile (y, z) of the tin body: rear deck, cockpit, dash bump, sloping hood, rounded nose
PROF = [(0.86,-0.34),(0.92,-0.22),(0.92,0.02),(0.86,0.12),(0.72,0.16),(0.42,0.17),(0.38,0.30),(0.30,0.30),(0.20,0.15),(-0.56,0.15),(-0.62,0.27),(-0.70,0.29),(-0.76,0.18),(-0.92,0.12),(-1.02,0.04),(-1.07,-0.08),(-1.05,-0.22),(-0.98,-0.34)]
# rolled cream rim along the top edge (y, z)
RIM = [(0.92,0.02),(0.86,0.125),(0.72,0.165),(0.42,0.175),(0.38,0.305),(0.30,0.305),(0.20,0.155),(-0.56,0.155),(-0.62,0.275),(-0.70,0.295),(-0.76,0.185),(-0.92,0.125),(-1.02,0.045),(-1.07,-0.08)]
# body half-width, wheel radius, wheel width, wheel x, wheel y (rear, front), wheel centre z
HW = 0.42; WR = 0.17; WW = 0.12; WX = 0.50; WY = (0.55, -0.70); WZ = -0.30
# ---------------- end CONFIG ----------------
B = M('paint_tin_body', 0.28); CR = M('paint_tin_cream', 0.4); RD = M('paint_tin_red', 0.3); CH = M('paint_chrome', 0.25); GD = M('paint_gold', 0.3); TY = M('paint_tyre', 0.6); LE = M('paint_tin_lens', 0.2)
c = COCKPIT
src = f'''body = extrude2d({P2(PROF)}, -{HW}, {HW}) | rot(90,0,90) | cut(box({2*(c['hw']-0.01)},{c['y1']-c['y0']},1.2), at=(0,{(c['y0']+c['y1'])/2},{c['floor']+0.6})) | {B}
rim = tube({side(HW-0.02, catmull(RIM,1))}, r=0.026,segs=8) | add(tube({side(-HW+0.02, catmull(RIM,1))}, r=0.026,segs=8)) | {CR}
stripe = extrude2d({P2(rrect(-0.96,0.86,-0.14,-0.05,0.03,2))}, {HW-0.004}, {HW+0.004}) | rot(90,0,90) | mirror(x) | {RD}
disc = cyl(0.085,0.012,segs=16,axis=x) | move({HW+0.003},-0.18,-0.02) | mirror(x) | {CR}
number = cyl(0.06,0.016,segs=16,axis=x) | cut(cyl(0.04,0.03,segs=16,axis=x)) | move({HW+0.006},-0.18,-0.02) | mirror(x) | {RD}
fenders = cyl({WR+0.04},{WW+0.04},segs=16,axis=x) | cut(box(0.3,0.6,0.4), at=(0,0,-0.2)) | move({WX},{WY[0]},{WZ}) | add(cyl({WR+0.04},{WW+0.04},segs=16,axis=x) | cut(box(0.3,0.6,0.4), at=(0,0,-0.2)) | move({WX},{WY[1]},{WZ})) | mirror(x) | {RD}
{wheels('w', WR, WW, WX, WY, WZ, TY, CR)}grille = box(0.44,0.03,0.15) | bevel(all,0.01,segs=1) | move(0,-1.065,-0.13) | add(box(0.02,0.04,0.13), at=(-0.1,-1.07,-0.13)) | add(box(0.02,0.04,0.13), at=(0,-1.07,-0.13)) | add(box(0.02,0.04,0.13), at=(0.1,-1.07,-0.13)) | {CH}
lamps = cyl(0.065,0.05,segs=12,axis=y) | move(0.26,-1.0,0.04) | mirror(x) | {CH}
lens = cyl(0.045,0.03,segs=12,axis=y) | move(0.26,-1.03,0.04) | mirror(x) | {LE}
tail = cyl(0.045,0.03,segs=12,axis=y) | move(0.28,0.925,-0.06) | mirror(x) | {RD}
key = cyl(0.022,0.24,segs=8) | move(0,0.66,0.28) | add(cyl(0.08,0.03,segs=16,axis=y), at=(0.085,0.66,0.47)) | add(cyl(0.08,0.03,segs=16,axis=y), at=(-0.085,0.66,0.47)) | add(box(0.10,0.03,0.06), at=(0,0.66,0.47)) | add(cyl(0.05,0.03,segs=12), at=(0,0.66,0.18)) | {GD}
{seat(M('paint_tin_cream',0.45), B)}{column(CH)}steer = torus(0.115,0.02,segs=16) | {steer_place()} | {RD}
steer_spokes = box(0.22,0.025,0.012) | add(box(0.025,0.11,0.012), at=(0,-0.055,0)) | add(cyl(0.03,0.02,segs=8)) | {steer_place()} | {CH}
'''
run('tincar', src)
