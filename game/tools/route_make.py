# b63 design helper (never judges; the gate does): a route spec (tools/routes/<id>.json: waypoints A, B, Bjoin, pinches,
# startlock) -> tracks.js entry via tools/route_plan.py, tools/track_fit.py --cd, then a polish loop that nudges control
# points from the gate's own messages (bends, kinks, start straight, pinch distance, props on the fillet).
# Usage (from game/): python3 -I tools/route_make.py tools/routes/<id>.json [--png out.png] [--polish-only]; env POLISH=rounds, FITLO
# Writes /tmp/t.json and /tmp/t1.json.
import sys, os, json, re, subprocess, math
spec = json.load(open(sys.argv[1])); tid = spec['id']; G = str(spec.get('glass', 3.0))
def sh(cmd, env=None):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True, env={**os.environ, **(env or {})}); return r.stdout + r.stderr
def put(key, text):
    s = open('tracks.js').read(); i = s.index(f"id: '{tid}'"); j = s.index('\n  },', i); blk = s[i:j]
    lines = blk.split('\n'); k = [n for n, l in enumerate(lines) if l.strip().startswith(key + ':')]
    new = f'    {key}: {text},'
    if k: lines[k[0]] = new
    else: z = [n for n, l in enumerate(lines) if l.strip().startswith('zones:')][0]; lines.insert(z + 1, new)
    open('tracks.js', 'w').write(s[:i] + '\n'.join(lines) + s[j:])
js = lambda o: json.dumps(o).replace('"', "'").replace("':", "':")
def obj(o): return '[' + ', '.join('{ ' + ', '.join(f"{k}: {json.dumps(v) if not isinstance(v, str) else repr(v)}" for k, v in d.items()) + ' }' for d in o) + ']'
if '--polish-only' not in sys.argv:
    put('zones', obj(spec.get('zones', [])))
    put('pinches', obj(spec.get('pinches', [])))
    sh('node tests/track_sample.mjs /tmp/t.json')
    def plan(wps, lay):
        env = {'LAY': lay, 'NOZONE': '1' if spec.get('nozone', True) else ''}
        if spec.get('smooth'): env['SMOOTH'] = str(spec['smooth'])
        env['STARTLOCK'] = str(spec.get('startlock', 0.42))
        out = sh(f"python3 -I tools/route_plan.py /tmp/t.json {tid} '{json.dumps(wps)}' {G}", env)
        lines = out.strip().split('\n')
        for l in lines[:-1]: print(f'  plan {lay}:', l)
        try: return json.loads(lines[-1])
        except Exception: print(out); sys.exit(1)
    A = plan(spec['A'], 'A')
    d = lambda p, q: math.hypot(p[0] - q[0], p[1] - q[1])
    if 'B' in spec:
        Bw = spec['B']; B = plan(Bw, 'B')
        J1, J2 = spec['Bjoin']
        fa = min(range(len(A)), key=lambda i: d(A[i], J1)); ta = min(range(len(A)), key=lambda i: d(A[i], J2))
        fb = min(range(len(B)), key=lambda i: d(B[i], J1)); tb = min(range(len(B)), key=lambda i: d(B[i], J2))
        if not (fa < ta and fb < tb): print('join order bad', fa, ta, fb, tb); sys.exit(1)
        pts = B[fb + 1:tb]; Bd = {'from': fa, 'to': ta, 'pts': pts}
    else: Bd = None
    put('A', json.dumps(A).replace('],[', '], ['))
    if Bd: put('B', '{ from: %d, to: %d, pts: %s }' % (Bd['from'], Bd['to'], json.dumps(Bd['pts']).replace('],[', '], [')))
    for k in ('width', 'rails', 'hazardLevel', 'rank', 'grip'):
        if k in spec:
            s = open('tracks.js').read(); i = s.index(f"id: '{tid}'"); e = s.index('\n', i)
            line = re.sub(rf'{k}: [0-9.]+', f'{k}: {spec[k]}', s[i:e]); open('tracks.js', 'w').write(s[:i] + line + s[e:])
    sh('node tests/track_sample.mjs /tmp/t.json')
    if spec.get('fit', True): print('  ' + sh(f'python3 -I tools/track_fit.py /tmp/t.json {tid} --cd --write').strip()); sh('node tests/track_sample.mjs /tmp/t.json')
    out = sh('python3 -I tests/track_check.py /tmp/t.json')
    for l in out.split('\n'):
        if l.startswith('FAIL') and (f'{tid}/' in l or 'difficulty' in l): print(' ', l)
        if l.startswith('summary'): print('  ' + [p for p in l.split(' | ') if f' {tid} ' in p][0])
        if l.startswith('track check'): print(' ', l)
    if '--png' in sys.argv: print(sh(f"ROUTE=1 python3 -I tools/route_view.py /tmp/t.json {tid} {sys.argv[sys.argv.index('--png') + 1]}", {'ROUTE': '1'}).strip())


