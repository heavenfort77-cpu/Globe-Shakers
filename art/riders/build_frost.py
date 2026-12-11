"""Jack Frost rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose as rest, 'stand' clip for the select screen.
Reference: owner's pick 2026-12-12, "King Winter" Waldorf-inspired needle-felted doll (pinterest, licence not stated; colours and
features only). Owner's choices 2026-12-12: faceless like the doll; floor-length robe whose front moves with his legs; no staff;
posture = hands raised casting frost.
Colours: the photo is dim and warm, so colours are white-balanced on the white wool beard (raw #C5B6A4 -> white).
Run: python3 -I build_frost.py  -> out/frost.glb, out/frost_info.json"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider_kit import *
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
# triangle ceiling at full detail (same as every rider)
BUDGET = 8000
# upper robe from the seat to the shoulders (z, radius), front/back depth; medium build, slimmer than Santa
ROBE = [(0.0, 0.222), (0.06, 0.212), (0.18, 0.185), (0.28, 0.17), (0.38, 0.165), (0.44, 0.14), (0.48, 0.09), (0.50, 0.03)]
DEPTH = 0.92
# head (the cap covers all but a strip of face, like the doll); tall rounded cap profile (z, radius)
HEAD_C, HEAD_R = (0.0, -0.01, 0.59), (0.13, 0.13, 0.135)
CAP = [(0.615, 0.144), (0.66, 0.150), (0.74, 0.148), (0.82, 0.138), (0.88, 0.115), (0.925, 0.08), (0.95, 0.03)]
# white frost lace band round the cap (height, scallops, scallop depth)
CAP_LACE = (0.648, 12, 0.008)
# long white moustache drooping to the sides; beard as separate tapering strands down the robe front
MOUSTACHE = [(0.0, 0.552, 0.030), (0.06, 0.535, 0.030), (0.11, 0.50, 0.022), (0.14, 0.45, 0.014), (0.15, 0.41, 0.006)]
# (one full grooved beard mass; strands start inside it and split off lower down)
BEARD_C, BEARD_R = (0.0, -0.115, 0.44), (0.125, 0.06, 0.135)
STRANDS = [(-0.10, 0.30), (-0.075, 0.20), (-0.05, 0.25), (-0.025, 0.15), (0.0, 0.21), (0.025, 0.14), (0.05, 0.24), (0.075, 0.19), (0.10, 0.31)]
# arms: shoulder, elbow, wrist; bell sleeve radius flares from the elbow to the wrist; felt hand ball
ARM, UPPER_R, BELL_R = [(0.15, 0.0, 0.43), (0.21, -0.17, 0.35), (0.12, -0.34, 0.31)], [0.05, 0.045], [0.045, 0.095]
HAND_C, HAND_R = (0.115, -0.40, 0.31), (0.038, 0.045, 0.040)
# legs (hip, knee, ankle): the robe front is two felt cones on each leg, wide enough to overlap in the middle
LEG = [(0.085, -0.04, 0.07), (0.095, -0.30, 0.07), (0.095, -0.36, -0.09)]
THIGH_R, SHIN_R, HEM_DROP = (0.115, 0.125), (0.13, 0.20), 0.055
# white scalloped lace at the hem (scallops, depth), small pale felt boot tips peeking out
HEM_LACE = (10, 0.010)
BOOT_C, BOOT_R = (0.095, -0.425, -0.168), (0.045, 0.06, 0.034)
# standing posture "casting frost": legs slide this far into the robe; lean forward and head nod (deg); feet apart (deg)
STAND_TUCK, STAND_LEAN, STAND_NOD, STAND_SPLAY = 0.10, 4.0, 6.0, -1.5
# both hands raised in front at chest height (body rest coordinates, his left; mirrored for the right); elbows down and out
CAST_HAND, CAST_POLE = (0.26, -0.40, 0.57), (0.6, 0.3, -1.0)
# ---------------- end CONFIG ----------------
reset_scene()
def frame(axis):
    a = Vector(axis).normalized(); u = a.orthogonal().normalized(); return a, u, a.cross(u)
def cone_along(name, p0, p1, r0, r1, m, bone, seg=16, n=6, flat_end=True):
    """frustum from p0 (rounded top) to p1 (flat bottom when flat_end): a robe panel hanging along a leg"""
    p0, p1 = Vector(p0), Vector(p1); a, u, v = frame(p1 - p0); L = (p1 - p0).length; rings = []
    for i in range(n + 1):
        t = i / n; r = r0 + (r1 - r0) * t; c = p0 + a * L * t
        rings.append([c + (u * math.cos(2 * math.pi * j / seg) + v * math.sin(2 * math.pi * j / seg)) * r for j in range(seg)])
    V, F = rings_mesh(rings, p0 - a * r0 * 0.6, p1 if flat_end else p1 + a * r1 * 0.6); return make(name, V, F, m, bone)
def scallop_ring(name, c, axis, R, tube, scallops, depth, m, bone, seg=30, rseg=6):
    """closed ring (torus) round an axis whose radius waves in and out: lace edges"""
    a, u, v = frame(axis); rings = []
    for j in range(seg):
        th = 2 * math.pi * j / seg; rr = R + depth * math.cos(th * scallops); d = u * math.cos(th) + v * math.sin(th)
        rings.append([Vector(c) + d * (rr + tube * math.cos(2 * math.pi * k / rseg)) + a * tube * math.sin(2 * math.pi * k / rseg) for k in range(rseg)])
    V, F = rings_mesh(rings, loop=True); return make(name, V, F, m, bone)
robe_r = lambda z: next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(ROBE, ROBE[1:]) if z0 <= z <= z1), ROBE[-1][1])
# ---- upper robe (bone: body) ----
robe = lathe_fn('robe', ROBE, 'felt_frost_blue', 'body', seg=22, depth=DEPTH)
# ---- head, cap, lace, hair (bones: head, hat) ----
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_frost_skin', 'head', 16, 9)
cap = lathe_fn('cap', CAP, 'felt_frost_blue', 'hat', seg=22)
cr = next(r for z, r in CAP if z >= CAP_LACE[0])
scallop_ring('cap_lace', (0, 0, CAP_LACE[0]), (0, 0, 1), cr + 0.004, 0.011, CAP_LACE[1], CAP_LACE[2], 'yarn_frost_white', 'hat', seg=24, rseg=5)
def hair_fn(p):
    y = p.y * 0.25 if p.y < 0 else p.y; z = p.z * (1.6 if p.z < 0 else 1.0)
    return Vector((p.x, y, z))
ellipsoid('hair', HEAD_C, tuple(r * 1.08 for r in HEAD_R), 'yarn_frost_white', 'head', 16, 8, fn=hair_fn)
# one white forelock curl at the centre of the cap edge, like the doll
sweep('forelock', [(0.0, -0.135, 0.635), (0.008, -0.158, 0.61), (0.0, -0.16, 0.588), (-0.012, -0.146, 0.592)], [0.022, 0.024, 0.016, 0.008],
      'yarn_frost_white', 'head', seg=8, n=3)
# ---- moustache and beard strands lie on the face and the robe front ----
def stick_or(objs, x, z, y_free):
    hit = bvh_of(objs).ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
    return (hit[0], hit[1]) if hit[0] is not None else (Vector((x, y_free, z)), Vector((0, -1, 0)))
for s in (1, -1):
    pts = []
    for x, z, r in MOUSTACHE:
        p, nrm = stick_or([head, robe], s * x, z, -0.10); pts.append(p + nrm * r * 0.7)
    sweep('moustache_' + 'lr'[s < 0], pts, [m[2] for m in MOUSTACHE], 'yarn_frost_white', 'head', seg=8, n=3)
def beard_fn(p):
    zn = p.z / BEARD_R[2]; y = p.y if p.y < 0 else p.y * 0.3; x = p.x * (1 - 0.35 * max(-zn, 0))
    if p.y < 0:
        a = math.atan2(p.x, -p.y); w = math.sin(a * 16 + zn * 2) * 0.008; x += math.sin(a) * w; y -= math.cos(a) * w
    return Vector((x, y, p.z))
ellipsoid('beard_root', BEARD_C, BEARD_R, 'yarn_frost_white', 'head', 20, 12, fn=beard_fn)
for i, (x, zend) in enumerate(STRANDS):
    pts, rad = [], []
    for t in (0.0, 0.25, 0.5, 0.75, 1.0):
        z = 0.40 - (0.40 - zend) * t; xx = x * (1 + 0.5 * t) + 0.016 * math.sin(t * 6 + i * 1.7)
        p, nrm = stick_or([robe, head], xx, z, -0.13); r = 0.02 * (1 - t) + 0.003; pts.append(p + nrm * (r * 0.8 + 0.006)); rad.append(r)
    sweep('strand_%d' % i, pts, rad, 'yarn_frost_white', 'head', seg=7, n=3)
# ---- arms: slim upper sleeve, bell sleeve, felt hands (bones: upper, fore) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (UPPER_R[0] * 1.02,) * 3, 'felt_frost_blue', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], UPPER_R, 'felt_frost_blue', 'upper_' + k, seg=12, n=3)
    ellipsoid('elbow_' + k, A[1], (UPPER_R[1] * 0.98,) * 3, 'felt_frost_blue', 'upper_' + k, 10, 6)
    cone_along('bell_' + k, A[1], A[2], BELL_R[0], BELL_R[1], 'felt_frost_blue', 'fore_' + k, seg=14, n=4)
    ellipsoid('hand_' + k, (s * HAND_C[0], HAND_C[1], HAND_C[2]), HAND_R, 'felt_frost_skin', 'fore_' + k, 12, 7)
# ---- robe front over the legs, white lace hem, boot tips (bones: thigh, shin, foot) ----
for s in (1, -1):
    k = 'lr'[s < 0]; L = [Vector(p) for p in (LEG if s > 0 else mirror_x(LEG))]
    sweep('robe_thigh_' + k, [L[0], L[1]], THIGH_R, 'felt_frost_blue', 'thigh_' + k, seg=14, n=4)
    ellipsoid('robe_knee_' + k, L[1], (THIGH_R[1],) * 3, 'felt_frost_blue', 'thigh_' + k, 12, 7)
    sd = (L[2] - L[1]).normalized(); hem = L[2] + sd * HEM_DROP
    cone_along('robe_shin_' + k, L[1], hem, SHIN_R[0], SHIN_R[1], 'felt_frost_blue', 'shin_' + k, seg=18, n=5)
    scallop_ring('hem_lace_' + k, hem - sd * 0.012, sd, SHIN_R[1] + 0.002, 0.013, HEM_LACE[0], HEM_LACE[1], 'yarn_frost_white', 'shin_' + k, seg=22, rseg=5)
    ellipsoid('boot_' + k, (s * BOOT_C[0], BOOT_C[1], BOOT_C[2]), BOOT_R, 'felt_frost_boot', 'foot_' + k, 10, 6,
              fn=lambda p: Vector((p.x, p.y, p.z * (0.7 if p.z < 0 else 1.0))))
# the two leg panels are flat on the inside, so standing they meet as one robe with a single front seam (no trouser crease)
for n, (o, b) in PARTS.items():
    if n.startswith(('robe_thigh_', 'robe_knee_', 'robe_shin_', 'hem_lace_')):
        sg = 1 if n.endswith('_l') else -1
        for v in o.data.vertices:
            if v.co.x * sg < 0.003: v.co.x = 0.003 * sg
        o.data.update()
# ---- bones (same 14 as every rider) ----
BONES = [('root', (0, 0, -0.2), (0, 0, -0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.47), 'root'),
         ('head', (0, -0.01, 0.47), (0, -0.01, 0.70), 'body'), ('hat', (0, 0, 0.62), (0, 0, 0.95), 'head')]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], L[2][1] - 0.10, L[2][2] - 0.06), 'shin_' + k)]

# ---- standing posture: casting frost, both hands raised in front, leaning in, legs straight under the robe ----
def stand(rig):
    P = Poser(rig, ['boot_l', 'boot_r'])
    P.setq('body', Quaternion((1, 0, 0), math.radians(STAND_LEAN)))
    P.setq('head', Quaternion((1, 0, 0), math.radians(STAND_LEAN + STAND_NOD))); P.setq('hat', P.DQ['head'])
    sp = math.radians(STAND_SPLAY); off = Vector((0, 0, STAND_TUCK))
    for k, sg in (('l', 1), ('r', -1)):
        L = [Vector(p) for p in (LEG if sg > 0 else mirror_x(LEG))]
        P.setq('thigh_' + k, (L[1] - L[0]).rotation_difference(Vector((sg * math.sin(sp), -math.sin(math.radians(3)), -1))))
        P.setq('shin_' + k, (L[2] - L[1]).rotation_difference(Vector((sg * math.sin(sp), math.sin(math.radians(3)), -1))))
        P.setq('foot_' + k, Quaternion())
    for it in range(4):
        for k in 'lr': P.setloc('thigh_' + k, P.DQ['body'] @ off)
        P.upd(); P.floor_fix(['boot_l', 'boot_r'])
        Mb = P.deform('body'); short = {}
        for k, sg in (('l', 1), ('r', -1)):
            A = ARM if sg > 0 else mirror_x(ARM)
            short[k] = P.arm_ik(k, A, (sg * HAND_C[0], HAND_C[1], HAND_C[2]), Mb @ Vector((sg * CAST_HAND[0], CAST_HAND[1], CAST_HAND[2])),
                                (sg * CAST_POLE[0], CAST_POLE[1], CAST_POLE[2]))
        com, pads = P.balance(); ps = pads['boot_l'] + pads['boot_r']
        tx = (min(p.x for p in ps) + max(p.x for p in ps)) / 2; ty = (min(p.y for p in ps) + max(p.y for p in ps)) / 2
        off += P.DQ['body'].inverted() @ Vector((com.x - tx, com.y - ty, 0))
    com, pads = P.balance(); ps = pads['boot_l'] + pads['boot_r']; xs, ys = [p.x for p in ps], [p.y for p in ps]
    hem_low = min(p.z for n in ('robe_shin_l', 'robe_shin_r', 'hem_lace_l', 'hem_lace_r') for p in P.posed(n))
    knee = {k: round(P.PB['shin_' + k].tail.y - P.PB['shin_' + k].head.y, 4) for k in 'lr'}
    soles = {k: round(abs(P.sole(['boot_' + k]) - P.FLOOR), 4) for k in 'lr'}
    hands = [sum(P.posed('hand_' + k), Vector()) / len(P.posed('hand_' + k)) for k in 'lr']
    c = {'com': [round(v, 4) for v in com], 'support_x': [round(min(xs), 4), round(max(xs), 4)], 'support_y': [round(min(ys), 4), round(max(ys), 4)],
         'balanced': min(xs) + 0.015 <= com.x <= max(xs) - 0.015 and min(ys) + 0.008 <= com.y <= max(ys) - 0.008,
         'soles_on_floor': soles, 'knee_ahead_of_ankle': knee, 'hem_above_floor': round(hem_low - P.FLOOR, 4),
         'hands_height': [round(h.z, 3) for h in hands], 'shoulder_height': round(P.PB['upper_l'].head.z, 3),
         'arms_into_body': P.sink(['hand_l', 'hand_r', 'bell_l', 'bell_r'], ['robe', 'face', 'beard_root']), 'hand_short_of_target': short}
    c['pass'] = (c['balanced'] and max(soles.values()) < 0.004 and min(knee.values()) >= 0 and c['hem_above_floor'] > -0.002
                 and min(c['hands_height']) > c['shoulder_height'] - 0.12 and c['arms_into_body'] < 0.01 and max(short.values()) < 0.005)
    return c

finish('frost', BONES, stand, BUDGET, os.path.join(HERE, 'out'))
