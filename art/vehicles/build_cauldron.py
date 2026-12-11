"""Jack-o'-Lantern's cauldron (Halloween), batch 41. python3 -I build_cauldron.py [-v]
A round witch's cauldron on iron wheels: copper rim and ring handles, a ring of bubbling green brew round the rider, a carved pumpkin face painted on the front, flames licking up the back."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vkit import *
# ---------------- CONFIG ----------------
# pot centre y (the pot is round; the rider sits a little behind its middle)
PY = -0.12
# outer pot profile (radius, z) and inner cavity profile
POT = [(0,-0.41),(0.28,-0.42),(0.44,-0.34),(0.54,-0.19),(0.575,-0.02),(0.555,0.10),(0.51,0.16),(0,0.16)]
CAV = [(0,-0.23),(0.46,-0.23),(0.50,-0.05),(0.485,0.08),(0.455,0.22),(0,0.22)]
# brew ring: inner radius, outer radius, height; bubble angles (deg, 0 = +x, 90 = back)
BREW = (0.40, 0.49, 0.07); BUBBLES = [20, 150, 200, 250, 320]
# wheels: radius, width, x, y offsets from the pot centre, centre z
WR = 0.13; WW = 0.09; WX = 0.50; WYO = (0.32, -0.32); WZ = -0.34
# flames up the back: (x, height, width)
FLAMES = [(-0.19,0.22,0.14),(0.0,0.29,0.18),(0.19,0.22,0.14)]
# ---------------- end CONFIG ----------------
PT = M('paint_cau_pot', 0.45); CU = M('paint_cau_copper', 0.35); BW = M('paint_cau_brew', 0.2); OR = M('paint_cau_orange', 0.3); YE = M('paint_cau_yellow', 0.3); BK = M('paint_cau_black', 0.5); TY = M('paint_tyre', 0.6)
def r_at(z):
    pts = [(r, zz) for r, zz in POT[1:-1]]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
        if z0 <= z <= z1: return r0 + (r1-r0)*(z-z0)/(z1-z0)
    return pts[-1][0]
def surf_y(x, z):
    r = r_at(z); return PY - math.sqrt(max(0.0, r*r - x*x)) + 0.012
def flame(x, h, w, s=1.0):
    h *= s; w *= s
    return [(x - w/2, 0), (x - w*0.55, h*0.35), (x - w*0.2, h*0.55), (x - w*0.3, h*0.8), (x, h), (x + w*0.15, h*0.7), (x + w*0.45, h*0.75), (x + w*0.5, h*0.4), (x + w/2, 0)]
eye = lambda x: [(x - 0.06, 0.04), (x + 0.06, 0.04), (x, 0.13)]
mouth = [(-0.16,-0.10),(-0.10,-0.06),(-0.05,-0.10),(0,-0.06),(0.05,-0.10),(0.10,-0.06),(0.16,-0.10),(0.12,-0.17),(0.06,-0.14),(0,-0.18),(-0.06,-0.14),(-0.12,-0.17)]
def front(poly, x):
    zm = sum(p[1] for p in poly) / len(poly)
    return f'extrude2d({P2(poly)}, -0.01, 0.01) | rot(90,0,0) | move(0,{surf_y(x, zm):.3f},0)'
bub = ' | '.join([f'sphere(0.035,segs=4) | move({math.cos(math.radians(a))*0.445:.3f},{PY+math.sin(math.radians(a))*0.445:.3f},{BREW[2]+0.02})' if i == 0 else
                  f'add(sphere(0.035,segs=4) | move({math.cos(math.radians(a))*0.445:.3f},{PY+math.sin(math.radians(a))*0.445:.3f},{BREW[2]+0.02}))' for i, a in enumerate(BUBBLES)])
# flames are painted on the back, leaning with the pot wall from z FZ0 up
FZ0 = -0.30; LEAN = math.degrees(math.atan2(r_at(-0.02) - r_at(FZ0), 0.28))
def back(poly, k, off):
    x = FLAMES[k][0]; r = r_at(FZ0); yb = PY + math.sqrt(r*r - x*x) + off
    return (f'extrude2d({P2(poly)}, -0.01, 0.01) | rot(90,0,0) | rot({-LEAN:.1f},0,0) | move({x},{yb:.3f},{FZ0})')
fo = ' | '.join([back(flame(0,h,w), i, 0.03) if i == 0 else f'add({back(flame(0,h,w), i, 0.03)})' for i, (x, h, w) in enumerate(FLAMES)])
fi = ' | '.join([back(flame(0,h,w,0.55), i, 0.045) if i == 0 else f'add({back(flame(0,h,w,0.55), i, 0.045)})' for i, (x, h, w) in enumerate(FLAMES)])
src = f'''pot = revolve({P2(POT)}, segs=32) | cut(revolve({P2(CAV)}, segs=32)) | move(0,{PY},0) | {PT}
rim = torus(0.505,0.045,segs=28) | move(0,{PY},0.16) | add(torus(0.09,0.018,segs=12) | rot(0,90,0) | move(0.60,{PY},0.0)) | add(torus(0.09,0.018,segs=12) | rot(0,90,0) | move(-0.60,{PY},0.0)) | {CU}
brew = extrude2d({P2(ring(32, BREW[1]))}, {BREW[2]-0.015}, {BREW[2]+0.015}, holes=[{P2(ring(32, BREW[0])[::-1])}]) | move(0,{PY},0) | add({bub}) | {BW}
face = {front(eye(0.10),0.10)} | add({front(eye(-0.10),0.10)}) | add({front(mouth,0.12)}) | {YE}
flames = {fo} | {OR}
flames_core = {fi} | {YE}
{wheels('w', WR, WW, WX, (PY+WYO[0], PY+WYO[1]), WZ, TY, OR)}{seat(OR, PT)}{column(BK)}steer = torus(0.115,0.02,segs=16) | {steer_place()} | {OR}
steer_spokes = box(0.22,0.02,0.012) | add(box(0.02,0.11,0.012) | move(0,-0.055,0)) | add(cyl(0.03,0.02,segs=8)) | {steer_place()} | {BK}
'''
run('cauldron', src)
