# Builds the scene inside each of the eight snow globes (GDD section 7, layout A) with Forma, for the select shelf.
# No road or kerb here (owner, 2026-12-11): the track shows only just before the race starts.
# Every part is named "<globe id>__<material>"; the game merges each globe's parts into ONE mesh with vertex colours (one draw call).
# Usage: python3 -I tools/interiors.py <forma binary>        (run from game/)
# Forma is Z-up; -y faces the camera on the shelf. Units: metres. Globe floor radius 0.222, base top z = 0.14.
import json, math, os, subprocess, sys, base64, struct

FORMA = sys.argv[1]
BASE_H, FLOOR_R = 0.14, 0.222

# ---------------- palette: colour per material name (from the Felt study ramps and the approved reference) ----------------
PAL = {
    'pine': '#4FA374', 'pine_dark': '#2F7A58', 'snow': '#FFFFFF', 'trunk': '#7F4A34',
    'wall_cream': '#F7E0CF', 'roof_red': '#A40D26', 'glow': '#FFC878', 'door': '#5A3030',
    'train_red': '#D23A44', 'train_black': '#2A2A36', 'gold': '#D9B26A',
    'wood': '#A9704E', 'belt': '#3A3A48', 'gift_red': '#D23A44', 'gift_green': '#3F9A5A', 'gift_blue': '#5C9BEB', 'ribbon': '#F2D36B',
    'ice': '#DFF0FF', 'ice_deep': '#9CCCFF', 'ice_dark': '#5C8FD0',
    'tower': '#C9B68A', 'clock': '#FFF3E6', 'clock_hand': '#2A2A36', 'tile_pink': '#E06FD0', 'tile_blue': '#5C9BEB', 'tile_gold': '#F2D36B', 'lamp': '#3A3A48',
    'lantern': '#E0302A', 'lny_gold': '#F2C14E', 'pagoda': '#8A2A20',
    'shop_pink': '#F2A9C6', 'hedge': '#3F8A4F', 'rose': '#D23A44', 'candy': '#E0305A', 'candy_white': '#FFF3E6',
    'grass': '#8CCB6E', 'egg_yellow': '#F6D36B', 'egg_blue': '#A6C8FF', 'egg_pink': '#F2A9C6', 'egg_lilac': '#C9A6E6', 'flower': '#F6D36B', 'fence': '#F7F2EC', 'basket': '#B98A55',
    'grave': '#8A8A96', 'haunted': '#3A3046', 'haunted_roof': '#241C30', 'pumpkin': '#FF8A1E', 'stem': '#2F7A58', 'bare': '#4A3A30', 'win_orange': '#FFB347',
}

def floor_z(x, y):  # top of the snow mound at (x, y): matches the mound profile in props.py
    r = math.hypot(x, y); prof = [(0, 0.016), (0.1, 0.014), (0.18, 0.009), (0.224, 0.002)]
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if r <= r1: return BASE_H + z0 + (z1 - z0) * (r - r0) / (r1 - r0)
    return BASE_H + 0.002
def P(p): return '[' + ','.join('(' + ','.join(f'{v:.4f}' for v in q) + ')' for q in p) + ']'

# ---------------- low-poly builders: each returns (material, Forma expression), bottom at the floor unless lifted ----------------
def box(m, sx, sy, sz, x, y, lift=0.0, rz=0.0): return (m, f'box({sx:.4f},{sy:.4f},{sz:.4f}) | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift + sz / 2:.4f})')
def cyl(m, r, h, x, y, lift=0.0, segs=8): return (m, f'revolve({P([(0, 0), (r, 0), (r, h), (0, h)])}, segs={segs}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')
def cone(m, r, h, x, y, lift=0.0, segs=8): return (m, f'revolve({P([(0, 0), (r, 0), (0, h)])}, segs={segs}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')
def ball(m, r, x, y, lift=0.0, sz=1.0, segs=8):
    return (m, f'revolve({P([(0, 0), (r * .72, r * .3 * sz), (r, r * sz), (r * .72, r * 1.7 * sz), (0, 2 * r * sz)])}, segs={segs}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')
def roof(m, w, d, h, x, y, lift, rz=0.0):  # pitched roof prism, ridge along x
    return (m, f'extrude2d({P([(-w / 2, 0), (w / 2, 0), (0, h)])}, 0, {d:.4f}) | rot(90,0,0) | move(0,{d / 2:.4f},0) | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')

