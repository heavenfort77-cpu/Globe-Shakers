"""Father Time's party-popper rocket (New Year's Eve), batch 41. python3 -I build_popper.py [-v]
A giant paper party popper lying nose forward: open mouth at the back spilling streamers and confetti, pull string at the nose."""
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vkit import *
# ---------------- CONFIG ----------------
# revolve profile (radius, t): t is distance forward; hollow mouth at the back, point at the front
PROF = [(0,-0.50),(0.44,-0.78),(0.52,-0.80),(0.50,-0.70),(0.47,-0.30),(0.43,0.10),(0.38,0.40),(0.33,0.60),(0.25,0.80),(0.14,0.98),(0.05,1.08),(0,1.10)]
# body height squash, body centre height
SQ = 0.72; ZC = -0.10
# painted bands: forward position t, width, material
BANDS = [(-0.62,0.07,'paint_pop_pink'),(-0.48,0.04,'paint_gold'),(0.70,0.06,'paint_pop_pink'),(0.84,0.04,'paint_pop_cream'),(0.95,0.04,'paint_gold')]
# streamers: start (x, z) in the mouth, sway, material
STREAMERS = [(0.0,0.08,0.10,'paint_pop_pink'),(-0.22,0.0,-0.12,'paint_gold'),(0.22,-0.02,0.12,'paint_pop_cream'),(-0.12,-0.16,0.09,'paint_chrome'),(0.14,-0.18,-0.10,'paint_pop_pink')]
# wheel radius, width, x, y (rear, front), centre z
WR = 0.13; WW = 0.08; WX = 0.47; WY = (0.42, -0.55); WZ = -0.34
# confetti flakes in and behind the mouth: count, random seed
FLAKES = 12; SEED = 7
# ---------------- end CONFIG ----------------
NV = M('paint_pop_navy', 0.3); GD = M('paint_gold', 0.3); CR = M('paint_pop_cream', 0.4); BK = M('paint_pop_black', 0.4); CH = M('paint_chrome', 0.25); TY = M('paint_tyre', 0.6)
c = COCKPIT
place = f'rot(90,0,0) | scale(1,1,{SQ}) | move(0,0,{ZC})'
def rprof(k): return P2([(r*k, t) for r, t in PROF])
cav = f"box({2*(c['hw']-0.01)},{c['y1']-c['y0']},1.2) | move(0,{(c['y0']+c['y1'])/2},{c['floor']+0.6})"
lines = [f'body = revolve({rprof(1)}, segs=32) | {place} | cut({cav}) | {NV}']
bymat = {}
for t, w, m in BANDS:
    bymat.setdefault(m, []).append(f'revolve({rprof(1.012)}, segs=32) | {place} | intersect(box(1.2,{w},1.2) | move(0,{-t},0)) | cut({cav})')
for m, parts in bymat.items():
    lines.append(f'band_{m[6:]} = ' + parts[0] + ''.join(f' | add({p})' for p in parts[1:]) + f' | {M(m, 0.3)}')
lines.append(f'liner = revolve({P2([(0,-0.508),(0.438,-0.788),(0.438,-0.776),(0,-0.496)])}, segs=32) | {place} | {CR}')
lines.append(f'mouth = torus(0.49,0.03,segs=24) | rot(90,0,0) | scale(1,1,{SQ}) | move(0,0.80,{ZC}) | {GD}')
random.seed(SEED); sm = {}
for x, z, sway, m in STREAMERS:
    pts = [(x + sway*math.sin(k*1.3), 0.66 + k*0.11, max(-0.40, ZC + z + 0.05*math.sin(k*1.9) - 0.006*k*k)) for k in range(6)]
    sm.setdefault(m, []).append(f'tube({P3(catmull(pts,1))}, r=0.013,segs=6)')
for m, parts in sm.items():
    lines.append(f'streamer_{m[6:]} = ' + parts[0] + ''.join(f' | add({p})' for p in parts[1:]) + f' | {M(m, 0.3)}')
fm = {}
for k in range(FLAKES):
    m = STREAMERS[k % len(STREAMERS)][3]
    x, y, z = random.uniform(-0.3, 0.3), random.uniform(0.70, 1.10), ZC + random.uniform(-0.15, 0.25)
    fm.setdefault(m, []).append(f'box(0.045,0.045,0.008) | rot({random.randint(0,90)},{random.randint(0,90)},0) | move({x:.3f},{y:.3f},{z:.3f})')
for m, parts in fm.items():
    lines.append(f'flakes_{m[6:]} = ' + parts[0] + ''.join(f' | add({p})' for p in parts[1:]) + f' | {M(m, 0.3)}')
fin = f'extrude2d({P2([(0.36,0.20),(0.74,0.22),(0.86,0.50),(0.72,0.48)])}, -0.016, 0.016) | rot(90,0,90)'
lines.append(f'fins = {fin} | add({fin} | move(0,0,{-ZC}) | rot(0,120,0) | move(0,0,{ZC})) | add({fin} | move(0,0,{-ZC}) | rot(0,-120,0) | move(0,0,{ZC})) | {GD}')
string = catmull([(0, -1.09, ZC), (0, -1.16, ZC - 0.06), (0, -1.18, ZC - 0.16), (0, -1.15, ZC - 0.24)], 2)
lines.append(f'pull = tube({P3(string)}, r=0.012,segs=6) | add(cone(0.035,0.012,0.08) | move(0,-1.15,{ZC-0.30:.3f})) | {GD}')
lines.append(wheels('w', WR, WW, WX, WY, WZ, TY, M('paint_pop_pink', 0.35)).strip())
lines.append(seat(CR, NV).strip())
lines.append(column(GD).strip())
lines.append(f'steer = torus(0.115,0.02,segs=16) | {steer_place()} | {GD}')
lines.append(f'steer_dial = cyl(0.108,0.016,segs=20) | {steer_place()} | {CR}')
lines.append(f'steer_hands = box(0.014,0.085,0.008) | move(0,0.04,0.011) | add(box(0.06,0.014,0.008) | move(0.028,0,0.011)) | add(cyl(0.014,0.012,segs=8) | move(0,0,0.012)) | {steer_place()} | {BK}')
run('popper', '\n'.join(lines) + '\n')
