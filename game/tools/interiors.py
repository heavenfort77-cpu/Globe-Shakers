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
        out += [boxr('timber', 0.019, 0.003, 0.021, x, y, rz, lx, fy, h * 0.3), boxr('glow', 0.014, 0.004, 0.016, x, y, rz, lx, fy - 0.001, h * 0.32)]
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
    + train(0.0, -0.15, 0)
    + fence(65, 115, 0.2, 6) + pine2(-0.17, -0.06, 0.8) + pine2(-0.18, 0.04, 0.95) + pine2(0.175, -0.04, 0.85) + pine2(0.17, 0.06, 0.75) + pine2(-0.13, 0.13, 0.7) + pine2(0.14, 0.13, 0.8)
    )  # snow drifts are soft particles in the game now (owner 2026-12-11: the ball drifts looked like grey rocks): config.js GLOBES[0].drifts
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

# ---- the other seven globes at the village's level (owner 2026-12-11: "do up the other globe") ----
GLOW |= {'glow_gold', 'glow_pink', 'glow_green', 'glow_blue', 'glow_red', 'glow_white', 'lantern_glow', 'moon'}
PAL.update({'glow_gold': '#FFD36B', 'glow_pink': '#FF8FB8', 'glow_green': '#8CFF9A', 'glow_blue': '#8FC8FF', 'glow_red': '#FF5A4A', 'glow_white': '#FFF6E0',
            'lantern_glow': '#FF4A3A', 'moon': '#FFF2C0', 'belt_rail': '#8A8A96', 'toy_blue': '#5C9BEB', 'toy_yellow': '#F6D36B', 'toy_red': '#D23A44',
            'teddy': '#B98A55', 'hat_green': '#3F9A5A', 'ice_wall': '#CFE6FF', 'ice_spire': '#7FB2EE', 'stage': '#4A3A60', 'speaker': '#2A2A36',
            'balloon_pink': '#F28AC0', 'balloon_blue': '#7FB2EE', 'balloon_gold': '#F2C14E', 'red_wall': '#C8302A', 'lny_roof': '#7A1E18', 'blossom': '#F7B6C8',
            'lion_red': '#D8302A', 'lion_gold': '#F2C14E', 'cream_pink': '#FFE0EA', 'lolly_a': '#FF6FA8', 'lolly_b': '#7FD0FF', 'cake': '#E8C29A',
            'bench': '#8A5A3A', 'grass_dark': '#6FB65A', 'bunny': '#F4EEE8', 'chick': '#FFD84A', 'beak': '#FF9A2A', 'petal_white': '#FFFFFF',
            'petal_lilac': '#C9A6E6', 'carrot_top': '#4FA374', 'iron': '#2A2630', 'cauldron': '#1E1A24', 'bat': '#1A1620', 'jack_face': '#FFB020'})

def balloon(x, y, h, col): return [cyl('stem', 0.0012, h, x, y, 0, 4), ball(col, 0.011, x, y, h, 1.2, 8)]
def firework(x, y, z, col, r=0.025):
    out = [ball(col, 0.005, x, y, z, 1.0, 6)]
    for k in range(10):
        a = k * 0.628; out.append(ball(col, 0.0035, x + math.cos(a) * r, y, z + math.sin(a) * r, 1.0, 5))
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
def lollipop(x, y, h, col): return [cyl('candy_white', 0.002, h, x, y, 0, 5), ('%s' % col, f'revolve({P([(0, -0.004), (0.014, -0.004), (0.014, 0.004), (0, 0.004)])}, segs=12) | rot(90,0,0) | move({x:.4f},{y:.4f},{floor_z(x, y) + h + 0.012:.4f})')]
def cupcake(x, y): return [cyl('cake', 0.012, 0.012, x, y, 0, 10), ball('cream_pink', 0.012, x, y, 0.008, 0.8, 10), ball('rose', 0.003, x, y, 0.026, 1.0, 5)]
def bunny(x, y, rz=0):
    out = [ball('bunny', 0.012, x, y, 0, 1.0, 8), ball('bunny', 0.009, *rot2(x, y, rz, 0, -0.008), 0.016, 1.0, 8)]
    for sx in (-1, 1): X, Y = rot2(x, y, rz, sx * 0.004, -0.006); out.append(cone('bunny', 0.003, 0.018, X, Y, 0.032, 5))
    out.append(ball('petal_white', 0.004, *rot2(x, y, rz, 0, 0.012), 0.008, 1.0, 5))
    return out
