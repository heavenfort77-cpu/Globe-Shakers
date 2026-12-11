"""Lion Dancer's dragon boat (Lunar New Year), batch 41. python3 -I build_dragonboat.py [-v]
Jade hull lofted from cross-sections, gold gunwale and scale row, dragon head with open jaw, mane and whiskers at the bow, curled tail at the stern, festival drum on the foredeck."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vkit import *
# ---------------- CONFIG ----------------
# hull stations: t (forward), half-width, gunwale height, keel height
ST = [(-0.92,0.10,0.32,0.12),(-0.75,0.34,0.20,-0.28),(-0.45,0.45,0.14,-0.44),(0.05,0.47,0.13,-0.47),(0.50,0.44,0.14,-0.44),(0.80,0.30,0.20,-0.28),(1.00,0.10,0.30,0.0)]
# right side of a cross-section as (width share, height share from the gunwale down)
SEC = [(1.0,0.0),(0.98,0.35),(0.85,0.70),(0.55,0.94),(0.2,1.0)]
# gold scale row: height below the gunwale, spacing, disc radius
SCALE_DZ = 0.17; SCALE_STEP = 0.15; SCALE_R = 0.036
# dragon head centre (y, z)
HEAD = (-1.13, 0.47)
# ---------------- end CONFIG ----------------
JD = M('paint_boat_jade', 0.3); GD = M('paint_gold', 0.3); RD = M('paint_boat_red', 0.3); WT = M('paint_boat_white', 0.35); BK = M('paint_boat_black', 0.2)
c = COCKPIT
def section(hw, zt, zb):
    right = [(hw*a, zt - (zt-zb)*b) for a, b in SEC]
    left = [(-x, z) for x, z in reversed(right)]
    return right + left
def half_at(hw, zt, zb, z):
    pts = [(hw*a, zt - (zt-zb)*b) for a, b in SEC]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        if z1 <= z <= z0: return x0 + (x1-x0)*(z0-z)/(z0-z1)
    return pts[-1][0]
def at_t(t):
    for a, b in zip(ST, ST[1:]):
        if a[0] <= t <= b[0]:
            f = (t-a[0])/(b[0]-a[0]); return tuple(a[i] + (b[i]-a[i])*f for i in range(1, 4))
    return ST[-1][1:]
loft = '[' + ','.join(f'({t},{P2(section(hw,zt,zb))})' for t, hw, zt, zb in ST) + ']'
gun = catmull([(t, hw*0.97, zt+0.012) for t, hw, zt, zb in ST[1:-1]], 2)
gun_r = P3([(x, -t, z) for t, x, z in gun]); gun_l = P3([(-x, -t, z) for t, x, z in gun])
discs = []
t = -0.55
while t <= 0.62:
    hw, zt, zb = at_t(t); z = zt - SCALE_DZ; x = half_at(hw, zt, zb, z)
    discs.append((x, -t, z)); t += SCALE_STEP
sc = ' | '.join([f'cyl({SCALE_R},0.014,segs=8,axis=x) | move({discs[0][0]:.3f},{discs[0][1]:.3f},{discs[0][2]:.3f})'] +
                [f'add(cyl({SCALE_R},0.014,segs=8,axis=x), at=({x:.3f},{y:.3f},{z:.3f}))' for x, y, z in discs[1:]])
hy, hz = HEAD
mane = [(hy + 0.05 + r*math.cos(math.radians(a)) * 0.9, hz + 0.02 + r*math.sin(math.radians(a))) for a, r in
        [(a, 0.20 if k % 2 == 0 else 0.11) for k, a in enumerate(range(-20, 221, 20))]] + [(hy + 0.05, hz + 0.02)]
tail = catmull([(0,0.86,0.25),(0,0.98,0.33),(0,1.05,0.46),(0,0.98,0.57),(0,0.88,0.53)], 1)
fan = [(0.88+0.12*math.cos(math.radians(a)), 0.53+0.12*math.sin(math.radians(a))) if k % 2 == 0 else (0.88+0.06*math.cos(math.radians(a)), 0.53+0.06*math.sin(math.radians(a))) for k, a in enumerate(range(90, 271, 30))] + [(0.88, 0.53)]
def whisk(s): return f'tube({P3(catmull([(s*0.07,hy-0.19,hz-0.02),(s*0.17,hy-0.16,hz-0.06),(s*0.24,hy-0.06,hz-0.02),(s*0.26,hy+0.04,hz+0.04)],1))}, r=0.009,segs=6)'
src = f'''hull = loft({loft}) | rot(90,0,0) | cut(box({2*(c['hw']-0.01)},{c['y1']-c['y0']},1.2), at=(0,{(c['y0']+c['y1'])/2},{c['floor']+0.6})) | {JD}
gunwale = tube({gun_r}, r=0.026,segs=8) | add(tube({gun_l}, r=0.026,segs=8)) | {GD}
scales = {sc} | mirror(x) | {GD}
neck = tube({P3([(0,-0.90,0.16),(0,-1.00,0.30),(0,-1.07,0.42)])}, r=0.075,segs=8) | add(sphere(0.12,segs=6) | scale(1.0,1.3,0.85) | move(0,{hy},{hz})) | add(box(0.15,0.17,0.09) | bevel(all,0.02,segs=1) | move(0,{hy-0.13},{hz-0.01})) | add(box(0.13,0.15,0.035) | rot(-18,0,0) | move(0,{hy-0.12},{hz-0.10})) | {JD}
teeth = cone(0.013,0.0,0.035) | rot(180,0,0) | move(0.05,{hy-0.18},{hz-0.075}) | add(cone(0.013,0.0,0.035) | rot(180,0,0) | move(-0.05,{hy-0.18},{hz-0.075})) | add(cone(0.013,0.0,0.035) | rot(180,0,0) | move(0.02,{hy-0.20},{hz-0.075})) | add(cone(0.013,0.0,0.035) | rot(180,0,0) | move(-0.02,{hy-0.20},{hz-0.075})) | add(sphere(0.034,segs=4) | move(0.07,{hy-0.04},{hz+0.06})) | add(sphere(0.034,segs=4) | move(-0.07,{hy-0.04},{hz+0.06})) | {WT}
pupils = sphere(0.018,segs=4) | move(0.088,{hy-0.065},{hz+0.07}) | add(sphere(0.018,segs=4) | move(-0.088,{hy-0.065},{hz+0.07})) | {BK}
horns = cone(0.026,0.006,0.15) | rot(-40,0,0) | move(0.05,{hy+0.07},{hz+0.14}) | add(cone(0.026,0.006,0.15) | rot(-40,0,0) | move(-0.05,{hy+0.07},{hz+0.14})) | add({whisk(1)}) | add({whisk(-1)}) | {GD}
mane = extrude2d({P2(mane)}, -0.018, 0.018) | rot(90,0,90) | add(extrude2d({P2(mane)}, -0.015, 0.015) | rot(90,0,90) | scale(1,0.8,0.8) | rot(0,25,0) | move(0.09,{hy*0.2:.3f},{hz*0.2:.3f})) | add(extrude2d({P2(mane)}, -0.015, 0.015) | rot(90,0,90) | scale(1,0.8,0.8) | rot(0,-25,0) | move(-0.09,{hy*0.2:.3f},{hz*0.2:.3f})) | {RD}
tail = tube({P3(tail)}, r=0.04,segs=8) | {JD}
tail_fin = extrude2d({P2(fan)}, -0.016, 0.016) | rot(90,0,90) | {RD}
drum = cyl(0.085,0.09,segs=16) | move(0,-0.78,0.26) | {RD}
drum_rims = torus(0.085,0.012,segs=16) | move(0,-0.78,0.305) | add(torus(0.085,0.012,segs=16) | move(0,-0.78,0.215)) | {GD}
{seat(RD, JD)}{column(GD)}steer = torus(0.115,0.02,segs=16) | {steer_place()} | {GD}
steer_hub = cyl(0.035,0.02,segs=8) | add(box(0.22,0.02,0.012)) | add(box(0.02,0.22,0.012)) | {steer_place()} | {RD}
'''
run('dragonboat', src)