# ---- polish: local fixes from the gate's own messages (bends, kinks, pinch distance), up to POLISH rounds ----
import numpy as np, ast
def read_track():
    s = open('tracks.js').read(); i = s.index(f"id: '{tid}'"); j = s.index('\n  },', i); blk = s[i:j]
    a = re.search(r'\n    A: (\[\[.*?\]\]),', blk).group(1); b = re.search(r'\n    B: \{ from: (\d+), to: (\d+), pts: (\[\[.*?\]\]) \},', blk)
    return json.loads(a), {'from': int(b.group(1)), 'to': int(b.group(2)), 'pts': json.loads(b.group(3))}
def write_track(A, B):
    put('A', json.dumps([[round(p[0], 3), round(p[1], 3), p[2]] for p in A]).replace('],[', '], ['))
    put('B', '{ from: %d, to: %d, pts: %s }' % (B['from'], B['to'], json.dumps([[round(p[0], 3), round(p[1], 3), p[2]] for p in B['pts']]).replace('],[', '], [')))
def locate(lay, k, A, B):  # control point k of a layout -> (list, index)
    if lay == 'A': return A, k % len(A)
    f, t = B['from'], B['to']; n = f + 1 + len(B['pts']) + len(A) - t; k %= n
    if k <= f: return A, k
    if k <= f + len(B['pts']): return B['pts'], k - f - 1
    return A, t + k - f - 1 - len(B['pts'])
rounds = int(os.environ.get('POLISH', '10'))
def gate():
    sh('node tests/track_sample.mjs /tmp/t.json')
    d = json.load(open('/tmp/t.json')); d['tracks'] = [t for t in d['tracks'] if t['id'] == tid]; json.dump(d, open('/tmp/t1.json', 'w'))
    out = sh('python3 -I tests/track_check.py /tmp/t1.json')
    fl = [l for l in out.split('\n') if l.startswith('FAIL') and f'{tid}/' in l]
    score = 0.0
    for l in fl:
        m = re.search(r'R ([0-9.]+) u', l); k = re.search(r'kink ([0-9.]+) deg', l); o = re.search(r'(\d+) samples', l)
        score += 1 + (max(0, 0.09 - float(m.group(1))) * 50 if m and 'bend' in l else 0) + (max(0, 0.6 - float(m.group(1))) * 10 if m and 'start straight' in l else 0) + (float(k.group(1)) / 50 if k else 0) + (int(o.group(1)) / 50 if o else 0)
    return fl, score
def acts_of(fl):
    acts = []
    for l in fl:
        m = re.search(rf'{tid}/(\w) (?:smooth kink|tightest bend) .* near point (\d+)', l)
        if m: acts += [('bend', m.group(1), int(m.group(2)) + o) for o in (0, -1, 1, -2, 2)]
        if re.search(rf'{tid}/\w start straight', l): acts.append(('start', 'A', 0))
        m = re.search(rf'{tid}/(\w) props clear', l)
        if m:
            for u in re.findall(r'\[([-0-9.]+), ([-0-9.]+)\]', l): acts.append(('pin', m.group(1), (float(u[0]), float(u[1])), 'open'))
        m = re.search(rf'{tid}/(\w) pinch ([-0-9.]+),([-0-9.]+) (open|real)', l)
        if m: acts.append(('pin', m.group(1), (float(m.group(2)), float(m.group(3))), m.group(4)))
    return acts