def chick(x, y): return [ball('chick', 0.008, x, y, 0, 1.0, 8), ball('chick', 0.006, x, y - 0.004, 0.011, 1.0, 6), ('beak', f'revolve({P([(0, 0), (0.002, 0), (0, 0.005)])}, segs=4) | rot(90,0,0) | move({x:.4f},{y - 0.01:.4f},{floor_z(x, y) + 0.017:.4f})')]
def deco_egg(x, y, s, base, band):
    return [ball(base, 0.014 * s, x, y, 0, 1.35, 10), (band, f'revolve({P([(0.0138 * s, 0), (0.0146 * s, 0), (0.0146 * s, 0.004 * s), (0.0138 * s, 0.004 * s)])}, segs=12) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.016 * s:.4f})')]
def gravestone(x, y, k):
    rz = math.degrees(math.atan2(y, x)) + 90 + (k % 3 - 1) * 9
    if k % 3 == 2: return [box('grave', 0.006, 0.006, 0.04, x, y, 0, rz), boxr('grave', 0.024, 0.006, 0.006, x, y, rz, 0, 0, 0.026)]
    return [box('grave', 0.026, 0.009, 0.03, x, y, 0, rz), (('grave', f'revolve({P([(0, 0), (0.013, 0), (0.013, 0.0045), (0, 0.0045)])}, segs=10) | rot(90,0,{rz:.1f}) | move({x:.4f},{y:.4f},{floor_z(x, y) + 0.03:.4f})'))]
def jack(x, y, s=1.0):
    out = [ball('pumpkin', 0.016 * s, x, y, 0, 0.78, 10), cyl('stem', 0.003, 0.01, x, y, 0.024 * s, 4)]
    for dx in (-0.006, 0.006): out.append(box('jack_face', 0.004 * s, 0.003, 0.004 * s, x + dx * s, y - 0.0155 * s, 0.014 * s))
    out.append(box('jack_face', 0.01 * s, 0.003, 0.003 * s, x, y - 0.0155 * s, 0.007 * s))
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
    + cane(-0.16, -0.1) + cane(0.16, -0.1) + cane(-0.06, 0.16, 0.06) + lamp(0.07, 0.16)
    + ring_of(lambda x, y, k: [box(('gift_red', 'gift_green', 'gift_blue')[k % 3], 0.026, 0.026, 0.024, x, y, 0, k * 23), box('ribbon', 0.028, 0.005, 0.025, x, y, 0, k * 23),
                              box(('gift_blue', 'gift_red', 'gift_green')[k % 3], 0.018, 0.018, 0.016, x, y, 0.024, k * 37)], 6, 0.19, 230, skip=(2,))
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
    + ring_of(lambda x, y, k: [cone('ice_deep', 0.006, 0.03, x, y, 0, 5)], 14, 0.205, 5, skip=(10, 11))
    + pine2(-0.14, 0.13, 0.75) + pine2(0.14, 0.14, 0.7) + pine2(0.0, 0.18, 0.6))
# 4 New Year's Eve (Father Time): clock tower at midnight, dance floor, a little stage with speakers, balloons, lamps, fireworks over the square
G['nye'] = ([box(('tile_pink', 'tile_blue', 'tile_gold', 'stage')[(i + j) % 4], 0.034, 0.034, 0.004, -0.085 + i * 0.034, -0.11 + j * 0.034) for i in range(6) for j in range(3)]
    + [box('tower', 0.064, 0.064, 0.18, 0, 0.1), box('tower', 0.074, 0.074, 0.012, 0, 0.1, 0.18), cone('gold', 0.05, 0.07, 0, 0.1, 0.192, 4), ball('glow_gold', 0.006, 0, 0.1, 0.262, 1.0, 6)]
    + [cyl('glow_white', 0.024, 0.004, 0, 0.067, 0.13, 14), box('clock_hand', 0.003, 0.002, 0.02, 0, 0.0645, 0.142), box('clock_hand', 0.003, 0.002, 0.014, 0.004, 0.0645, 0.139, 40)]
    + [box('stage', 0.09, 0.04, 0.014, -0.11, 0.08, 0), box('speaker', 0.016, 0.014, 0.03, -0.15, 0.08, 0.014), box('speaker', 0.016, 0.014, 0.03, -0.07, 0.08, 0.014), box('glow_pink', 0.04, 0.004, 0.006, -0.11, 0.059, 0.016)]
    + balloon(0.12, 0.06, 0.08, 'balloon_pink') + balloon(0.135, 0.075, 0.095, 'balloon_blue') + balloon(0.11, 0.085, 0.1, 'balloon_gold') + balloon(-0.16, -0.02, 0.085, 'balloon_gold') + balloon(-0.15, -0.035, 0.07, 'balloon_pink')
    + ring_of(lambda x, y, k: lamp(x, y), 5, 0.19, 10, skip=(3,))
    + firework(-0.08, 0.05, 0.33, 'glow_pink') + firework(0.09, 0.08, 0.36, 'glow_gold', 0.03) + firework(0.02, 0.12, 0.3, 'glow_blue', 0.02)
    + ring_of(lambda x, y, k: [cone(('tile_pink', 'tile_gold', 'tile_blue')[k % 3], 0.01, 0.035, x, y, 0, 6)], 8, 0.205, 20, skip=(5,)))