def pine(x, y, s=1.0, snow=True):  # felt pine in the reference: three tiers with white snow tops, brown trunk
    out = [cyl('trunk', 0.008 * s, 0.02 * s, x, y)]
    for k, (r, z) in enumerate(((0.034, 0.016), (0.027, 0.042), (0.019, 0.066))):
        out.append(cone('pine', r * s, 0.036 * s, x, y, z * s))
        if snow: out.append(cone('snow', r * s * 0.55, 0.016 * s, x, y, (z + 0.022) * s))
    return out
def house(x, y, w, d, h, rz, wall='wall_cream', rf='roof_red', snow=True):
    out = [box(wall, w, d, h, x, y, rz=rz), roof(rf, w * 1.15, d * 1.1, h * 0.55, x, y, h, rz)]
    if snow: out.append(roof('snow', w * 0.9, d * 1.12, h * 0.25, x, y, h + h * 0.33, rz))
    fx, fy = x - math.sin(math.radians(rz)) * 0, y - d / 2 - 0.001
    out.append(box('glow', w * 0.22, 0.004, h * 0.3, x - w * 0.22, fy, h * 0.4, rz)); out.append(box('door', w * 0.18, 0.004, h * 0.45, x + w * 0.2, fy, 0, rz))
    return out
def ring_of(fn, n, r, a0=0.0, skip=()):
    out = []
    for k in range(n):
        if k in skip: continue
        a = math.radians(a0 + 360 * k / n); out += fn(math.cos(a) * r, math.sin(a) * r, k)
    return out

# ---------------- the eight globes (front of the shelf is -y) ----------------
G = {}
# 1 Christmas village: market street of three houses, a big pine, snowy pines round the rim, the toy train waiting at its crossing
G['village'] = (house(-0.06, 0.04, 0.07, 0.05, 0.05, 0) + house(0.05, 0.06, 0.06, 0.05, 0.06, -10) + house(0.005, -0.03, 0.055, 0.045, 0.04, 5)
    + pine(-0.005, 0.11, 1.3) + ring_of(lambda x, y, k: pine(x, y, 0.8 + 0.15 * (k % 2)), 9, 0.19, 15, skip=(6,))
    + [box('train_red', 0.05, 0.026, 0.03, 0.09, -0.13, 0.008, 30), cyl('train_black', 0.012, 0.03, 0.105, -0.12, 0.03),
       box('train_black', 0.06, 0.03, 0.008, 0.09, -0.13, 0, 30), box('gold', 0.03, 0.022, 0.024, 0.05, -0.155, 0.006, 30)])
# 2 Toy workshop: the workshop with a red roof and chimney, a conveyor belt carrying gifts, gift piles at the rim
G['workshop'] = (house(0, 0.06, 0.12, 0.08, 0.07, 0, wall='wood', snow=True) + [box('door', 0.02, 0.03, 0.05, 0.04, 0.09, 0.07)]
    + [box('belt', 0.2, 0.035, 0.012, 0, -0.06, 0.006)] + [cyl('train_black', 0.007, 0.006, x, -0.06, 0, 6) for x in (-0.09, -0.03, 0.03, 0.09)]
    + [box(c, 0.025, 0.025, 0.022, x, -0.06, 0.018) for c, x in (('gift_red', -0.07), ('gift_blue', 0.0), ('gift_green', 0.07))]
    + [box('ribbon', 0.027, 0.006, 0.023, x, -0.06, 0.018) for x in (-0.07, 0.0, 0.07)]
    + ring_of(lambda x, y, k: [box(('gift_red', 'gift_green', 'gift_blue')[k % 3], 0.028, 0.028, 0.026, x, y, 0, k * 20),
                              box(('gift_blue', 'gift_red', 'gift_green')[k % 3], 0.02, 0.02, 0.018, x, y, 0.026, k * 33)], 7, 0.185, 100, skip=(4,))
    + ring_of(lambda x, y, k: pine(x, y, 0.75), 4, 0.19, -30, skip=(3,)))
# 3 Ice palace: a keep with four towers and ice cones, crystal spikes and frosty pines round the rim
G['ice'] = ([cyl('ice', 0.05, 0.09, 0, 0.04, 0, 10), cone('ice_deep', 0.056, 0.07, 0, 0.04, 0.09, 10), box('ice_dark', 0.03, 0.004, 0.045, 0, -0.012, 0)]
    + sum(([cyl('ice', 0.018, 0.12, x, y, 0, 8), cone('ice_deep', 0.024, 0.06, x, y, 0.12, 8)] for x, y in ((-0.06, 0.0), (0.06, 0.0), (-0.05, 0.09), (0.05, 0.09))), [])
    + ring_of(lambda x, y, k: [cone(('ice', 'ice_deep')[k % 2], 0.012, 0.05 + 0.02 * (k % 3), x, y, 0, 5)], 12, 0.19, 0)
    + ring_of(lambda x, y, k: pine(x, y, 0.7), 3, 0.15, 200))
