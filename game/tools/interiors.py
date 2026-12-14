# Builds the scene inside each of the eight snow globes (GDD section 7, layout A) with Forma, for the select shelf.
# No road or kerb here (owner, 2026-12-11): the track shows only just before the race starts.
# Every part is named "<globe id>__<material>"; the game merges each globe's parts into ONE mesh with vertex colours (one draw call).
# Usage: python3 -I tools/interiors.py <forma binary>        (run from game/)
# Forma is Z-up; -y faces the camera on the shelf. Units: metres. Globe floor radius 0.222, base top z = 0.14.
import json, math, os, re, subprocess, sys, base64, struct

FORMA = sys.argv[1]
BASE_H, FLOOR_R = 0.14, 0.222

# ---------------- palette: colour per material name (from the Felt study ramps and the approved reference) ----------------
PAL = {
    'pine': '#6BAE7E', 'pine_dark': '#2F7A58', 'snow': '#F1F6FF',  # pine and snow measured from the reference (2026-12-11)
    'trunk': '#7F4A34',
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
def bev(sx, sy, sz):  # rounded edges (owner 2026-12-11): bevel width from the smallest side; parts under 8 mm stay sharp
    t = min(sx, sy, sz); return f' | bevel(all, {min(0.003, 0.15 * t):.4f})' if t >= 0.008 else ''
def box(m, sx, sy, sz, x, y, lift=0.0, rz=0.0): return (m, f'box({sx:.4f},{sy:.4f},{sz:.4f}){bev(sx, sy, sz)} | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift + sz / 2:.4f})')
def cyl(m, r, h, x, y, lift=0.0, segs=8): return (m, f'revolve({P([(0, 0), (r, 0), (r, h), (0, h)])}, segs={segs}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')
def cone(m, r, h, x, y, lift=0.0, segs=8): return (m, f'revolve({P([(0, 0), (r, 0), (0, h)])}, segs={segs}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')
def ball(m, r, x, y, lift=0.0, sz=1.0, segs=8):
    return (m, f'revolve({P([(0, 0), (r * .72, r * .3 * sz), (r, r * sz), (r * .72, r * 1.7 * sz), (0, 2 * r * sz)])}, segs={segs}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')
def roof(m, w, d, h, x, y, lift, rz=0.0):  # pitched roof prism, ridge along x
    return (m, f'extrude2d({P([(-w / 2, 0), (w / 2, 0), (0, h)])}, 0, {d:.4f}){" | bevel(all, 0.002)" if min(w, d, h) >= 0.02 else ""} | rot(90,0,0) | move(0,{d / 2:.4f},0) | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + lift:.4f})')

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
# ---- village, sample v2 (owner 2026-12-11: "look too simple, do one as sample") ----
GLOW = {'glow', 'win_orange', 'star', 'lamp_glow'}  # unlit in the game: one extra draw per globe, no lighting cost
PAL.update({'timber': '#5A3030', 'bauble_red': '#D23A44', 'bauble_gold': '#F2C14E', 'bauble_blue': '#5C9BEB', 'star': '#FFE08A', 'lamp_glow': '#FFD08A',
            'carrot': '#FF8A1E', 'coal': '#2A2A36', 'scarf': '#D23A44', 'awning_red': '#D23A44', 'awning_white': '#FFF6EC', 'rail': '#6E6E78', 'tie': '#7F4A34', 'sled': '#B8323C'})
def rot2(x, y, rz, lx, ly):
    a = math.radians(rz); return x + lx * math.cos(a) - ly * math.sin(a), y + lx * math.sin(a) + ly * math.cos(a)
def boxr(m, sx, sy, sz, x, y, rz, lx, ly, lift): X, Y = rot2(x, y, rz, lx, ly); return box(m, sx, sy, sz, X, Y, lift, rz)
def icicle(x, y, z): return ('snow', f'revolve({P([(0, 0), (0.0035, 0), (0, 0.014)])}, segs=5) | rot(180,0,0) | move({x:.4f},{y:.4f},{z:.4f})')
def pine2(x, y, s=1.0):  # the reference pine: each tier green underneath with thick white snow lying on its top, a snowy tip
    out = [cyl('trunk', 0.008 * s, 0.022 * s, x, y, 0, 8)]
    for r, z in ((0.042, 0.016), (0.035, 0.04), (0.028, 0.062), (0.02, 0.082)):
        out += [cone('pine', r * s, 0.03 * s, x, y, z * s, 12),
                ('snow', f'revolve({P([(0, 0), (r * s * 0.96, 0), (r * s * 0.99, 0.004 * s), (r * s * 0.55, 0.014 * s), (0, 0.021 * s)])}, segs=12) | move({x:.4f},{y:.4f},{floor_z(x, y) + (z + 0.006) * s:.4f})')]
    out.append(cone('snow', 0.007 * s, 0.016 * s, x, y, 0.105 * s, 8))
    return out
def house2(x, y, w, d, h, rz, wall='wall_cream'):
    out = [box(wall, w, d, h, x, y, 0, rz), boxr('timber', w + 0.004, d + 0.004, 0.008, x, y, rz, 0, 0, 0),
           boxr('timber', w + 0.003, d + 0.003, 0.005, x, y, rz, 0, 0, h * 0.55)]
    for sx in (-1, 1):
        for sy in (-1, 1): out.append(boxr('timber', 0.006, 0.006, h, x, y, rz, sx * w / 2, sy * d / 2, 0))
    rh = h * 0.62
    out += [roof('roof_red', w * 1.2, d * 1.22, rh, x, y, h, rz), roof('snow', w * 1.24, d * 1.26, rh * 0.42, x, y, h + rh * 0.6, rz)]
    cx, cy = rot2(x, y, rz, w * 0.25, d * 0.15)
    out += [box('timber', 0.014, 0.014, rh * 0.9, cx, cy, h + rh * 0.35, rz), box('snow', 0.018, 0.018, 0.006, cx, cy, h + rh * 1.25, rz)]
    fy = -d / 2 - 0.002
    for lx in (-w * 0.28, w * 0.28):  # two front windows with frames, glowing
        out += [boxr('timber', 0.019, 0.003, 0.021, x, y, rz, lx, fy, h * 0.3), boxr('glow', 0.014, 0.004, 0.016, x, y, rz, lx, fy - 0.001, h * 0.32),
                boxr('timber', 0.0016, 0.005, 0.016, x, y, rz, lx, fy - 0.0015, h * 0.32), boxr('timber', 0.014, 0.005, 0.0016, x, y, rz, lx, fy - 0.0015, h * 0.32 + 0.0072)]  # window cross
    out += [boxr('door', 0.016, 0.004, h * 0.48, x, y, rz, 0, fy, 0)]
    wx, wy = rot2(x, y, rz, 0, fy - 0.004)
    out += [('pine_dark', f'revolve({P([(0.005, -0.002), (0.008, -0.002), (0.008, 0.002), (0.005, 0.002)])}, segs=8) | rot(90,0,{rz:.1f}) | move({wx:.4f},{wy:.4f},{floor_z(x, y) + h * 0.33:.4f})'),
            boxr('bauble_red', 0.005, 0.003, 0.004, x, y, rz, 0, fy - 0.006, h * 0.27)]
    for k in range(6):  # icicles along the front eave
        X, Y = rot2(x, y, rz, -w * 0.5 + w * (k + 0.5) / 6, -d * 0.61); out.append(icicle(X, Y, floor_z(x, y) + h - 0.001))
    return out
def xmas_tree(x, y, s=1.6):
    out = pine2(x, y, s)
    for k in range(14):
        a = k * 2.4; t = (k % 4); r = (0.034 - 0.006 * t) * s; z = (0.022 + 0.022 * t) * s
        out.append(ball(('bauble_red', 'bauble_gold', 'bauble_blue')[k % 3], 0.0045 * s, x + math.cos(a) * r, y + math.sin(a) * r, z, 1.0, 6))
    out += [('star', f'box({0.016 * s:.4f},{0.004 * s:.4f},{0.016 * s:.4f}) | rot(0,45,0) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.118 * s:.4f})'),
            ('star', f'box({0.016 * s:.4f},{0.004 * s:.4f},{0.016 * s:.4f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.118 * s:.4f})')]
    out += [box(c, 0.014, 0.014, 0.012, x + dx, y + dy, 0, rz) for c, dx, dy, rz in (('gift_red', -0.03, -0.035, 15), ('gift_blue', 0.028, -0.03, -10), ('gift_green', 0.0, -0.045, 30))]
    return out
def lamp(x, y): return [cyl('lamp', 0.0028, 0.075, x, y, 0, 6), box('lamp', 0.012, 0.012, 0.004, x, y, 0.075), ball('lamp_glow', 0.006, x, y, 0.064, 1.0, 6)]
def stall(x, y, rz):
    out = [boxr('wood', 0.06, 0.03, 0.026, x, y, rz, 0, 0, 0)] + [boxr('wood', 0.004, 0.004, 0.06, x, y, rz, sx * 0.028, sy * 0.013, 0) for sx in (-1, 1) for sy in (-1, 1)]
    for k in range(6): out.append(boxr(('awning_red', 'awning_white')[k % 2], 0.0115, 0.042, 0.004, x, y, rz, -0.0288 + 0.0115 * k, -0.004, 0.06))
    for k in range(5): out.append(boxr('snow', 0.0115, 0.04, 0.003, x, y, rz, -0.023 + 0.0115 * k, -0.004, 0.064))
    for k in range(5): X, Y = rot2(x, y, rz, -0.022 + 0.011 * k, -0.004); out.append(ball(('bauble_red', 'egg_yellow', 'gift_green')[k % 3], 0.004, X, Y, 0.026, 1.0, 6))
    return out
def snowman(x, y):
    return [ball('snow', 0.018, x, y, -0.004), ball('snow', 0.013, x, y, 0.026), ball('snow', 0.009, x, y, 0.049),
            ('carrot', f'revolve({P([(0, 0), (0.0025, 0), (0, 0.014)])}, segs=5) | rot(90,0,0) | move({x:.4f},{y - 0.008:.4f},{floor_z(x, y) + 0.059:.4f})'),
            cyl('coal', 0.008, 0.002, x, y, 0.066, 8), cyl('coal', 0.0055, 0.012, x, y, 0.067, 8),
            ('scarf', f'revolve({P([(0.0075, 0), (0.0105, 0), (0.0105, 0.004), (0.0075, 0.004)])}, segs=8) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.046:.4f})')]
def train(x, y, rz):  # the toy train (the village hazard), parked on a short stretch of rails
    out = [boxr('tie', 0.008, 0.028, 0.003, x, y, rz, lx, 0, 0) for lx in (-0.05, -0.03, -0.01, 0.01, 0.03, 0.05)]
    out += [boxr('rail', 0.12, 0.003, 0.003, x, y, rz, 0, sy * 0.009, 0.003) for sy in (-1, 1)]
    out += [boxr('train_black', 0.05, 0.022, 0.008, x, y, rz, 0.01, 0, 0.008), boxr('train_red', 0.02, 0.024, 0.03, x, y, rz, -0.01, 0, 0.016),
            boxr('train_black', 0.026, 0.028, 0.004, x, y, rz, -0.01, 0, 0.046), boxr('glow', 0.008, 0.026, 0.008, x, y, rz, -0.01, 0, 0.03)]
    bx, by = rot2(x, y, rz, 0.022, 0)
    out += [('train_red', f'revolve({P([(0, 0), (0.011, 0), (0.011, 0.032), (0, 0.032)])}, segs=8) | rot(0,90,{rz:.1f}) | move({bx - 0.016 * math.cos(math.radians(rz)):.4f},{by - 0.016 * math.sin(math.radians(rz)):.4f},{floor_z(x, y) + 0.027:.4f})')]
    cx, cy = rot2(x, y, rz, 0.032, 0); out += [cyl('train_black', 0.004, 0.016, cx, cy, 0.036, 6), cyl('gold', 0.006, 0.004, cx, cy, 0.05, 6)]
    for lx in (-0.012, 0.006, 0.026):
        for sy in (-1, 1):
            X, Y = rot2(x, y, rz, lx, sy * 0.012)
            out.append(('gold', f'revolve({P([(0, 0), (0.0065, 0), (0.0065, 0.004), (0, 0.004)])}, segs=8) | rot(90,0,{rz:.1f}) | move({X:.4f},{Y:.4f},{floor_z(x, y) + 0.0125:.4f})'))
    out += [boxr('gift_green', 0.028, 0.022, 0.012, x, y, rz, -0.045, 0, 0.008), boxr('gift_red', 0.012, 0.012, 0.012, x, y, rz, -0.05, 0.002, 0.02), boxr('ribbon', 0.013, 0.003, 0.013, x, y, rz, -0.05, 0.002, 0.02)]
    return out
def fence(a0, a1, r, n):
    out = []
    for k in range(n):
        a = math.radians(a0 + (a1 - a0) * k / (n - 1)); x, y = math.cos(a) * r, math.sin(a) * r
        out += [cyl('wood', 0.003, 0.03, x, y, 0, 5), cyl('snow', 0.0038, 0.004, x, y, 0.03, 5)]
        if k < n - 1:
            a2 = math.radians(a0 + (a1 - a0) * (k + 0.5) / (n - 1)); xm, ym = math.cos(a2) * r, math.sin(a2) * r; ln = 2 * r * math.sin(math.radians((a1 - a0) / (n - 1) / 2))
            for z in (0.01, 0.022): out.append(box('wood', ln, 0.003, 0.004, xm, ym, z, math.degrees(a2) + 90))
    return out
def drift(x, y, s): return [ball('snow', 0.02 * s, x, y, -0.012 * s, 0.45, 8)]
G['village'] = (xmas_tree(0.0, 0.07)
    + house2(-0.105, 0.05, 0.07, 0.055, 0.055, 18) + house2(0.105, 0.06, 0.065, 0.05, 0.06, -18) + house2(-0.03, 0.155, 0.055, 0.045, 0.045, 0) + house2(0.06, 0.15, 0.05, 0.04, 0.042, -8, 'wall_cream')
    + stall(-0.095, -0.065, 12) + snowman(0.085, -0.075) + lamp(-0.04, -0.01) + lamp(0.045, 0.005)
    + train(0.045, -0.15, 0)
    + pine2(-0.17, -0.06, 0.85) + pine2(-0.175, 0.05, 1.0) + pine2(0.175, -0.04, 0.9) + pine2(0.17, 0.07, 0.85)
    )  # snow drifts are soft particles in the game now (owner 2026-12-11: the ball drifts looked like grey rocks): config.js GLOBES[0].drifts
# ---- batch 17: village detail sample (owner 2026-12-11: "details of globe", more model detail now the globe is alone and big) ----
PAL.update({'reindeer': '#8A5A3C', 'antler': '#E8D2B0', 'sack': '#8E3B2E', 'sled_red': '#C8303A', 'bench': '#6B4A35', 'wire': '#2E3A2E'})
def light_string(p0, p1, sag, n, cols=('glow_red', 'glow_gold', 'glow_green', 'glow_blue')):  # a drooping wire with coloured bulbs
    pts = [(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t - sag * 4 * t * (1 - t)) for t in [k / 12 for k in range(13)]]
    out = [('wire', f'tube({P(pts)}, r=0.0011)')]
    for k in range(n):
        t = (k + 0.5) / n; x, y, z = (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t - sag * 4 * t * (1 - t))
        out.append((cols[k % len(cols)], f'sphere(0.0034, segs=6) | scale(1,1,1.3) | move({x:.4f},{y:.4f},{z - 0.003:.4f})'))
    return out
def sled(x, y):  # facing -x: red body, gold curled runners, a gift sack
    fz = floor_z(x, y); out = [('sled_red', f'box(0.044,0.024,0.012) | bevel(all, 0.002) | move({x:.4f},{y:.4f},{fz + 0.012:.4f})'),
                               ('sled_red', f'box(0.006,0.024,0.016) | bevel(all, 0.002) | move({x + 0.02:.4f},{y:.4f},{fz + 0.022:.4f})')]
    for sy in (-1, 1):
        run = [(x + 0.024, y + sy * 0.011, fz + 0.004), (x - 0.02, y + sy * 0.011, fz + 0.002), (x - 0.03, y + sy * 0.011, fz + 0.01), (x - 0.026, y + sy * 0.011, fz + 0.018)]
        out += [('gold', f'tube({P(run)}, r=0.0018)')] + [('gold', f'cyl(0.0012, 0.006, segs=4) | move({x + dx:.4f},{y + sy * 0.011:.4f},{fz + 0.003:.4f})') for dx in (-0.012, 0.012)]
    out += [('sack', f'sphere(0.014, segs=10) | scale(1,0.9,1.1) | move({x + 0.004:.4f},{y:.4f},{fz + 0.031:.4f})'), ('gold', f'cyl(0.004, 0.003, segs=8) | move({x + 0.004:.4f},{y:.4f},{fz + 0.045:.4f})'),
            ('gift_blue', f'box(0.01,0.01,0.01) | rot(0,0,20) | move({x - 0.011:.4f},{y + 0.004:.4f},{fz + 0.023:.4f})'), ('gift_green', f'box(0.008,0.008,0.008) | rot(0,0,-15) | move({x + 0.016:.4f},{y - 0.006:.4f},{fz + 0.022:.4f})')]
    return out
def reindeer(x, y):  # felt reindeer facing -x, harnessed to the sled behind it (an original design: dark nose)
    fz = floor_z(x, y); out = [('reindeer', f'sphere(0.012, segs=10) | scale(1.5,0.9,0.9) | move({x:.4f},{y:.4f},{fz + 0.031:.4f})')]
    out += [('reindeer', f'cyl(0.0023, 0.024, segs=6) | move({x + sx * 0.011:.4f},{y + sy * 0.005:.4f},{fz:.4f})') for sx in (-1, 1) for sy in (-1, 1)]
    out += [('reindeer', f'cyl(0.0045, 0.016, segs=6) | rot(0,-35,0) | move({x - 0.014:.4f},{y:.4f},{fz + 0.034:.4f})'),
            ('reindeer', f'sphere(0.0075, segs=8) | scale(1.2,0.9,0.95) | move({x - 0.022:.4f},{y:.4f},{fz + 0.049:.4f})'),
            ('antler', f'sphere(0.0045, segs=8) | move({x - 0.03:.4f},{y:.4f},{fz + 0.046:.4f})'), ('coal', f'sphere(0.0022, segs=6) | move({x - 0.034:.4f},{y:.4f},{fz + 0.047:.4f})'),
            ('snow', f'sphere(0.0035, segs=6) | move({x + 0.018:.4f},{y:.4f},{fz + 0.036:.4f})'), ('sled_red', f'box(0.004,0.02,0.006) | move({x - 0.01:.4f},{y:.4f},{fz + 0.031:.4f})')]
    for sy in (-1, 1):  # antlers: a stem and two tines each side
        b0 = (x - 0.02, y + sy * 0.004, fz + 0.055)
        out += [('antler', f'tube({P([b0, (b0[0] + 0.002, b0[1] + sy * 0.006, b0[2] + 0.01), (b0[0] - 0.002, b0[1] + sy * 0.01, b0[2] + 0.02)])}, r=0.0012)'),
                ('antler', f'tube({P([(b0[0] + 0.0015, b0[1] + sy * 0.005, b0[2] + 0.008), (b0[0] - 0.006, b0[1] + sy * 0.006, b0[2] + 0.014)])}, r=0.001)')]
    out.append(('wire', f'tube({P([(x + 0.012, y, fz + 0.03), (x + 0.03, y, fz + 0.022)])}, r=0.0008)'))  # reins to the sled
    return out
def bench(x, y, rz):
    out = [boxr('bench', 0.034, 0.011, 0.0025, x, y, rz, 0, 0, 0.013), boxr('bench', 0.034, 0.0025, 0.011, x, y, rz, 0, 0.006, 0.017), boxr('snow', 0.034, 0.011, 0.002, x, y, rz, 0, 0, 0.0155)]
    out += [boxr('lamp', 0.0025, 0.009, 0.013, x, y, rz, sx * 0.014, 0, 0) for sx in (-1, 1)]
    return out
VILLAGE_DETAIL = (light_string((-0.072, 0.026, BASE_H + 0.016 + 0.052), (0.078, 0.034, BASE_H + 0.016 + 0.058), 0.018, 14)
                  + light_string((-0.006, 0.134, BASE_H + 0.016 + 0.043), (0.038, 0.131, BASE_H + 0.016 + 0.04), 0.008, 5)
                  + sled(-0.075, -0.12) + reindeer(-0.125, -0.12) + bench(-0.045, -0.035, 0))  # sled and reindeer at front left so the train does not hide them
G['village'] = G['village'] + VILLAGE_DETAIL

# heart shape (used by the Valentine's globe)
def heart(m, s, x, y, lift=0.0):  # classic heart outline standing up, facing the camera; lift is its bottom point (batch 24: was two balls on a cone)
    k = 0.0016875 * s; pts = [(16 * k * math.sin(t) ** 3, k * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [2 * math.pi * j / 28 for j in range(28)]]
    return [(m, f'extrude2d({P(pts)}, 0, {0.01 * s:.4f}) | rot(90,0,0) | move({x:.4f},{y + 0.005 * s:.4f},{floor_z(x, y) + lift + 17 * k:.4f})')]
def rose(x, y, z):  # rose head: red cup, dark-red curled centre (z above the floor)
    f = floor_z(x, y) + z
    return [('rose', f'revolve({P([(0, 0), (0.004, 0.001), (0.0058, 0.004), (0.0052, 0.0065), (0, 0.0055)])}, segs=6) | move({x:.4f},{y:.4f},{f:.4f})'),
            ('rose_dark', f'revolve({P([(0, 0), (0.003, 0), (0.002, 0.0015), (0, 0.0018)])}, segs=6) | move({x:.4f},{y:.4f},{f + 0.0055:.4f})')]
def gem(m, r, x, y, z): return (m, f'revolve({P([(0, -r), (r, 0), (0, r)])}, segs=4) | move({x:.4f},{y:.4f},{z:.4f})')  # z absolute
def ELL(r, segs=6): return f'revolve({P([(0, -r), (0.71 * r, -0.71 * r), (r, 0), (0.71 * r, 0.71 * r), (0, r)])}, segs={segs})'  # cheap ellipsoid: a sphere(segs=4) is 88 triangles, this about 40
PAL.update({'rose_dark': '#8E1A2A', 'basket_dark': '#8A6238', 'pumpkin_dark': '#C2560E'})

# ---- the other seven globes at the village's level (owner 2026-12-11: "do up the other globe") ----
GLOW |= {'glow_gold', 'glow_pink', 'glow_green', 'glow_blue', 'glow_red', 'glow_white', 'lantern_glow', 'moon'}
PAL.update({'glow_gold': '#FFD36B', 'glow_pink': '#FF8FB8', 'glow_green': '#8CFF9A', 'glow_blue': '#8FC8FF', 'glow_red': '#FF5A4A', 'glow_white': '#FFF6E0',
            'lantern_glow': '#FF4A3A', 'moon': '#FFF2C0', 'belt_rail': '#8A8A96', 'toy_blue': '#5C9BEB', 'toy_yellow': '#F6D36B', 'toy_red': '#D23A44',
            'teddy': '#B98A55', 'hat_green': '#3F9A5A', 'ice_wall': '#CFE6FF', 'ice_spire': '#7FB2EE', 'stage': '#4A3A60', 'speaker': '#2A2A36',
            'balloon_pink': '#F28AC0', 'balloon_blue': '#7FB2EE', 'balloon_gold': '#F2C14E', 'red_wall': '#C8302A', 'lny_roof': '#7A1E18', 'blossom': '#F7B6C8',
            'lion_red': '#D8302A', 'lion_gold': '#F2C14E', 'cream_pink': '#FFE0EA', 'lolly_a': '#FF6FA8', 'lolly_b': '#7FD0FF', 'cake': '#E8C29A',
            'bench': '#8A5A3A', 'grass_dark': '#6FB65A', 'bunny': '#F4EEE8', 'chick': '#FFD84A', 'beak': '#FF9A2A', 'petal_white': '#FFFFFF',
            'petal_lilac': '#C9A6E6', 'carrot_top': '#4FA374', 'iron': '#2A2630', 'cauldron': '#1E1A24', 'bat': '#1A1620', 'jack_face': '#FFB020'})

def balloon(x, y, h, col):  # latex balloon: teardrop body, tied knot, wavy ribbon (batch 24: was a ball on a stick)
    f = floor_z(x, y)
    return [(col, f'revolve({P([(0, 0), (0.0035, 0.0015), (0.0085, 0.007), (0.0105, 0.014), (0.0095, 0.021), (0.006, 0.0255), (0, 0.027)])}, segs=10) | move({x:.4f},{y:.4f},{f + h:.4f})'),
            (col, f'revolve({P([(0, -0.003), (0.0022, 0), (0, 0.0005)])}, segs=5) | move({x:.4f},{y:.4f},{f + h:.4f})'),
            ('candy_white', f'tube({P([(x + 0.002 * math.sin(k * 1.6), y, f + (h - 0.003) * (1 - k / 8)) for k in (0, 2, 4, 6, 8)])}, r=0.0007)')]
def firework(x, y, z, col, r=0.025):  # burst: streaks radiating from the centre, drooping at the ends, a spark on each tip (batch 24: was a ring of balls)
    f = floor_z(x, y) + z; out = []
    for k in range(12):
        a = k * math.pi / 6 + 0.2
        out += [(col, f'extrude2d({P([(r * 0.25, -0.001), (r, 0), (r * 0.25, 0.001)])}, 0, 0.001) | rot(90,0,0) | rot(0,{-math.degrees(a):.1f},0) | move({x:.4f},{y:.4f},{f:.4f})'),
                gem(col, 0.0024, x + math.cos(a) * r, y, f + math.sin(a) * r)]
    return out
def lantern(x, y, z, s=1.0): return [ball('lantern_glow', 0.012 * s, x, y, z, 1.25, 8), cyl('lny_gold', 0.006 * s, 0.004, x, y, z + 0.029 * s, 6), cyl('lny_gold', 0.006 * s, 0.004, x, y, z - 0.002, 6)]
def blossom_tree(x, y, s=1.0, col='blossom'):
    out = [cyl('bare', 0.006 * s, 0.07 * s, x, y, 0, 6)]
    for dx, dy, dz, r in ((0, 0, 0.08, 0.028), (-0.02, 0.01, 0.065, 0.02), (0.022, -0.006, 0.07, 0.02), (0.006, 0.016, 0.095, 0.018)):
        out.append(ball(col, r * s, x + dx * s, y + dy * s, (dz - r) * s, 0.9, 8))
    return out
def pagoda_house(x, y, w, d, h, rz):
    out = [box('red_wall', w, d, h, x, y, 0, rz), roof('lny_roof', w * 1.35, d * 1.4, h * 0.4, x, y, h, rz), roof('lny_gold', w * 1.38, d * 1.43, h * 0.06, x, y, h - 0.002, rz)]
    for lx in (-w * 0.26, w * 0.26): out.append(boxr('glow_gold', 0.013, 0.004, 0.016, x, y, rz, lx, -d / 2 - 0.002, h * 0.35))
    out += lantern(*rot2(x, y, rz, 0, -d / 2 - 0.012), h * 0.62, 0.7)
    return out
def lollipop(x, y, h, col):  # swirl lollipop: disc with a white spiral on the front (batch 24: plain disc)
    z = floor_z(x, y) + h + 0.012
    return [cyl('candy_white', 0.002, h, x, y, 0, 5), (col, f'revolve({P([(0, -0.004), (0.014, -0.004), (0.014, 0.004), (0, 0.004)])}, segs=12) | rot(90,0,0) | move({x:.4f},{y:.4f},{z:.4f})'),
            ('candy_white', f'extrude2d({P([((0.003 + 0.0095 * t + 0.0009) * math.cos(t * 5 * math.pi), (0.003 + 0.0095 * t + 0.0009) * math.sin(t * 5 * math.pi)) for t in [j / 24 for j in range(25)]] + [((0.003 + 0.0095 * t - 0.0009) * math.cos(t * 5 * math.pi), (0.003 + 0.0095 * t - 0.0009) * math.sin(t * 5 * math.pi)) for t in [j / 24 for j in range(24, -1, -1)]])}, 0, 0.0008) | rot(90,0,0) | move({x:.4f},{y - 0.004:.4f},{z:.4f})')]  # flat spiral strip
def cupcake(x, y): return [cyl('cake', 0.012, 0.012, x, y, 0, 10), ball('cream_pink', 0.012, x, y, 0.008, 0.8, 10), ball('rose', 0.003, x, y, 0.026, 1.0, 5)]
def bunny(x, y, rz=0):  # sitting bunny facing -y (turned rz): pear body, head, long flat ears with pink insides, eyes, nose, big feet, tail (batch 24)
    T = f' | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y):.4f})'
    out = [('bunny', f'revolve({P([(0, 0), (0.009, 0.001), (0.0115, 0.006), (0.01, 0.013), (0.006, 0.018), (0, 0.019)])}, segs=8)' + T),
           ('bunny', ELL(0.0075, 8) + ' | move(0,-0.002,0.024)' + T), ('petal_white', ELL(0.004, 5) + ' | move(0,0.011,0.005)' + T)]
    for sx in (-1, 1):
        out += [('bunny', ELL(0.0035, 6) + f' | scale(1,0.45,3.0) | rot(0,{sx * 12},0) | move({sx * 0.0035:.4f},0,0.04)' + T),
                ('egg_pink', ELL(0.0022, 5) + f' | scale(1,0.4,2.6) | rot(0,{sx * 12},0) | move({sx * 0.0036:.4f},-0.0014,0.04)' + T),
                ('coal', f'revolve([(0,-0.0013),(0.0013,0),(0,0.0013)], segs=4) | move({sx * 0.003:.4f},-0.0085,0.0255)' + T),
                ('bunny', ELL(0.004, 5) + f' | scale(1,1.8,0.5) | move({sx * 0.005:.4f},-0.008,0.0015)' + T)]
    out.append(('egg_pink', 'revolve([(0,-0.0013),(0.0013,0),(0,0.0013)], segs=4) | move(0,-0.0095,0.0225)' + T))
    return out
def chick(x, y): return [ball('chick', 0.008, x, y, 0, 1.0, 8), ball('chick', 0.006, x, y - 0.004, 0.011, 1.0, 6), ('beak', f'revolve({P([(0, 0), (0.002, 0), (0, 0.005)])}, segs=4) | rot(90,0,0) | move({x:.4f},{y - 0.01:.4f},{floor_z(x, y) + 0.017:.4f})')]
EGG = [(0, 0), (0.0085, 0.003), (0.0128, 0.01), (0.014, 0.017), (0.0128, 0.025), (0.0095, 0.032), (0.005, 0.0365), (0, 0.038)]  # broad bottom, narrower top
def deco_egg(x, y, s, base, band, zigzag=True):  # painted egg: egg profile, a zigzag band round the widest part, a stripe above (batch 24: was an ellipsoid with a brim-like band)
    f = floor_z(x, y)
    zig = [(x + 0.0142 * s * math.cos(a), y + 0.0142 * s * math.sin(a), f + (0.017 + (0.003 if k % 2 else -0.003)) * s) for k, a in enumerate([j * 2 * math.pi / 8 for j in range(9)])]
    return [(base, f'revolve({P([(r * s, z * s) for r, z in EGG])}, segs=12) | move({x:.4f},{y:.4f},{f:.4f})'),
            *([(band, f'tube({P(zig)}, r={0.0012 * s:.4f})')] if zigzag else []), (band, f'revolve({P([(0.0126 * s, 0), (0.0134 * s, 0), (0.0122 * s, 0.002 * s), (0.0114 * s, 0.002 * s)])}, segs=12) | move({x:.4f},{y:.4f},{f + 0.0245 * s:.4f})')]
def gravestone(x, y, k):
    rz = math.degrees(math.atan2(y, x)) + 90 + (k % 3 - 1) * 9
    if k % 3 == 2: return [box('grave', 0.006, 0.006, 0.04, x, y, 0, rz), boxr('grave', 0.024, 0.006, 0.006, x, y, rz, 0, 0, 0.026)]
    return [box('grave', 0.026, 0.009, 0.03, x, y, 0, rz), (('grave', f'revolve({P([(0, 0), (0.013, 0), (0.013, 0.0045), (0, 0.0045)])}, segs=10) | rot(90,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.03:.4f})'))]
def jack(x, y, s=1.0):  # jack-o'-lantern: ribbed pumpkin, curved stem, glowing carved face (triangle eyes and nose, jagged mouth) (batch 24)
    R, Rz = 0.016 * s, 0.0125 * s; f = floor_z(x, y); cz = f + Rz
    out = [('pumpkin', ELL(R, 10) + f' | scale(1,1,0.78) | move({x:.4f},{y:.4f},{cz:.4f})')]
    for th in (math.radians(-30), math.radians(-150)):  # grooves flanking the face (the four at the back cannot be seen)
        out.append(('pumpkin_dark', f'tube({P([(x + 1.01 * R * math.cos(ph) * math.cos(th), y + 1.01 * R * math.cos(ph) * math.sin(th), cz + 1.01 * Rz * math.sin(ph)) for ph in [math.radians(-66 + 44 * j) for j in range(4)]])}, r={0.0011 * s:.4f})'))
    out.append(('stem', f'tube({P([(x, y, cz + Rz * 0.9), (x + 0.002 * s, y, cz + Rz + 0.004 * s), (x + 0.005 * s, y, cz + Rz + 0.006 * s)])}, r={0.0022 * s:.4f})'))
    tri = lambda w, h: [(-w / 2, 0), (w / 2, 0), (0, h)]
    face = [(tri(0.0048 * s, 0.0045 * s), sx * 0.0055 * s, 0.0025 * s) for sx in (-1, 1)] + [(tri(0.003 * s, 0.0028 * s), 0, -0.001 * s)]
    mouth = [(-0.0085 * s, 0), (-0.005 * s, -0.003 * s), (-0.0025 * s, -0.0012 * s), (0, -0.0035 * s), (0.0025 * s, -0.0012 * s), (0.005 * s, -0.003 * s), (0.0085 * s, 0), (0.0045 * s, -0.0005 * s), (0.0025 * s, 0.0012 * s), (0, -0.0005 * s), (-0.0025 * s, 0.0012 * s), (-0.0045 * s, -0.0005 * s)]
    face.append((mouth, 0, -0.0035 * s))
    for pts, dx, dz in face:
        out.append(('win_orange', f'extrude2d({P(pts)}, 0, {0.0022 * s:.4f}) | rot(90,0,0) | move({x + dx:.4f},{y - 0.9 * R:.4f},{cz + dz:.4f})'))
    return out
def twisted_tree(x, y, s=1.0):
    return [cyl('bare', 0.007 * s, 0.12 * s, x, y, 0, 6), box('bare', 0.055 * s, 0.006, 0.006, x + 0.016 * s, y, 0.09 * s, 32), box('bare', 0.045 * s, 0.006, 0.006, x - 0.014 * s, y, 0.07 * s, -38),
            box('bare', 0.03 * s, 0.005, 0.005, x + 0.006 * s, y + 0.006, 0.105 * s, 70)]

# 2 Toy workshop (Elf): the workshop with open glowing doors, a conveyor carrying gifts, a toy shelf, a workbench, candy-cane poles
def cane(x, y, h=0.07): return [cyl('candy_white', 0.004, h, x, y, 0, 6)] + [cyl('train_red', 0.0042, 0.008, x, y, z, 6) for z in (0.01, 0.03, 0.05)] + [ball('train_red', 0.005, x, y, h - 0.002, 1.0, 6)]
G['workshop'] = (house2(0.0, 0.085, 0.13, 0.075, 0.075, 0, 'wood') + [box('glow_gold', 0.04, 0.004, 0.05, 0.0, 0.046, 0.0)]
    + [box('belt', 0.24, 0.036, 0.012, 0, -0.03, 0.008), box('belt_rail', 0.24, 0.004, 0.006, 0, -0.049, 0.018), box('belt_rail', 0.24, 0.004, 0.006, 0, -0.011, 0.018)]
    + sum(([cyl('train_black', 0.0075, 0.004, x, -0.05, 0.004, 6), cyl('train_black', 0.0075, 0.004, x, -0.01, 0.004, 6)] for x in (-0.1, -0.05, 0.0, 0.05, 0.1)), [])
    + sum(([box(c, sz, sz, sz * 0.9, x, -0.03, 0.02, rz), box('ribbon', sz + 0.002, 0.004, sz * 0.9 + 0.001, x, -0.03, 0.02, rz), box('ribbon', 0.004, sz + 0.002, sz * 0.9 + 0.001, x, -0.03, 0.02, rz)]
            for c, x, sz, rz in (('gift_red', -0.09, 0.024, 10), ('gift_blue', -0.035, 0.02, -8), ('gift_green', 0.02, 0.026, 4), ('gift_red', 0.075, 0.018, 20))), [])
    + [box('wood', 0.09, 0.03, 0.006, -0.125, 0.04, 0.0), box('wood', 0.09, 0.03, 0.006, -0.125, 0.04, 0.035), box('wood', 0.09, 0.03, 0.006, -0.125, 0.04, 0.07)]
    + [box('wood', 0.006, 0.03, 0.076, x, 0.04, 0) for x in (-0.168, -0.082)]
    + [ball('toy_blue', 0.008, -0.15, 0.04, 0.006, 1.0, 6), box('toy_yellow', 0.012, 0.012, 0.012, -0.13, 0.04, 0.006), ball('teddy', 0.009, -0.105, 0.04, 0.041, 1.0, 6), ball('teddy', 0.006, -0.105, 0.036, 0.056, 1.0, 6),
       box('toy_red', 0.014, 0.01, 0.01, -0.145, 0.04, 0.041), ball('toy_yellow', 0.007, -0.12, 0.04, 0.076, 1.0, 6), box('gift_green', 0.012, 0.012, 0.012, -0.1, 0.04, 0.076)]
    + [box('wood', 0.07, 0.035, 0.006, 0.12, 0.04, 0.03)] + [box('wood', 0.005, 0.005, 0.03, 0.12 + dx, 0.04 + dy, 0) for dx in (-0.03, 0.03) for dy in (-0.013, 0.013)]
    + [box('train_black', 0.022, 0.004, 0.004, 0.11, 0.035, 0.037, 25), box('wood', 0.006, 0.006, 0.01, 0.12, 0.04, 0.037), ball('gift_red', 0.006, 0.135, 0.04, 0.037, 1.0, 6), box('hat_green', 0.008, 0.008, 0.012, 0.1, 0.046, 0.037)]
    + cane(-0.16, -0.1) + cane(0.16, -0.1) + lamp(0.07, 0.16) + [box('glow_gold', 0.05, 0.004, 0.014, 0.0, 0.046, 0.093)]
    + [box('gift_red', 0.03, 0.03, 0.028, -0.14, -0.12, 0, 15), box('ribbon', 0.032, 0.005, 0.029, -0.14, -0.12, 0, 15), box('gift_blue', 0.022, 0.022, 0.02, -0.14, -0.12, 0.028, 40)]
    + pine2(0.17, 0.08, 0.75) + pine2(-0.12, 0.15, 0.7))
# 3 Ice palace (Jack Frost): keep with arched glowing door and battlements, four spired towers, a frozen fountain, crystal clusters, frosty pines
def crystal_cluster(x, y, s=1.0):
    return [cone(('ice_deep', 'ice', 'ice_spire')[k % 3], 0.008 * s, (0.04 + 0.015 * (k % 2)) * s, x + dx * s, y + dy * s, 0, 5) for k, (dx, dy) in enumerate(((0, 0), (0.01, 0.004), (-0.008, 0.006), (0.004, -0.009)))]
G['ice'] = ([cyl('ice_wall', 0.055, 0.1, 0, 0.06, 0, 14), cone('ice_spire', 0.06, 0.08, 0, 0.06, 0.1, 14), cone('glow_blue', 0.008, 0.03, 0, 0.06, 0.18, 6), box('glow_blue', 0.026, 0.004, 0.04, 0, 0.004, 0)]
    + [box('ice_wall', 0.012, 0.012, 0.012, math.cos(a) * 0.054, 0.06 + math.sin(a) * 0.054, 0.1, math.degrees(a)) for a in [k * 0.524 for k in range(12)]]
    + sum(([cyl('ice_wall', 0.02, 0.14, x, y, 0, 10), cone('ice_spire', 0.026, 0.075, x, y, 0.14, 10), cone('glow_blue', 0.004, 0.015, x, y, 0.215, 5), box('glow_blue', 0.008, 0.004, 0.014, x, y - 0.0205, 0.09)]
           for x, y in ((-0.075, 0.02), (0.075, 0.02), (-0.06, 0.12), (0.06, 0.12))), [])
    + [box('ice_wall', 0.05, 0.012, 0.03, -0.0375, 0.02, 0.06), box('ice_wall', 0.05, 0.012, 0.03, 0.0375, 0.02, 0.06)]
    + [cyl('ice', 0.03, 0.012, 0, -0.09, 0, 14), cyl('ice_deep', 0.006, 0.04, 0, -0.09, 0.012, 8), ball('ice', 0.014, 0, -0.09, 0.048, 0.5, 10)]
    + crystal_cluster(-0.12, -0.08, 1.2) + crystal_cluster(0.12, -0.08, 1.0) + crystal_cluster(-0.16, 0.05, 0.9) + crystal_cluster(0.16, 0.06, 1.1)
    + pine2(-0.14, 0.13, 0.75) + pine2(0.14, 0.14, 0.7) + pine2(0.0, 0.18, 0.6))
# 4 New Year's Eve (Father Time): clock tower at midnight, dance floor, a little stage with speakers, balloons, lamps, fireworks over the square
G['nye'] = ([box(('tile_pink', 'tile_blue', 'tile_gold', 'stage')[(i + j) % 4], 0.034, 0.034, 0.004, -0.085 + i * 0.034, -0.11 + j * 0.034) for i in range(6) for j in range(3)]
    + [box('tower', 0.064, 0.064, 0.18, 0, 0.1), box('tower', 0.074, 0.074, 0.012, 0, 0.1, 0.18), cone('gold', 0.05, 0.07, 0, 0.1, 0.192, 4), ball('glow_gold', 0.006, 0, 0.1, 0.262, 1.0, 6)]
    + [box('stage', 0.09, 0.04, 0.014, -0.11, 0.08, 0), box('speaker', 0.016, 0.014, 0.03, -0.15, 0.08, 0.014), box('speaker', 0.016, 0.014, 0.03, -0.07, 0.08, 0.014), box('glow_pink', 0.04, 0.004, 0.006, -0.11, 0.059, 0.016)]
    + balloon(0.12, 0.06, 0.08, 'balloon_pink') + balloon(0.135, 0.075, 0.095, 'balloon_blue') + balloon(0.11, 0.085, 0.1, 'balloon_gold')
    + ring_of(lambda x, y, k: lamp(x, y), 5, 0.19, 10, skip=(3,))
    + firework(-0.08, 0.05, 0.33, 'glow_pink') + firework(0.09, 0.08, 0.36, 'glow_gold', 0.03) + firework(0.02, 0.12, 0.3, 'glow_blue', 0.02))
PAL.update({'dragon_belly': '#F2C14E', 'flag': '#E8F4FF', 'tower_trim': '#A88A5A', 'nest': '#B98A55'})
def dragon(x0, x1, y):  # a smooth serpent body arching over the street, gold belly line and fins, a horned head
    pts = [(x0 + (x1 - x0) * k / 14, y + 0.012 * math.sin(k * 1.1), floor_z(0, y) + 0.02 + 0.085 * math.sin(math.pi * k / 14)) for k in range(15)]
    out = [('lion_red', f'tube({P(pts)}, r=0.012)'), ('dragon_belly', f'tube({P([(px, py - 0.006, pz - 0.004) for px, py, pz in pts])}, r=0.0065)')]
    for k in range(2, 13, 2):
        px, py, pz = pts[k]; out.append(('lny_gold', f'revolve({P([(0, 0), (0.005, 0), (0, 0.016)])}, segs=4) | move({px:.4f},{py:.4f},{pz + 0.01:.4f})'))
    hx, hy, hz = pts[-1]
    out += [('lion_red', f'box(0.034,0.028,0.024){bev(0.034, 0.028, 0.024)} | move({hx + 0.012:.4f},{hy:.4f},{hz + 0.004:.4f})'),
            ('dragon_belly', f'box(0.022,0.022,0.012){bev(0.022, 0.022, 0.012)} | move({hx + 0.03:.4f},{hy:.4f},{hz - 0.002:.4f})'),
            ('lny_gold', f'revolve({P([(0, 0), (0.0035, 0), (0, 0.02)])}, segs=5) | rot(0,-35,0) | move({hx + 0.002:.4f},{hy - 0.008:.4f},{hz + 0.016:.4f})'),
            ('lny_gold', f'revolve({P([(0, 0), (0.0035, 0), (0, 0.02)])}, segs=5) | rot(0,-35,0) | move({hx + 0.002:.4f},{hy + 0.008:.4f},{hz + 0.016:.4f})'),
            ('glow_gold', f'box(0.006,0.004,0.005) | move({hx + 0.024:.4f},{hy - 0.014:.4f},{hz + 0.01:.4f})'),
            ('glow_gold', f'box(0.006,0.004,0.005) | move({hx + 0.024:.4f},{hy + 0.014:.4f},{hz + 0.01:.4f})')]
    return out
# 5 Lunar New Year (Lion Dancer): a red gate with a glowing sign, pagoda houses, lantern strings, the dragon arching over the street, a lion dancer, plum blossom
G['lny'] = ([box('pagoda', 0.014, 0.014, 0.12, -0.06, 0.09), box('pagoda', 0.014, 0.014, 0.12, 0.06, 0.09), box('pagoda', 0.15, 0.02, 0.014, 0, 0.09, 0.105),
             roof('lny_roof', 0.18, 0.045, 0.03, 0, 0.09, 0.119), roof('lny_gold', 0.184, 0.047, 0.005, 0, 0.09, 0.117), box('glow_gold', 0.05, 0.004, 0.022, 0, 0.078, 0.078)]
    + pagoda_house(-0.13, 0.06, 0.06, 0.05, 0.06, 20) + pagoda_house(0.13, 0.06, 0.06, 0.05, 0.065, -20)
    + sum((lantern(-0.12 + 0.04 * k, 0.03, 0.12 - 0.012 * math.sin(math.pi * k / 6), 0.6) for k in range(7)), [])
    + [box('pagoda', 0.25, 0.002, 0.002, 0, 0.03, 0.15)]
    + dragon(-0.13, 0.14, -0.06)
    + blossom_tree(-0.16, -0.04, 0.9) + blossom_tree(0.17, 0.0, 0.8) + blossom_tree(0.0, 0.18, 0.7))
# 6 Valentine's (Cupid): candy shop with a glowing heart sign and striped awning, a rose maze, a rose heart arch, lollipops, cupcakes, benches, heart balloons
# b71 (owner 2026-12-14 14:11 "raising the heart arch"): the arch was 15.5 mm off the floor at its tip (lowest surface 12 mm,
# the kart clearance); raised so the road passes under it with room
# height of the heart's centre line above the floor (m): was 0.075; 0.0795 puts the tip at 20 mm
ARCH_LIFT = 0.0795
def heart_arch(cx, cy, s):  # a heart-shaped arch of green hedge covered in roses (batch 24: was a ring of balls)
    f = floor_z(cx, cy); H = [(16 * math.sin(t) ** 3, 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) for t in [k / 28 * 2 * math.pi for k in range(29)]]
    hp = lambda t: (16 * math.sin(t) ** 3, 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
    out = [('hedge', f'tube({P([(cx + hp(t)[0] * s, cy, f + ARCH_LIFT + hp(t)[1] * s) for t in [t0 + (t1 - t0) * j / 8 for j in range(9)]])}, r=0.0035)') for t0, t1 in ((0.25, math.pi), (math.pi, 2 * math.pi - 0.25))]  # two halves: the top cusp is too sharp for one tube
    for k in range(1, 28, 3): hx, hz = H[k]; out += rose(cx + hx * s, cy - 0.003, ARCH_LIFT + hz * s - 0.002)
    return out
# b71 (owner 2026-12-14 14:11 "opening the candy shop for driving through, with a fading wall"): the candy shop is hollow with a
# front and a back door and a small interior. Its shell (walls, roof, trims, sign, awning) is tagged 'fade:' and goes into its own
# meshes (<gid>__fade_matte/gloss/glow) so the race can fade it while the camera or the player is inside; the interior stays solid.
# The outside keeps the approved look of house2 + the shop front; only the doorways are new.
# door opening width and height (m): kart 6 mm wide, clearance 12 mm. Width 40 mm: the road keeps 12.2 mm clear each side of its
# centre (laneW/2 + propMargin + 2 mm, route_plan.py) and the gate widens walls by the kart's half width (32 mm found no path)
SHOP_DOOR_W, SHOP_DOOR_H = 0.040, 0.024
# wall thickness (m)
SHOP_WALL = 0.004
def fade(parts): return [('fade:' + m, e) for m, e in parts]
# the door surround is built from its own material names (same colours): merged into the wall, Forma makes one notched face whose
# triangles span the doorway in plan, and the gate's height maps (lowest point per triangle) then read the doorway as blocked
PAL.update({'shop_pink_door': PAL['shop_pink'], 'timber_door': '#5A3030'})
def open_shop(x, y, w, d, h, wall='shop_pink'):  # house2 at rz 0, hollow, doors in the front (-y) and back (+y) walls
    t, dw, dh = SHOP_WALL, SHOP_DOOR_W, SHOP_DOOR_H; out = []
    sw = (w - dw) / 2  # each wall piece beside a door
    for sy in (-1, 1):
        wy = y + sy * (d - t) / 2
        out += [box(wall, sw, t, h, x + sx * (dw + sw) / 2, wy, 0) for sx in (-1, 1)] + [box(wall + '_door', dw, t, h - dh, x, wy, dh)]
        # base band and mid band (house2: 2 mm proud of the wall), split at the door; mid band runs over it
        by = y + sy * (d + 0.004 - 0.006) / 2
        out += [box('timber', (w + 0.004 - dw) / 2, 0.006, 0.008, x + sx * (dw + (w + 0.004 - dw) / 2) / 2, by, 0) for sx in (-1, 1)]
        out += [box('timber', w + 0.003, 0.0055, 0.005, x, y + sy * (d + 0.003 - 0.0055) / 2, h * 0.55)]
        # door frame: two jambs and a header, on the outside face
        fy = y + sy * (d / 2 + 0.002)
        out += [box('timber_door', 0.003, 0.004, dh, x + sx * (dw / 2 + 0.0015), fy, 0) for sx in (-1, 1)] + [box('timber_door', dw + 0.006, 0.004, 0.004, x, fy, dh)]
    for sx in (-1, 1):
        out += [box(wall, t, d - 2 * t, h, x + sx * (w - t) / 2, y, 0)]
        out += [box('timber', 0.006, d + 0.004 - 0.012, 0.008, x + sx * (w + 0.004 - 0.006) / 2, y, 0), box('timber', 0.0055, d + 0.003 - 0.011, 0.005, x + sx * (w + 0.003 - 0.0055) / 2, y, h * 0.55)]
        for sy in (-1, 1): out.append(box('timber', 0.006, 0.006, h, x + sx * w / 2, y + sy * d / 2, 0))
    rh = h * 0.62
    out += [roof('roof_red', w * 1.2, d * 1.22, rh, x, y, h, 0), roof('snow', w * 1.24, d * 1.26, rh * 0.42, x, y, h + rh * 0.6, 0)]
    cx, cy = x + w * 0.25, y + d * 0.15
    out += [box('timber', 0.014, 0.014, rh * 0.9, cx, cy, h + rh * 0.35, 0), box('snow', 0.018, 0.018, 0.006, cx, cy, h + rh * 1.25, 0)]
    fy = y - d / 2 - 0.002
    for lx in (-w * 0.28, w * 0.28):  # two front windows with frames, glowing (as house2)
        out += [box('timber', 0.019, 0.003, 0.021, x + lx, fy, h * 0.3), box('glow', 0.014, 0.004, 0.016, x + lx, fy - 0.001, h * 0.32),
                box('timber', 0.0016, 0.005, 0.016, x + lx, fy - 0.0015, h * 0.32), box('timber', 0.014, 0.005, 0.0016, x + lx, fy - 0.0015, h * 0.32 + 0.0072)]
    # the wreath moves up over the doorway (it hung at 26 mm, inside the opening now)
    out += [('pine_dark', f'revolve({P([(0.005, -0.002), (0.008, -0.002), (0.008, 0.002), (0.005, 0.002)])}, segs=8) | rot(90,0,0) | move({x:.4f},{fy - 0.004:.4f},{floor_z(x, y) + dh + 0.013:.4f})')]
    for k in range(6): out.append(icicle(x - w * 0.5 + w * (k + 0.5) / 6, y - d * 0.61, floor_z(x, y) + h - 0.001))
    return out
def shop_inside(x, y, w, d):  # solid (never fades): a counter with sweet jars on the left, a candy shelf on the right, a heart lamp
    # kept cheap (b71 flow test: the interiors file stays under 2 MB): thin parts stay unbevelled, jars are two small boxes,
    # the shelf holds candy boxes, the lamp is a 10-point heart
    out = []; L = x - w / 2 + SHOP_WALL; Rr = x + w / 2 - SHOP_WALL
    out += [box('wood', 0.006, d * 0.6, 0.016, L + 0.012, y, 0), box('shop_pink', 0.016, d * 0.6 + 0.002, 0.002, L + 0.008, y, 0.016)]
    for k, c in enumerate(('candy', 'lolly_a', 'lolly_b')):  # jars: coloured sweets in a white-lidded jar
        jy = y - d * 0.2 + d * 0.2 * k
        out += [box(c, 0.007, 0.007, 0.007, L + 0.008, jy, 0.018), box('candy_white', 0.0075, 0.0075, 0.002, L + 0.008, jy, 0.025)]
    out += [box('wood', 0.004, d * 0.7, 0.05, Rr - 0.002, y, 0)] + [box('wood', 0.008, d * 0.7, 0.002, Rr - 0.006, y, z) for z in (0.016, 0.032)]
    for z in (0.018, 0.034):
        for k, c in enumerate(('candy', 'lolly_a', 'lolly_b')): out.append(box(c, 0.006, 0.011, 0.007, Rr - 0.006, y - d * 0.2 + d * 0.2 * k, z))
    H = [(16 * math.sin(t) ** 3, 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) for t in [2 * math.pi * j / 10 for j in range(10)]]
    k = 0.0016875 * 0.25
    out += [('glow_pink', f'extrude2d({P([(k * hx, k * hz) for hx, hz in H])}, 0, 0.0025) | rot(90,0,0) | move({x:.4f},{y + 0.00125:.4f},{floor_z(x, y) + 0.058 + 17 * k:.4f})')]  # hangs over the aisle, bottom 58 mm up
    return out
G['valentine'] = (fade(open_shop(0.0, 0.1, 0.12, 0.07, 0.08) + heart('glow_pink', 0.7, 0, 0.062, 0.046)
    + [box(('candy', 'candy_white')[k % 2], 0.02, 0.03, 0.004, -0.05 + 0.02 * k, 0.05, 0.055) for k in range(6)]
    # the glowing shop window (was one 60 x 25 mm panel from 20 mm up across the front): the same panel with the doorway cut out
    + [box('glow_gold', 0.007, 0.004, 0.025, sx * 0.0265, 0.064, 0.02) for sx in (-1, 1)] + [box('glow_gold', 0.046, 0.004, 0.017, 0, 0.064, 0.028)])
    + shop_inside(0.0, 0.1, 0.12, 0.07)
    + heart_arch(0, -0.02, 0.0035)
    + ring_of(lambda x, y, k: [box('hedge', 0.07, 0.02, 0.04, x, y, 0, math.degrees(math.atan2(y, x)) + 90)] + (sum((rose(x + dx, y + dy, 0.038) for dx, dy in ((-0.02, 0), (0.0, 0.004), (0.02, -0.002))), []) if y < 0.05 else []), 8, 0.19, 22, skip=(6,))
    + [box('hedge', 0.06, 0.02, 0.04, -0.12, -0.05, 0, 70), box('hedge', 0.06, 0.02, 0.04, 0.12, -0.05, 0, -70)]
    + lollipop(-0.07, -0.11, 0.035, 'lolly_a') + lollipop(0.08, -0.1, 0.04, 'lolly_b')
    + cupcake(0.04, -0.14) + cupcake(-0.03, -0.15)
    + [box('bench', 0.05, 0.016, 0.004, -0.1, 0.03, 0.016, 20), box('bench', 0.05, 0.004, 0.016, -0.1, 0.038, 0.02, 20)] + [box('bench', 0.004, 0.014, 0.016, *rot2(-0.1, 0.03, 20, dx, 0), 0, 20) for dx in (-0.02, 0.02)]
    + balloon(0.12, -0.02, 0.09, 'candy') + balloon(0.135, -0.005, 0.1, 'balloon_pink') + lamp(-0.04, 0.03))
# 7 Easter (Easter Bunny): rolling grassy hills, decorated eggs, an egg-hunt basket, bunnies and chicks, a blossom tree, a fenced flower garden, a carrot patch
def flower(x, y, col): return [cyl('pine_dark', 0.0015, 0.024, x, y, 0, 4), ball(col, 0.006, x, y, 0.022, 0.8, 6), ball('flower', 0.0028, x, y - 0.003, 0.025, 1.0, 5)]
def basket(x, y):  # woven Easter basket: weave bands, grass, an arched handle (batch 24: the handle was a chain of balls)
    f = floor_z(x, y)
    return ([cyl('basket', 0.024, 0.02, x, y, 0, 12), cyl('grass', 0.022, 0.004, x, y, 0.017, 12)]
            + [('basket_dark', f'revolve({P([(0.0238, 0), (0.0248, 0), (0.0248, 0.003), (0.0238, 0.003)])}, segs=12) | move({x:.4f},{y:.4f},{f + z:.4f})') for z in (0.004, 0.012)]
            + [('basket', f'tube({P([(x + 0.022 * math.cos(a), y, f + 0.02 + 0.026 * math.sin(a)) for a in [k * math.pi / 8 for k in range(9)]])}, r=0.0024)')])
G['easter'] = ([ball('grass', 0.07, -0.06, 0.08, -0.04, 0.55, 12), ball('grass_dark', 0.055, 0.07, 0.09, -0.032, 0.55, 12), ball('grass', 0.045, 0.02, -0.01, -0.028, 0.5, 12), ball('grass_dark', 0.04, -0.13, -0.02, -0.024, 0.5, 10)]
    + deco_egg(-0.09, -0.08, 1.3, 'egg_yellow', 'egg_pink') + deco_egg(0.085, -0.095, 1.1, 'egg_blue', 'egg_yellow') + deco_egg(0.03, 0.14, 1.2, 'egg_pink', 'egg_lilac', False) + deco_egg(-0.13, 0.06, 1.0, 'egg_lilac', 'egg_blue', False) + deco_egg(0.14, 0.03, 1.2, 'egg_yellow', 'egg_blue', False)
    + basket(0.0, -0.11) + [ball(c, 0.008, dx, -0.11 + dy, 0.016, 1.3, 6) for c, dx, dy in (('egg_pink', -0.008, 0.0), ('egg_blue', 0.008, 0.002), ('egg_yellow', 0.0, -0.006))]
    + bunny(-0.04, -0.06, 10) + bunny(0.06, 0.03, -30) + chick(0.04, -0.06) + chick(0.055, -0.07) + chick(-0.11, -0.12)
    + blossom_tree(0.12, 0.13, 0.9)
    + sum((flower(x, y, ('egg_pink', 'petal_lilac', 'egg_yellow', 'petal_white')[k % 4]) for k, (x, y) in enumerate(((-0.17, 0.0), (-0.16, -0.05), (0.17, -0.06), (0.16, -0.1), (0.18, 0.0)))), [])
    + fence(-40, 40, 0.205, 6)
    + [cyl('grass', 0.036, 0.006, 0.0, 0.03, 0, 14)] + [('basket', f'tube({P([(0.04 * math.cos(a), 0.03 + 0.04 * math.sin(a), floor_z(0, 0.03) + 0.007) for a in [k * math.pi / 8 for k in range(17)]])}, r=0.0065)')]  # twig nest
    + deco_egg(0.0, 0.03, 3.2, 'egg_lilac', 'egg_yellow')
    + [box('egg_pink', 0.02, 0.008, 0.012, -0.012, -0.018, 0.116, 30), box('egg_pink', 0.02, 0.008, 0.012, 0.012, -0.018, 0.116, -30), ball('egg_yellow', 0.005, 0.0, -0.018, 0.113, 1.0, 6)])
# 8 Halloween (Jack-o'-Lantern): a crooked haunted house with a tower and glowing windows, gravestones and an iron fence, jack-o'-lanterns, a cauldron, twisted trees, bats, the moon
G['halloween'] = ([box('haunted', 0.09, 0.075, 0.14, 0, 0.08, 0, 4), roof('haunted_roof', 0.11, 0.085, 0.06, 0, 0.08, 0.14, 4), box('haunted', 0.032, 0.032, 0.09, 0.038, 0.075, 0.14, -3), cone('haunted_roof', 0.026, 0.06, 0.038, 0.075, 0.23, 4)]
    + [boxr('win_orange', 0.016, 0.004, 0.02, 0, 0.08, 4, lx, -0.04, z) for lx, z in ((-0.025, 0.09), (0.025, 0.09), (-0.025, 0.04))] + [boxr('glow_green', 0.012, 0.004, 0.016, 0.038, 0.075, -3, 0, -0.018, 0.19)]
    + [boxr('door', 0.02, 0.004, 0.04, 0, 0.08, 4, 0.02, -0.04, 0)]
    + sum((gravestone(x, y, k) for k, (x, y) in enumerate(((-0.12, -0.05), (-0.08, -0.1), (-0.15, 0.02), (0.11, -0.08), (0.15, -0.02)))), [])
    + jack(0.03, -0.07, 1.2) + jack(-0.1, -0.12, 0.9) + jack(0.12, 0.04, 1.0) + jack(-0.06, 0.03, 0.8)
    + [cyl('cauldron', 0.02, 0.02, 0.07, -0.03, 0.004, 10), cyl('glow_green', 0.017, 0.003, 0.07, -0.03, 0.022, 10)] + [cyl('cauldron', 0.002, 0.008, 0.07 + dx, -0.03 + dy, 0, 4) for dx, dy in ((0.012, 0.0), (-0.006, 0.01), (-0.006, -0.01))]
    + twisted_tree(-0.16, 0.08, 1.0) + twisted_tree(0.16, 0.1, 0.9) + twisted_tree(-0.09, 0.16, 0.7)
    + [ball('moon', 0.02, -0.1, 0.12, 0.3, 1.0, 10)])

# ---- batch 12 (owner 2026-12-11: "do all 6"): hero pieces, per-globe floors, finishes ----
# ice palace: a second tier on the keep, a gate arch, pennant flags on the towers
G['ice'] += ([cyl('ice_wall', 0.036, 0.05, 0, 0.06, 0.1, 12), cone('ice_spire', 0.042, 0.07, 0, 0.06, 0.15, 12), cone('glow_blue', 0.006, 0.02, 0, 0.06, 0.22, 6)]
    + [box('ice_wall', 0.012, 0.014, 0.06, x, -0.004, 0) for x in (-0.024, 0.024)] + [('ice_wall', f'revolve({P([(0.018, 0), (0.03, 0), (0.03, 0.012), (0.018, 0.012)])}, segs=10) | rot(90,0,0) | move(0,-0.004,{floor_z(0, 0) + 0.06:.4f})')]
    + sum(([cyl('tower_trim', 0.0012, 0.03, x, y, 0.215, 4), box('flag', 0.016, 0.002, 0.01, x + 0.008, y, 0.235)] for x, y in ((-0.075, 0.02), (0.075, 0.02), (-0.06, 0.12), (0.06, 0.12))), []))
# New Year's Eve: a stepped base, a balcony and a second clock face on the tower
G['nye'] += ([box('tower_trim', 0.09, 0.09, 0.02, 0, 0.1), box('tower_trim', 0.078, 0.078, 0.014, 0, 0.1, 0.02), box('tower_trim', 0.082, 0.082, 0.008, 0, 0.1, 0.105)]
)

# each globe's own floor colour: tools/bake_ao.py builds a fine floor grid per globe so contact shadows can be baked into it
FLOORS = dict(re.findall(r"id: '(\w+)'[^\n]*?floor: '(#[0-9a-fA-F]{6})'", open('config.js').read()))
assert len(FLOORS) == 8, FLOORS
for gid, col in FLOORS.items():
    PAL['floor_' + gid] = col
# ---- batch 13: each globe gets its own base (owner 2026-12-11: "8 individual would match references better") ----
# The glass dome stays one shared size (approved mitten grip, table spots). A globe listed in OWN_BASE draws this base
# inside its baked interior meshes (no extra draw call) and the shared base, band and trim are hidden for it in the game.
# Footprint: radius 0.31 or less sideways (table spots are 0.62 apart); the base top is the floor height BASE_H.
PAL.update({'drum_red': '#C8303A', 'hoop_green': '#2F7A58', 'cord_gold': '#E2B85A'})
def base_workshop():  # a toy drum: red lacquer shell, green hoops, gold zigzag cord, a wind-up key at the back corner
    out = [('drum_red', f'revolve({P([(0, 0.02), (0.283, 0.02)] + [(0.283, 0.02 + 0.1 * k / 8) for k in range(1, 8)] + [(0.283, 0.12), (0, 0.12)])}, segs=32)'),  # rows up the side so the baked shadow stays at the hoops
           ('hoop_green', f'revolve({P([(0, 0), (0.296, 0), (0.302, 0.006), (0.302, 0.02), (0.296, 0.026), (0, 0.026)])}, segs=32)'),
           ('hoop_green', f'revolve({P([(0, 0.114), (0.296, 0.114), (0.302, 0.12), (0.302, 0.132), (0.292, BASE_H), (0, BASE_H)])}, segs=32)')]
    zz = [(0.287 * math.cos(math.radians(k * 30)), 0.287 * math.sin(math.radians(k * 30)), 0.032 if k % 2 == 0 else 0.106) for k in range(13)]
    out.append(('cord_gold', f'tube({P(zz)}, r=0.0045)'))
    out += [('cord_gold', f'revolve({P([(0, 0), (0.0075, 0), (0.0075, 0.004), (0, 0.006)])}, segs=8) | rot(90,0,0) | rot(0,0,{k * 30 - 90}) | move({0.288 * math.cos(math.radians(k * 30)):.4f},{0.288 * math.sin(math.radians(k * 30)):.4f},{z:.4f})')
            for k in range(12) for z in ((0.032 if k % 2 == 0 else 0.106),)]
    a = math.radians(45); ca, sa = math.cos(a), math.sin(a)  # key at the back-right corner, pointing away from the camera
    out += [('cord_gold', f'cyl(0.009, 0.055, segs=8) | rot(0,90,0) | rot(0,0,45) | move({0.305 * ca:.4f},{0.305 * sa:.4f},0.075)'),
            ('cord_gold', f'cyl(0.016, 0.012, segs=12) | rot(0,90,0) | rot(0,0,45) | move({0.335 * ca:.4f},{0.335 * sa:.4f},0.075)')]
    for dz in (-0.034, 0.034):  # the two lobes of the key's bow, flat to the camera's side view
        out.append(('cord_gold', f'sphere(0.03, segs=10) | scale(0.42,1,1) | rot(0,0,45) | move({0.358 * ca:.4f},{0.358 * sa:.4f},{0.075 + dz:.4f})'))
    return out
def lathe(m, prof, segs=32, step=0.012):  # revolve with extra rows on long sides, so baked shadows stay near the corners
    out = [prof[0]]
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        n = max(1, int(math.hypot(r1 - r0, z1 - z0) / step)) if r0 > 0 and r1 > 0 else 1
        out += [(r0 + (r1 - r0) * k / n, z0 + (z1 - z0) * k / n) for k in range(1, n + 1)]
    return (m, f'revolve({P(out)}, segs={segs})')
def around(expr_at, n, r, z, a0=0.0):  # n copies of a part facing outward round the base; expr_at builds it facing -y at the origin
    return [expr_at(k) + f' | move(0,{-r:.4f},{z:.4f}) | rot(0,0,{a0 + k * 360 / n:.2f})' for k in range(n)]
def ring_band(m, r0, r1, z0, z1, segs=32): return (m, f'revolve({P([(r0, z0), (r1, z0), (r1, z1), (r0, z1)])}, segs={segs})')
PAL.update({'frost_base': '#BFE0F7', 'frost_deep': '#7FB2E0', 'icicle': '#EAF7FF', 'navy': '#22264A', 'star_gold': '#F2C14E', 'clock_face': '#FFF6E0',
            'lacquer_red': '#A40D26', 'choco_box': '#5A3022', 'box_pink': '#F2A9C6', 'ribbon_red': '#D23A44', 'weave': '#C29560', 'weave_dark': '#8E6438',
            'iron_base': '#2E2A36', 'haunted_purple': '#5A2E78', 'pumpkin_base': '#FF8A1E'})
def base_ice():  # frosted crystal: ten flat facets, a deep-blue lip, icicles hanging from the rim
    out = [lathe('frost_base', [(0, 0), (0.30, 0), (0.306, 0.02), (0.29, 0.106), (0.3, 0.114)], segs=10),
           lathe('frost_deep', [(0, 0.114), (0.3, 0.114), (0.3, 0.128), (0.282, BASE_H), (0, BASE_H)], segs=10)]
    for k in range(20):
        a = math.radians(k * 18 + 9); L = (0.03, 0.045, 0.024, 0.038)[k % 4]
        out.append(('icicle', f'revolve({P([(0, 0), (0.008, 0), (0, L)])}, segs=5) | rot(180,0,0) | move({0.296 * math.cos(a):.4f},{0.296 * math.sin(a):.4f},0.116)'))
    return out
def star5(R, r): return [((R if k % 2 == 0 else r) * math.sin(k * math.pi / 5), (R if k % 2 == 0 else r) * math.cos(k * math.pi / 5)) for k in range(10)]
def base_nye():  # navy plinth with gold trims, a ring of gold stars, a little clock face at the front
    out = [lathe('navy', [(0, 0.016), (0.29, 0.016), (0.29, 0.112), (0, 0.112)]),
           ring_band('star_gold', 0, 0.305, 0, 0.016), ring_band('star_gold', 0, 0.302, 0.112, 0.126),
           lathe('navy', [(0, 0.126), (0.298, 0.126), (0.284, BASE_H), (0, BASE_H)])]
    out += [('star_gold', e) for e in around(lambda k: f'extrude2d({P(star5(0.016, 0.0068))}, 0, 0.006) | rot(90,0,0)', 9, 0.288, 0.052, 20)]
    out += [('clock_face', 'cyl(0.034, 0.008, segs=20) | rot(90,0,0) | move(0,-0.29,0.064)'), ('star_gold', f'revolve({P([(0.034, 0), (0.04, 0), (0.04, 0.01), (0.034, 0.01)])}, segs=20) | rot(90,0,0) | move(0,-0.288,0.064)'),
            ('clock_hand', 'box(0.003,0.003,0.026) | move(0,-0.3,0.074)'), ('clock_hand', 'box(0.018,0.003,0.003) | move(0.008,-0.3,0.064)')]
    return out
def base_lny():  # red lacquer octagon with a waist, a gold band, four gold feet
    out = [lathe('lacquer_red', [(0, 0.022), (0.292, 0.022), (0.302, 0.032), (0.302, 0.05), (0.28, 0.062), (0.28, 0.1), (0.302, 0.112), (0.302, 0.128), (0.286, BASE_H), (0, BASE_H)], segs=8),
           ring_band('lny_gold', 0.27, 0.286, 0.072, 0.09, segs=8), ring_band('lny_gold', 0.27, 0.306, 0.04, 0.046, segs=8)]
    for k in range(4):
        a = math.radians(45 + 90 * k)
        out.append(('lny_gold', f'sphere(0.032, segs=10) | scale(1,1,0.7) | move({0.245 * math.cos(a):.4f},{0.245 * math.sin(a):.4f},0.022)'))
    return out
def heart_pts(sx, sy, dy, n=40):
    return [(sx * 16 * math.sin(t) ** 3, dy + sy * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)))
            for t in [2 * math.pi * k / n for k in range(n)]]
def base_valentine():  # heart-shaped chocolate box, pink lid and foot, a red bow at the point (toward the camera)
    # a chubby heart, 0.60 wide and 0.51 deep (shelf depth 0.5, table spots 0.62 apart), point toward -y (the camera);
    # it cannot hold the dome's circle, so a round pink lid on top carries the dome
    H = heart_pts(0.0189, 0.0175, 0.04)
    H2 = heart_pts(0.0194, 0.018, 0.04)
    out = [('choco_box', f'extrude2d({P(H)}, {0.02 + 0.02 * k:.3f}, {0.04 + 0.02 * k:.3f})') for k in range(5)]
    out += [('box_pink', f'extrude2d({P(H2)}, 0, 0.02)'), ('box_pink', f'extrude2d({P(H2)}, 0.12, 0.132)'),
            ('box_pink', f'revolve({P([(0, 0.13), (0.236, 0.13), (0.24, 0.134), (0.232, BASE_H), (0, BASE_H)])}, segs=32)')]
    tip = min(H, key=lambda q: q[1]); bx, by = tip[0], tip[1] + 0.01
    out += [('ribbon_red', f'sphere(0.026, segs=10) | scale(1,0.45,0.6) | rot(0,{d * 30},0) | move({bx + d * 0.024:.4f},{by:.4f},0.1)') for d in (-1, 1)]
    out += [('ribbon_red', f'sphere(0.011, segs=8) | move({bx:.4f},{by - 0.004:.4f},0.1)')]
    return out
def base_easter():  # woven basket: alternating light and dark weave rows, pastel eggs set in the side, a rope rim
    out = [lathe('weave', [(0, 0), (0.27, 0), (0.29, 0.02), (0, 0.02)])]
    for k in range(6):
        z0 = 0.02 + 0.016 * k
        out.append(lathe('weave' if k % 2 else 'weave_dark', [(0, z0), (0.29 + 0.0025 * k, z0), (0.292 + 0.0025 * k, z0 + 0.008), (0.29 + 0.0025 * (k + 1), z0 + 0.016), (0, z0 + 0.016)], segs=24))
    out.append(('weave_dark', f'revolve({P([(0.27, 0.116), (0.304, 0.116), (0.31, 0.128), (0.304, BASE_H), (0, BASE_H), (0, 0.116)])}, segs=24)'))
    for k in range(8):
        a = math.radians(k * 45 + 22.5)
        out.append((('egg_pink', 'egg_blue', 'egg_yellow', 'egg_lilac')[k % 4], f'sphere(0.022, segs=10) | scale(0.75,0.75,1) | move({0.298 * math.cos(a):.4f},{0.298 * math.sin(a):.4f},0.07)'))
    return out
def base_halloween():  # dark iron with a purple band, iron spikes round the rim, standing on four pumpkins
    out = [lathe('iron_base', [(0, 0.03), (0.286, 0.03), (0.296, 0.04), (0.282, 0.06), (0.282, 0.1), (0.298, 0.112), (0.298, 0.128), (0.284, BASE_H), (0, BASE_H)], segs=7),
           ring_band('haunted_purple', 0.27, 0.287, 0.068, 0.092, segs=7)]
    for k in range(4):
        a = math.radians(45 + 90 * k); x, y = 0.24 * math.cos(a), 0.24 * math.sin(a)
        out += [('pumpkin_base', f'sphere(0.036, segs=10) | scale(1,1,0.72) | move({x:.4f},{y:.4f},0.026)'), ('stem', f'cyl(0.005, 0.012, segs=5) | move({x:.4f},{y:.4f},0.048)')]
    for k in range(14):
        a = math.radians(k * 360 / 14)
        out.append(('iron', f'revolve({P([(0, 0), (0.006, 0), (0, 0.026)])}, segs=4) | move({0.292 * math.cos(a):.4f},{0.292 * math.sin(a):.4f},0.128)'))
    return out
# the village keeps the shared base: it is the reference's rim (chocolate #633C2A with a gold line, measured 2026-12-11)
OWN_BASE = {'workshop': base_workshop, 'ice': base_ice, 'nye': base_nye, 'lny': base_lny, 'valentine': base_valentine, 'easter': base_easter, 'halloween': base_halloween}
for gid, fn in OWN_BASE.items(): G[gid] = G[gid] + fn()

# ---- batch 18: the other seven globes at the village's detail level (owner 2026-12-11: "work on all") ----
PAL.update({'horse_white': '#F7F2EC', 'navy': '#22264A', 'skin': '#F2C9A8', 'ice_pond': '#CFE9FF', 'penguin_black': '#22262E', 'penguin_white': '#F7F8FC',
            'beak': '#F2A23A', 'disco': '#D8DCE8', 'cloth': '#FFF6E0', 'bottle': '#2F5A3A', 'drumskin': '#F3E3C0', 'mandarin': '#FF9A1E', 'leaf': '#3F8A4F',
            'ghost': '#F0F2FF', 'scarecrow': '#9A7448', 'witch': '#2A2238', 'tulip_red': '#E0405A', 'tulip_yellow': '#F6D36B', 'tulip_pink': '#F29AC0',
            'teddy_pink': '#F2A9C6', 'lion_fur': '#FFF3E6', 'lion_leg': '#F2C14E', 'candle': '#FFF3E6', 'wheel': '#3A3A48'})
def sph(m, r, x, y, z, sx=1.0, sy=1.0, sz=1.0, segs=8):  # sphere centred at height z above the floor at (x, y)
    return (m, f'sphere({r:.4f}, segs={segs}) | scale({sx},{sy},{sz}) | move({x:.4f},{y:.4f},{floor_z(x, y) + z:.4f})')
def tb(m, pts, x0, y0, r):  # tube through points given relative to the floor at (x0, y0)
    f = floor_z(x0, y0); return (m, f'tube({P([(px, py, f + pz) for px, py, pz in pts])}, r={r:.4f})')
def fl(x, y, z): return (x, y, floor_z(x, y) + z)
def soldier(x, y):  # wind-up toy soldier: navy legs, red coat, white strap, tall black hat
    return [cyl('hoop_green', 0.009, 0.003, x, y, 0, 10), box('navy', 0.009, 0.006, 0.014, x, y, 0.003), cyl('drum_red', 0.0062, 0.017, x, y, 0.016, 8),
            box('candy_white', 0.002, 0.0125, 0.0165, x, y, 0.0165, 0), sph('skin', 0.0052, x, y, 0.038), cyl('coal', 0.0056, 0.014, x, y, 0.041, 8), sph('gold', 0.0022, x, y - 0.006, 0.046, segs=6)]
def rocking_horse(x, y):  # facing -x
    out = [tb('drum_red', [(x - 0.03, y + sy * 0.007, 0.008), (x - 0.012, y + sy * 0.007, 0.001), (x + 0.012, y + sy * 0.007, 0.001), (x + 0.03, y + sy * 0.007, 0.008)], x, y, 0.002) for sy in (-1, 1)]
    out += [cyl('horse_white', 0.0026, 0.016, x + dx, y + dy, 0.003, 6) for dx in (-0.012, 0.012) for dy in (-0.006, 0.006)]
    out += [sph('horse_white', 0.011, x, y, 0.026, 1.6, 0.85, 0.85, 10), box('drum_red', 0.014, 0.017, 0.004, x, y, 0.034), cyl('horse_white', 0.005, 0.014, x - 0.017, y, 0.028, 6),
            sph('horse_white', 0.0068, x - 0.022, y, 0.045, 1.4, 0.8, 0.9, 8), tb('teddy', [(x - 0.012, y, 0.04), (x - 0.017, y, 0.048), (x - 0.02, y, 0.052)], x, y, 0.0028),
            tb('teddy', [(x + 0.017, y, 0.03), (x + 0.025, y, 0.024), (x + 0.028, y, 0.014)], x, y, 0.0025), sph('coal', 0.0015, x - 0.026, y - 0.005, 0.047, segs=5)]
    return out
def abc_blocks(x, y): return [box('toy_blue', 0.016, 0.016, 0.016, x, y, 0, 10), box('toy_yellow', 0.016, 0.016, 0.016, x + 0.018, y + 0.002, 0, -8), box('toy_red', 0.015, 0.015, 0.015, x + 0.009, y + 0.001, 0.016, 25)]
def teddy(x, y, col='teddy', heart_col=None):  # sitting bear, optionally holding a heart
    out = [sph(col, 0.012, x, y, 0.012, 1.0, 0.9, 1.0, 10), sph(col, 0.0085, x, y - 0.002, 0.03, segs=10), sph(col, 0.0034, x - 0.007, y, 0.037, segs=6), sph(col, 0.0034, x + 0.007, y, 0.037, segs=6),
           sph('cloth', 0.0036, x, y - 0.009, 0.028, segs=6), sph('coal', 0.0014, x, y - 0.012, 0.029, segs=5),
           sph(col, 0.0045, x - 0.008, y - 0.009, 0.004, 1.0, 1.4, 0.9, 6), sph(col, 0.0045, x + 0.008, y - 0.009, 0.004, 1.0, 1.4, 0.9, 6)]
    if heart_col: out += heart(heart_col, 0.45, x, y - 0.016, 0.01)
    return out
WORKSHOP_DETAIL = (light_string(fl(-0.16, -0.1, 0.072), fl(0.16, -0.1, 0.072), 0.022, 13)
                   + soldier(-0.075, -0.115) + soldier(-0.05, -0.122) + soldier(-0.025, -0.129)
                   + rocking_horse(0.07, -0.125) + abc_blocks(0.005, -0.095) + teddy(0.118, -0.07))
def penguin(x, y, rz=0.0):
    a = math.radians(rz); fx, fy = -math.sin(a) * 0.006, -math.cos(a) * 0.006
    return [sph('penguin_black', 0.009, x, y, 0.012, 0.9, 0.85, 1.35, 10), sph('penguin_white', 0.0068, x + fx, y + fy, 0.011, 0.8, 0.6, 1.2, 8), sph('penguin_black', 0.0062, x, y, 0.027, segs=8),
            ('beak', f'revolve({P([(0, 0), (0.0022, 0), (0, 0.006)])}, segs=5) | rot(90,0,{rz:.1f}) | move({x + fx * 1.3:.4f},{y + fy * 1.3:.4f},{floor_z(x, y) + 0.027:.4f})'),
            sph('beak', 0.003, x - 0.003, y + fy * 0.3, 0.001, 1.4, 1.0, 0.5, 5), sph('beak', 0.003, x + 0.003, y + fy * 0.3, 0.001, 1.4, 1.0, 0.5, 5)]
def crystal_lamp(x, y): return [cyl('ice_deep', 0.0025, 0.05, x, y, 0, 6), ('glow_blue', f'revolve({P([(0, 0), (0.007, 0.008), (0, 0.022)])}, segs=6) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.05:.4f})')]
ICE_DETAIL = ([('ice_pond', f'cyl(0.045, 0.003, segs=24) | scale(1.3,0.8,1) | move(-0.075,-0.14,{floor_z(-0.075, -0.14) - 0.001:.4f})')]
              + penguin(-0.09, -0.135, 15) + penguin(-0.06, -0.148, -20) + penguin(0.075, -0.135, -10)
              + crystal_lamp(-0.04, -0.045) + crystal_lamp(0.04, -0.045)
              + light_string(fl(-0.075, 0.0, 0.12), fl(0.075, 0.0, 0.12), 0.03, 12, ('glow_blue', 'glow_white')))
def party_table(x, y):
    return [cyl('coal', 0.003, 0.028, x, y, 0, 6), cyl('coal', 0.01, 0.003, x, y, 0, 10), cyl('cloth', 0.021, 0.004, x, y, 0.028, 16),
            ('gold', f'revolve({P([(0, 0), (0.0025, 0), (0.0006, 0.004), (0.0006, 0.008), (0.004, 0.014), (0, 0.012)])}, segs=6) | move({x - 0.008:.4f},{y - 0.004:.4f},{floor_z(x, y) + 0.032:.4f})'),
            ('gold', f'revolve({P([(0, 0), (0.0025, 0), (0.0006, 0.004), (0.0006, 0.008), (0.004, 0.014), (0, 0.012)])}, segs=6) | move({x + 0.002:.4f},{y - 0.011:.4f},{floor_z(x, y) + 0.032:.4f})'),
            cyl('disco', 0.007, 0.01, x + 0.008, y + 0.004, 0.032, 10), cyl('bottle', 0.003, 0.016, x + 0.008, y + 0.004, 0.034, 8), cyl('bottle', 0.0012, 0.006, x + 0.008, y + 0.004, 0.05, 6),
            cyl('candle', 0.0022, 0.008, x - 0.004, y + 0.009, 0.032, 6), sph('glow_gold', 0.0022, x - 0.004, y + 0.009, 0.042, 1, 1, 1.5, 5)]
NYE_DETAIL = ([cyl('gold', 0.003, 0.13, x, -0.075, 0, 6) for x in (-0.15, 0.15)] + [sph('gold', 0.005, x, -0.075, 0.132, segs=6) for x in (-0.15, 0.15)]
              + light_string(fl(-0.15, -0.075, 0.128), fl(0.15, -0.075, 0.128), 0.02, 16, ('glow_gold', 'glow_pink', 'glow_blue', 'glow_white'))
              + [tb('wire', [(0, -0.075, 0.108), (0, -0.075, 0.094)], 0, -0.075, 0.0008), sph('disco', 0.017, 0, -0.075, 0.077, segs=8)]
              + [sph('glow_white', 0.0025, 0.012 * math.cos(a), -0.075 - 0.014, 0.077 + 0.012 * math.sin(a), segs=4) for a in (0.4, 1.9, 3.6, 5.0)]
              + party_table(-0.125, -0.125) + party_table(0.125, -0.13))
def lion_dance(x, y):  # lion-dance costume facing -x: big head with eyes and horn, cloth body with a gold belly line, four legs
    out = [('lion_red', f'box(0.036,0.032,0.026){bev(0.036, 0.032, 0.026)} | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.046:.4f})'),
           ('lion_gold', f'box(0.03,0.028,0.008){bev(0.03, 0.028, 0.008)} | move({x - 0.004:.4f},{y:.4f},{floor_z(x, y) + 0.03:.4f})'),
           sph('penguin_white', 0.0068, x - 0.017, y - 0.008, 0.052, segs=8), sph('penguin_white', 0.0068, x - 0.017, y + 0.008, 0.052, segs=8),
           sph('coal', 0.0032, x - 0.023, y - 0.008, 0.053, segs=6), sph('coal', 0.0032, x - 0.023, y + 0.008, 0.053, segs=6),
           ('lny_gold', f'revolve({P([(0, 0), (0.005, 0), (0, 0.018)])}, segs=6) | rot(0,-20,0) | move({x - 0.004:.4f},{y:.4f},{floor_z(x, y) + 0.059:.4f})'),
           sph('lion_fur', 0.006, x + 0.004, y - 0.013, 0.06, segs=6), sph('lion_fur', 0.006, x + 0.004, y + 0.013, 0.06, segs=6), sph('lion_fur', 0.007, x + 0.012, y, 0.062, segs=6)]
    body = [(x + 0.016, y, 0.046), (x + 0.04, y, 0.05), (x + 0.065, y, 0.044), (x + 0.085, y, 0.032)]
    out += [tb('lion_red', body, x, y, 0.016), tb('lion_gold', [(px, py, pz - 0.013) for px, py, pz in body], x, y, 0.005), sph('lion_fur', 0.008, x + 0.093, y, 0.03, segs=8)]
    out += [cyl('lion_leg', 0.004, 0.03, x + dx, y + dy, 0, 6) for dx in (0.008, 0.07) for dy in (-0.008, 0.008)]
    return out
def lny_drum(x, y):
    return [cyl('pagoda', 0.0025, 0.03, x + 0.018 * math.cos(a), y + 0.018 * math.sin(a), 0, 5) for a in (0.5, 2.6, 4.7)] + \
           [cyl('lacquer_red', 0.023, 0.024, x, y, 0.026, 16), cyl('drumskin', 0.021, 0.002, x, y, 0.05, 16),
            ('lny_gold', f'revolve({P([(0.0228, 0), (0.0245, 0), (0.0245, 0.003), (0.0228, 0.003)])}, segs=16) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.046:.4f})'),
            ('pagoda', f'cyl(0.0015, 0.03, segs=4) | rot(0,60,30) | move({x + 0.01:.4f},{y - 0.01:.4f},{floor_z(x, y) + 0.055:.4f})')]
def mandarin_tree(x, y):
    out = [cyl('lacquer_red', 0.018, 0.022, x, y, 0, 12), cyl('lny_gold', 0.0195, 0.004, x, y, 0.02, 12), cyl('bare', 0.003, 0.02, x, y, 0.022, 5), sph('leaf', 0.022, x, y, 0.058, 1, 1, 0.9, 10)]
    out += [sph('mandarin', 0.0042, x + 0.02 * math.cos(a), y + 0.02 * math.sin(a), 0.058 + 0.01 * math.sin(3 * a), segs=6) for a in [k * 1.05 + 0.3 for k in range(6)]]
    return out
LNY_DETAIL = lion_dance(0.03, -0.13) + lny_drum(-0.09, -0.13) + mandarin_tree(0.15, -0.085)
def picnic(x, y):
    out = [box(('candy', 'candy_white')[(i + j) % 2], 0.012, 0.012, 0.002, x - 0.018 + 0.012 * i, y - 0.012 + 0.012 * j, 0) for i in range(4) for j in range(3)]
    H = [(0.0007 * 16 * math.sin(t) ** 3, 0.0007 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [2 * math.pi * k / 24 for k in range(24)]]
    f = floor_z(x, y)
    out += [('choco_box', f'extrude2d({P([(x - 0.004 + px, y + py) for px, py in H])}, {f + 0.002:.4f}, {f + 0.009:.4f})'), ('box_pink', f'extrude2d({P([(x - 0.004 + px, y + py) for px, py in H])}, {f + 0.009:.4f}, {f + 0.011:.4f})')]
    out += [cyl('cloth', 0.004, 0.006, x + dx, y + dy, 0.002, 8) for dx, dy in ((0.014, -0.006), (0.016, 0.007))]
    return out
VALENTINE_DETAIL = (picnic(0.0, -0.085) + teddy(0.09, -0.055, 'teddy_pink', 'candy')
                    + light_string(fl(-0.04, 0.03, 0.074), fl(0.06, 0.066, 0.08), 0.015, 8, ('glow_pink', 'glow_white')))
def tulip(x, y, col):  # tulip: stem, a long leaf, a cup taller than wide with three pointed petal tips (batch 24: read as cubes)
    f = floor_z(x, y)
    out = [cyl('stem', 0.0013, 0.026, x, y, 0, 4), (col, f'revolve({P([(0, 0), (0.0032, 0.002), (0.0045, 0.007), (0.004, 0.011), (0, 0.0105)])}, segs=6) | move({x:.4f},{y:.4f},{f + 0.024:.4f})'),
           ('stem', f'extrude2d({P([(0, 0), (0.003, 0.008), (0.0015, 0.018), (-0.0005, 0.008)])}, 0, 0.001) | rot(90,0,0) | rot(0,0,25) | move({x:.4f},{y:.4f},{f:.4f})')]
    out += [(col, f'revolve({P([(0, 0), (0.0017, 0), (0, 0.0045)])}, segs=4) | move({x + 0.0033 * math.cos(a):.4f},{y + 0.0033 * math.sin(a):.4f},{f + 0.034:.4f})') for a in (1.6, 3.7, 5.8)]
    return out
def wheelbarrow(x, y):  # facing -x: red tray of eggs, one wheel at the front, two handles and legs at the back
    out = [('sled_red', f'box(0.036,0.026,0.012) | bevel(all, 0.002) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.022:.4f})'),
           ('wheel', f'cyl(0.009, 0.005, segs=12) | rot(90,0,0) | move({x - 0.022:.4f},{y + 0.0025:.4f},{floor_z(x, y) + 0.009:.4f})')]
    out += [tb('wood', [(x - 0.022, y + sy * 0.004, 0.01), (x + 0.02, y + sy * 0.01, 0.02), (x + 0.036, y + sy * 0.012, 0.026)], x, y, 0.0016) for sy in (-1, 1)]
    out += [cyl('wood', 0.0016, 0.018, x + 0.014, y + sy * 0.01, 0, 4) for sy in (-1, 1)]
    out += [(c, ELL(0.006, 8) + f' | scale(1,1,1.3) | move({x + dx:.4f},{y + dy:.4f},{floor_z(x, y) + 0.032:.4f})') for c, dx, dy in (('egg_pink', -0.008, -0.005), ('egg_blue', 0.004, 0.005), ('egg_yellow', 0.009, -0.004), ('egg_lilac', -0.004, 0.006))]
    return out
def bunting(p0, p1, n, cols=('egg_pink', 'egg_blue', 'egg_yellow', 'egg_lilac')):
    out = [('wire', f'tube({P([(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t - 0.012 * 4 * t * (1 - t)) for t in [k / 10 for k in range(11)]])}, r=0.0009)')]
    for k in range(n):
        t = (k + 0.5) / n; x, y, z = (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t - 0.012 * 4 * t * (1 - t))
        out.append((cols[k % len(cols)], f'extrude2d({P([(-0.006, 0), (0.006, 0), (0, -0.012)])}, 0, 0.0015) | rot(90,0,0) | move({x:.4f},{y:.4f},{z:.4f})'))
    return out
EASTER_DETAIL = (sum((tulip(-0.085 + 0.012 * k, -0.14 + 0.006 * (k % 2), ('tulip_red', 'tulip_yellow', 'tulip_pink')[k % 3]) for k in range(6)), [])
                 + wheelbarrow(0.085, -0.135) + bunting(fl(-0.04, 0.15, 0.1), fl(0.12, 0.13, 0.09), 9))
def scarecrow(x, y):
    return [cyl('bare', 0.0025, 0.06, x, y, 0, 5), box('bare', 0.05, 0.004, 0.004, x, y, 0.046), box('scarecrow', 0.022, 0.01, 0.024, x, y, 0.026), box('haunted_purple', 0.008, 0.011, 0.008, x + 0.005, y, 0.03),
            sph('pumpkin', 0.011, x, y, 0.064, 1.1, 1.0, 0.9, 10), cyl('stem', 0.002, 0.004, x, y, 0.073, 5), box('coal', 0.004, 0.003, 0.003, x - 0.004, y - 0.0105, 0.066), box('coal', 0.004, 0.003, 0.003, x + 0.004, y - 0.0105, 0.066),
            cyl('witch', 0.014, 0.002, x, y, 0.072, 12), ('witch', f'revolve({P([(0, 0), (0.007, 0), (0, 0.022)])}, segs=8) | rot(0,15,0) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.073:.4f})')]
def ghost(x, y, z):
    return [('ghost', f'revolve({P([(0, 0), (0.013, 0.0), (0.012, 0.012), (0.009, 0.022), (0, 0.027)])}, segs=10) | rot(0,-8,0) | move({x:.4f},{y:.4f},{floor_z(x, y) + z:.4f})'),
            sph('coal', 0.0022, x - 0.004, y - 0.009, z + 0.018, 1, 0.6, 1.3, 5), sph('coal', 0.0022, x + 0.004, y - 0.009, z + 0.018, 1, 0.6, 1.3, 5)]
def candles(x, y): return sum(([cyl('candle', 0.0024, h, x + dx, y + dy, 0, 6), sph('glow_gold', 0.0024, x + dx, y + dy, h + 0.003, 1, 1, 1.6, 5)] for dx, dy, h in ((0.0, 0.0, 0.016), (0.007, 0.003, 0.011), (-0.006, 0.004, 0.008))), [])
HALLOWEEN_DETAIL = scarecrow(0.075, -0.135) + ghost(-0.035, -0.135, 0.03) + candles(-0.08, -0.125) + candles(0.105, -0.105) + candles(-0.135, -0.07)
for gid, extra in (('workshop', WORKSHOP_DETAIL), ('ice', ICE_DETAIL), ('nye', NYE_DETAIL), ('lny', LNY_DETAIL), ('valentine', VALENTINE_DETAIL), ('easter', EASTER_DETAIL), ('halloween', HALLOWEEN_DETAIL)):
    G[gid] = G[gid] + extra

# ---- batch 19 (owner 2026-12-11: "from father time onwards the detail are lacking"): a back row of buildings over the front props,
# layered heights and lit windows, measured by edge density from the play camera (target: at least the workshop's 0.146)
PAL.update({'city': '#4A5078', 'city_dark': '#2E3352', 'sand': '#E8C27A', 'shop_mint': '#BFE8D8', 'thatch': '#D9B26A', 'stone': '#9A96A6',
            'moon_wall': '#B3202E', 'awning_pink': '#F29AC0'})
def lit_building(x, y, w, d, h, rz=0.0, wall='city'):  # a city block with a grid of lit windows on its front face and a roof edge
    out = [box(wall, w, d, h, x, y, 0, rz), box('city_dark', w + 0.004, d + 0.004, 0.005, x, y, h, rz)]
    cols = max(2, int(w / 0.014)); rows = max(2, int((h - 0.02) / 0.02))
    for i in range(cols):
        for j in range(rows):
            if (i * 7 + j * 3) % 5 == 0: continue  # a few dark windows so the grid reads as real
            out.append(boxr('glow_gold' if (i + j) % 3 else 'glow_white', 0.0065, 0.003, 0.009, x, y, rz, -w / 2 + w * (i + 0.5) / cols, -d / 2 - 0.0012, 0.012 + j * 0.02))
    return out
def hourglass(x, y):  # Father Time's giant hourglass: gold ends, three posts, glass with the sand running down
    f = floor_z(x, y)
    out = [cyl('gold', 0.022, 0.006, x, y, 0, 12), cyl('gold', 0.022, 0.006, x, y, 0.082, 12)]
    out += [cyl('gold', 0.0022, 0.076, x + 0.018 * math.cos(a), y + 0.018 * math.sin(a), 0.006, 6) for a in (0.6, 2.7, 4.8)]
    out += [('ice', f'revolve({P([(0, 0), (0.015, 0), (0.016, 0.012), (0.003, 0.036), (0, 0.036)])}, segs=12) | move({x:.4f},{y:.4f},{f + 0.006:.4f})'),
            ('ice', f'revolve({P([(0, 0), (0.003, 0), (0.016, 0.024), (0.015, 0.036), (0, 0.036)])}, segs=12) | move({x:.4f},{y:.4f},{f + 0.046:.4f})'),
            ('sand', f'revolve({P([(0, 0), (0.0135, 0), (0, 0.014)])}, segs=12) | move({x:.4f},{y:.4f},{f + 0.007:.4f})'),
            ('sand', f'revolve({P([(0, 0), (0.002, 0), (0.009, 0.012), (0, 0.012)])}, segs=10) | move({x:.4f},{y:.4f},{f + 0.05:.4f})'),
            cyl('sand', 0.0009, 0.03, x, y, 0.02, 4)]
    return out
def ball_mast(x, y):  # the countdown ball halfway down its mast
    return [cyl('city_dark', 0.004, 0.15, x, y, 0, 6), box('city_dark', 0.03, 0.006, 0.006, x, y, 0.15), sph('glow_white', 0.016, x, y, 0.1, segs=10),
            ('gold', f'revolve({P([(0.0165, 0), (0.0175, 0), (0.0175, 0.003), (0.0165, 0.003)])}, segs=12) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.098:.4f})'),
            box('glow_gold', 0.016, 0.004, 0.006, x, y - 0.004, 0.155)]
NYE_MORE = (lit_building(-0.13, 0.145, 0.05, 0.035, 0.12, 30) + lit_building(-0.07, 0.175, 0.04, 0.03, 0.16, 12) + lit_building(0.07, 0.172, 0.045, 0.03, 0.145, -12)
            + lit_building(0.12, 0.14, 0.05, 0.035, 0.105, -30) + [cyl('city_dark', 0.0015, 0.03, -0.07, 0.175, 0.165, 4), sph('glow_red', 0.003, -0.07, 0.175, 0.196, segs=5)]
            + [cyl('stone', 0.008, 0.012, 0.07, 0.172, 0.15, 8), ('city_dark', f'revolve({P([(0, 0), (0.009, 0), (0, 0.008)])}, segs=8) | move(0.07,0.172,{floor_z(0.07, 0.172) + 0.162:.4f})')]
            + hourglass(-0.15, -0.035) + ball_mast(0.155, -0.01))
def pagoda_tower(x, y, tiers=3):  # tiers of red walls, flared dark roofs with gold edges, a gold spire
    out = []; z = 0.0
    for k in range(tiers):
        w = 0.05 - (0.033 / max(1, tiers - 1)) * k * (2 / 3 if tiers > 3 else 1); h = 0.03 - 0.003 * k
        out += [box('pagoda', w, w, h, x, y, z, 45 * 0), ('lny_roof', f'revolve({P([(0, 0), (w * 0.95, 0), (w * 0.62, 0.016), (0, 0.022)])}, segs=4) | rot(0,0,45) | move({x:.4f},{y:.4f},{floor_z(x, y) + z + h:.4f})'),
                ('lny_gold', f'revolve({P([(w * 0.9, 0), (w * 0.96, 0), (w * 0.96, 0.003), (w * 0.9, 0.003)])}, segs=4) | rot(0,0,45) | move({x:.4f},{y:.4f},{floor_z(x, y) + z + h - 0.001:.4f})')]
        for lx in (-w * 0.22, w * 0.22): out.append(box('glow_gold', 0.007, 0.003, 0.012, x + lx, y - w / 2 - 0.001, z + h * 0.3))
        z += h + 0.016
    out += [('lny_gold', f'revolve({P([(0, 0), (0.004, 0), (0, 0.03)])}, segs=6) | move({x:.4f},{y:.4f},{floor_z(x, y) + z:.4f})')]
    return out
def moon_gate(x, y, rz):  # a red wall with a round opening
    f = floor_z(x, y)
    return [('moon_wall', f'box(0.09,0.012,0.075) | cut(cyl(0.026, 0.05, segs=20) | rot(90,0,0) | move(0,0,0.002)) | move(0,0,0.0375) | rot(0,0,{rz}) | move({x:.4f},{y:.4f},{f:.4f})'),
            ('lny_roof', f'box(0.1,0.022,0.008) | move(0,0,0.079) | rot(0,0,{rz}) | move({x:.4f},{y:.4f},{f:.4f})'),
            ('lny_gold', f'revolve({P([(0.026, -0.0065), (0.029, -0.0065), (0.029, 0.0065), (0.026, 0.0065)])}, segs=20) | rot(90,0,0) | move(0,0,0.0395) | rot(0,0,{rz}) | move({x:.4f},{y:.4f},{f:.4f})')]
def firecrackers(x, y, top, n=7):
    out = [tb('pagoda', [(x, y, top), (x, y, top - 0.006 * n)], x, y, 0.0008)]
    for k in range(n): out += [cyl('lantern', 0.0028, 0.0055, x + (0.003 if k % 2 else -0.003), y, top - 0.006 * (k + 1), 6)]
    return out + [sph('lny_gold', 0.003, x, y, top + 0.002, segs=5)]
def lantern_pole(x, y): return [cyl('pagoda', 0.0025, 0.12, x, y, 0, 6), box('pagoda', 0.03, 0.004, 0.004, x, y, 0.118)] + sum((lantern(x + dx, y, z, 0.6) for dx, z in ((-0.012, 0.09), (0.012, 0.09), (0.0, 0.055))), [])
LNY_MORE = (pagoda_tower(-0.09, 0.16, 4) + pagoda_tower(0.1, 0.15, 4) +  # the moon gate was hidden behind the right house: a second tower instead
            firecrackers(-0.06, 0.08, 0.1) + firecrackers(0.06, 0.08, 0.1)
            + [boxr('lantern', 0.008, 0.003, 0.05, x, 0.09, 0, 0, -0.008, 0.035) for x in (-0.06, 0.06)] + [boxr('lny_gold', 0.004, 0.0035, 0.04, x, 0.09, 0, 0, -0.0095, 0.04) for x in (-0.06, 0.06)]
            + lantern_pole(-0.16, -0.11) + [box('stone', 0.03, 0.022, 0.002, 0.0, y, 0) for y in (0.045, 0.02, -0.005, -0.03)])
def shop_awning(x, y, rz, w, col_a='awning_pink', col_b='candy_white'):
    out = []
    for k in range(6): out.append(boxr((col_a, col_b)[k % 2], w / 6, 0.022, 0.003, x, y, rz, -w / 2 + w * (k + 0.5) / 6, -0.035, 0.036))
    return out
def rose_cart(x, y):
    out = [box('wood', 0.034, 0.022, 0.014, x, y, 0.012), ('wheel', f'cyl(0.009, 0.004, segs=12) | rot(90,0,0) | move({x - 0.008:.4f},{y - 0.011:.4f},{floor_z(x, y) + 0.009:.4f})'),
           ('wheel', f'cyl(0.009, 0.004, segs=12) | rot(90,0,0) | move({x - 0.008:.4f},{y + 0.015:.4f},{floor_z(x, y) + 0.009:.4f})'), tb('wood', [(x + 0.017, y, 0.02), (x + 0.032, y, 0.028)], x, y, 0.0015)]
    out += [sph(('rose', 'candy', 'candy_white')[k % 3], 0.0045, x - 0.012 + 0.008 * (k % 4), y - 0.006 + 0.008 * (k // 4), 0.03, segs=6) for k in range(8)]
    return out
VALENTINE_MORE = (house2(-0.115, 0.1, 0.055, 0.045, 0.06, 25, 'shop_mint') + house2(0.115, 0.1, 0.055, 0.045, 0.06, -25, 'wall_cream')
                  + shop_awning(-0.115, 0.1, 25, 0.055) + shop_awning(0.115, 0.1, -25, 0.055, 'tile_blue', 'candy_white')
                  + [cyl('hedge', 0.003, 0.05, x, -0.05, 0.04, 5) for x in (-0.12, 0.12)] + heart('hedge', 0.75, -0.12, -0.05, 0.085) + heart('hedge', 0.75, 0.12, -0.05, 0.085)
                  + rose_cart(0.135, -0.12) + light_string(fl(-0.09, 0.08, 0.06), fl(0.09, 0.08, 0.06), 0.012, 9, ('glow_pink', 'glow_white', 'glow_red')))
def cottage(x, y, rz):  # the Easter Bunny's cottage: cream walls, thatched roof, round green door, window boxes of flowers
    out = [box('wall_cream', 0.065, 0.05, 0.045, x, y, 0, rz), roof('thatch', 0.078, 0.064, 0.04, x, y, 0.045, rz)]
    cx, cy = rot2(x, y, rz, 0.018, 0.01); out += [box('stone', 0.012, 0.012, 0.03, cx, cy, 0.06, rz)]
    out += [boxr('grass_dark', 0.016, 0.004, 0.026, x, y, rz, 0, -0.0255, 0), boxr('glow_gold', 0.012, 0.003, 0.012, x, y, rz, -0.02, -0.0255, 0.018), boxr('glow_gold', 0.012, 0.003, 0.012, x, y, rz, 0.02, -0.0255, 0.018)]
    for lx in (-0.02, 0.02):
        out.append(boxr('wood', 0.016, 0.007, 0.005, x, y, rz, lx, -0.029, 0.012))
        for k in range(3): X, Y = rot2(x, y, rz, lx - 0.005 + 0.005 * k, -0.03); out.append(sph(('tulip_red', 'tulip_yellow', 'tulip_pink')[k], 0.0026, X, Y, 0.019, segs=5))
    return out
def egg_tree(x, y):  # an Easter egg tree: bare branches hung with painted eggs
    out = [cyl('bare', 0.005, 0.07, x, y, 0, 6)]
    tips = []
    for k in range(6):
        a = k * 1.05 + 0.2; z0 = 0.05 + 0.006 * (k % 3); tip = (x + 0.04 * math.cos(a), y + 0.028 * math.sin(a), z0 + 0.035)
        out.append(tb('bare', [(x, y, z0), (x + 0.02 * math.cos(a), y + 0.014 * math.sin(a), z0 + 0.025), tip], x, y, 0.0022)); tips.append(tip)
    for k, (tx, ty, tz) in enumerate(tips):
        out += [tb('wire', [(tx, ty, tz), (tx, ty, tz - 0.014)], x, y, 0.0005), (('egg_pink', 'egg_blue', 'egg_yellow', 'egg_lilac')[k % 4], ELL(0.0055, 8) + f' | scale(1,1,1.3) | move({tx:.4f},{ty:.4f},{floor_z(x, y) + tz - 0.02:.4f})')]
    return out
def picket(a0, a1, r, n):
    out = []
    for k in range(n):
        a = math.radians(a0 + (a1 - a0) * k / (n - 1)); x, y = math.cos(a) * r, math.sin(a) * r
        out += [('fence', f'revolve({P([(0, 0), (0.003, 0), (0.003, 0.026), (0, 0.032)])}, segs=4) | move({x:.4f},{y:.4f},{floor_z(x, y):.4f})')]
    for k in range(n - 1):  # rails as thin boxes between pickets (batch 24: tubes)
        am = math.radians(a0 + (a1 - a0) * (k + 0.5) / (n - 1)); L = 2 * r * math.sin(math.radians(abs(a1 - a0) / (n - 1) / 2)) + 0.003
        out += [box('fence', L, 0.0026, 0.0026, math.cos(am) * r, math.sin(am) * r, z - 0.0013, math.degrees(am) + 90) for z in (0.009, 0.02)]
    return out
EASTER_MORE = cottage(-0.12, 0.125, 20) + egg_tree(0.16, 0.08) + picket(150, 205, 0.2, 9)
def crooked_lamp(x, y, lean):
    return [tb('iron', [(x, y, 0), (x + lean * 0.3, y, 0.04), (x + lean, y, 0.08)], x, y, 0.0025), sph('win_orange', 0.007, x + lean, y, 0.075, 1, 1, 1.2, 8),
            ('iron', f'revolve({P([(0, 0), (0.009, 0), (0, 0.01)])}, segs=6) | move({x + lean:.4f},{y:.4f},{floor_z(x, y) + 0.082:.4f})')]
def mausoleum(x, y, rz):
    out = [box('stone', 0.055, 0.042, 0.05, x, y, 0, rz), roof('grave', 0.064, 0.05, 0.022, x, y, 0.05, rz), boxr('glow_green', 0.016, 0.003, 0.03, x, y, rz, 0, -0.0215, 0)]
    out += [boxr('grave', 0.006, 0.006, 0.05, x, y, rz, lx, -0.024, 0) for lx in (-0.022, -0.012, 0.012, 0.022)]
    return out
HALLOWEEN_MORE = (mausoleum(0.1, 0.15, -25) + crooked_lamp(-0.145, -0.135, 0.012) + crooked_lamp(0.135, -0.14, -0.012)
                  + light_string(fl(-0.16, 0.08, 0.09), fl(0.16, 0.1, 0.085), 0.02, 11, ('win_orange', 'glow_green', 'win_orange'))
                  + [boxr('win_orange', 0.012, 0.004, 0.014, 0, 0.08, 4, lx, -0.04, 0.125) for lx in (-0.025, 0.025)] + [boxr('win_orange', 0.012, 0.004, 0.014, 0.038, 0.075, -3, 0, -0.018, 0.165)])
PAL.update({'bone': '#E8E0D0', 'web': '#F2F2F6'})
def web(x, y, z, r):  # a spider web facing the camera: spokes and two rings, flat (batch 24: tubes cost 1,360 triangles for the same look)
    f = floor_z(x, y) + z; w = 0.0006
    out = [('web', f'extrude2d({P([(0, -w), (r, -w), (r, w), (0, w)])}, 0, 0.0006) | rot(90,0,0) | rot(0,{-45 * k},0) | move({x:.4f},{y:.4f},{f:.4f})') for k in range(8)]
    for rr in (r * 0.45, r * 0.85):
        oct_ = lambda q: [(q * math.cos(a), q * math.sin(a)) for a in [k * math.pi / 4 for k in range(8)]]
        out.append(('web', f'extrude2d({P(oct_(rr + 0.0005))}, 0, 0.0006, holes=[{P(oct_(rr - 0.0005))}]) | rot(90,0,0) | move({x:.4f},{y:.4f},{f:.4f})'))
    return out
HALLOWEEN_MORE = HALLOWEEN_MORE + (
    [boxr('bone', 0.021, 0.003, 0.025, 0, 0.08, 4, lx, -0.0385, z - 0.0025) for lx, z in ((-0.025, 0.09), (0.025, 0.09), (-0.025, 0.04), (-0.025, 0.125), (0.025, 0.125))]
    + [boxr('bone', 0.036, 0.016, 0.004, 0, 0.08, 4, 0.02, -0.046, 0), boxr('bone', 0.03, 0.01, 0.004, 0, 0.08, 4, 0.02, -0.05, 0.004)]
    + [boxr('bone', 0.003, 0.003, 0.05, 0, 0.08, 4, lx, -0.053, 0.008) for lx in (0.004, 0.036)] + [boxr('haunted_roof', 0.044, 0.018, 0.004, 0, 0.08, 4, 0.02, -0.048, 0.058)]
    + [('stone', f'cyl({0.011 - 0.001 * (k % 2):.4f}, 0.002, segs=8) | scale(1.3,1,1) | move({0.018 - 0.01 * k:.4f},{0.02 - 0.024 * k:.4f},{floor_z(0, 0) - 0.0005:.4f})') for k in range(5)]
    + ghost(0.095, 0.0, 0.075) + ghost(-0.11, 0.055, 0.1) + web(-0.16, 0.085, 0.08, 0.022))
HALLOWEEN_MORE = HALLOWEEN_MORE + (
    [boxr('bone', 0.092, 0.003, 0.003, 0, 0.08, 4, 0, -0.0392, z) for z in (0.066, 0.108)]
    + [boxr('haunted_purple', 0.006, 0.003, 0.024, 0, 0.08, 4, lx + sx * 0.0145, -0.0395, z - 0.0025) for lx, z in ((-0.025, 0.09), (0.025, 0.09), (-0.025, 0.04), (-0.025, 0.125), (0.025, 0.125)) for sx in (-1, 1)]
    + [('win_orange', f'cyl(0.009, 0.003, segs=12) | rot(90,0,4) | move({-0.0026:.4f},{0.04:.4f},{floor_z(0, 0.08) + 0.162:.4f})'),
       ('bone', f'revolve({P([(0.009, -0.0015), (0.0115, -0.0015), (0.0115, 0.0015), (0.009, 0.0015)])}, segs=12) | rot(90,0,4) | move({-0.0026:.4f},{0.0405:.4f},{floor_z(0, 0.08) + 0.162:.4f})')]
    + [box('haunted', 0.014, 0.014, 0.055, -0.032, 0.095, 0.15, 12), box('haunted_roof', 0.018, 0.018, 0.005, -0.032, 0.095, 0.205, 12)])
PAL.update({'soil': '#7A5236', 'carrot_leaf': '#4FA05A', 'sign_wood': '#6B4A35'})
def carrot_bed(x, y):
    out = [box('soil', 0.05, 0.02, 0.006, x, y, 0)]
    for k in range(6):
        cx = x - 0.021 + 0.0084 * k
        out += [sph('carrot', 0.0032, cx, y, 0.006, segs=5), ('carrot_leaf', f'revolve({P([(0, 0), (0.004, 0.004), (0, 0.014)])}, segs=4) | move({cx:.4f},{y:.4f},{floor_z(cx, y) + 0.008:.4f})')]
    return out
def boo_sign(x, y):
    f = floor_z(x, y)
    return [cyl('sign_wood', 0.0022, 0.03, x, y, 0, 5), box('sign_wood', 0.042, 0.004, 0.018, x, y, 0.024, -6),
            ('bone', f'text3d("BOO", height=0.011, depth=0.002) | rot(90,0,-6) | move({x:.4f},{y - 0.002:.4f},{f + 0.033:.4f})')]
def crow(x, y, z):
    return [sph('coal', 0.005, x, y, z, 1.4, 0.9, 1.0, 6), sph('coal', 0.0035, x - 0.006, y, z + 0.004, segs=6), ('beak', f'revolve({P([(0, 0), (0.0015, 0), (0, 0.004)])}, segs=4) | rot(0,-90,0) | move({x - 0.009:.4f},{y:.4f},{floor_z(x, y) + z + 0.004:.4f})')]
EASTER_MORE = EASTER_MORE + carrot_bed(0.02, -0.168)
HALLOWEEN_MORE = HALLOWEEN_MORE + boo_sign(-0.07, -0.168) + crow(0.095, -0.135, 0.05)
for gid, extra in (('nye', NYE_MORE), ('lny', LNY_MORE), ('valentine', VALENTINE_MORE), ('easter', EASTER_MORE), ('halloween', HALLOWEEN_MORE)):
    G[gid] = G[gid] + extra

# ---- batch 20: Lunar New Year rebuilt as an accurate sample (owner 2026-12-11: "it is not lack of detail it is detail look like blob",
# then "use skill to make accurate detail"). game-3d-asset-creation route A: each real object built part by part from its known form
# (feature lists in the handoff; references could not be measured here), checked in a close still. The other four globes follow after approval.
PAL.update({'tile_green': '#2E5E4E', 'blossom_deep': '#E87FA0', 'teeth': '#FFF8E8', 'mirror': '#DDE6F0', 'pole_wood': '#6B4A35'})
def sheet_expr(rows, t): return 'sheet([' + ','.join('[' + ','.join(f'({x:.4f},{y:.4f},{z:.4f})' for x, y, z in r) + ']' for r in rows) + f'], t={t})'
def chinese_roof(w, d, h, lift, x, y, z, rz=0.0, ridge=0.45, n=8, m='tile_green'):
    """Hip-and-gable roof: concave slopes, a ridge along x, eave corners turned up; z is the eave height above the floor."""
    rows = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            u, v = -1 + 2 * i / n, -1 + 2 * j / n
            mu = max(0.0, (abs(u) - ridge) / (1 - ridge)); mm = max(mu, abs(v))
            row.append((u * w / 2, v * d / 2, h * (1 - mm) ** 1.5 + lift * (abs(u) * abs(v)) ** 2.5))
        rows.append(row)
    f = floor_z(x, y) + z
    out = [(m, sheet_expr(rows, 0.003) + f' | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{f:.4f})')]
    rl = w * ridge
    if rl < 0.004: return out  # a pyramid roof (pagoda tier) has no ridge
    out.append((m, f'box({rl:.4f},0.004,0.005) | move(0,0,{h + 0.0015:.4f}) | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{f:.4f})'))
    for sx in (-1, 1):  # ridge-end ornaments curling up
        out.append(('lny_gold', f'revolve({P([(0, 0), (0.0035, 0), (0, 0.011)])}, segs=5) | rot(0,{-sx * 25},0) | move({sx * rl / 2:.4f},0,{h + 0.002:.4f}) | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{f:.4f})'))
    return out
def lantern2(x, y, z, s=1.0):  # ribbed red oval, gold caps, cord and tassel
    f = floor_z(x, y) + z
    return [('lantern', f'revolve({P([(0, 0), (0.008 * s, 0.003 * s), (0.011 * s, 0.009 * s), (0.008 * s, 0.015 * s), (0, 0.018 * s)])}, segs=8) | move({x:.4f},{y:.4f},{f:.4f})'),
            ('lny_gold', f'cyl({0.005 * s:.4f}, {0.003 * s:.4f}, segs=8) | move({x:.4f},{y:.4f},{f + 0.0165 * s:.4f})'), ('lny_gold', f'cyl({0.0045 * s:.4f}, {0.003 * s:.4f}, segs=8) | move({x:.4f},{y:.4f},{f - 0.0015 * s:.4f})'),
            ('lantern', f'revolve({P([(0, 0), (0.002 * s, 0), (0, 0.012 * s)])}, segs=5) | rot(180,0,0) | move({x:.4f},{y:.4f},{f - 0.0015 * s:.4f})')]
def paifang(x, y):  # memorial gate: two main and two side pillars on stone bases, lintels, a plaque, three curved roofs
    out = []
    for px, r, h in ((-0.055, 0.006, 0.1), (0.055, 0.006, 0.1), (-0.105, 0.0045, 0.072), (0.105, 0.0045, 0.072)):
        out += [box('stone', 0.016, 0.016, 0.01, x + px, y, 0), cyl('red_wall', r, h, x + px, y, 0.01, 10)]
    out += [box('red_wall', 0.13, 0.009, 0.01, x, y, 0.088), box('lny_gold', 0.132, 0.01, 0.003, x, y, 0.084), box('red_wall', 0.12, 0.008, 0.008, x, y, 0.064)]
    out += [box('red_wall', 0.06, 0.007, 0.008, x + sx * 0.08, y, 0.058) for sx in (-1, 1)]
    out += [box('lny_gold', 0.04, 0.004, 0.024, x, y - 0.006, 0.066), box('lantern', 0.034, 0.003, 0.018, x, y - 0.008, 0.069), box('glow_gold', 0.022, 0.002, 0.006, x, y - 0.0095, 0.075)]
    out += chinese_roof(0.15, 0.045, 0.018, 0.012, x, y, 0.098) + chinese_roof(0.065, 0.035, 0.012, 0.008, x - 0.08, y, 0.068) + chinese_roof(0.065, 0.035, 0.012, 0.008, x + 0.08, y, 0.068)
    return out
def pagoda2(x, y, tiers=4):
    out = []; z = 0.0
    for k in range(tiers):
        w = 0.046 - 0.007 * k; h = 0.028 - 0.002 * k
        out += [box('red_wall', w, w, h, x, y, z), box('glow_gold', w * 0.3, 0.003, h * 0.45, x, y - w / 2 - 0.0012, z + h * 0.25)]
        out += [box('lny_gold', w * 0.3 + 0.004, 0.002, h * 0.45 + 0.004, x, y - w / 2 - 0.0005, z + h * 0.25 - 0.002)]
        out += chinese_roof(w * 1.6, w * 1.6, 0.011, 0.008, x, y, z + h, 0, 0.0, 6)
        z += h + 0.012
    out += [cyl('lny_gold', 0.0045 - 0.001 * k, 0.006, x, y, z + 0.006 * k, 8) for k in range(3)] + [('lny_gold', f'revolve({P([(0, 0), (0.0025, 0), (0, 0.02)])}, segs=6) | move({x:.4f},{y:.4f},{floor_z(x, y) + z + 0.018:.4f})')]
    return out
def hall(x, y, w, d, h, rz):  # side hall: red walls, gold door frame, lit windows, curved green roof, a lantern under the eave
    out = [box('red_wall', w, d, h, x, y, 0, rz), boxr('lny_gold', w + 0.004, d + 0.004, 0.004, x, y, rz, 0, 0, h - 0.004)]
    for lx in (-w * 0.28, w * 0.28): out += [boxr('lny_gold', 0.015, 0.003, 0.018, x, y, rz, lx, -d / 2 - 0.0008, h * 0.32), boxr('glow_gold', 0.011, 0.003, 0.014, x, y, rz, lx, -d / 2 - 0.0016, h * 0.34)]
    out += [boxr('pagoda', 0.014, 0.003, h * 0.62, x, y, rz, 0, -d / 2 - 0.0008, 0)]
    out += chinese_roof(w * 1.35, d * 1.5, h * 0.42, 0.01, x, y, h, rz)
    X, Y = rot2(x, y, rz, 0, -d / 2 - 0.012); out += lantern2(X, Y, h * 0.55, 0.8)
    return out
def dragon_dance(x0, x1, y):  # batch 22 (owner 2026-12-11: batch 20 dragon "neither a dragon nor a dragon dance dragon"): hooped cloth body on poles with dancers,
    # big head (long snout, nose bulbs, open jaw, fangs, tongue, bulging eyes, brows, antlers, whiskers, beard, spiky mane), fin ridge, fan tail, the pearl it chases
    N = 16; pts = []
    for k in range(N + 1):
        t = k / N; pts.append((x0 + (x1 - x0) * t, y + 0.014 * math.sin(t * 7.0), 0.075 + 0.022 * math.sin(t * 9.0 + 0.6)))
    f = floor_z(0, y); P3 = [(px, py, f + pz) for px, py, pz in pts]
    out = [('dragon_green', f'tube({P(P3[:-1])}, r=0.011)'), ('lion_gold', f'tube({P([(px, py - 0.004, pz - 0.0065) for px, py, pz in P3[:-1]])}, r=0.0062)')]
    for k in range(1, N - 1):
        px, py, pz = P3[k]
        out.append(('lion_red', f'extrude2d({P([(-0.006, 0), (0.006, 0), (0.002, 0.009), (-0.001, 0.016), (-0.002, 0.008)])}, 0, 0.0016) | rot(90,0,0) | move({px:.4f},{py + 0.0008:.4f},{pz + 0.008:.4f})'))  # flame fin
        if k % 2 == 1:  # gold hoop round the body, square to it
            tx, ty, tz = (P3[k + 1][i] - P3[k - 1][i] for i in range(3)); n = math.sqrt(tx * tx + ty * ty + tz * tz); tx, ty, tz = tx / n, ty / n, tz / n
            ux, uy = ty, -tx; m = math.hypot(ux, uy); ux, uy = ux / m, uy / m
            vx, vy, vz = ty * 0 - tz * uy, tz * ux - tx * 0, tx * uy - ty * ux
            ring = [(px + 0.0115 * (ux * math.cos(q) + vx * math.sin(q)), py + 0.0115 * (uy * math.cos(q) + vy * math.sin(q)), pz + 0.0115 * vz * math.sin(q)) for q in [j * 2 * math.pi / 8 for j in range(9)]]
            out.append(('lion_gold', f'tube({P(ring)}, r=0.0014)'))
        if k % 3 == 1: out += [cyl('pole_wood', 0.0018, pz - f - 0.01, px, py, 0, 5)] + dancer(px, py - 0.006)
    hx0, hy0, hz0 = P3[-1]; head_at = len(out)
    J = ' | rot(0,45,0) | move(0.012,0,-0.006)'  # opens the lower jaw (45: 30 did not read as open)
    out += [('dragon_green', 'box(0.034,0.034,0.03) | bevel(all, 0.008, segs=2) | move(0,0,0.004)'),  # skull
            ('dragon_green', 'box(0.034,0.024,0.012) | bevel(all, 0.004, segs=2) | move(0.03,0,0.004)'),  # snout
            ('lion_gold', 'box(0.03,0.008,0.003) | move(0.028,0,0.0115)'),  # gold ridge on the snout
            ('teeth', 'box(0.03,0.022,0.003) | move(0.03,0,-0.0035)'),  # upper teeth
            ('lion_red', 'box(0.026,0.018,0.004) | move(0.026,0,-0.006) | rot(0,22,0)'),  # red mouth inside
            ('dragon_green', 'box(0.032,0.022,0.007) | bevel(all, 0.002) | move(0.016,0,-0.0035)' + J),  # lower jaw
            ('teeth', 'box(0.028,0.02,0.003) | move(0.016,0,0.0015)' + J),  # lower teeth
            ('lion_red', f'tube({P([(0.006, 0, 0.002), (0.02, 0, 0.004), (0.03, 0, 0.008), (0.036, 0, 0.014)])}, r=0.0028)' + J)]  # tongue curling out
    for sy in (-1, 1):
        out += [('dragon_green', f'sphere(0.0055, segs=8) | move(0.046,{sy * 0.006:.4f},0.009)'), ('coal', f'sphere(0.002, segs=6) | move(0.0512,{sy * 0.006:.4f},0.0105)'),  # nose bulbs, nostrils
                ('teeth', f'revolve({P([(0, 0), (0.0025, 0), (0, 0.008)])}, segs=5) | rot(180,0,0) | move(0.044,{sy * 0.009:.4f},-0.004)'),  # fangs
                ('penguin_white', f'sphere(0.0065, segs=10) | move(0.008,{sy * 0.012:.4f},0.018)'), ('coal', f'sphere(0.0032, segs=8) | move(0.0125,{sy * 0.0155:.4f},0.0195)'),  # bulging eyes
                ('lion_red', f'box(0.016,0.007,0.004) | move(0.008,{sy * 0.012:.4f},0.0255)'),  # brows
                ('lion_gold', f'tube({P([(-0.006, sy * 0.01, 0.018), (-0.018, sy * 0.016, 0.034), (-0.034, sy * 0.02, 0.04)])}, r=0.0022)'),  # antler
                ('lion_gold', f'tube({P([(-0.016, sy * 0.015, 0.031), (-0.012, sy * 0.024, 0.042)])}, r=0.0016)'),  # antler tine
                ('teeth', f'tube({P([(0.04, sy * 0.012, 0.004), (0.046, sy * 0.024, 0.006), (0.04, sy * 0.038, 0.0), (0.03, sy * 0.046, -0.008)])}, r=0.0012)')]  # whiskers
    out += [('penguin_white', f'revolve({P([(0, 0), (0.002, 0), (0, 0.012)])}, segs=5) | rot(180,0,0) | move({-0.004 + 0.004 * k:.4f},{(k % 2 - 0.5) * 0.008:.4f},-0.01)') for k in range(5)]  # beard
    out += [(('lion_red', 'penguin_white')[k % 2], f'revolve({P([(0, 0), (0.004, 0), (0, 0.016)])}, segs=5) | rot(0,-70,0) | move(0,0,0.012) | rot({k * 36},0,0) | move(-0.014,0,0.004)') for k in range(10)]  # spiky mane
    out[head_at:] = [(m_, f'{e} | rot(0,0,-35) | move({hx0 + 0.006:.4f},{hy0:.4f},{hz0 + 0.006:.4f})') for m_, e in out[head_at:]]
    px, py = 0.058, -0.098  # the pearl on a pole, led by a dancer: in front of the head, clear of the mouth and the mandarin tree
    out += [cyl('pole_wood', 0.0018, 0.072, px, py, 0, 5), sph('penguin_white', 0.008, px, py, 0.08, segs=10)]  # lit, so it reads as a ball (glow read as a flat disc)
    out += [('lion_red', f'revolve({P([(0, 0), (0.0025, 0), (0, 0.009)])}, segs=5) | rot({q},0,0) | move({px:.4f},{py:.4f},{floor_z(px, py) + 0.08:.4f})') for q in (-40, 0, 40)]  # flames
    out += dancer(px, py - 0.006)
    tx, ty, tz = P3[0]  # fan tail: three flame lobes
    out += [('lion_red', f'extrude2d({P([(0, 0), (-0.03, 0.02), (-0.022, 0.004), (-0.034, -0.002), (-0.022, -0.008), (-0.03, -0.022)])}, 0, 0.002) | rot(90,0,0) | move({tx + 0.004:.4f},{ty + 0.001:.4f},{tz:.4f})')]
    return out
def dancer(x, y):  # dragon dancer: dark trousers, gold top, head, arm up to the pole
    return [cyl('navy', 0.0024, 0.014, x - 0.0025, y, 0, 6), cyl('navy', 0.0024, 0.014, x + 0.0025, y, 0, 6), box('lion_gold', 0.009, 0.006, 0.012, x, y, 0.014),
            box('lion_red', 0.0095, 0.0065, 0.002, x, y, 0.016), sph('skin', 0.0035, x, y, 0.0295, segs=6), tb('lion_gold', [(x + 0.004, y, 0.024), (x + 0.002, y + 0.005, 0.032)], x, y, 0.0015)]
# ---- batch 21 (owner 2026-12-11: batch 20 lion dance and guardian lions not approved; rebuilt from the owner's reference photos,
# measured in his upload: yellow fur head, striped horn, mirror in a fur ring, side eyes with pompom eyeballs, striped nose, fur roll, open jaw, beard;
# guardian lion seated on a plinth, big head with brow, eyes, nose and open mouth, curled mane, straight legs, paw on a ball, collar and pendant)
PAL.update({'dragon_green': '#3FA34D', 'ld_fur': '#F2B21A'})  # guardian lions removed (owner 2026-12-11, batch 23)
def ring_y(m, cx, cy, cz, R, r, n=12):  # ring in the x-z plane (faces the camera at -y)
    return (m, f'tube({P([(cx + R * math.cos(2 * math.pi * k / n), cy, cz + R * math.sin(2 * math.pi * k / n)) for k in range(n + 1)])}, r={r:.4f})')
def disc_y(m, r, x, y, z, t=0.0015, segs=10):  # disc facing -y; x, y absolute, z above the floor
    return (m, f'revolve({P([(0, 0), (r, 0), (r, t), (0, t)])}, segs={segs}) | rot(90,0,0) | move({x:.4f},{y:.4f},{floor_z(x, y) + z:.4f})')
def lion_dance2(x, y):  # southern lion head facing the camera (-y), body trailing back; heights from the reference (head 0.05 wide)
    f = floor_z(x, y); yf = y - 0.018  # front face of the head
    out = [('ld_fur', f'box(0.05,0.036,0.044) | bevel(all, 0.007, segs=2) | move({x:.4f},{y:.4f},{f + 0.061:.4f})')]
    out += [sph('ld_fur', 0.009, x + sx * 0.02, y - 0.004, 0.082, 1, 0.55, 1.15, 8) for sx in (-1, 1)]  # ears
    out += [box('lion_red', 0.022, 0.003, 0.016, x, yf - 0.0005, 0.066),  # forehead plate
            disc_y('mirror', 0.0042, x, yf - 0.002, 0.074, segs=12), ring_y('lion_fur', x, yf - 0.0025, f + 0.074, 0.0058, 0.0013)]
    hz = f + 0.081  # striped horn on top, leaning back
    for k, (r0, r1, h, m) in enumerate(((0.0042, 0.0034, 0.0035, 'penguin_white'), (0.0034, 0.0024, 0.0035, 'coal'), (0.0024, 0.0, 0.0045, 'penguin_white'))):
        z0 = 0.0035 * k
        out.append((m, f'revolve({P([(0, z0), (r0, z0), (r1, z0 + h), (0, z0 + h)])}, segs=8) | rot(-15,0,0) | move({x:.4f},{y - 0.011:.4f},{hz:.4f})'))
    for sx in (-1, 1):  # big painted eyes at the sides, red rim, dark centre; dark pompom eyeballs inside them
        ex = x + sx * 0.0165
        out += [sph('penguin_white', 0.0058, ex, yf, 0.0665, 1, 0.4, 1, 10), ring_y('lion_red', ex, yf - 0.0012, f + 0.0665, 0.0058, 0.0011),  # eye whites are shallow domes: flat discs baked dark
                disc_y('coal', 0.0017, ex - sx * 0.0015, yf - 0.0026, 0.0665, 0.0008, 8),
                sph('timber', 0.0036, x + sx * 0.0083, yf - 0.002, 0.0635, segs=8),
                sph('penguin_white', 0.0045, x + sx * 0.0125, yf, 0.055, 1, 0.4, 1, 10), disc_y('leaf', 0.002, x + sx * 0.0125, yf - 0.0022, 0.055, 0.0008, 8)]  # cheeks
    out += [box(('leaf', 'penguin_white', 'leaf')[k], 0.004, 0.004, 0.011, x + (k - 1) * 0.004, yf - 0.0015, 0.05) for k in range(3)]  # striped nose
    out += [box('penguin_white', 0.014, 0.004, 0.003, x, yf - 0.0015, 0.061)]
    out.append(tb('ld_fur', [(x - 0.027, y - 0.015, 0.046), (x - 0.013, yf - 0.004, 0.0455), (x, yf - 0.0055, 0.045), (x + 0.013, yf - 0.004, 0.0455), (x + 0.027, y - 0.015, 0.046)], x, y, 0.0068))  # fur roll
    # open jaw: white half-disc with a red rim, tipped forward 25 degrees, red tongue, gold beard below
    R = 0.017; jy, jz = yf - 0.003, f + 0.04; c25, s25 = math.cos(math.radians(25)), math.sin(math.radians(25))
    def jp(rr, a): zl = -rr * math.sin(a); return (x + rr * math.cos(a), jy + zl * s25, jz + zl * c25)
    out += [('teeth', f'extrude2d({P([(R * math.cos(math.pi * k / 12), -R * math.sin(math.pi * k / 12)) for k in range(13)])}, 0, 0.002) | rot(90,0,0) | rot(-25,0,0) | move({x:.4f},{jy + 0.001:.4f},{jz:.4f})'),
            ('lion_red', f'tube({P([jp(R, math.pi * k / 12) for k in range(13)])}, r=0.0011)'), ('lion_red', f'tube({P([jp(0.011, math.pi * k / 10) for k in range(11)])}, r=0.0007)'),
            ('lion_red', f'box(0.005,0.002,0.007) | rot(-25,0,0) | move({x:.4f},{jy - 0.002:.4f},{jz - 0.004:.4f})')]
    for k in range(7):
        bx, by, bz = jp(R, math.pi * (0.2 + 0.6 * k / 6))
        out.append(('lion_gold', f'revolve({P([(0, 0), (0.0013, 0), (0, 0.012)])}, segs=4) | rot(180,0,0) | move({bx:.4f},{by:.4f},{bz:.4f})'))
    body = [(x, y + 0.016, 0.054), (x + 0.004, y + 0.04, 0.056), (x + 0.008, y + 0.065, 0.047), (x + 0.01, y + 0.085, 0.032)]
    out += [tb('ld_fur', body, x, y, 0.016), tb('lion_red', [(px, py, pz + 0.013) for px, py, pz in body[:-1]], x, y, 0.004), tb('lion_fur', [(px, py, pz - 0.015) for px, py, pz in body], x, y, 0.0025),
            sph('lion_fur', 0.007, x + 0.011, y + 0.094, 0.03, segs=8)]
    for lx, ly in ((-0.008, 0.004), (0.008, 0.004), (0.002, 0.075), (0.016, 0.075)):  # dancers' legs: red trousers, cream fur bands, dark shoes
        out += [cyl('lion_red', 0.0038, 0.03, x + lx, y + ly, 0, 6), cyl('lion_fur', 0.0052, 0.005, x + lx, y + ly, 0.006, 8), cyl('coal', 0.004, 0.003, x + lx, y + ly - 0.001, 0, 6)]
    return out
def drum2(x, y):
    f = floor_z(x, y); out = [('lacquer_red', f'revolve({P([(0, 0), (0.019, 0), (0.023, 0.012), (0.019, 0.024), (0, 0.024)])}, segs=16) | move({x:.4f},{y:.4f},{f + 0.028:.4f})'),
                              cyl('drumskin', 0.0185, 0.0015, x, y, 0.052, 16), cyl('drumskin', 0.0185, 0.0015, x, y, 0.0275, 16)]
    out += [sph('lny_gold', 0.0018, x + 0.0195 * math.cos(a), y + 0.0195 * math.sin(a), 0.0505, segs=4) for a in [k * 2 * math.pi / 10 for k in range(10)]]
    out += [('lny_gold', f'revolve({P([(0.0228, -0.0015), (0.0236, -0.0015), (0.0236, 0.0015), (0.0228, 0.0015)])}, segs=16) | move({x:.4f},{y:.4f},{f + 0.04:.4f})')]
    out += [tb('pole_wood', [(x + 0.012 * math.cos(a), y + 0.012 * math.sin(a), 0.03), (x + 0.024 * math.cos(a), y + 0.024 * math.sin(a), 0)], x, y, 0.0022) for a in (0.8, 2.4, 3.9, 5.5)]
    for sx in (-1, 1):
        out += [tb('pole_wood', [(x + sx * 0.004, y - 0.002, 0.056), (x + sx * 0.02, y - 0.014, 0.068)], x, y, 0.0012), sph('lacquer_red', 0.0028, x + sx * 0.004, y - 0.002, 0.056, segs=6)]
    return out
def mandarin2(x, y):
    f = floor_z(x, y); out = [('lacquer_red', f'revolve({P([(0, 0), (0.014, 0), (0.019, 0.024), (0, 0.024)])}, segs=12) | move({x:.4f},{y:.4f},{f:.4f})'),
                              ('lny_gold', f'revolve({P([(0.0168, 0), (0.0182, 0), (0.0186, 0.005), (0.0172, 0.005)])}, segs=12) | move({x:.4f},{y:.4f},{f + 0.014:.4f})'),
                              cyl('bare', 0.003, 0.02, x, y, 0.024, 5), sph('leaf', 0.023, x, y, 0.062, 1, 1, 0.92, 12)]
    for k in range(11):
        a = k * 2.4; el = -0.3 + 0.8 * ((k * 0.37) % 1.0)
        out.append(sph('mandarin', 0.0044, x + 0.022 * math.cos(a) * math.cos(el), y + 0.022 * math.sin(a) * math.cos(el), 0.062 + 0.02 * math.sin(el), segs=4))
    for k in range(4):
        a = k * 1.57 + 0.5; ex, ey = x + 0.02 * math.cos(a), y + 0.02 * math.sin(a)
        out += [box('lantern', 0.006, 0.0015, 0.009, ex, ey, 0.04, math.degrees(a) + 90), sph('lny_gold', 0.0012, ex + 0.0012 * math.cos(a), ey + 0.0012 * math.sin(a), 0.045, segs=4)]
    return out
def plum_blossom(x, y, s=1.0):  # dark twisting branches covered in small pink flower clusters
    out = [tb('bare', [(x, y, 0), (x + 0.004 * s, y, 0.03 * s), (x - 0.003 * s, y, 0.055 * s)], x, y, 0.004 * s)]
    tips = [(-0.03, 0.004, 0.085), (0.028, -0.006, 0.08), (0.004, 0.02, 0.095), (-0.012, -0.018, 0.075), (0.02, 0.016, 0.09)]
    for k, (dx, dy, dz) in enumerate(tips):
        br = [(x - 0.003 * s, y, 0.055 * s), (x + dx * 0.5 * s, y + dy * 0.5 * s, (0.055 + (dz - 0.055) * 0.6) * s), (x + dx * s, y + dy * s, dz * s)]
        out.append(tb('bare', br, x, y, 0.0018 * s))
        for t in (0.35, 0.6, 0.8, 1.0):
            px = x + (-0.003 + (dx + 0.003) * t) * s; py = y + dy * t * s; pz = (0.055 + (dz - 0.055) * t) * s
            for j in range(2):
                out.append(sph(('blossom', 'blossom_deep')[(k + j) % 2], 0.0045 * s, px + 0.003 * (j - 0.5) * s, py + 0.002 * s * (1 - 2 * j), pz + 0.003 * j * s, segs=4))
    return out
G['lny'] = (paifang(0.0, 0.115) + pagoda2(-0.135, 0.12) + pagoda2(0.135, 0.12)
            + hall(-0.16, 0.02, 0.05, 0.04, 0.045, 25) + hall(0.16, 0.025, 0.05, 0.04, 0.045, -25)
            + firecrackers(-0.055, 0.115, 0.095) + firecrackers(0.055, 0.115, 0.095)
            + sum((lantern2(-0.09 + 0.03 * k, 0.07, 0.115 - 0.008 * math.sin(math.pi * k / 6), 0.75) for k in range(7)), []) + [tb('pagoda', [(-0.1, 0.07, 0.137), (0.0, 0.07, 0.126), (0.1, 0.07, 0.137)], 0, 0.07, 0.0009)]
            + dragon_dance(-0.13, 0.1, -0.035) + lion_dance2(-0.09, -0.14) + drum2(0.085, -0.125)  # batch 22: lion dance and drum swapped so the dragon head shows
            + mandarin2(0.155, -0.09) + plum_blossom(-0.17, -0.06) + plum_blossom(0.18, 0.07, 0.8)
            + [box('stone', 0.03, 0.022, 0.002, 0.0, yy, 0) for yy in (0.085, 0.055, 0.025, -0.005, -0.035, -0.065)]
            + base_lny())

# ---- batch 24 (owner 2026-12-11 "move to next"): New Year's Eve, Valentine's, Easter and Halloween rebuilt accurately (method of batches 20-22;
# feature lists from general knowledge, no reference photos given). Builders edited in place above: heart, rose, balloon, firework, lollipop, bunny,
# deco_egg, jack, tulip, basket, heart_arch. New here: upright clock dials, the 2027 sign, Cupid's arrow, bats, iron graveyard fences.
def clock_face(x, y, z, rz):  # upright dial facing -y (turned rz): glowing face, gold bezel, 12 ticks, both hands at one minute to midnight, centre cap
    T = f' | rot(0,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + z:.4f})'
    out = [('glow_white', 'revolve([(0,0),(0.026,0),(0.026,0.003),(0,0.003)], segs=20) | rot(90,0,0)' + T),
           ('gold', f'extrude2d({P([(0.0295 * math.cos(q), 0.0295 * math.sin(q)) for q in [j * math.pi / 10 for j in range(20)]])}, 0, 0.0045, holes=[{P([(0.0258 * math.cos(q), 0.0258 * math.sin(q)) for q in [j * math.pi / 10 for j in range(20)]])}]) | rot(90,0,0)' + T)]  # a ring: revolve() always fills to the axis
    for k in range(12):
        th = k * 30; w, h = (0.0035, 0.006) if k == 0 else (0.002, 0.0038)
        out.append(('clock_hand', f'box({w},0.002,{h}) | move(0,0,{0.021 - h / 2:.4f}) | rot(0,{th},0) | move(0,-0.0035,0)' + T))
    out += [('clock_hand', 'box(0.0034,0.002,0.015) | move(0,-0.0045,0.0065) | rot(0,-3,0)' + T), ('clock_hand', 'box(0.0022,0.002,0.021) | move(0,-0.006,0.0095) | rot(0,-6,0)' + T),
            ('gold', 'sphere(0.0025, segs=6) | move(0,-0.0065,0)' + T)]
    return out
def year_sign(x, y, lift):  # a marquee sign with glowing 2027 on the stage
    f = floor_z(x, y)
    return [box('city_dark', 0.056, 0.005, 0.024, x, y, lift), ('glow_gold', f'text3d("2027", height=0.016, depth=0.002) | rot(90,0,0) | move({x:.4f},{y - 0.0035:.4f},{f + lift + 0.012:.4f})')]
def cupid_arrow(x, y, z, L=0.045):  # Cupid's arrow through a heart: gold shaft at a slant, arrowhead, white fletching
    f = floor_z(x, y) + z; a = math.radians(-18); ux, uz = math.cos(a), math.sin(a)
    return ([('gold', f'tube({P([(x - ux * L, y - 0.006, f - uz * L), (x + ux * L, y - 0.006, f + uz * L)])}, r=0.0013)'),
             ('gold', f'revolve({P([(0, 0), (0.0035, 0), (0, 0.009)])}, segs=4) | rot(0,{90 - math.degrees(a):.1f},0) | move({x + ux * L:.4f},{y - 0.006:.4f},{f + uz * L:.4f})')]
            + [('candy_white', f'extrude2d({P([(0, 0), (-0.012, sz * 0.006), (-0.014, sz * 0.002), (-0.004, 0)])}, 0, 0.0012) | rot(90,0,0) | rot(0,{-math.degrees(a):.1f},0) | move({x - ux * (L - 0.012):.4f},{y - 0.006:.4f},{f - uz * (L - 0.012):.4f})') for sz in (-1, 1)])
def bat(x, y, z, rz):  # bat silhouette facing the camera: body, ears, scalloped wings
    half = [(0, 0.004), (0.002, 0.007), (0.003, 0.004), (0.008, 0.006), (0.016, 0.005), (0.014, 0.0), (0.011, -0.0015), (0.008, 0.0005), (0.005, -0.003), (0.002, -0.002), (0, -0.005)]
    pts = half + [(-px, pz) for px, pz in reversed(half[1:-1])]
    return [('bat', f'extrude2d({P(pts)}, 0, 0.0015) | rot(90,0,{rz}) | move({x:.4f},{y:.4f},{floor_z(x, y) + z:.4f})')]
def iron_fence(a0, a1, r, n):  # graveyard fence: posts with spear tips, two rails
    out = []
    for k in range(n):
        a = math.radians(a0 + (a1 - a0) * k / (n - 1)); x, y = math.cos(a) * r, math.sin(a) * r
        out += [box('iron', 0.0024, 0.0024, 0.03, x, y, 0, math.degrees(a)), ('iron', f'revolve({P([(0, 0), (0.0026, 0), (0, 0.006)])}, segs=4) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.03:.4f})')]
    for k in range(n - 1):  # rails between neighbouring posts
        am = math.radians(a0 + (a1 - a0) * (k + 0.5) / (n - 1)); L = 2 * r * math.sin(math.radians(abs(a1 - a0) / (n - 1) / 2)) + 0.002
        out += [box('iron', L, 0.0018, 0.0018, math.cos(am) * r, math.sin(am) * r, z, math.degrees(am) + 90) for z in (0.008, 0.025)]
    return out
G['nye'] += clock_face(0.0, 0.0675, 0.142, 0) + clock_face(0.0325, 0.1, 0.142, 90) + year_sign(-0.11, 0.06, 0.014)
G['valentine'] += fade(cupid_arrow(0.0, 0.062, 0.066, 0.032))  # through the sign heart's centre
G['halloween'] += (bat(-0.05, 0.04, 0.3, 10) + bat(0.07, 0.05, 0.33, -15) + bat(0.0, 0.1, 0.36, 5)
                   + iron_fence(150, 195, 0.2, 7) + iron_fence(-15, 30, 0.2, 7))

# two finishes (owner 2026-12-11): painted toys glossy, everything else (snow, felt, wood, grass, walls) matte
GLOSS = {'tile_green', 'mirror', 'teeth', 'city', 'moon_wall', 'disco', 'ice_pond', 'penguin_black', 'bottle', 'mandarin', 'drumskin', 'wheel', 'frost_base', 'frost_deep', 'icicle', 'navy', 'star_gold', 'lacquer_red', 'choco_box', 'box_pink', 'ribbon_red', 'iron_base', 'pumpkin_base', 'drum_red', 'hoop_green', 'cord_gold', 'roof_red', 'train_red', 'train_black', 'gold', 'gift_red', 'gift_green', 'gift_blue', 'ribbon', 'bauble_red', 'bauble_gold', 'bauble_blue',
         'lantern', 'lny_gold', 'pagoda', 'lny_roof', 'red_wall', 'lion_red', 'lion_gold', 'dragon_belly', 'candy', 'candy_white', 'lolly_a', 'lolly_b',
         'egg_yellow', 'egg_blue', 'egg_pink', 'egg_lilac', 'pumpkin', 'balloon_pink', 'balloon_blue', 'balloon_gold', 'tile_pink', 'tile_blue', 'tile_gold',
         'ice', 'ice_deep', 'ice_dark', 'ice_spire', 'ice_wall', 'toy_blue', 'toy_yellow', 'toy_red', 'rail', 'belt_rail', 'clock', 'tower', 'tower_trim',
         'shop_pink', 'shop_pink_door', 'rose', 'cauldron', 'iron', 'coal', 'carrot', 'speaker', 'stage', 'sled', 'lamp', 'clock_hand', 'flag'}
json.dump({'own_base': sorted(OWN_BASE), 'gloss': sorted(GLOSS), 'glow': sorted(GLOW), 'floors': FLOORS, 'pal': PAL, 'base_h': BASE_H}, open('/tmp/interiors_meta.json', 'w'))

# crisp edges (owner 2026-12-11: "detail look like blob"): faces meeting at more than this angle keep a hard edge (was 50)
SMOOTH_DEG = 35
# ---------------- build: one Forma file, parts merged per globe and material ----------------
lines = ['units("m")']
for gid, parts in G.items():
    by = {}
    for m, e in parts: by.setdefault(m, []).append(e)
    for m, es in by.items():
        fd = m.startswith('fade:'); m = m[5:] if fd else m  # b71: shop shell parts keep their colour, named <gid>__fade_<mat>
        r, g, b = (int(PAL[m][i:i + 2], 16) / 255 for i in (1, 3, 5))
        # smooth shading by angle (owner 2026-12-11: match the reference's soft, rounded look); hard edges above 50 degrees stay sharp
        lines.append(f'{gid}__{"fade_" if fd else ""}{"glow_" if m in GLOW else ""}{m} = {es[0]}' + ''.join(f' | add({e})' for e in es[1:]) + f' | smooth(angle={SMOOTH_DEG}) | mat("{"fade_" if fd else ""}{m}", color=({r:.3f},{g:.3f},{b:.3f}))')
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