# 5 Lunar New Year (Lion Dancer): a red gate with a glowing sign, pagoda houses, lantern strings, the dragon arching over the street, a lion dancer, plum blossom
G['lny'] = ([box('pagoda', 0.014, 0.014, 0.12, -0.06, 0.09), box('pagoda', 0.014, 0.014, 0.12, 0.06, 0.09), box('pagoda', 0.15, 0.02, 0.014, 0, 0.09, 0.105),
             roof('lny_roof', 0.18, 0.045, 0.03, 0, 0.09, 0.119), roof('lny_gold', 0.184, 0.047, 0.005, 0, 0.09, 0.117), box('glow_gold', 0.05, 0.004, 0.022, 0, 0.078, 0.078)]
    + pagoda_house(-0.13, 0.06, 0.06, 0.05, 0.06, 20) + pagoda_house(0.13, 0.06, 0.06, 0.05, 0.065, -20)
    + sum((lantern(-0.12 + 0.04 * k, 0.03, 0.12 - 0.012 * math.sin(math.pi * k / 6), 0.6) for k in range(7)), [])
    + [box('pagoda', 0.25, 0.002, 0.002, 0, 0.03, 0.15)]
    + [ball(('lion_red', 'lny_gold')[k % 2], 0.016 - 0.0008 * k, -0.12 + 0.03 * k, -0.06, 0.02 + 0.08 * math.sin(math.pi * k / 8), 1.0, 8) for k in range(9)]
    + [box('lion_red', 0.032, 0.024, 0.024, 0.145, -0.06, 0.03), cone('lny_gold', 0.004, 0.018, 0.14, -0.065, 0.054, 5), cone('lny_gold', 0.004, 0.018, 0.15, -0.055, 0.054, 5), box('glow_gold', 0.006, 0.003, 0.005, 0.135, -0.073, 0.045), box('glow_gold', 0.006, 0.003, 0.005, 0.155, -0.073, 0.045)]
    + [ball('lion_red', 0.02, -0.03, -0.14, 0.0, 0.9, 10), ball('lion_gold', 0.012, -0.03, -0.155, 0.02, 1.0, 8), box('glow_white', 0.004, 0.003, 0.004, -0.035, -0.166, 0.034), box('glow_white', 0.004, 0.003, 0.004, -0.025, -0.166, 0.034)]
    + [cyl('lantern', 0.0025, 0.008, 0.06, -0.12, z, 5) for z in (0.02, 0.032, 0.044, 0.056)] + [cyl('pagoda', 0.0015, 0.07, 0.06, -0.12, 0.0, 4)]
    + blossom_tree(-0.16, -0.04, 0.9) + blossom_tree(0.17, 0.0, 0.8) + blossom_tree(0.0, 0.18, 0.7))
# 6 Valentine's (Cupid): candy shop with a glowing heart sign and striped awning, a rose maze, a rose heart arch, lollipops, cupcakes, benches, heart balloons
def heart_arch(cx, cy, s):
    out = []
    for k in range(22):
        t = k / 22 * 2 * math.pi; hx = 16 * math.sin(t) ** 3; hz = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        out.append(ball(('rose', 'candy')[k % 2], 0.006, cx + hx * s, cy, 0.075 + hz * s, 1.0, 6))
    return out