# 4 New Year's Eve: clock tower at midnight on a tiled dance floor, lamp posts and party poppers round the rim
G['nye'] = ([box(('tile_pink', 'tile_blue', 'tile_gold')[(i + j) % 3], 0.036, 0.036, 0.004, -0.08 + i * 0.04, -0.1 + j * 0.04) for i in range(5) for j in range(3)]
    + [box('tower', 0.06, 0.06, 0.16, 0, 0.08), cone('gold', 0.05, 0.06, 0, 0.08, 0.16, 4), cyl('clock', 0.022, 0.004, 0, 0.049, 0.12, 12)]
    + [box('clock_hand', 0.003, 0.002, 0.018, 0, 0.046, 0.13)]
    + ring_of(lambda x, y, k: [cyl('lamp', 0.004, 0.07, x, y, 0, 6), ball('glow', 0.01, x, y, 0.07)], 6, 0.19, 30, skip=(4,))
    + ring_of(lambda x, y, k: [cone(('tile_pink', 'tile_gold')[k % 2], 0.012, 0.04, x, y, 0, 6)], 6, 0.2, 0))
# 5 Lunar New Year: a red gate, lanterns on posts, the dragon arching over the street
G['lny'] = ([box('pagoda', 0.014, 0.014, 0.1, -0.05, 0.08), box('pagoda', 0.014, 0.014, 0.1, 0.05, 0.08), box('pagoda', 0.13, 0.02, 0.012, 0, 0.08, 0.09),
             roof('roof_red', 0.15, 0.04, 0.025, 0, 0.08, 0.102), box('lny_gold', 0.04, 0.004, 0.02, 0, 0.069, 0.07)]
    + ring_of(lambda x, y, k: [cyl('pagoda', 0.004, 0.08, x, y, 0, 6), ball('lantern', 0.016, x, y, 0.06, 1.2), cyl('lny_gold', 0.007, 0.006, x, y, 0.095, 6)], 7, 0.19, 10, skip=(5,))
    + [ball(('lantern', 'lny_gold')[k % 2], 0.017 - 0.001 * k, -0.11 + 0.032 * k, -0.06, 0.02 + 0.07 * math.sin(math.pi * k / 7)) for k in range(8)]
    + [box('lantern', 0.03, 0.022, 0.024, 0.13, -0.06, 0.03), box('lny_gold', 0.032, 0.004, 0.01, 0.13, -0.072, 0.045)])
# 6 Valentine's: the candy shop with a heart sign, a rose maze of hedges, giant candy hearts
def heart(m, s, x, y, lift=0.0): return [ball(m, 0.016 * s, x - 0.011 * s, y, lift + 0.012 * s), ball(m, 0.016 * s, x + 0.011 * s, y, lift + 0.012 * s), (m, f'revolve({P([(0, 0), (0.024 * s, 0.03 * s), (0, 0.03 * s)])}, segs=4) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')]
G['valentine'] = (house(0, 0.07, 0.11, 0.07, 0.07, 0, wall='shop_pink', rf='candy', snow=False) + heart('candy', 1.0, 0, 0.033, 0.075)
    + ring_of(lambda x, y, k: [box('hedge', 0.06, 0.018, 0.04, x, y, 0, math.degrees(math.atan2(y, x)) + 90)] + [ball('rose', 0.006, x + dx, y + dy, 0.036) for dx, dy in ((-0.015, 0), (0.012, 0.004))], 8, 0.19, 22, skip=(6,))
    + heart('candy_white', 1.4, -0.08, -0.07, 0.0) + heart('candy', 1.2, 0.09, -0.06, 0.0))
