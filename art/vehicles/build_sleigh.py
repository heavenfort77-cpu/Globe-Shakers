"""Santa's sleigh (batch 40): fills the path placeholders in sleigh.tpl.forma, runs Forma, prints part counts.
python3 -I build_sleigh.py   (needs ~/ext/forma/target/release/forma 0.4.5; Forma is a tool only, none of it ships)"""
import math, json, os, subprocess, sys, re
HERE = os.path.dirname(os.path.abspath(__file__))
FORMA = os.path.expanduser('~/ext/forma/target/release/forma')
# ---------------- CONFIG ----------------
# gold rim along the top of each side wall: (y, z) points, Forma frame (-y forward, z up)
RIM = [(0.50,0.31),(0.475,0.405),(0.40,0.455),(0.32,0.435),(0.24,0.325),(0.16,0.205),(0.06,0.155),(-0.30,0.155),(-0.44,0.185),(-0.54,0.265),(-0.62,0.345),(-0.74,0.405),(-0.86,0.405),(-0.94,0.345)]
# swan-neck scroll: centre (y, z), start radius, end radius, turns (radians per step), steps
SCROLL = dict(cy=-0.90, cz=0.30, r0=0.10, r1=0.03, step=0.42, n=15)
# runner centre line control points (y, z): back curl, flat run, long front curl; smoothed by a Catmull-Rom pass
RUNNER = [(0.80,-0.30),(0.76,-0.40),(0.62,-0.44),(0.0,-0.44),(-0.70,-0.44),(-0.92,-0.42),(-1.06,-0.30),(-1.12,-0.14),(-1.08,-0.02),(-0.99,0.00),(-0.95,-0.07),(-1.00,-0.11)]
# bottom edge trim (y, z): back bottom, along the floor, up the front curve
BOTTOM = [(0.50,-0.255),(0.0,-0.255),(-0.54,-0.255),(-0.66,-0.225),(-0.76,-0.125),(-0.84,0.03),(-0.92,0.15)]
# side pinstripe panel: y from, y to, z from, z to, corner radius, stripe width
PANEL = dict(y0=-0.50, y1=0.40, z0=-0.20, z1=0.085, r=0.06, w=0.014)
# points added between runner control points
RUNNER_SUB = 2
# triangle ceiling for one vehicle LOD0 [start, team guess: 8 karts x (rider 8k + vehicle 6k) = 112k]
BUDGET = 6000
# ---------------- end CONFIG ----------------

def catmull(pts, sub):
    out = []
    P = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i-1], P[i], P[i+1], P[i+2]
        for k in range(sub + 1):
            t = k / (sub + 1)
            out.append(tuple(0.5 * (2*p1[j] + (-p0[j]+p2[j])*t + (2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t*t + (-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t**3) for j in (0, 1)))
    out.append(pts[-1])
    return out

def rrect(y0, y1, z0, z1, r, n=4):
    pts = []
    for cy, cz, a0 in ((y1-r, z1-r, 0), (y0+r, z1-r, 90), (y0+r, z0+r, 180), (y1-r, z0+r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90*k/n); pts.append((round(cy + r*math.cos(a), 4), round(cz + r*math.sin(a), 4)))
    return pts

def spiral(c):
    return [(c['cy'] + (c['r0'] - (c['r0']-c['r1'])*i/(c['n']-1)) * math.cos(-i*c['step']),
             c['cz'] + (c['r0'] - (c['r0']-c['r1'])*i/(c['n']-1)) * math.sin(-i*c['step'])) for i in range(c['n'])]

def path(x, pts):
    return '[' + ','.join(f'({x},{y:.4f},{z:.4f})' for y, z in pts) + ']'

sp = spiral(SCROLL); run = catmull(RUNNER, RUNNER_SUB)
src = open(os.path.join(HERE, 'sleigh.tpl.forma')).read()
src = re.sub(r'\{RIM:(-?[\d.]+)\}', lambda m: path(m.group(1), RIM), src)
src = re.sub(r'\{SP:(-?[\d.]+)\}', lambda m: path(m.group(1), sp), src)
src = re.sub(r'\{RUN:(-?[\d.]+)\}', lambda m: path(m.group(1), run), src)
c = PANEL; w = c['w']
src = src.replace('{PANEL_OUT}', str(rrect(c['y0'], c['y1'], c['z0'], c['z1'], c['r'])))
src = src.replace('{PANEL_IN}', str(rrect(c['y0']+w, c['y1']-w, c['z0']+w, c['z1']-w, c['r']-w)))
src = re.sub(r'\{BOT:(-?[\d.]+)\}', lambda m: path(m.group(1), BOTTOM), src)
src = re.sub(r'\{SPEND:(-?[\d.]+)\}', lambda m: f'{m.group(1)},{sp[-1][0]:.4f},{sp[-1][1]:.4f}', src)
open(os.path.join(HERE, 'sleigh.forma'), 'w').write(src)
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
r = subprocess.run([FORMA, 'eval', '--scene', '--strict', '--critique', '--json', '--out', os.path.join(HERE, 'out/sleigh_raw.glb'),
                    '--render', os.path.join(HERE, 'out/sleigh_forma.png'), '--size', '512', os.path.join(HERE, 'sleigh.forma')], capture_output=True, text=True)
try:
    d = json.loads(r.stdout)
except Exception:
    print('FAIL forma', r.stdout[:600], r.stderr[:600]); sys.exit(1)
if not d.get('ok'):
    print('FAIL forma', d.get('error')); sys.exit(1)
tot = 0; bad = []
for k, v in d['parts'].items():
    tot += v['tris']
    if not v['watertight']: bad.append(k)
    print(f"{k:10s} {v['tris']:5d}  min {[round(a,3) for a in v['bbox_min']]}  max {[round(a,3) for a in v['bbox_max']]}")
print('TRIANGLES', tot, 'PASS' if tot <= BUDGET else 'FAIL', 'budget', BUDGET)
print('WATERTIGHT', 'PASS' if not bad else 'FAIL ' + ','.join(bad))
for w in d.get('warnings', []): print('WARN', str(w)[:200])
