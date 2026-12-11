"""Elf rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose as rest, 'stand' clip for the select screen.
Reference: owner's pick 2026-12-12, needle-felted elf girl in a green dress (etsy, licence not stated; colours and features only),
with red curly-toe felt shoes (owner's pick from the slipper photos). Posture: cheeky, weight on one leg, hand on hip, thumbs up.
Run: python3 -I build_elf.py  -> out/elf.glb, out/elf_info.json"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider_kit import *
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
# triangle ceiling at full detail (same as every rider)
BUDGET = 8000
# green dress: skirt (z, radius) from the seat up, and the pleated bodice under the open jacket; front/back depth
SKIRT = [(0.0, 0.27), (0.05, 0.255), (0.13, 0.21), (0.21, 0.165), (0.27, 0.14)]
TORSO = [(0.19, 0.135), (0.28, 0.14), (0.36, 0.14), (0.42, 0.125), (0.47, 0.08), (0.495, 0.03)]
DEPTH = 0.92
# bodice pleats: count around, depth; burgundy jacket: open front half-angle (degrees), hem flare
PLEATS, OPEN_FRONT, FLARE = (26, 0.007), 30, 0.05
# head centre and radii; hair shell (7% outside the head) hangs this much lower at the back, lock count and depth
HEAD_C, HEAD_R = (0.0, -0.015, 0.63), (0.15, 0.145, 0.148)
HAIR_HANG, LOCKS = 1.5, (14, 0.010)
# hat centreline (up, then flops sideways to her left like the reference) and radius at each point
HAT = [((0, -0.005, 0.70), 0.163), ((0, 0.0, 0.80), 0.14), ((0.0, 0.01, 0.92), 0.10), ((0.04, 0.01, 1.02), 0.065),
       ((0.12, 0.0, 1.07), 0.038), ((0.20, -0.01, 1.07), 0.018), ((0.25, -0.02, 1.05), 0.006)]
# sage felt dots on the hat: (around in degrees from the front, height on the hat)
DOTS = [(-20, 0.80), (25, 0.84), (-60, 0.90), (60, 0.78), (0, 0.95), (-150, 0.82)]
# face: bead eyes (radius, spacing, height) a touch bigger and wider than Santa's; cheeks; tiny nose bump
EYE_R, EYE_X, EYE_Z = 0.020, 0.052, 0.615
CHEEK, NOSE = (0.088, 0.585, (0.034, 0.013, 0.026)), (0.016, 0.597)
# pointed ears: path from the head side outwards and up, radii
EAR, EAR_R = [(0.13, 0.0, 0.65), (0.20, 0.01, 0.69), (0.27, 0.02, 0.755)], [0.032, 0.022, 0.004]
# braids hanging down her back (bulges along the braid), side curls in front of the ears
BRAID = [(0.09, 0.09, 0.57), (0.12, 0.13, 0.47), (0.13, 0.155, 0.37), (0.125, 0.16, 0.27)]
CURL = [(0.128, -0.07, 0.60), (0.145, -0.06, 0.53), (0.15, -0.04, 0.47)]
# arms (shoulder, elbow, wrist) and sleeve radii; felt hand (mitten shape) centre and radii; thumb
ARM, ARM_R = [(0.15, 0.0, 0.42), (0.22, -0.18, 0.34), (0.12, -0.36, 0.31)], [0.052, 0.048, 0.044]
HAND_C, HAND_R = (0.115, -0.405, 0.31), (0.042, 0.052, 0.046)
# stockinged legs (hip, knee, ankle) and radii; red curly-toe shoe path around the ankle and radii
LEG, LEG_R = [(0.085, -0.04, 0.07), (0.095, -0.30, 0.07), (0.095, -0.36, -0.09)], [0.058, 0.05, 0.042]
SHOE = [(0, 0.035, -0.045), (0, -0.03, -0.06), (0, -0.10, -0.055), (0, -0.16, -0.025), (0, -0.175, 0.025), (0, -0.145, 0.04)]
SHOE_R = [0.046, 0.05, 0.036, 0.022, 0.013, 0.006]
# standing posture (cheeky): legs slide this far up into the skirt; body roll onto her left leg (deg); head tilt and nod (deg)
STAND_TUCK, STAND_ROLL, STAND_TILT, STAND_NOD = 0.10, 4.0, 8.0, 2.0
# free (right) leg: thigh forward and out (deg), toes out (deg); weight (left) leg: toes out (deg)
FREE_FWD, FREE_OUT, FREE_TOE, WEIGHT_TOE = 18.0, 6.0, 22.0, 8.0
# left hand on the hip (height on the jacket side); right hand thumbs up in front of the shoulder (body rest coordinates)
HIP_HAND_Z, THUMB_HAND = 0.25, (-0.20, -0.31, 0.40)
# how much of the balance point leans over the weight foot (0 = between the feet, 1 = over the weight foot)
WEIGHT_BIAS = 0.6
# ---------------- end CONFIG ----------------
reset_scene()
skirt_r = lambda z: next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(SKIRT, SKIRT[1:]) if z0 <= z <= z1), SKIRT[-1][1])
torso_r = lambda z: next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(TORSO, TORSO[1:]) if z0 <= z <= z1), TORSO[-1][1] if z > TORSO[-1][0] else TORSO[0][1])
# ---- dress and jacket (bone: body) ----
skirt = lathe_fn('skirt', SKIRT, 'felt_elf_sage', 'body', depth=DEPTH)
def pleat(x, y, z, th):
    f = max(0.0, -math.sin(th)); w = 1 + (PLEATS[1] / 0.14) * math.sin(th * PLEATS[0]) * f
    return x * w, y * w
torso = lathe_fn('bodice', TORSO, 'felt_elf_sage', 'body', depth=DEPTH, fn=pleat)
jz = [0.20, 0.23, 0.27, 0.33, 0.39, 0.44, 0.475]
shell_arc('jacket', [(z, torso_r(z) - 0.012, torso_r(z) + 0.018 + FLARE * max(0.0, (0.27 - z) / 0.07)) for z in jz], 'felt_elf_burgundy', 'body',
          -90 + OPEN_FRONT, 270 - OPEN_FRONT, na=22, depth=DEPTH)
# ---- head, hair, ears, hat (bones: head, hat) ----
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_elf_skin', 'head')
def hair_fn(p):
    y = p.y * 0.25 if p.y < 0 else p.y; z = p.z * (HAIR_HANG if p.z < 0 else 1.0)
    if p.y > -0.02:
        a = math.atan2(p.x, p.y); w = math.sin(a * LOCKS[0]) * LOCKS[1] * (0.35 + 0.65 * min(1.0, max(0.0, 0.6 - p.z / (HEAD_R[2] * 1.07))))
        return Vector((p.x + math.sin(a) * w, y + math.cos(a) * w, z))
    return Vector((p.x, y, z))
ellipsoid('hair', HEAD_C, tuple(r * 1.07 for r in HEAD_R), 'yarn_elf_hair', 'head', seg=20, ring=10, fn=hair_fn)
for s in (1, -1):
    k = 'lr'[s < 0]
    sweep('ear_' + k, EAR if s > 0 else mirror_x(EAR), EAR_R, 'felt_elf_skin', 'head', seg=10, n=3)
    B = BRAID if s > 0 else mirror_x(BRAID)
    sweep('braid_' + k, B, [0.034, 0.03, 0.028, 0.02], 'yarn_elf_hair', 'head', seg=10, n=4)
    ellipsoid('braid_tie_' + k, B[-1], (0.022, 0.022, 0.016), 'felt_elf_sage', 'head', 10, 6)
    sweep('curl_' + k, CURL if s > 0 else mirror_x(CURL), [0.032, 0.036, 0.024], 'yarn_elf_hair', 'head', seg=10, n=3)
hat = sweep('hat', [p for p, r in HAT], [r for p, r in HAT], 'felt_elf_burgundy', 'hat', seg=SEG, n=4)
brim = [(0.165 + 0.02 * math.cos(a), 0.022 * math.sin(a)) for a in [2 * math.pi * q / 8 for q in range(8)]]
lathe_loop('hat_brim', brim, 'felt_elf_burgundy', 'hat', c=(0, -0.005, 0.705), depth=0.98)
def hat_axis(z):
    P = [Vector(p) for p, r in HAT]
    for a, b in zip(P, P[1:]):
        if a.z <= z <= b.z: return a + (b - a) * ((z - a.z) / (b.z - a.z))
    return P[0]
for i, (ang, z) in enumerate(DOTS):
    c = hat_axis(z); d = Vector((math.cos(math.radians(ang - 90)), math.sin(math.radians(ang - 90)), 0))
    p, nrm = stick_dir([hat], c + d * 0.5, -d); ellipsoid('hat_dot_%d' % i, p + nrm * 0.004, (0.017, 0.010, 0.017), 'felt_elf_sage', 'hat', 8, 5, R=look(nrm))
# ---- face ----
for s in (1, -1):
    k = 'lr'[s < 0]
    p, nrm = stick([head], s * EYE_X, EYE_Z); ellipsoid('eye_' + k, p + nrm * 0.004, (EYE_R,) * 3, 'bead', 'head', 10, 6)
    p, nrm = stick([head], s * CHEEK[0], CHEEK[1]); ellipsoid('cheek_' + k, p + nrm * 0.002, CHEEK[2], 'felt_elf_cheek', 'head', 10, 5, R=look(nrm))
p, nrm = stick([head], 0.0, NOSE[1]); ellipsoid('nose', p + nrm * 0.006, (NOSE[0],) * 3, 'felt_elf_skin', 'head', 8, 5)
# ---- arms: burgundy sleeves, felt hands with a thumb (bones: upper, fore) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (ARM_R[0] * 1.02,) * 3, 'felt_elf_burgundy', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], ARM_R[:2], 'felt_elf_burgundy', 'upper_' + k, seg=12, n=3)
    ellipsoid('elbow_' + k, A[1], (ARM_R[1] * 0.98,) * 3, 'felt_elf_burgundy', 'upper_' + k, 10, 6)
    sweep('fore_' + k, A[1:], ARM_R[1:], 'felt_elf_burgundy', 'fore_' + k, seg=12, n=3)
    hc = Vector((s * HAND_C[0], HAND_C[1], HAND_C[2]))
    ellipsoid('hand_' + k, hc, HAND_R, 'felt_elf_skin', 'fore_' + k, 12, 8)
    ellipsoid('thumb_' + k, hc + Vector((-s * 0.016, -0.004, 0.042)), (0.015, 0.017, 0.026), 'felt_elf_skin', 'fore_' + k, 8, 6)
# ---- legs: brown stockings, red curly-toe shoes (bones: thigh, shin, foot) ----
for s in (1, -1):
    k = 'lr'[s < 0]; L = LEG if s > 0 else mirror_x(LEG)
    sweep('thigh_' + k, L[:2], LEG_R[:2], 'felt_elf_leg', 'thigh_' + k, seg=10, n=3)
    ellipsoid('knee_' + k, L[1], (LEG_R[1] * 0.98,) * 3, 'felt_elf_leg', 'thigh_' + k, 8, 5)
    sweep('shin_' + k, L[1:], LEG_R[1:], 'felt_elf_leg', 'shin_' + k, seg=10, n=3)
    an = Vector(L[2]); sweep('shoe_' + k, [an + Vector(p) for p in SHOE], SHOE_R, 'felt_elf_shoe', 'foot_' + k, seg=12, n=3)
# ---- bones (same 14 as every rider) ----
BONES = [('root', (0, 0, -0.2), (0, 0, -0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.47), 'root'),
         ('head', (0, -0.02, 0.50), (0, -0.02, 0.74), 'body'), ('hat', (0, -0.005, 0.72), (0.12, 0.0, 1.07), 'head')]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], L[2][1] - 0.16, L[2][2] - 0.05), 'shin_' + k)]

# ---- standing posture: cheeky, weight on her left leg, right knee loose, left hand on hip, right thumb up ----
def stand(rig):
    P = Poser(rig, ['shoe_l', 'shoe_r'])
    P.setq('body', Quaternion((0, 1, 0), math.radians(-STAND_ROLL)))
    P.setq('head', Quaternion((0, 1, 0), math.radians(STAND_TILT)) @ Quaternion((1, 0, 0), math.radians(STAND_NOD))); P.setq('hat', P.DQ['head'])
    Ll, Lr = [Vector(p) for p in LEG], [Vector(p) for p in mirror_x(LEG)]
    # weight leg straight under the hip, toes a little out
    P.setq('thigh_l', (Ll[1] - Ll[0]).rotation_difference(Vector((0, -math.sin(math.radians(2)), -1))))
    P.setq('shin_l', (Ll[2] - Ll[1]).rotation_difference(Vector((0, math.sin(math.radians(2)), -1))))
    P.setq('foot_l', Quaternion((0, 0, 1), math.radians(WEIGHT_TOE)))
    off = Vector((0, 0, STAND_TUCK))
    for it in range(4):
        for k in 'lr': P.setloc('thigh_' + k, P.DQ['body'] @ off)
        f, o = math.radians(FREE_FWD), math.radians(FREE_OUT)
        P.setq('thigh_r', (Lr[1] - Lr[0]).rotation_difference(Vector((-math.sin(o), -math.sin(f), -math.cos(f)))))
        P.setq('shin_r', (Lr[2] - Lr[1]).rotation_difference(Vector((-math.sin(o), 0.0, -1))))
        P.setq('foot_r', Quaternion((0, 0, 1), math.radians(-FREE_TOE))); P.upd()
        P.floor_fix(['shoe_l'])
        # free leg: bend the shin back until its sole meets the floor too (knee forward)
        Kn = P.PB['shin_r'].head.copy(); Ls = (Lr[2] - Lr[1]).length; a2s = Lr[2].z - P.FLOOR
        dz = min(Ls * 0.999, Kn.z - (P.FLOOR + a2s)); back = math.sqrt(max(0.0, Ls * Ls - dz * dz))
        P.setq('shin_r', (Lr[2] - Lr[1]).rotation_difference(Vector((-math.sin(o) * Ls, back, -dz)))); P.upd()
        com, pads = P.balance(); wl = pads['shoe_l']; allp = wl + pads['shoe_r']
        cx = lambda ps: (min(p.x for p in ps) + max(p.x for p in ps)) / 2; cy = lambda ps: (min(p.y for p in ps) + max(p.y for p in ps)) / 2
        tx = WEIGHT_BIAS * cx(wl) + (1 - WEIGHT_BIAS) * cx(allp); ty = cy(wl)
        off += P.DQ['body'].inverted() @ Vector((com.x - tx, com.y - ty, 0))
    # arms
    jacket = PARTS['jacket'][0]; Mb = P.deform('body')
    p, nrm = stick_dir([jacket], (1.0, 0.0, HIP_HAND_Z), (-1, 0, 0))
    short_l = P.arm_ik('l', ARM, HAND_C, Mb @ (p + nrm * HAND_R[0] * 0.9), (1.0, 0.4, 0.0))
    short_r = P.arm_ik('r', mirror_x(ARM), (-HAND_C[0], HAND_C[1], HAND_C[2]), Mb @ Vector(THUMB_HAND), (-0.4, 0.4, -1.0), thumb_up=(0.016, -0.004, 0.042))
    com, pads = P.balance()
    ps = pads['shoe_l'] + pads['shoe_r']; xs, ys = [p.x for p in ps], [p.y for p in ps]
    thumb = P.posed('thumb_r'); hand = P.posed('hand_r')
    tdir = (sum(thumb, Vector()) / len(thumb) - sum(hand, Vector()) / len(hand)).normalized()
    knee = {k: round(P.PB['shin_' + k].tail.y - P.PB['shin_' + k].head.y, 4) for k in 'lr'}
    soles = {k: round(abs(P.sole(['shoe_' + k]) - P.FLOOR), 4) for k in 'lr'}
    c = {'com': [round(v, 4) for v in com], 'support_x': [round(min(xs), 4), round(max(xs), 4)], 'support_y': [round(min(ys), 4), round(max(ys), 4)],
         'balanced': min(xs) + 0.015 <= com.x <= max(xs) - 0.015 and min(ys) + 0.015 <= com.y <= max(ys) - 0.015,
         'soles_on_floor': soles, 'knee_ahead_of_ankle': knee,
         'hip_hand_sink': P.sink(['hand_l', 'thumb_l'], ['bodice', 'skirt']), 'hip_hand_gap': None,
         'thumb_up_z': round(tdir.z, 3), 'right_arm_into_body': P.sink(['hand_r', 'thumb_r', 'fore_r'], ['bodice', 'skirt', 'face', 'hair']),
         'hand_short_of_target': {'l': short_l, 'r': short_r}}
    hl = P.posed('hand_l'); tree = bvh_of([jacket]); Mi = P.deform('body').inverted()
    c['hip_hand_gap'] = round(min((Mi @ q - tree.find_nearest(Mi @ q)[0]).length for q in hl), 4)
    c['pass'] = (c['balanced'] and max(soles.values()) < 0.004 and min(knee.values()) >= 0 and c['hip_hand_sink'] < 0.02 and c['hip_hand_gap'] < 0.01
                 and c['thumb_up_z'] > 0.8 and c['right_arm_into_body'] < 0.01 and max(short_l, short_r) < 0.005)
    return c

finish('elf', BONES, stand, BUDGET, os.path.join(HERE, 'out'))