# 7 Easter: a spring meadow with grassy hills, pastel eggs, flowers, a basket and a little fence
G['easter'] = ([ball('grass', 0.06, -0.05, 0.07, -0.03, 0.6), ball('grass', 0.05, 0.06, 0.08, -0.025, 0.55), ball('grass', 0.04, 0.0, -0.02, -0.02, 0.5)]
    + [ball(c, 0.014, x, y, 0, 1.3) for c, x, y in (('egg_yellow', -0.09, -0.08), ('egg_blue', 0.08, -0.09), ('egg_pink', 0.02, 0.12), ('egg_lilac', -0.12, 0.05), ('egg_blue', 0.12, 0.04))]
    + ring_of(lambda x, y, k: [cyl('pine_dark', 0.002, 0.03, x, y, 0, 4), ball('flower', 0.008, x, y, 0.03)], 10, 0.2, 5, skip=(7,))
    + [cyl('basket', 0.025, 0.025, 0.0, -0.1, 0, 10), ball('egg_pink', 0.01, -0.008, -0.1, 0.02, 1.3), ball('egg_yellow', 0.01, 0.009, -0.098, 0.02, 1.3)]
    + [box('fence', 0.05, 0.006, 0.025, x, 0.16, 0, 0) for x in (-0.06, 0.0, 0.06)])
# 8 Halloween: the haunted house with glowing windows, gravestones, pumpkins and bare trees
def bare(x, y, s=1.0): return [cyl('bare', 0.007 * s, 0.11 * s, x, y, 0, 6), box('bare', 0.05 * s, 0.006, 0.006, x + 0.012 * s, y, 0.08 * s, 30), box('bare', 0.04 * s, 0.006, 0.006, x - 0.01 * s, y, 0.06 * s, -35)]
G['halloween'] = ([box('haunted', 0.08, 0.07, 0.13, 0, 0.07, rz=4), roof('haunted_roof', 0.1, 0.08, 0.06, 0, 0.07, 0.13, 4), box('haunted', 0.03, 0.03, 0.05, 0.03, 0.07, 0.15)]
    + [box('win_orange', 0.016, 0.004, 0.02, x, 0.034, z) for x, z in ((-0.02, 0.08), (0.02, 0.08), (-0.02, 0.035))]
    + ring_of(lambda x, y, k: [box('grave', 0.026, 0.01, 0.034, x, y, 0, math.degrees(math.atan2(y, x)) + 90 + (k % 3 - 1) * 8), cyl('grave', 0.013, 0.01, x, y, 0.027, 8)], 7, 0.185, 200, skip=(3,))
    + [ball('pumpkin', s, x, y, 0, 0.75) for s, x, y in ((0.02, -0.05, -0.06), (0.015, 0.06, -0.08), (0.012, 0.09, -0.03))] + [cyl('stem', 0.003, 0.012, x, y, h, 4) for x, y, h in ((-0.05, -0.06, 0.03), (0.06, -0.08, 0.022), (0.09, -0.03, 0.018))]
    + bare(-0.15, 0.08, 1.0) + bare(0.15, 0.1, 0.9))

# ---------------- build: one Forma file, parts merged per globe and material ----------------
lines = ['units("m")']
for gid, parts in G.items():
    by = {}
    for m, e in parts: by.setdefault(m, []).append(e)
    for m, es in by.items():
        r, g, b = (int(PAL[m][i:i + 2], 16) / 255 for i in (1, 3, 5))
        lines.append(f'{gid}__{m} = {es[0]}' + ''.join(f' | add({e})' for e in es[1:]) + f' | mat("{m}", color=({r:.3f},{g:.3f},{b:.3f}))')
src = '\n'.join(lines) + '\n'
os.makedirs('art_src', exist_ok=True); open('art_src/interiors.forma', 'w').write(src)
r = subprocess.run([FORMA, 'eval', '--scene', '--no-strict', '--json', '--out', '/tmp/interiors.glb', '--render', 'art_src/interiors_preview.png', '--size', '768', 'art_src/interiors.forma'], capture_output=True, text=True)
if r.returncode: sys.exit(f'forma exit {r.returncode}\n{r.stdout[-1500:]}\n{r.stderr[-1500:]}')
o = json.loads(r.stdout); per = {}
for name, v in o['parts'].items():
    gid = name.split('__')[0]; per.setdefault(gid, [0, 0, 0]); per[gid][0] += v['tris']; per[gid][1] += 1; per[gid][2] += 0 if v['watertight'] else 1
b = open('/tmp/interiors.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); binc = b[20 + n + 8:]
j['buffers'] = [{'byteLength': len(binc), 'uri': 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode()}]
open('assets/interiors.json', 'w').write(json.dumps(j, separators=(',', ':')))
print(json.dumps({'globes': {g: {'tris': v[0], 'parts': v[1], 'not_watertight': v[2]} for g, v in per.items()}, 'bytes': os.path.getsize('assets/interiors.json'), 'ms': o.get('elapsed_ms')}))
