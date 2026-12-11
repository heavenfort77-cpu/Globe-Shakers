# Builds the select-scene props (snow globe, shelf, wall) with Forma, then the glTF JSON the game loads.
# Shapes are written here as Forma-Pipe sources (kept in art_src/ for the owner), so every size lives in one place.
# Colours come from the game's CONFIG.props.mats by material name; the ones written here are only for Forma's preview.
# Usage: python3 -I tools/props.py <forma binary>        (run from game/)
# Forma is Z-up (x right, -y toward the camera, z up); the GLB comes out Y-up, so three.js sees x right, y up, +z toward the camera.
import json, math, os, subprocess, sys, base64, struct

FORMA = sys.argv[1]
SRC, OUT = 'art_src', 'assets'
os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)

# ---------------- sizes (must agree with config.js) ----------------
GR, BASE_H, LIFT = 0.28, 0.14, 0.17          # globe radius, base height, dome centre above the base top
SHELF_W, SHELF_D, SHELF_H = 3.26, 0.5, 1.8   # shelf unit width, depth, height (stands on the table, y = 0)
SHELF_Y = (0.98, 0.18)                       # top of each shelf board; 0.8 apart so a track fits above each globe (owner 2026-12-11)
BOARD = 0.05                                 # board thickness

def pts(p): return '[' + ','.join('(' + ','.join(f'{v:.4f}' for v in q) + ')' for q in p) + ']'
def bead(r, segs=8):  # low-poly bead: a lathe of 5 points, about 64 triangles
    return f'revolve({pts([(0, -r), (r * 0.72, -r * 0.7), (r, 0), (r * 0.72, r * 0.7), (0, r)])}, segs={segs})'
def ring(r0, r1, z0, z1, segs=48):  # thin band round the z axis
    return f'revolve({pts([(r0, z0), (r1, z0), (r1, z1), (r0, z1)])}, segs={segs})'

# ---------------- snow globe (one model, shared by all eight; the festival band is coloured per globe) ----------------
dome_c = BASE_H + LIFT
globe = f'''units("m")
base = revolve({pts([(0,0),(0.31,0),(0.313,0.01),(0.303,0.026),(0.286,0.036),(0.279,0.1),(0.291,0.11),(0.291,0.128),(0.273,BASE_H),(0,BASE_H)])}, segs=48) | smooth(angle=40) | mat("wood", color=(0.39,0.24,0.16), roughness=0.45)
band = {ring(0.2785, 0.2855, 0.046, 0.092)} | mat("festival", color=(0.72,0.2,0.24), roughness=0.3)
trim = {ring(0.2905, 0.2955, 0.113, 0.121)} | mat("gold", color=(0.85,0.7,0.42), metallic=0.8, roughness=0.3)
snow = revolve({pts([(0,BASE_H+0.016),(0.1,BASE_H+0.014),(0.18,BASE_H+0.009),(0.224,BASE_H+0.002),(0.224,BASE_H-0.004),(0,BASE_H-0.004)])}, segs=48) | smooth(angle=50) | mat("snow", color=(0.94,0.96,0.99), roughness=0.9)
dome = sphere({GR}) | move(0,0,{dome_c}) | cut(box(1,1,0.4), at=(0,0,{BASE_H - 0.2})) | smooth(angle=60) | mat("glass", color=(0.87,0.94,1.0), roughness=0.05, alpha=0.2)
'''.replace('BASE_H', str(BASE_H))

# ---------------- shelf unit ----------------
W, D, Hh, t = SHELF_W, SHELF_D, SHELF_H, BOARD
fy = -D / 2  # front face (toward the camera)
parts = [f'box({W - 0.12:.3f},{D - 0.03:.3f},{t}) | bevel(all, 0.006) | move(0,0.015,{y - t / 2:.3f})' for y in SHELF_Y]          # boards
parts += [f'box(0.06,{D},{Hh}) | bevel(all, 0.008) | move({s * (W / 2 - 0.03):.3f},0,{Hh / 2:.3f})' for s in (-1, 1)]            # sides
parts += [f'box({W + 0.1:.3f},{D + 0.06:.3f},0.06) | bevel(all, 0.012) | move(0,0,{Hh + 0.03:.3f})']                              # crown
parts += [f'box({W - 0.12:.3f},0.03,0.075) | bevel(all, 0.006) | move(0,{fy + 0.015:.3f},{y - 0.0375:.3f})' for y in SHELF_Y]     # board lips
parts += [f'box({W - 0.12:.3f},0.03,{SHELF_Y[1] - t:.3f}) | move(0,{fy + 0.03:.3f},{(SHELF_Y[1] - t) / 2:.3f})']                  # plinth
shelf = 'units("m")\nshelf = ' + parts[0] + ''.join(f'\n  | add({p})' for p in parts[1:]) + ' | mat("shelf_wood", color=(0.39,0.24,0.16), roughness=0.5)\n'
shelf += f'shelf_back = box({W - 0.12:.3f},0.02,{Hh:.3f}) | move(0,{D / 2 - 0.01:.3f},{Hh / 2:.3f}) | mat("shelf_back", color=(0.3,0.17,0.1), roughness=0.7)\n'
# garland: three swags of beads under the crown's front edge, bulbs at the low points and the hooks
gy, top, sag, n_sw = fy - 0.05, Hh - 0.01, 0.16, 3
seg = W / n_sw; cream, amber, rope, bulbs = [], [], [], []
for k in range(n_sw):
    x0 = -W / 2 + k * seg
    for i in range(23):
        s = i / 22; x = x0 + s * seg; z = top - sag * 4 * s * (1 - s)
        rope.append((x, gy, z))
        if 0 < i < 22 and i != 11: (cream if i % 2 else amber).append((x, gy, z - 0.012))
    bulbs += [(x0 + seg / 2, gy, top - sag - 0.03)]
