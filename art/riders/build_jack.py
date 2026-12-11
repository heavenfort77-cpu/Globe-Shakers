"""Jack-o'-Lantern rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose as rest, 'stand' clip for the select screen.
Reference: owner's pick 2026-12-12, "Felt Pumpkin Head Scarecrow Man" (Felt and Yarn shop product, licence not stated; idea and
colours only, all shapes our own). Colours brought down to felt saturation like the approved riders.
Posture: "boo" (team proposal, stated to the owner): knees bent, both arms up beside the head, leaning in.
Run: python3 -I build_jack.py  -> out/jack.glb, out/jack_info.json"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider_kit import *
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
# triangle ceiling at full detail (same as every rider)
BUDGET = 8000
# charcoal felt coat: A-line from the shoulders down to a wide hem (z, r), depth
COAT = [(0.0, 0.235), (0.07, 0.215), (0.16, 0.185), (0.26, 0.16), (0.34, 0.14), (0.40, 0.115), (0.44, 0.07), (0.46, 0.03)]
DEPTH = 0.9
# pumpkin head: centre, radii, rib count and depth; carved face pieces in yellow felt; curly green stem
HEAD_C, HEAD_R, RIBS = (0.0, -0.01, 0.62), (0.185, 0.16, 0.155), (8, 0.03)
EYE_X, EYE_Z, MOUTH_Z = 0.065, 0.655, 0.565
STEM = [(0.0, 0.0, 0.76), (0.0, 0.0, 0.81), (0.03, -0.01, 0.86), (0.075, -0.005, 0.87), (0.095, 0.0, 0.84), (0.08, 0.005, 0.815)]
STEM_R = [0.03, 0.026, 0.022, 0.018, 0.014, 0.009]
# scarecrow collar: pointed felt flaps round the neck (count, ring radius, height, half-width, length, droop deg)
COLLAR = (9, 0.095, 0.435, 0.036, 0.075, 35.0)
# three buttons down the coat front (heights) and one patch (x, z, half-size)
BUTTONS, PATCH = (0.34, 0.25, 0.16), (-0.085, 0.09, 0.042)
# arms in wide charcoal sleeves, green felt hands with thumbs; charcoal legs, black boots
ARM, ARM_R = [(0.13, 0.0, 0.42), (0.20, -0.16, 0.33), (0.12, -0.34, 0.31)], [0.05, 0.052, 0.062]
HAND_C, HAND_R = (0.115, -0.395, 0.31), (0.040, 0.050, 0.044)
LEG, LEG_R = [(0.085, -0.04, 0.07), (0.095, -0.30, 0.07), (0.095, -0.36, -0.09)], [0.06, 0.052, 0.045]
BOOT_C, BOOT_R = (0.095, -0.40, -0.145), (0.052, 0.088, 0.04)
# standing posture "boo": legs tucked into the coat, knees bent (deg), feet apart and toes out (deg), lean in and head tilt (deg)
STAND_TUCK, STAND_KNEE, STAND_SPLAY, STAND_TOE, STAND_LEAN, STAND_TILT = 0.08, 22.0, 8.0, 14.0, 7.0, 8.0
# both hands up beside the head (body rest coords, his left; mirrored), elbows down and out
BOO, BOO_POLE = (0.25, -0.20, 0.68), (1.0, 0.2, -0.7)
# ---------------- end CONFIG ----------------
reset_scene()
# ---- coat (bone: body) ----
coat = lathe_fn('coat', COAT, 'felt_jack_coat', 'body', seg=20, depth=DEPTH)
# ---- pumpkin head with ribs, carved face, stem (bones: head, hat) ----
def pumpkin_fn(p):
    th = math.atan2(p.y, p.x); zn = p.z / HEAD_R[2]; w = 1 - RIBS[1] / HEAD_R[0] * (0.5 - 0.5 * math.cos(th * RIBS[0])) * (1 - zn * zn)
    return Vector((p.x * w, p.y * w, p.z * (0.92 if p.z > 0 else 1.0)))
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_jack_orange', 'head', 40, 14, fn=pumpkin_fn)
for s in (1, -1):
    p, nrm = stick([head], s * EYE_X, EYE_Z)
    ellipsoid('eye_' + 'lr'[s < 0], p + nrm * 0.004, (0.037, 0.008, 0.019), 'felt_jack_yellow', 'head', 10, 5,
              R=look(nrm) @ Matrix.Rotation(math.radians(s * 24), 3, 'Y'))
p, nrm = stick([head], 0.0, 0.612); ellipsoid('nose', p + nrm * 0.004, (0.018, 0.007, 0.02), 'felt_jack_yellow', 'head', 8, 4, R=look(nrm))
mouth = []
for i in range(9):
    x = -0.085 + 0.17 * i / 8; z = MOUTH_Z + (0.018 if i % 2 else 0.0) + 0.02 * (x / 0.085) ** 2
    q, n = stick([head], x, z); mouth.append(q + n * 0.006)
sweep('mouth', mouth, [0.007] * 9, 'felt_jack_yellow', 'head', seg=5, n=2)
stem = sweep('stem', STEM, STEM_R, 'felt_jack_stem', 'hat', seg=8, n=3)
# ---- collar flaps, buttons, patch (bone: body) ----
n, cr, cz, hw, ln, dr = COLLAR
for i in range(n):
    th = 2 * math.pi * (i + 0.5) / n; o = Vector((math.cos(th), math.sin(th) * DEPTH, 0)).normalized(); t = Vector((-o.y, o.x, 0))
    d = (o * math.cos(math.radians(dr)) - Vector((0, 0, math.sin(math.radians(dr))))).normalized(); nn = d.cross(t)
    ellipsoid('collar_%d' % i, Vector((cr * math.cos(th), cr * DEPTH * math.sin(th), cz)) + d * ln * 0.55, (hw, 0.011, ln),
              'felt_jack_stem', 'body', 10, 5, R=Matrix((t, nn, d)).transposed())
for i, z in enumerate(BUTTONS):
    p, nrm = stick([coat], 0.0, z); ellipsoid('button_%d' % i, p + nrm * 0.006, (0.017, 0.008, 0.017), 'felt_jack_yellow', 'body', 8, 4, R=look(nrm))
p, nrm = stick([coat], PATCH[0], PATCH[1]); ellipsoid('patch', p + nrm * 0.003, (PATCH[2], 0.006, PATCH[2] * 0.9), 'felt_jack_orange', 'body', 6, 3, R=look(nrm))
# ---- arms: wide sleeves, green hands (bones: upper, fore) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (ARM_R[0] * 1.05,) * 3, 'felt_jack_coat', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], ARM_R[:2], 'felt_jack_coat', 'upper_' + k, seg=10, n=3)
    ellipsoid('elbow_' + k, A[1], (ARM_R[1] * 0.98,) * 3, 'felt_jack_coat', 'upper_' + k, 10, 6)
    sweep('fore_' + k, A[1:], ARM_R[1:], 'felt_jack_coat', 'fore_' + k, seg=10, n=3)
    hc = Vector((s * HAND_C[0], HAND_C[1], HAND_C[2]))
    ellipsoid('hand_' + k, hc, HAND_R, 'felt_jack_hand', 'fore_' + k, 12, 7)
    ellipsoid('thumb_' + k, hc + Vector((-s * 0.016, -0.004, 0.042)), (0.015, 0.017, 0.026), 'felt_jack_hand', 'fore_' + k, 8, 5)
# ---- legs and black boots (bones: thigh, shin, foot) ----
for s in (1, -1):
    k = 'lr'[s < 0]; L = LEG if s > 0 else mirror_x(LEG)
    sweep('thigh_' + k, L[:2], LEG_R[:2], 'felt_jack_coat', 'thigh_' + k, seg=10, n=3)
    ellipsoid('knee_' + k, L[1], (LEG_R[1] * 0.98,) * 3, 'felt_jack_coat', 'thigh_' + k, 8, 5)
    sweep('shin_' + k, L[1:], LEG_R[1:], 'felt_jack_coat', 'shin_' + k, seg=10, n=3)
    ellipsoid('boot_' + k, (s * BOOT_C[0], BOOT_C[1], BOOT_C[2]), BOOT_R, 'felt_jack_boot', 'foot_' + k, 12, 7,
              fn=lambda p: Vector((p.x, p.y, p.z * (0.7 if p.z < 0 else 1.0))))
# ---- bones (same 14 as every rider) ----
BONES = [('root', (0, 0, -0.2), (0, 0, -0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.44), 'root'),
         ('head', (0, -0.01, 0.46), (0, -0.01, 0.74), 'body'), ('hat', (0, 0, 0.74), (0.05, 0, 0.87), 'head')]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], L[2][1] - 0.12, L[2][2] - 0.05), 'shin_' + k)]
for s_ in (1, -1):
    e = PARTS['eye_' + 'lr'[s_ < 0]][0]; c = sum((v.co for v in e.data.vertices), Vector()) / len(e.data.vertices); first, best = None, 9.0
    for n, (o, bn) in PARTS.items():
        h = bvh_of([o]).ray_cast(c + Vector((0, -1.0, 0)), Vector((0, 1, 0)))
        if h[0] is not None and h[3] < best: first, best = n, h[3]
    print('FACE_CLEAR', 'lr'[s_ < 0], first); assert first.startswith('eye_'), 'eye covered by ' + first

# ---- standing posture: "boo", knees bent, both arms up beside the head, leaning in ----
def stand(rig):
    P = Poser(rig, ['boot_l', 'boot_r'])
    P.FLOOR = STAND_FLOOR
    P.setq('body', Quaternion((1, 0, 0), math.radians(STAND_LEAN)))
    P.setq('head', Quaternion((0, 1, 0), math.radians(STAND_TILT)) @ Quaternion((1, 0, 0), math.radians(STAND_LEAN * 0.3))); P.setq('hat', P.DQ['head'])
    kb, sp = math.radians(STAND_KNEE), math.radians(STAND_SPLAY)
    for k, sg in (('l', 1), ('r', -1)):
        L = [Vector(p) for p in (LEG if sg > 0 else mirror_x(LEG))]
        P.setq('thigh_' + k, (L[1] - L[0]).rotation_difference(Vector((sg * math.sin(sp), -math.sin(kb), -math.cos(kb)))))
        P.setq('shin_' + k, (L[2] - L[1]).rotation_difference(Vector((sg * math.sin(sp) * 0.5, math.sin(kb * 0.8), -math.cos(kb * 0.8)))))
        P.setq('foot_' + k, Quaternion((0, 0, 1), math.radians(sg * STAND_TOE)))
    off = Vector((0, 0, STAND_TUCK))
    for it in range(4):
        for k in 'lr': P.setloc('thigh_' + k, P.DQ['body'] @ off)
        P.upd(); P.floor_fix(['boot_l', 'boot_r']); Mb = P.deform('body'); short = {}
        for k, sg in (('l', 1), ('r', -1)):
            A = ARM if sg > 0 else mirror_x(ARM)
            short[k] = P.arm_ik(k, A, (sg * HAND_C[0], HAND_C[1], HAND_C[2]), Mb @ Vector((sg * BOO[0], BOO[1], BOO[2])), (sg * BOO_POLE[0], BOO_POLE[1], BOO_POLE[2]))
        com, pads = P.balance(); ps = pads['boot_l'] + pads['boot_r']
        tx = (min(q.x for q in ps) + max(q.x for q in ps)) / 2; ty = (min(q.y for q in ps) + max(q.y for q in ps)) / 2
        off += P.DQ['body'].inverted() @ Vector((com.x - tx, com.y - ty, 0))
    com, pads = P.balance(); ps = pads['boot_l'] + pads['boot_r']; xs, ys = [q.x for q in ps], [q.y for q in ps]
    knee = {k: round(P.PB['shin_' + k].tail.y - P.PB['shin_' + k].head.y, 4) for k in 'lr'}
    soles = {k: round(abs(P.sole(['boot_' + k]) - P.FLOOR), 4) for k in 'lr'}
    hands = [sum(P.posed('hand_' + k), Vector()) / len(P.posed('hand_' + k)) for k in 'lr']
    c = {'com': [round(v, 4) for v in com], 'support_x': [round(min(xs), 4), round(max(xs), 4)], 'support_y': [round(min(ys), 4), round(max(ys), 4)],
         'balanced': min(xs) + 0.015 <= com.x <= max(xs) - 0.015 and min(ys) + 0.008 <= com.y <= max(ys) - 0.008,
         'soles_on_floor': soles, 'knee_ahead_of_ankle': knee,
         'hands_above_shoulders_m': round(min(h.z for h in hands) - P.PB['upper_l'].head.z, 3),
         'arms_into_head': P.sink(['hand_l', 'hand_r', 'thumb_l', 'thumb_r', 'fore_l', 'fore_r'], ['face', 'coat']), 'hand_short_of_target': short}
    c['pass'] = (c['balanced'] and max(soles.values()) < 0.004 and min(knee.values()) >= 0 and c['hands_above_shoulders_m'] > 0.08
                 and c['arms_into_head'] < 0.01 and max(short.values()) < 0.005)
    return c

finish('jack', BONES, stand, BUDGET, os.path.join(HERE, 'out'))