G['valentine'] = (house2(0.0, 0.1, 0.12, 0.07, 0.08, 0, 'shop_pink') + heart('glow_pink', 1.0, 0, 0.062, 0.085)
    + [box(('candy', 'candy_white')[k % 2], 0.02, 0.03, 0.004, -0.05 + 0.02 * k, 0.05, 0.055) for k in range(6)] + [box('glow_gold', 0.06, 0.004, 0.025, 0, 0.064, 0.02)]
    + heart_arch(0, -0.02, 0.0035)
    + ring_of(lambda x, y, k: [box('hedge', 0.07, 0.02, 0.04, x, y, 0, math.degrees(math.atan2(y, x)) + 90)] + [ball('rose', 0.006, x + dx, y + dy, 0.038, 1.0, 6) for dx, dy in ((-0.02, 0), (0.0, 0.004), (0.02, -0.002))], 8, 0.19, 22, skip=(6,))
    + [box('hedge', 0.06, 0.02, 0.04, -0.12, -0.05, 0, 70), box('hedge', 0.06, 0.02, 0.04, 0.12, -0.05, 0, -70)]
    + lollipop(-0.07, -0.11, 0.05, 'lolly_a') + lollipop(0.08, -0.1, 0.06, 'lolly_b') + lollipop(-0.15, 0.08, 0.045, 'lolly_b')
    + cupcake(0.04, -0.14) + cupcake(-0.03, -0.15) + cupcake(0.14, 0.07)
    + [box('bench', 0.05, 0.016, 0.004, -0.1, 0.03, 0.016, 20), box('bench', 0.05, 0.004, 0.016, -0.1, 0.038, 0.02, 20)] + [box('bench', 0.004, 0.014, 0.016, *rot2(-0.1, 0.03, 20, dx, 0), 0, 20) for dx in (-0.02, 0.02)]
    + balloon(0.12, -0.02, 0.09, 'candy') + balloon(0.135, -0.005, 0.1, 'balloon_pink') + lamp(-0.04, 0.03))
# 7 Easter (Easter Bunny): rolling grassy hills, decorated eggs, an egg-hunt basket, bunnies and chicks, a blossom tree, a fenced flower garden, a carrot patch
def flower(x, y, col): return [cyl('pine_dark', 0.0015, 0.024, x, y, 0, 4), ball(col, 0.006, x, y, 0.022, 0.8, 6), ball('flower', 0.0028, x, y - 0.003, 0.025, 1.0, 5)]
def basket(x, y): return [cyl('basket', 0.024, 0.02, x, y, 0, 12), cyl('grass', 0.022, 0.004, x, y, 0.017, 12)] + [ball('basket', 0.0035, x + 0.022 * math.cos(a), y, 0.022 + 0.026 * math.sin(a), 1.0, 5) for a in [k * 0.3927 for k in range(9)]]
G['easter'] = ([ball('grass', 0.07, -0.06, 0.08, -0.04, 0.55, 12), ball('grass_dark', 0.055, 0.07, 0.09, -0.032, 0.55, 12), ball('grass', 0.045, 0.02, -0.01, -0.028, 0.5, 12), ball('grass_dark', 0.04, -0.13, -0.02, -0.024, 0.5, 10)]
    + deco_egg(-0.09, -0.08, 1.3, 'egg_yellow', 'egg_pink') + deco_egg(0.085, -0.095, 1.1, 'egg_blue', 'egg_yellow') + deco_egg(0.03, 0.14, 1.2, 'egg_pink', 'egg_lilac') + deco_egg(-0.13, 0.06, 1.0, 'egg_lilac', 'egg_blue') + deco_egg(0.14, 0.03, 1.2, 'egg_yellow', 'egg_blue')
    + basket(0.0, -0.11) + [ball(c, 0.008, dx, -0.11 + dy, 0.016, 1.3, 6) for c, dx, dy in (('egg_pink', -0.008, 0.0), ('egg_blue', 0.008, 0.002), ('egg_yellow', 0.0, -0.006))]
    + bunny(-0.04, -0.06, 10) + bunny(0.06, 0.03, -30) + chick(0.04, -0.06) + chick(0.055, -0.07) + chick(-0.11, -0.12)
    + blossom_tree(-0.04, 0.15, 1.1, 'petal_white') + blossom_tree(0.12, 0.13, 0.9)
    + sum((flower(x, y, ('egg_pink', 'petal_lilac', 'egg_yellow', 'petal_white')[k % 4]) for k, (x, y) in enumerate(((-0.17, 0.0), (-0.16, -0.05), (-0.15, 0.04), (0.17, -0.06), (0.16, -0.1), (0.18, 0.0), (-0.08, 0.02), (0.1, -0.03)))), [])
    + fence(-40, 40, 0.205, 6) + [cone('carrot', 0.004, 0.012, x, y, 0.0, 5) for x, y in ((-0.02, 0.06), (0.0, 0.065), (0.02, 0.06))] + [cone('carrot_top', 0.005, 0.012, x, y, 0.008, 5) for x, y in ((-0.02, 0.06), (0.0, 0.065), (0.02, 0.06))])
