"""Batch checks for every vehicle: build (Forma), merge by material (bpy), seat fit with its rider.
python3 -I check_all.py [name ...]   prints one PASS/FAIL line per check and a coverage count."""
import subprocess, sys, re, os
HERE = os.path.dirname(os.path.abspath(__file__))
# vehicle -> rider (GDD section 6 home pairs)
PAIRS = {'sleigh': 'santa', 'tincar': 'elf', 'skate': 'frost', 'popper': 'time', 'dragonboat': 'lion', 'chocbox': 'cupid', 'egg': 'bunny', 'cauldron': 'jack'}
names = sys.argv[1:] or list(PAIRS)
ok = n = 0
def sh(*a):
    return subprocess.run([sys.executable, '-I', *a], capture_output=True, text=True, cwd=HERE).stdout
for v in names:
    out = sh(f'build_{v}.py')
    m = re.search(r'TRIANGLES (\d+) (PASS|FAIL)', out); w = 'WATERTIGHT PASS' in out
    tri = int(m.group(1)) if m else -1
    fin = sh('vehicle_finish.py', f'out/{v}_raw.glb', f'out/{v}.glb', str(tri))
    mm = re.search(r'"meshes": (\d+)', fin); match = 'TRIANGLES_MATCH PASS' in fin
    fit = sh('seat_fit.py', f'../riders/out/{PAIRS[v]}.glb', f'out/{v}_raw.glb')
    fl = [l for l in fit.splitlines() if l.startswith('FAIL')]; fitok = 'SEAT_FIT PASS' in fit
    res = [('budget', bool(m) and m.group(2) == 'PASS'), ('watertight', w), ('merge', match), ('fit', fitok)]
    for k, r in res: n += 1; ok += r
    print(f"{v:10s} tris {tri:5d} meshes {mm.group(1) if mm else '?':>2s} " + ' '.join(f"{k} {'PASS' if r else 'FAIL'}" for k, r in res))
    for l in fl: print('   ', l)
print(f'CHECKS {ok} of {n} PASS')