def apply(a, A, B, f):
    if a[0] == 'start':  # put the control points round the start on one straight line (k each side, k from f)
        k = {1.0: 2, 0.5: 1, 2.0: 3, 0.25: 1, 3.0: 4}[f]; n = len(A)
        idx = [(-j) % n for j in range(k, 0, -1)] + list(range(0, k + 1))
        P = np.array([A[i][:2] for i in idx]); c = P.mean(0); u = np.linalg.svd(P - c)[2][0]
        for i in idx:
            p = np.array(A[i][:2]); q = c + u * np.dot(p - c, u); A[i] = [float(q[0]), float(q[1]), A[i][2]]
        return
    if a[0] == 'bend':
        lay, k = a[1], a[2]
        for kk in (k - 1, k, k + 1):
            L, i = locate(lay, kk, A, B); Lp, ip = locate(lay, kk - 1, A, B); Ln, inx = locate(lay, kk + 1, A, B)
            if L is A and (i <= 2 or i >= len(A) - 2): continue
            p, q, r = Lp[ip], L[i], Ln[inx]
            L[i] = [q[0] + f * (0.25 * (p[0] + r[0]) - 0.5 * q[0]), q[1] + f * (0.25 * (p[1] + r[1]) - 0.5 * q[1]), q[2]]
    else:
        lay, (px, pz), kind = a[1], a[2], a[3]
        cands = [(math.hypot(p[0] - px, p[1] - pz), i, lst) for lst in ([A] if lay == 'A' else [A, B['pts']]) for i, p in enumerate(lst) if not (lst is A and (i <= 2 or i >= len(A) - 2))]
        sgn = 1 if kind == 'open' else -1   # open: step up the clearance field; real: down it
        for d0, i, lst in sorted(cands, key=lambda c: c[0])[:3 if f <= 1 else 2]:
            p = lst[i]; e = 0.01
            gx = clear_at(p[0] + e, p[1]) - clear_at(p[0] - e, p[1]); gz = clear_at(p[0], p[1] + e) - clear_at(p[0], p[1] - e); n = math.hypot(gx, gz) or 1
            lst[i] = [p[0] + sgn * 0.006 * f * gx / n, p[1] + sgn * 0.006 * f * gz / n, p[2]]
import copy
_ns = {'__name__': 'mk', 'sys': sys, '__file__': 'tests/track_check.py'}
_sv = sys.argv; sys.argv = [sys.argv[0], '/tmp/t.json']; _src = open('tests/track_check.py').read(); exec(_src[:_src.index('MAPS = prop_maps()')], _ns); sys.argv = _sv
_top, _low = _ns['prop_maps']()[tid]; _C = _ns['C']; _U = _C['unit']
import cv2
_DT = cv2.distanceTransform(1 - ((_top > _C['propMinH']) & (_low < _C['kartClear'])).astype(np.uint8), cv2.DIST_L2, 5)
def clear_at(x, z):  # mm from a solid prop at unit point (x, z)
    i, j = int(z * _U * 1000 + 230), int(x * _U * 1000 + 230)
    return float(_DT[min(max(i, 0), 459), min(max(j, 0), 459)])
fl, best = gate()
for rnd in range(rounds):
    acts = acts_of(fl); improved = False
    if not acts: break
    for a in acts:
        for f in (1.0, 0.5, 2.0, 0.25, 3.0):
            A, B = read_track(); A0, B0 = copy.deepcopy(A), copy.deepcopy(B); apply(a, A, B, f); write_track(A, B)
            fl2, sc = gate()
            if sc < best - 1e-6: best, fl, improved = sc, fl2, True; print(f'  polish {rnd + 1}: {a[0]} {a[1]} x{f} -> {sc:.2f}'); break
            write_track(A0, B0)
        if improved: break
    if not improved: break
sh('node tests/track_sample.mjs /tmp/t.json'); out = sh('python3 -I tests/track_check.py /tmp/t.json')
for l in out.split('\n'):
    if l.startswith('FAIL') and f'{tid}/' in l: print(' after polish', l)
    if l.startswith('summary'): print('  after polish ' + [p for p in l.split(' | ') if f' {tid} ' in p][0])