bulbs += [(-W / 2 + k * seg, gy, top - 0.03) for k in range(n_sw + 1)]
shelf += f'beads_cream = {bead(0.02)} | add({bead(0.02)}, at={pts(cream[1:])}) | move({cream[0][0]:.4f},{cream[0][1]:.4f},{cream[0][2]:.4f}) | smooth(angle=60) | mat("bead_cream", color=(0.92,0.78,0.65))\n'.replace(
    f'at={pts(cream[1:])}) | move({cream[0][0]:.4f},{cream[0][1]:.4f},{cream[0][2]:.4f})', f'at={pts([(p[0]-cream[0][0], p[1]-cream[0][1], p[2]-cream[0][2]) for p in cream[1:]])}) | move({cream[0][0]:.4f},{cream[0][1]:.4f},{cream[0][2]:.4f})')
shelf += f'beads_amber = {bead(0.02)} | add({bead(0.02)}, at={pts([(p[0]-amber[0][0], p[1]-amber[0][1], p[2]-amber[0][2]) for p in amber[1:]])}) | move({amber[0][0]:.4f},{amber[0][1]:.4f},{amber[0][2]:.4f}) | smooth(angle=60) | mat("bead_amber", color=(0.85,0.61,0.42))\n'
# no rope: 1,604 triangles and a draw call for a string nobody sees at play size (frame rate first, owner 2026-12-11)
shelf += f'bulbs = {bead(0.028, 10)} | add({bead(0.028, 10)}, at={pts([(p[0]-bulbs[0][0], p[1]-bulbs[0][1], p[2]-bulbs[0][2]) for p in bulbs[1:]])}) | move({bulbs[0][0]:.4f},{bulbs[0][1]:.4f},{bulbs[0][2]:.4f}) | smooth(angle=60) | mat("bulb", color=(1,0.85,0.6), emissive=(1,0.75,0.45))\n'

# ---------------- wall ----------------
wall = f'''units("m")
wallpaper = box(9, 0.04, 4.2) | move(0,0.02,2.1) | mat("wallpaper", color=(0.75,0.49,0.28), roughness=0.9)
wainscot = box(9, 0.03, 0.62) | move(0,-0.015,0.31) | mat("wainscot", color=(0.59,0.33,0.16), roughness=0.7)
trim = box(9, 0.05, 0.045) | bevel(all, 0.01) | move(0,-0.025,0.64)
  | add(box(9, 0.05, 0.1) | bevel(all, 0.01) | move(0,-0.025,0.05))
  | add(box(1.2, 0.06, 0.07) | move(-2.6,-0.03,0.95)) | add(box(1.2, 0.06, 0.07) | move(-2.6,-0.03,2.25))
  | add(box(0.07, 0.06, 1.37) | move(-3.165,-0.03,1.6)) | add(box(0.07, 0.06, 1.37) | move(-2.035,-0.03,1.6))
  | add(box(1.06, 0.04, 0.035) | move(-2.6,-0.02,1.6)) | add(box(0.035, 0.04, 1.24) | move(-2.6,-0.02,1.6))
  | mat("wood_trim", color=(0.39,0.24,0.16), roughness=0.5)
window = box(1.06, 0.01, 1.24) | move(-2.6,0.005,1.6) | mat("window", color=(0.45,0.45,0.56), emissive=(0.35,0.42,0.7))
'''

# ---------------- build ----------------
def glb_to_json(glb, out):
    b = open(glb, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); binc = b[20 + n + 8:]
    j['buffers'] = [{'byteLength': len(binc), 'uri': 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode()}]
    open(out, 'w').write(json.dumps(j, separators=(',', ':')))

report = {}
for name, src in (('globe', globe), ('shelf', shelf), ('wall', wall)):
    sp = f'{SRC}/{name}.forma'; open(sp, 'w').write(src)
    r = subprocess.run([FORMA, 'eval', '--scene', '--strict', '--critique', '--json', '--out', f'/tmp/{name}.glb', '--render', f'{SRC}/{name}_preview.png', '--size', '512', sp], capture_output=True, text=True)
    if r.returncode: sys.exit(f'{name}: forma exit {r.returncode}\n{r.stdout[-800:]}\n{r.stderr[-800:]}')
    o = json.loads(r.stdout)
    report[name] = {k: {'tris': v['tris'], 'watertight': v['watertight']} for k, v in o['parts'].items()}
    report[name]['_lint'] = [w for w in o.get('warnings', [])] + [l for l in o.get('lint', [])] if isinstance(o.get('lint', []), list) else o.get('lint')
    glb_to_json(f'/tmp/{name}.glb', f'{OUT}/{name}.json')
    report[name]['_bytes'] = os.path.getsize(f'{OUT}/{name}.json')
print(json.dumps(report))
