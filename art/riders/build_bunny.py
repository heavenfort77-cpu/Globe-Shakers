"""Easter Bunny rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose as rest, 'stand' clip for the select screen.
Reference: owner's pick 2026-12-12, needle-felted Easter bunny in a blue coat with a basket of eggs (licence not stated; colours and
features only). Owner's choices 2026-12-12: standing he holds the egg basket on one arm and waves with the other paw; the basket is
hidden while racing (prop bone, scale key).
Run: python3 -I build_bunny.py  -> out/bunny.glb, out/bunny_info.json"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider_kit import *
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
# triangle ceiling at full detail (same as every rider)
BUDGET = 8000
# plump white felt body (z, radius) from the seat up, depth
BODY = [(0.0, 0.17), (0.06, 0.19), (0.14, 0.19), (0.22, 0.175), (0.30, 0.155), (0.36, 0.13), (0.40, 0.09), (0.43, 0.04)]
DEPTH = 0.92
# blue felt coat (z from hem up), how much it flares at the hem, rolled collar, three gold buttons
COAT = [(0.07, 0.235), (0.14, 0.215), (0.22, 0.195), (0.30, 0.175), (0.36, 0.15), (0.40, 0.11), (0.42, 0.06)]
COLLAR_Z, BUTTONS = 0.395, (0.33, 0.26, 0.19)
# round white head; wide-set bead eyes, pink nose; long ears with pink insides
# neck between the collar and the head (owner 2026-12-12: "neck to head"), raises the head and ears
NECK = 0.025
HEAD_C, HEAD_R = (0.0, -0.02, 0.55 + NECK), (0.14, 0.135, 0.135)
EYE_R, EYE_X, EYE_Z = 0.017, 0.062, 0.565 + NECK
NOSE_Z = 0.528 + NECK
EAR_X, EAR_Z, EAR_R, EAR_OUT = 0.06, 0.75 + NECK, (0.045, 0.022, 0.125), 12.0
# arms in coat sleeves, round white paws; short legs, long bunny feet; pompom tail
ARM, ARM_R = [(0.15, 0.0, 0.39), (0.21, -0.16, 0.32), (0.12, -0.34, 0.31)], [0.05, 0.046, 0.044]
PAW_C, PAW_R = (0.115, -0.385, 0.31), (0.040, 0.046, 0.040)
LEG, LEG_R = [(0.08, -0.04, 0.07), (0.095, -0.29, 0.07), (0.095, -0.35, -0.09)], [0.068, 0.058, 0.05]
FOOT_C, FOOT_R = (0.095, -0.40, -0.135), (0.05, 0.10, 0.035)
TAIL = ((0.0, 0.225, 0.08), 0.045)
# egg basket (hangs on the left forearm when standing): bowl profile (z, r) round its own axis, three pastel eggs
BASKET_C = Vector((0.165, -0.265, 0.205))
BOWL = [(-0.05, 0.05), (-0.04, 0.065), (0.0, 0.08), (0.04, 0.088), (0.05, 0.088)]
# standing posture "holding the egg basket, waving": feet together, toes out, head tilt (deg)
STAND_TUCK, STAND_SPLAY, STAND_TOE, STAND_TILT = 0.13, 2.0, 12.0, 8.0
# left forearm level in front to carry the basket; right paw waving beside his head (body rest coords) and poles
CARRY, CARRY_POLE = (0.19, -0.30, 0.27), (1.0, 0.6, -1.0)
WAVE, WAVE_POLE = (-0.23, -0.11, 0.60), (-1.0, 0.3, -0.6)
# ---------------- end CONFIG ----------------
reset_scene()
# ---- body, coat, collar, buttons, tail (bone: body) ----
body = lathe_fn('body', BODY, 'felt_bunny_white', 'body', seg=20, depth=DEPTH)
coat = lathe_fn('coat', COAT, 'felt_bunny_coat', 'body', seg=22, depth=DEPTH)
coat_r = lambda z: next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(COAT, COAT[1:]) if z0 <= z <= z1), COAT[-1][1])
col = [(coat_r(COLLAR_Z) + 0.012 + 0.026 * math.cos(a), COLLAR_Z + 0.02 * math.sin(a)) for a in [2 * math.pi * q / 6 for q in range(6)]]
lathe_loop('collar', col, 'felt_bunny_coat', 'body', seg=22, depth=DEPTH)
for i, z in enumerate(BUTTONS):
    p, nrm = stick([coat], 0.0, z); ellipsoid('button_%d' % i, p + nrm * 0.006, (0.016, 0.008, 0.016), 'metal_gold', 'body', 8, 5, R=look(nrm))
ellipsoid('tail', TAIL[0], (TAIL[1],) * 3, 'felt_bunny_white', 'body', 12, 7)
# ---- head, face, ears (bones: head, hat = ears) ----
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_bunny_white', 'head', 18, 10)
sweep('neck', [(0, -0.012, 0.385), (0, -0.018, HEAD_C[2] - 0.08)], [0.068, 0.064], 'felt_bunny_white', 'head', seg=12, n=1)
for s in (1, -1):
    p, nrm = stick([head], s * EYE_X, EYE_Z); ellipsoid('eye_' + 'lr'[s < 0], p + nrm * 0.004, (EYE_R,) * 3, 'bead', 'head', 10, 6)
p, nrm = stick([head], 0.0, NOSE_Z); ellipsoid('nose', p + nrm * 0.006, (0.016, 0.01, 0.012), 'felt_bunny_pink', 'head', 8, 5, R=look(nrm))
p, nrm = stick([head], 0.0, NOSE_Z - 0.03); ellipsoid('muzzle', p + nrm * 0.0, (0.045, 0.02, 0.028), 'felt_bunny_white', 'head', 10, 6, R=look(nrm))
for s in (1, -1):
    k = 'lr'[s < 0]; Re = Matrix.Rotation(math.radians(-s * EAR_OUT), 3, 'Y'); c = Vector((s * EAR_X, -0.005, EAR_Z))
    ellipsoid('ear_' + k, c, EAR_R, 'felt_bunny_white', 'hat', 12, 8, R=Re)
    ellipsoid('ear_in_' + k, c + Re @ Vector((0, -0.016, -0.005)), (EAR_R[0] * 0.62, 0.008, EAR_R[2] * 0.78), 'felt_bunny_pink', 'hat', 10, 6, R=Re)
# ---- arms in coat sleeves, white paws (bones: upper, fore) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (ARM_R[0] * 1.02,) * 3, 'felt_bunny_coat', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], ARM_R[:2], 'felt_bunny_coat', 'upper_' + k, seg=10, n=3)
    ellipsoid('elbow_' + k, A[1], (ARM_R[1] * 0.98,) * 3, 'felt_bunny_coat', 'upper_' + k, 10, 6)
    sweep('fore_' + k, A[1:], [ARM_R[1], ARM_R[2] * 1.12], 'felt_bunny_coat', 'fore_' + k, seg=10, n=3)
    ellipsoid('paw_' + k, (s * PAW_C[0], PAW_C[1], PAW_C[2]), PAW_R, 'felt_bunny_white', 'fore_' + k, 12, 7)
# ---- legs and long feet (bones: thigh, shin, foot) ----
for s in (1, -1):
    k = 'lr'[s < 0]; L = LEG if s > 0 else mirror_x(LEG)
    sweep('thigh_' + k, L[:2], LEG_R[:2], 'felt_bunny_white', 'thigh_' + k, seg=12, n=3)
    ellipsoid('knee_' + k, L[1], (LEG_R[1] * 0.98,) * 3, 'felt_bunny_white', 'thigh_' + k, 10, 6)
    sweep('shin_' + k, L[1:], LEG_R[1:], 'felt_bunny_white', 'shin_' + k, seg=12, n=3)
    ellipsoid('foot_' + k, (s * FOOT_C[0], FOOT_C[1], FOOT_C[2]), FOOT_R, 'felt_bunny_white', 'foot_' + k, 12, 7,
              fn=lambda p: Vector((p.x, p.y, p.z * (0.7 if p.z < 0 else 1.0))))
# ---- egg basket (bone: prop_hand, hangs from the left forearm; shown standing only) ----
bowl = lathe_fn('basket', [(z + BASKET_C.z, r) for z, r in BOWL], 'felt_bunny_basket', 'prop_hand', seg=18)
for o, b in [PARTS['basket']]:
    for v in o.data.vertices: v.co.x += BASKET_C.x; v.co.y += BASKET_C.y
    o.data.update()
top = BASKET_C.z + BOWL[-1][0]
ring_pts = [(BASKET_C.x + math.cos(math.radians(a)) * 0.075, BASKET_C.y, top + math.sin(math.radians(a)) * 0.085) for a in (0, 45, 90, 135, 180)]
sweep('basket_handle', ring_pts, [0.009] * 5, 'felt_bunny_basket', 'prop_hand', seg=6, n=3)
for i, (dx, dy, mat_) in enumerate(((-0.03, 0.01, 'felt_bunny_pink'), (0.03, -0.005, 'felt_bunny_mint'), (0.0, 0.025, 'felt_bunny_lilac'))):
    ellipsoid('egg_%d' % i, (BASKET_C.x + dx, BASKET_C.y + dy, top + 0.015), (0.026, 0.026, 0.034), mat_, 'prop_hand', 10, 7)
# ---- bones: the 14 shared ones plus prop_hand for the basket ----
BONES = [('root', (0, 0, -0.2), (0, 0, -0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.42), 'root'),
         ('head', (0, -0.02, 0.42), (0, -0.02, 0.68 + NECK), 'body'), ('hat', (0, -0.005, 0.66 + NECK), (0, -0.005, 0.86 + NECK), 'head')]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], L[2][1] - 0.12, L[2][2] - 0.05), 'shin_' + k)]
HANG = Vector((BASKET_C.x, BASKET_C.y, top + 0.085))
BONES += [('prop_hand', tuple(HANG), tuple(HANG + Vector((0, 0, 0.06))), 'fore_l')]
for s_ in (1, -1):
    e = PARTS['eye_' + 'lr'[s_ < 0]][0]; c = sum((v.co for v in e.data.vertices), Vector()) / len(e.data.vertices); first, best = None, 9.0
    for n, (o, bn) in PARTS.items():
        h = bvh_of([o]).ray_cast(c + Vector((0, -1.0, 0)), Vector((0, 1, 0)))
        if h[0] is not None and h[3] < best: first, best = n, h[3]
    print('FACE_CLEAR', 'lr'[s_ < 0], first); assert first.startswith('eye_'), 'eye covered by ' + first

# ---- standing posture: basket on the left forearm, right paw waving, head tilted to the wave ----
def stand(rig):
    P = Poser(rig, ['foot_l', 'foot_r'])
    P.FLOOR = STAND_FLOOR
    P.setq('body', Quaternion())
    P.setq('head', Quaternion((0, 1, 0), math.radians(STAND_TILT))); P.setq('hat', P.DQ['head'])
    sp = math.radians(STAND_SPLAY)
    for k, sg in (('l', 1), ('r', -1)):
        L = [Vector(p) for p in (LEG if sg > 0 else mirror_x(LEG))]
        P.setq('thigh_' + k, (L[1] - L[0]).rotation_difference(Vector((sg * math.sin(sp), -0.04, -1))))
        P.setq('shin_' + k, (L[2] - L[1]).rotation_difference(Vector((sg * math.sin(sp), 0.04, -1))))
        P.setq('foot_' + k, Quaternion((0, 0, 1), math.radians(sg * STAND_TOE)))
    off = Vector((0, 0, STAND_TUCK))
    for it in range(4):
        for k in 'lr': P.setloc('thigh_' + k, P.DQ['body'] @ off)
        P.upd(); P.floor_fix(['foot_l', 'foot_r']); Mb = P.deform('body')
        sl = P.arm_ik('l', ARM, PAW_C, Mb @ Vector(CARRY), CARRY_POLE)
        sr = P.arm_ik('r', mirror_x(ARM), (-PAW_C[0], PAW_C[1], PAW_C[2]), Mb @ Vector(WAVE), WAVE_POLE)
        P.setq('prop_hand', Quaternion()); P.upd()
        com, pads = P.balance(); ps = pads['foot_l'] + pads['foot_r']
        tx = (min(q.x for q in ps) + max(q.x for q in ps)) / 2; ty = (min(q.y for q in ps) + max(q.y for q in ps)) / 2
        off += Vector((com.x - tx, com.y - ty, 0))
    com, pads = P.balance(); ps = pads['foot_l'] + pads['foot_r']; xs, ys = [q.x for q in ps], [q.y for q in ps]
    knee = {k: round(P.PB['shin_' + k].tail.y - P.PB['shin_' + k].head.y, 4) for k in 'lr'}
    soles = {k: round(abs(P.sole(['foot_' + k]) - P.FLOOR), 4) for k in 'lr'}
    wave = sum(P.posed('paw_r'), Vector()) / len(P.posed('paw_r'))
    c = {'com': [round(v, 4) for v in com], 'support_x': [round(min(xs), 4), round(max(xs), 4)], 'support_y': [round(min(ys), 4), round(max(ys), 4)],
         'balanced': min(xs) + 0.015 <= com.x <= max(xs) - 0.015 and min(ys) + 0.01 <= com.y <= max(ys) - 0.01,
         'soles_on_floor': soles, 'knee_ahead_of_ankle': knee,
         'wave_paw_above_shoulder_m': round(wave.z - P.PB['upper_r'].head.z, 3),
         'basket_above_floor_m': round(min(q.z for n in ('basket', 'egg_0', 'egg_1', 'egg_2') for q in P.posed(n)) - P.FLOOR, 3),
         'basket_into_body': P.sink(['basket', 'egg_0', 'egg_1', 'egg_2'], ['coat', 'body']),
         'hand_short_of_target': {'l': sl, 'r': sr}}
    c['pass'] = (c['balanced'] and max(soles.values()) < 0.004 and min(knee.values()) >= 0 and c['wave_paw_above_shoulder_m'] > 0.05
                 and c['basket_above_floor_m'] > 0.05 and c['basket_into_body'] < 0.01 and max(sl, sr) < 0.005)
    return c

finish('bunny', BONES, stand, BUDGET, os.path.join(HERE, 'out'), hide={'seat': ['prop_hand']})