# 8 Halloween (Jack-o'-Lantern): a crooked haunted house with a tower and glowing windows, gravestones and an iron fence, jack-o'-lanterns, a cauldron, twisted trees, bats, the moon
G['halloween'] = ([box('haunted', 0.09, 0.075, 0.14, 0, 0.08, 0, 4), roof('haunted_roof', 0.11, 0.085, 0.06, 0, 0.08, 0.14, 4), box('haunted', 0.032, 0.032, 0.09, 0.038, 0.075, 0.14, -3), cone('haunted_roof', 0.026, 0.06, 0.038, 0.075, 0.23, 4)]
    + [boxr('win_orange', 0.016, 0.004, 0.02, 0, 0.08, 4, lx, -0.04, z) for lx, z in ((-0.025, 0.09), (0.025, 0.09), (-0.025, 0.04))] + [boxr('glow_green', 0.012, 0.004, 0.016, 0.038, 0.075, -3, 0, -0.018, 0.19)]
    + [boxr('door', 0.02, 0.004, 0.04, 0, 0.08, 4, 0.02, -0.04, 0)]
    + sum((gravestone(x, y, k) for k, (x, y) in enumerate(((-0.12, -0.05), (-0.08, -0.09), (-0.15, 0.02), (0.1, -0.08), (0.14, -0.03), (-0.04, -0.13), (0.06, -0.13)))), [])
    + ring_of(lambda x, y, k: [cyl('iron', 0.0022, 0.035, x, y, 0, 4), cone('iron', 0.003, 0.006, x, y, 0.035, 4)], 16, 0.205, 195, skip=(13, 14, 15))
    + jack(0.03, -0.07, 1.2) + jack(-0.1, -0.12, 0.9) + jack(0.12, 0.04, 1.0) + jack(-0.06, 0.03, 0.8)
    + [cyl('cauldron', 0.02, 0.02, 0.07, -0.03, 0.004, 10), cyl('glow_green', 0.017, 0.003, 0.07, -0.03, 0.022, 10)] + [cyl('cauldron', 0.002, 0.008, 0.07 + dx, -0.03 + dy, 0, 4) for dx, dy in ((0.012, 0.0), (-0.006, 0.01), (-0.006, -0.01))]
    + twisted_tree(-0.16, 0.08, 1.0) + twisted_tree(0.16, 0.1, 0.9) + twisted_tree(-0.09, 0.16, 0.7)
    + [box('bat', 0.018, 0.004, 0.004, x, y, z, rz) for x, y, z, rz in ((-0.05, 0.04, 0.3, 10), (0.07, 0.05, 0.33, -15), (0.0, 0.1, 0.36, 5))] + [ball('bat', 0.003, x, y, z - 0.002, 1.0, 5) for x, y, z in ((-0.05, 0.04, 0.3), (0.07, 0.05, 0.33), (0.0, 0.1, 0.36))]
    + [ball('moon', 0.02, -0.1, 0.12, 0.3, 1.0, 10)])

# ---------------- build: one Forma file, parts merged per globe and material ----------------
lines = ['units("m")']
for gid, parts in G.items():
    by = {}
    for m, e in parts: by.setdefault(m, []).append(e)
    for m, es in by.items():
        r, g, b = (int(PAL[m][i:i + 2], 16) / 255 for i in (1, 3, 5))
        # smooth shading by angle (owner 2026-12-11: match the reference's soft, rounded look); hard edges above 50 degrees stay sharp
        lines.append(f'{gid}__{"glow_" if m in GLOW else ""}{m} = {es[0]}' + ''.join(f' | add({e})' for e in es[1:]) + f' | smooth(angle=50) | mat("{m}", color=({r:.3f},{g:.3f},{b:.3f}))')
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
