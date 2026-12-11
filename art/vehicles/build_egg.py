"""Easter Bunny's giant egg (Easter), batch 41. python3 -I build_egg.py [-v]
A painted Easter egg lying pointy end forward, top cracked off in a zigzag; lilac and yellow bands, pink dots; a nest of paper grass with three little eggs at the back; daisy steering wheel."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vkit import *
# ---------------- CONFIG ----------------
# revolve profile (radius, t): t is distance forward; round end at the back, pointy end forward
PROF = [(0,-0.85),(0.25,-0.80),(0.38,-0.68),(0.46,-0.50),(0.50,-0.28),(0.50,-0.05),(0.48,0.20),(0.43,0.45),(0.35,0.65),(0.24,0.82),(0.12,0.93),(0,0.98)]
# height squash and centre height
SQ = 0.85; ZC = -0.04
# crack line: low and high z of the zigzag, tooth length along y
CRACK = (0.12, 0.21, 0.11)
# painted bands: t, width, material
BANDS = [(-0.42,0.09,'paint_egg_lilac'),(-0.30,0.03,'paint_egg_yellow'),(0.66,0.07,'paint_egg_yellow'),(0.76,0.03,'paint_egg_lilac')]
# pink dots on each side: t positions and height offsets
DOTS = [(-0.12,0.0),(0.08,-0.10),(0.28,0.02),(0.04,0.13)]
# wheels: radius, width, x, y (rear, front), centre z
WR = 0.14; WW = 0.09; WX = 0.45; WY = (0.45, -0.55); WZ = -0.33
# ---------------- end CONFIG ----------------
MI = M('paint_egg_mint', 0.3); LI = M('paint_egg_lilac', 0.3); YE = M('paint_egg_yellow', 0.3); PI_ = M('paint_egg_pink', 0.3); GR = M('paint_egg_grass', 0.4); WT = M('paint_egg_white', 0.35)
c = COCKPIT
def r_at(t):
    for (r0, t0), (r1, t1) in zip(PROF, PROF[1:]):
        if t0 <= t <= t1: return r0 + (r1-r0)*(t-t0)/(t1-t0)
    return 0
place = f'rot(90,0,0) | scale(1,1,{SQ}) | move(0,0,{ZC})'
def rp(k): return P2([(r*k, t) for r, t in PROF])
lo, hi, tooth = CRACK
zig = [(-1.2, 1.2)]
y = -1.1; k = 0
while y <= 1.1:
    zig.append((y, lo if k % 2 == 0 else hi)); y += tooth; k += 1
zig.append((1.2, 1.2))
crack = f'extrude2d({P2(zig)}, -0.8, 0.8) | rot(90,0,90)'
cav = f"box({2*(c['hw']-0.01)},{c['y1']-c['y0']},1.2) | move(0,{(c['y0']+c['y1'])/2},{c['floor']+0.6})"
lines = [f'shell = revolve({rp(1)}, segs=32) | {place} | cut({crack}) | cut({cav}) | {MI}']
bm = {}
for t, w, m in BANDS:
    bm.setdefault(m, []).append(f'revolve({rp(1.012)}, segs=32) | {place} | intersect(box(1.2,{w},1.2) | move(0,{-t},0)) | cut({crack}) | cut({cav})')
for m, parts in bm.items():
    lines.append(f'band_{m[10:]} = ' + parts[0] + ''.join(f' | add({p})' for p in parts[1:]) + f' | {M(m, 0.3)}')
dots = []
for t, dz in DOTS:
    x = r_at(t) * math.sqrt(max(0.0, 1 - (dz/(r_at(t)*SQ))**2)) - 0.004
    dots.append((x, -t, ZC + dz))
lines.append('dots = ' + ' | '.join([f'cyl(0.04,0.02,segs=10,axis=x) | move({dots[0][0]:.3f},{dots[0][1]:.3f},{dots[0][2]:.3f})'] + [f'add(cyl(0.04,0.02,segs=10,axis=x), at=({x:.3f},{y_:.3f},{z:.3f}))' for x, y_, z in dots[1:]]) + f' | mirror(x) | {PI_}')
grass = [(-0.32, 0.0)] + [(-0.32 + 0.04*i, 0.14 if i % 2 else 0.05) for i in range(1, 16)] + [(0.32, 0.0)]
lines.append(f'grass = extrude2d({P2(grass)}, -0.14, 0.14) | rot(90,0,0) | move(0,0.58,0.12) | {GR}')
lines.append(f'nest_eggs = sphere(0.06,segs=4) | scale(0.85,0.85,1.15) | move(-0.15,0.57,0.24) | add(sphere(0.06,segs=4) | scale(0.85,0.85,1.15) | move(0.15,0.57,0.24)) | {PI_}')
lines.append(f'nest_egg_c = sphere(0.065,segs=4) | scale(0.85,0.85,1.15) | move(0,0.62,0.27) | {LI}')
lines.append(wheels('w', WR, WW, WX, WY, WZ, LI, YE).strip())
lines.append(seat(YE, MI).strip())
lines.append(column(WT).strip())
lines.append(f'steer = torus(0.115,0.02,segs=16) | add(cyl(0.035,0.025,segs=10)) | {steer_place()} | {YE}')
pet = ' | '.join([f'sphere(0.03,segs=4) | scale(1.9,0.75,0.4) | move(0.065,0,0) | rot(0,0,{a})' if i == 0 else f'add(sphere(0.03,segs=4) | scale(1.9,0.75,0.4) | move(0.065,0,0) | rot(0,0,{a}))' for i, a in enumerate(range(0, 360, 60))])
lines.append(f'steer_petals = {pet} | {steer_place()} | {WT}')
run('egg', '\n'.join(lines) + '\n')
