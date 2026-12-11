"""Cupid's chocolate box (Valentine's), batch 41. python3 -I build_chocbox.py [-v]
A heart-shaped chocolate box, point forward, open top as the cockpit; pink satin ribbon round the sides with a big bow at the back; chocolates in gold cups; truffle wheels; heart steering wheel."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vkit import *
# ---------------- CONFIG ----------------
# heart outline: lobe circle centre x, centre y, radius, point y (forward), points per lobe arc
LOBE = (0.18, 0.05, 0.40); POINT = -1.25; ARC = 14
# wall thickness of the box (the cavity is the outline pulled in by this, clipped to the cockpit)
WALL = 0.05
# box bottom and top height
Z0 = -0.40; Z1 = 0.14
# truffle wheels: radius, x, y (rear, front), centre z
WR = 0.15; WX = 0.46; WY = (0.22, -0.75); WZ = -0.32
# chocolates in gold cups: (x, y)
CHOCS = [(0.22,0.43),(-0.22,0.43),(0.09,-0.78),(-0.09,-0.78),(0,-0.92)]
# ---------------- end CONFIG ----------------
BX = M('paint_choc_box', 0.28); PK = M('paint_choc_pink', 0.4); BR = M('paint_choc_brown', 0.4); RB = M('paint_choc_ribbon', 0.3); GD = M('paint_gold', 0.3)
c = COCKPIT
def heart(lobe, point, arc=ARC, grow=0.0):
    """Two lobe circles joined by tangent lines to a point at the front; grow pushes the outline out."""
    cx, cy, r = lobe; r += grow; py = point - grow * 1.6
    d = math.hypot(cx, cy - py); a = math.atan2(cy - py, cx); b = math.asin(r / d); L = math.sqrt(d*d - r*r)
    tx, ty = L*math.cos(a - b), py + L*math.sin(a - b)
    th0 = math.atan2(ty - cy, tx - cx); th1 = math.acos(-cx / r)
    right = [(cx + r*math.cos(th0 + (th1 - th0)*k/arc), cy + r*math.sin(th0 + (th1 - th0)*k/arc)) for k in range(arc + 1)]
    right[-1] = (0.0, right[-1][1])
    left = [(-x, y) for x, y in reversed(right[:-1])]
    return [(0.0, py)] + right + left
H = heart(LOBE, POINT); IH = heart(LOBE, POINT, grow=-WALL)
rim = [(x, y, Z1 + 0.012) for x, y in heart(LOBE, POINT, grow=-0.012)]
rim.append(rim[0])
steer_h = [(x*0.30, (y+0.42)*0.30, 0) for x, y in heart(LOBE, POINT, 6)]; steer_h.append(steer_h[0])
choc = ' | '.join([f'cyl(0.055,0.035,segs=8) | move({CHOCS[0][0]},{CHOCS[0][1]},{Z1+0.017})'] + [f'add(cyl(0.055,0.035,segs=8), at=({x},{y},{Z1+0.017}))' for x, y in CHOCS[1:]])
truf = ' | '.join([f'sphere(0.048,segs=4) | scale(1,1,0.8) | move({CHOCS[0][0]},{CHOCS[0][1]},{Z1+0.06})'] + [f'add(sphere(0.048,segs=4) | scale(1,1,0.8) | move({x},{y},{Z1+0.06}))' for x, y in CHOCS[1:]])
tw = ' | '.join([f'sphere({WR},segs=6) | scale(0.5,1,1) | move({WX},{WY[0]},{WZ})'] + [f'add(sphere({WR},segs=6) | scale(0.5,1,1) | move({sx},{sy},{WZ}))' for sx in (WX, -WX) for sy in WY if not (sx == WX and sy == WY[0])])
th = ' | '.join([f'cyl(0.06,{WR+0.01},segs=8,axis=x) | move({WX},{WY[0]},{WZ})'] + [f'add(cyl(0.06,{WR+0.01},segs=8,axis=x), at=({sx},{sy},{WZ}))' for sx in (WX, -WX) for sy in WY if not (sx == WX and sy == WY[0])])
by = [y for x, y in H if x == 0.0][-1]
# flank decal: a small upright heart (point down) on the widest part of each lobe
LX = LOBE[0] + LOBE[2] - 0.012
DEC = heart((0.055, 0.03, 0.07), -0.13, 8); DEC_O = heart((0.055, 0.03, 0.07), -0.13, 8, grow=0.014)
src = f'''box_body = extrude2d({P2(H)}, {Z0}, {Z1}) | cut(extrude2d({P2(IH)}, {c['floor']}, 1.0) | intersect(box(1.4,{c['y1']+0.02-c['y0']},1.4) | move(0,{(c['y0']+c['y1']+0.02)/2},0.4))) | {BX}
rim = tube({P3(rim)}, r=0.024,segs=6) | {GD}
ribbon = extrude2d({P2(heart(LOBE, POINT, grow=0.006))}, -0.34, -0.26) | cut(extrude2d({P2(heart(LOBE, POINT, grow=-0.03))}, -0.37, -0.23)) | add(box(0.10,0.06,0.10) | bevel(all,0.02,segs=1) | move(0,{by+0.07},0.02)) | add(sphere(0.06,segs=4) | scale(1.8,0.6,1.2) | rot(0,-20,0) | move(0.13,{by+0.08},0.08)) | add(sphere(0.06,segs=4) | scale(1.8,0.6,1.2) | rot(0,20,0) | move(-0.13,{by+0.08},0.08)) | add(box(0.05,0.02,0.20) | rot(0,25,0) | move(0.06,{by+0.08},-0.08)) | add(box(0.05,0.02,0.20) | rot(0,-25,0) | move(-0.06,{by+0.08},-0.08)) | {RB}
heart_fill = extrude2d({P2(DEC)}, {LX-0.004}, {LX+0.012}) | rot(90,0,90) | move(0,0.05,-0.07) | mirror(x) | {PK}
heart_line = extrude2d({P2(DEC_O)}, {LX-0.008}, {LX+0.006}, holes=[{P2(DEC[::-1])}]) | rot(90,0,90) | move(0,0.05,-0.07) | mirror(x) | {GD}
cups = {choc} | {GD}
chocolates = {truf} | {BR}
truffle_wheels = {tw} | {BR}
hubs = {th} | {PK}
{seat(PK, BX)}{column(GD)}steer = tube({P3(steer_h)}, r=0.018,segs=6) | {steer_place()} | {GD}
steer_hub = cyl(0.03,0.02,segs=8) | add(box(0.02,0.20,0.012)) | {steer_place()} | {RB}
'''
run('chocbox', src)
