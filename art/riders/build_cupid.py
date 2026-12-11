"""Cupid rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose as rest, 'stand' clip for the select screen.
Reference: owner's pick 2026-12-12, needle-felted cherub "Cupid" (licence not stated; colours and features only).
Owner's choices 2026-12-12: white underwear; posture on tiptoe with hands clasped; his gold bow is slung on his back in both poses.
Run: python3 -I build_cupid.py  -> out/cupid.glb, out/cupid_info.json"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider_kit import *
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
# triangle ceiling at full detail (same as every rider)
BUDGET = 8000
# whole-rider size (owner 2026-12-12: "cupid size"; he stood 1.08 against 1.32-1.45 for the approved riders)
SCALE = 1.2
# chubby baby body (z, radius) from the seat up, depth, round belly
BODY = [(0.0, 0.17), (0.06, 0.19), (0.14, 0.19), (0.22, 0.18), (0.30, 0.165), (0.36, 0.14), (0.41, 0.10), (0.44, 0.04)]
DEPTH, BELLY = 0.92, 0.10
# white felt underwear over the hips (owner), with a waistband
PANTS = [(-0.006, 0.15), (0.0, 0.18), (0.05, 0.198), (0.11, 0.196), (0.13, 0.19)]
# big baby head; small bead eyes, rosy cheeks, tiny mouth; curly golden hair cap with a few forehead curls
HEAD_C, HEAD_R = (0.0, -0.01, 0.56), (0.135, 0.13, 0.135)
EYE_R, EYE_X, EYE_Z = 0.017, 0.046, 0.565
CHEEK, MOUTH = (0.08, 0.535, (0.034, 0.012, 0.026)), (0.515, (0.013, 0.006, 0.008))
CURL_BUMPS = 0.012
# white chiffon wings on his back (centre, half-width, thickness, half-height), scalloped lower edge
WING_C, WING_R, WING_LOBES = (0.17, 0.18, 0.40), (0.135, 0.012, 0.21), 3
# gold bow and heart arrow slung across his back
BOW = [(0.15, 0.20, 0.50), (0.06, 0.25, 0.36), (-0.04, 0.25, 0.22), (-0.13, 0.20, 0.10)]
# chubby arms and legs, felt hands with thumbs, bare felt feet
ARM, ARM_R = [(0.15, 0.0, 0.39), (0.21, -0.16, 0.32), (0.12, -0.34, 0.31)], [0.05, 0.046, 0.042]
HAND_C, HAND_R = (0.115, -0.39, 0.31), (0.038, 0.046, 0.04)
LEG, LEG_R = [(0.08, -0.04, 0.07), (0.095, -0.29, 0.07), (0.095, -0.35, -0.09)], [0.07, 0.06, 0.05]
FOOT_C, FOOT_R = (0.095, -0.385, -0.125), (0.045, 0.075, 0.035)
# standing posture "on tiptoe, hands clasped" (owner): standing foot heel up (deg); free leg heel kicked up behind; lean, head tilt and nod (deg)
TIPTOE, KICK_THIGH, KICK_SHIN, POINT = 32.0, 8.0, (0.0, 0.92, -0.38), 40.0
STAND_TUCK, STAND_LEAN, STAND_TILT, STAND_NOD = 0.08, 3.0, 10.0, 6.0
# both hands clasped in front of his chest (body rest coords); elbows down and out
CLASP, CLASP_POLE = (0.022, -0.235, 0.33), (0.8, 0.3, -1.0)
# ---------------- end CONFIG ----------------
reset_scene()
belly = lambda z: BELLY * math.sin(math.pi * min(max(z / 0.40, 0), 1))
bodyfn = lambda x, y, z, th: (x, y * (1 + belly(z) * max(0.0, -math.sin(th))))
body_r = lambda z: next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(BODY, BODY[1:]) if z0 <= z <= z1), BODY[-1][1])
# ---- body, underwear (bone: body) ----
body = lathe_fn('body', BODY, 'felt_cupid_skin', 'body', seg=20, depth=DEPTH, fn=bodyfn)
lathe_fn('pants', PANTS, 'felt_cupid_white', 'body', seg=20, depth=DEPTH, fn=bodyfn)
band = [(0.196 + 0.01 * math.cos(a), 0.125 + 0.012 * math.sin(a)) for a in [2 * math.pi * q / 5 for q in range(5)]]
lathe_loop('waistband', band, 'felt_cupid_white', 'body', seg=20, depth=DEPTH, belly=belly)
# ---- wings (bone: body): thin chiffon shapes with a scalloped lower edge ----
def wing_fn(p):
    if p.z < 0:
        a = math.atan2(p.z, p.x); k = 1 - 0.18 * (0.5 + 0.5 * math.cos(WING_LOBES * 2 * a)) * min(1, -p.z / WING_R[2] * 1.5)
        return Vector((p.x * k, p.y, p.z * k))
    return p
for s in (1, -1):
    Rw = Matrix.Rotation(math.radians(-s * 38), 3, 'Z') @ Matrix.Rotation(math.radians(-14), 3, 'X')
    ellipsoid('wing_' + 'lr'[s < 0], (s * WING_C[0], WING_C[1], WING_C[2]), WING_R, 'felt_cupid_wing', 'body', 16, 10, fn=wing_fn, R=Rw)
# ---- bow and heart arrow on his back (bone: body) ----
sweep('bow', BOW, [0.006, 0.010, 0.010, 0.006], 'metal_gold', 'body', seg=6, n=3)
sweep('bow_string', [BOW[0], BOW[-1]], [0.0025, 0.0025], 'metal_gold', 'body', seg=4, n=1)
a0, a1 = Vector((-0.10, 0.22, 0.47)), Vector((0.10, 0.22, 0.12))
sweep('arrow', [a0, a1], [0.004, 0.004], 'metal_gold', 'body', seg=5, n=1)
hd = (a1 - a0).normalized(); side = hd.cross(Vector((0, 1, 0))).normalized()
for s in (1, -1):
    ellipsoid('heart_lobe_' + 'lr'[s < 0], a0 - hd * 0.006 + side * s * 0.012, (0.014, 0.009, 0.014), 'felt_cupid_heart', 'body', 8, 5)
sweep('heart_tip', [a0 - hd * 0.004, a0 - hd * 0.03], [0.018, 0.003], 'felt_cupid_heart', 'body', seg=8, n=1)
# ---- head: face, curly hair (bone: head) ----
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_cupid_skin', 'head', 16, 9)
for s in (1, -1):
    k = 'lr'[s < 0]
    p, nrm = stick([head], s * EYE_X, EYE_Z); ellipsoid('eye_' + k, p + nrm * 0.004, (EYE_R,) * 3, 'bead', 'head', 10, 6)
    p, nrm = stick([head], s * CHEEK[0], CHEEK[1]); ellipsoid('cheek_' + k, p + nrm * 0.002, CHEEK[2], 'felt_cupid_cheek', 'head', 10, 5, R=look(nrm))
p, nrm = stick([head], 0.0, MOUTH[0]); ellipsoid('mouth', p + nrm * 0.002, MOUTH[1], 'felt_cupid_heart', 'head', 8, 4, R=look(nrm))
p, nrm = stick([head], 0.0, 0.54); ellipsoid('nose', p + nrm * 0.004, (0.012, 0.01, 0.01), 'felt_cupid_skin', 'head', 8, 5)
def hair_fn(p):
    rz = HEAD_R[2] * 1.08; zn = p.z / rz
    y = p.y * 0.3 if (p.y < 0 and zn < 0.45) else p.y
    ph, th = math.acos(max(-1, min(1, zn))), math.atan2(p.y, p.x); b = 1 + CURL_BUMPS / 0.14 * math.sin(th * 7) * math.sin(ph * 6)
    return Vector((p.x * b, y * b, (p.z if p.z > 0 else p.z * 0.9) * b))
ellipsoid('hair', HEAD_C, tuple(r * 1.08 for r in HEAD_R), 'yarn_cupid_hair', 'head', 20, 11, fn=hair_fn)
for i, (x, z) in enumerate(((-0.05, 0.645), (0.0, 0.655), (0.05, 0.645))):
    p, nrm = stick([head], x, z)
    sweep('curl_%d' % i, [p + nrm * 0.01, p + nrm * 0.025 + Vector((0.01, 0, -0.012)), p + nrm * 0.02 + Vector((0.018, 0, -0.03)), p + nrm * 0.012 + Vector((0.006, 0, -0.028))],
          [0.014, 0.015, 0.011, 0.006], 'yarn_cupid_hair', 'head', seg=7, n=2)
# ---- arms (bones: upper, fore), legs and bare feet (bones: thigh, shin, foot) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (ARM_R[0] * 1.02,) * 3, 'felt_cupid_skin', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], ARM_R[:2], 'felt_cupid_skin', 'upper_' + k, seg=10, n=3)
    ellipsoid('elbow_' + k, A[1], (ARM_R[1] * 0.98,) * 3, 'felt_cupid_skin', 'upper_' + k, 10, 6)
    sweep('fore_' + k, A[1:], ARM_R[1:], 'felt_cupid_skin', 'fore_' + k, seg=10, n=3)
    hc = Vector((s * HAND_C[0], HAND_C[1], HAND_C[2]))
    ellipsoid('hand_' + k, hc, HAND_R, 'felt_cupid_skin', 'fore_' + k, 12, 7)
    ellipsoid('thumb_' + k, hc + Vector((-s * 0.015, -0.004, 0.038)), (0.013, 0.015, 0.022), 'felt_cupid_skin', 'fore_' + k, 8, 5)
    L = LEG if s > 0 else mirror_x(LEG)
    sweep('thigh_' + k, L[:2], LEG_R[:2], 'felt_cupid_skin', 'thigh_' + k, seg=12, n=3)
    ellipsoid('knee_' + k, L[1], (LEG_R[1] * 0.98,) * 3, 'felt_cupid_skin', 'thigh_' + k, 10, 6)
    sweep('shin_' + k, L[1:], LEG_R[1:], 'felt_cupid_skin', 'shin_' + k, seg=12, n=3)
    ellipsoid('foot_' + k, (s * FOOT_C[0], FOOT_C[1], FOOT_C[2]), FOOT_R, 'felt_cupid_skin', 'foot_' + k, 12, 7,
              fn=lambda p: Vector((p.x, p.y, p.z * (0.75 if p.z < 0 else 1.0))))
# ---- bones (same 14 as every rider) ----
FLOOR_Z = FOOT_C[2] - FOOT_R[2] * 0.75
# root sits on his own floor so the whole-rider scale keeps his toe on the ground
BONES = [('root', (0, 0, FLOOR_Z), (0, 0, FLOOR_Z + 0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.42), 'root'),
         ('head', (0, -0.01, 0.42), (0, -0.01, 0.68), 'body'), ('hat', (0, 0, 0.62), (0, 0, 0.72), 'head')]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], L[2][1] - 0.10, L[2][2] - 0.05), 'shin_' + k)]
# check: nothing in front of his eyes
for s_ in (1, -1):
    e = PARTS['eye_' + 'lr'[s_ < 0]][0]; c = sum((v.co for v in e.data.vertices), Vector()) / len(e.data.vertices); first, best = None, 9.0
    for n, (o, bn) in PARTS.items():
        h = bvh_of([o]).ray_cast(c + Vector((0, -1.0, 0)), Vector((0, 1, 0)))
        if h[0] is not None and h[3] < best: first, best = n, h[3]
    print('FACE_CLEAR', 'lr'[s_ < 0], first); assert first.startswith('eye_'), 'eye covered by ' + first

# ---- standing posture: on tiptoe on his left foot, right heel kicked up behind, hands clasped at the chest ----
def stand(rig):
    P = Poser(rig, ['foot_l'])
    P.setq('body', Quaternion((1, 0, 0), math.radians(STAND_LEAN)))
    P.setq('head', Quaternion((0, 1, 0), math.radians(-STAND_TILT)) @ Quaternion((1, 0, 0), math.radians(STAND_LEAN + STAND_NOD))); P.setq('hat', P.DQ['head'])
    Ll, Lr = [Vector(p) for p in LEG], [Vector(p) for p in mirror_x(LEG)]
    P.setq('thigh_l', (Ll[1] - Ll[0]).rotation_difference(Vector((-0.03, -0.02, -1))))
    P.setq('shin_l', (Ll[2] - Ll[1]).rotation_difference(Vector((-0.03, 0.02, -1))))
    P.setq('foot_l', Quaternion((1, 0, 0), math.radians(TIPTOE)))
    P.setq('thigh_r', (Lr[1] - Lr[0]).rotation_difference(Vector((0.0, math.sin(math.radians(KICK_THIGH)), -1))))
    P.setq('shin_r', (Lr[2] - Lr[1]).rotation_difference(Vector(KICK_SHIN)))
    P.setq('foot_r', P.DQ['shin_r'] @ Quaternion((1, 0, 0), math.radians(POINT)))
    off = Vector((0, 0, STAND_TUCK))
    for it in range(4):
        for k in 'lr': P.setloc('thigh_' + k, P.DQ['body'] @ off)
        P.upd(); P.floor_fix(['foot_l']); Mb = P.deform('body'); short = {}
        for k, sg in (('l', 1), ('r', -1)):
            A = ARM if sg > 0 else mirror_x(ARM)
            short[k] = P.arm_ik(k, A, (sg * HAND_C[0], HAND_C[1], HAND_C[2]), Mb @ Vector((sg * CLASP[0], CLASP[1], CLASP[2])), (sg * CLASP_POLE[0], CLASP_POLE[1], CLASP_POLE[2]))
        com, pads = P.balance(); ps = pads['foot_l']
        tx = (min(q.x for q in ps) + max(q.x for q in ps)) / 2; ty = (min(q.y for q in ps) + max(q.y for q in ps)) / 2
        off += P.DQ['body'].inverted() @ Vector((com.x - tx, com.y - ty, 0))
    com, pads = P.balance(); ps = pads['foot_l']; xs, ys = [q.x for q in ps], [q.y for q in ps]
    hands = [sum(P.posed('hand_' + k), Vector()) / len(P.posed('hand_' + k)) for k in 'lr']
    c = {'com': [round(v, 4) for v in com], 'toe_pad_x': [round(min(xs), 4), round(max(xs), 4)], 'toe_pad_y': [round(min(ys), 4), round(max(ys), 4)],
         'balanced_on_toe': min(xs) - 0.005 <= com.x <= max(xs) + 0.005 and min(ys) - 0.005 <= com.y <= max(ys) + 0.005,
         'toe_on_floor': round(abs(P.sole(['foot_l']) - P.FLOOR), 4), 'heel_up_m': round(max(q.z for q in P.posed('foot_l')) - P.FLOOR, 3),
         'kicked_foot_height_m': round(P.sole(['foot_r']) - P.FLOOR, 3), 'hands_apart_m': round((hands[0] - hands[1]).length, 3),
         'hands_into_body': P.sink(['hand_l', 'hand_r', 'thumb_l', 'thumb_r'], ['body', 'face']), 'hand_short_of_target': short}
    c['pass'] = (c['balanced_on_toe'] and c['toe_on_floor'] < 0.004 and c['heel_up_m'] > 0.05 and c['kicked_foot_height_m'] > 0.08
                 and c['hands_apart_m'] < 0.08 and c['hands_into_body'] < 0.02 and max(short.values()) < 0.005)
    return c

finish('cupid', BONES, stand, BUDGET, os.path.join(HERE, 'out'), scale=SCALE)
