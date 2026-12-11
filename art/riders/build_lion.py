"""Lion Dancer rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose as rest, 'stand' clip for the select screen.
Reference: owner's pick 2026-12-12, "Lion Dance Dress Up Doll" (OAD embroidery design, licence not stated; idea and colours only,
the lion head is our own design). Owner's choices 2026-12-12: horse stance; bead eyes and a small open mouth under the lion hood.
Run: python3 -I build_lion.py  -> out/lion.glb, out/lion_info.json"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider_kit import *
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
# triangle ceiling at full detail (same as every rider)
BUDGET = 8000
# yellow kung-fu suit body (z, radius) from the seat up; depth; red jacket hem band height; red mandarin collar height
BODY = [(0.0, 0.19), (0.08, 0.20), (0.17, 0.195), (0.26, 0.18), (0.34, 0.165), (0.40, 0.14), (0.44, 0.10), (0.47, 0.04)]
DEPTH, HEM_Z, COLLAR_Z = 0.9, 0.17, 0.435
# red frog closures down the front (heights)
FROGS = (0.36, 0.30, 0.24)
# kid's head and face: big bead eyes, small open mouth, black hair fringe
HEAD_C, HEAD_R = (0.0, -0.02, 0.58), (0.13, 0.12, 0.13)
EYE_R, EYE_X, EYE_Z = 0.021, 0.05, 0.572
# rosy cheeks and a black fringe showing under the fur rim (a blank face read as a bald doll)
CHEEK = (0.082, 0.545, (0.032, 0.012, 0.024))
MOUTH = (0.522, (0.017, 0.007, 0.012))
# lion hood: a shell set back so the kid's face shows through its mouth; red top, white fur round the face, swirl eyes, horn
HOOD_C, HOOD_R = (0.0, 0.08, 0.645), (0.235, 0.20, 0.225)
FACE_RIM = ((0.0, -0.105, 0.585), 0.112, 0.03)
LION_EYE_X, LION_EYE_Z, LION_EYE_R = 0.125, 0.725, 0.042
# lower jaw with a row of teeth under the face
JAW_C, JAW_R, TEETH = (0.0, -0.115, 0.465), (0.13, 0.06, 0.04), 7
# arms: short yellow sleeves with red cuffs, tan felt hands with thumbs
ARM, ARM_R = [(0.16, 0.0, 0.41), (0.22, -0.17, 0.33), (0.12, -0.35, 0.31)], [0.058, 0.054, 0.05]
HAND_C, HAND_R = (0.115, -0.398, 0.31), (0.042, 0.050, 0.044)
# legs in yellow trousers with two red fringe bands each; black kung-fu shoes
LEG, LEG_R = [(0.085, -0.04, 0.07), (0.095, -0.30, 0.07), (0.095, -0.36, -0.09)], [0.068, 0.058, 0.05]
SHOE_C, SHOE_R = (0.095, -0.39, -0.155), (0.055, 0.085, 0.04)
# standing posture: horse stance. Thighs out and down (deg from vertical), turned forward of sideways (deg); shins nearly upright;
# toes out (deg); legs slide this far into the body
HORSE_THIGH, HORSE_TURN, HORSE_TOE, STAND_TUCK, STAND_NOD = 38.0, 28.0, 24.0, 0.08, -3.0
# fists chambered at the hips (body rest coords), elbows back
FIST, FIST_POLE = (0.20, 0.03, 0.17), (0.5, 1.0, 0.0)
# ---------------- end CONFIG ----------------
reset_scene()
def frame(axis):
    a = Vector(axis).normalized(); u = a.orthogonal().normalized(); return a, u, a.cross(u)
def ring(name, c, axis, R, tube, m, bone, seg=18, rseg=5, wave=(0, 0.0)):
    a, u, v = frame(axis); rings = []
    for j in range(seg):
        th = 2 * math.pi * j / seg; rr = R + wave[1] * math.cos(th * wave[0]); d = u * math.cos(th) + v * math.sin(th)
        rings.append([Vector(c) + d * (rr + tube * math.cos(2 * math.pi * k / rseg)) + a * tube * math.sin(2 * math.pi * k / rseg) for k in range(rseg)])
    V, F = rings_mesh(rings, loop=True); return make(name, V, F, m, bone)
body_r = lambda z: next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(BODY, BODY[1:]) if z0 <= z <= z1), BODY[-1][1])
# ---- suit (bone: body) ----
body = lathe_fn('suit', BODY, 'felt_lion_yellow', 'body', seg=22, depth=DEPTH)
for name, z, t in (('jacket_hem', HEM_Z, 0.016), ('collar', COLLAR_Z, 0.018)):
    prof = [(body_r(z) + 0.004 + t * math.cos(a), z + t * 0.9 * math.sin(a)) for a in [2 * math.pi * q / 5 for q in range(5)]]
    lathe_loop(name, prof, 'felt_lion_red', 'body', seg=20, depth=DEPTH)
pts = [stick([body], 0.0, z)[0] + Vector((0, -0.006, 0)) for z in (0.43, 0.36, 0.28, 0.20)]
sweep('front_trim', pts, [0.008] * 4, 'felt_lion_red', 'body', seg=5, n=2)
for i, z in enumerate(FROGS):
    p, nrm = stick([body], 0.0, z); ellipsoid('frog_%d' % i, p + nrm * 0.008, (0.034, 0.008, 0.009), 'felt_lion_red', 'body', 8, 4, R=look(nrm))
# ---- kid's head: face, big eyes, open mouth, fringe (bone: head) ----
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_lion_skin', 'head', 16, 9)
for s in (1, -1):
    p, nrm = stick([head], s * EYE_X, EYE_Z); ellipsoid('eye_' + 'lr'[s < 0], p + nrm * 0.006, (EYE_R,) * 3, 'bead', 'head', 10, 6)
p, nrm = stick([head], 0.0, MOUTH[0]); ellipsoid('mouth', p + nrm * 0.002, MOUTH[1], 'felt_lion_mouth', 'head', 10, 5, R=look(nrm))
def fringe_fn(p):
    zn = p.z / (HEAD_R[2] * 1.07)
    y = p.y * 0.35 if (p.y < 0 and zn < 0.42) else p.y
    return Vector((p.x, y, p.z))
ellipsoid('hair', HEAD_C, tuple(r * 1.07 for r in HEAD_R), 'yarn_lion_hair', 'head', 10, 5, fn=fringe_fn)
for s in (1, -1):
    p, nrm = stick([head], s * CHEEK[0], CHEEK[1]); ellipsoid('cheek_' + 'lr'[s < 0], p + nrm * 0.002, CHEEK[2], 'felt_lion_cheek', 'head', 10, 5, R=look(nrm))
p, nrm = stick([head], 0.0, 0.628)
ellipsoid('fringe', p + nrm * 0.008, (0.085, 0.018, 0.026), 'yarn_lion_hair', 'head', 12, 6, R=look(nrm))
# ---- lion hood (bone: hat): shell, white fur round the face, swirl eyes, forehead, horn, jaw and teeth, fur at the back ----
hood = ellipsoid('hood', HOOD_C, HOOD_R, 'felt_lion_red', 'hat', 18, 11)
c, R, t = FACE_RIM; ring('face_fur', c, (0, -1, 0.12), R, t, 'yarn_lion_white', 'hat', seg=22, rseg=6, wave=(9, 0.008))
for s in (1, -1):
    k = 'lr'[s < 0]; e0 = Vector((s * LION_EYE_X, -0.10, LION_EYE_Z)); hit = bvh_of([hood]).ray_cast(e0 + Vector((0, -0.4, 0)), Vector((0, 1, 0)))
    ec, en = (hit[0], hit[1]) if hit[0] is not None else (e0, Vector((0, -1, 0)))
    ring('brow_fur_' + k, ec + en * 0.01, en, LION_EYE_R + 0.012, 0.02, 'yarn_lion_white', 'hat', seg=14, rseg=4, wave=(7, 0.006))
    ellipsoid('lion_eye_' + k, ec + en * 0.012, (LION_EYE_R, 0.018, LION_EYE_R), 'felt_lion_yellow', 'hat', 12, 6, R=look(en))
    ring('lion_swirl_' + k, ec + en * 0.028, en, LION_EYE_R * 0.55, 0.006, 'felt_lion_red', 'hat', seg=12, rseg=4)
    ellipsoid('lion_pupil_' + k, ec + en * 0.03, (0.013, 0.007, 0.013), 'bead', 'hat', 8, 5, R=look(en))
p, nrm = stick([hood], 0.0, 0.76); ellipsoid('forehead', p + nrm * 0.006, (0.075, 0.016, 0.05), 'felt_lion_yellow', 'hat', 12, 6, R=look(nrm))
ring('forehead_swirl', p + nrm * 0.022, nrm, 0.03, 0.007, 'felt_lion_red', 'hat', seg=12, rseg=4)
top = bvh_of([hood]).ray_cast(Vector((0, -0.05, 1.2)), Vector((0, 0, -1)))[0]
sweep('horn', [top - Vector((0, 0, 0.02)), top + Vector((0, -0.02, 0.05)), top + Vector((0, -0.01, 0.09))], [0.028, 0.02, 0.006], 'felt_lion_red', 'hat', seg=8, n=2)
ring('horn_ring', top + Vector((0, -0.006, 0.015)), (0, -0.2, 1), 0.026, 0.008, 'felt_lion_yellow', 'hat', seg=12, rseg=4)
jaw = ellipsoid('jaw', JAW_C, JAW_R, 'felt_lion_white', 'hat', 12, 5)
for i in range(TEETH):
    x = -0.075 + 0.15 * i / (TEETH - 1); hit = bvh_of([jaw]).ray_cast(Vector((x, -0.1, 0.6)), Vector((0, 0, -1)))
    p = hit[0] if hit[0] is not None else Vector((x, -0.12, JAW_C[2] + JAW_R[2]))
    ellipsoid('tooth_%d' % i, Vector((x, JAW_C[1] - JAW_R[1] * 0.75, JAW_C[2] + JAW_R[2] * 0.75)), (0.013, 0.010, 0.017), 'felt_lion_white', 'hat', 6, 4)
# big white fur cheeks either side of the face opening, like a lion dance head
for s in (1, -1):
    ellipsoid('fur_cheek_' + 'lr'[s < 0], (s * 0.135, -0.075, 0.515), (0.065, 0.055, 0.07), 'yarn_lion_white', 'hat', 10, 6)
ring('neck_fur', (0, 0.06, 0.45), (0, 0.25, 1), 0.165, 0.028, 'yarn_lion_white', 'hat', seg=20, rseg=4, wave=(10, 0.01))
# lion cape down his back (hangs from the hood): yellow cloth with a red fringe hem, so the back reads as a lion, not a red ball
cz = [0.16, 0.24, 0.32, 0.41, 0.50]
shell_arc('cape', [(z, body_r(z) + 0.012, body_r(z) + 0.03 + 0.035 * (0.50 - z)) for z in cz], 'felt_lion_red', 'hat', 25, 155, na=16, depth=DEPTH)
hem = []
for q in range(9):
    th = math.radians(25 + 130 * q / 8); r = body_r(0.16) + 0.036 + 0.035 * 0.34
    hem.append((r * math.cos(th), r * DEPTH * math.sin(th), 0.16))
sweep('cape_fringe', hem, [0.024, 0.03] * 4 + [0.024], 'yarn_lion_white', 'hat', seg=6, n=2)
# gold felt scales on the BACK of the lion head only (b32 full rings crossed the face and read as a cage from behind)
for i, (x, z) in enumerate(((-0.05, 0.80), (0.05, 0.80), (-0.10, 0.715), (0.0, 0.715), (0.10, 0.715), (-0.05, 0.63), (0.05, 0.63))):
    hp, hn = bvh_of([hood]).ray_cast(Vector((x, 1.0, z)), Vector((0, -1, 0)))[:2]
    ellipsoid('scale_%d' % i, hp + hn * 0.006, (0.043, 0.011, 0.036), 'felt_lion_yellow', 'hat', 8, 4, R=look(hn))
# (the white mane line was removed in b33: with scales beside it the back read as a face)
# check: nothing in front of the kid's eyes (seen straight on, the first thing a ray hits must be the eye itself)
for s_ in (1, -1):
    e = [o for n, (o, bn) in PARTS.items() if n == 'eye_' + 'lr'[s_ < 0]][0]; c = sum((v.co for v in e.data.vertices), Vector()) / len(e.data.vertices)
    first, best = None, 9.0
    for n, (o, bn) in PARTS.items():
        h = bvh_of([o]).ray_cast(c + Vector((0, -1.0, 0.0)), Vector((0, 1, 0)))
        if h[0] is not None and h[3] < best: first, best = n, h[3]
    print('FACE_CLEAR', 'lr'[s_ < 0], first); assert first.startswith('eye_'), 'eye covered by ' + first
# ---- arms: short yellow sleeves, red cuffs at the elbow, tan forearms and hands (bones: upper, fore) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (ARM_R[0] * 1.02,) * 3, 'felt_lion_yellow', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], ARM_R[:2], 'felt_lion_yellow', 'upper_' + k, seg=10, n=3)
    ellipsoid('elbow_' + k, A[1], (ARM_R[1] * 0.98,) * 3, 'felt_lion_yellow', 'upper_' + k, 10, 6)
    sweep('fore_' + k, A[1:], ARM_R[1:], 'felt_lion_yellow', 'fore_' + k, seg=10, n=3)
    ring('cuff_' + k, Vector(A[2]) + (Vector(A[2]) - Vector(A[1])).normalized() * 0.005, Vector(A[2]) - Vector(A[1]), ARM_R[2] * 1.02, 0.013, 'felt_lion_red', 'fore_' + k, seg=12, rseg=4)
    hc = Vector((s * HAND_C[0], HAND_C[1], HAND_C[2]))
    ellipsoid('hand_' + k, hc, HAND_R, 'felt_lion_skin', 'fore_' + k, 12, 7)
    ellipsoid('thumb_' + k, hc + Vector((-s * 0.016, -0.004, 0.042)), (0.015, 0.017, 0.026), 'felt_lion_skin', 'fore_' + k, 8, 6)
# ---- legs: yellow trousers, two red fringe bands, black shoes (bones: thigh, shin, foot) ----
for s in (1, -1):
    k = 'lr'[s < 0]; L = [Vector(p) for p in (LEG if s > 0 else mirror_x(LEG))]
    sweep('thigh_' + k, L[:2], LEG_R[:2], 'felt_lion_yellow', 'thigh_' + k, seg=12, n=3)
    ellipsoid('knee_' + k, L[1], (LEG_R[1] * 0.98,) * 3, 'felt_lion_yellow', 'thigh_' + k, 10, 6)
    sweep('shin_' + k, L[1:], LEG_R[1:], 'felt_lion_yellow', 'shin_' + k, seg=12, n=3)
    sd = L[2] - L[1]
    for j, f in enumerate((0.25, 0.8)):
        ring('fringe_%s_%d' % (k, j), L[1] + sd * f, sd, LEG_R[1] * (1.06 - 0.1 * f), 0.016, 'yarn_lion_red', 'shin_' + k, seg=12, rseg=3, wave=(9, 0.008))
    ellipsoid('shoe_' + k, (s * SHOE_C[0], SHOE_C[1], SHOE_C[2]), SHOE_R, 'felt_lion_shoe', 'foot_' + k, 12, 8,
              fn=lambda p: Vector((p.x, p.y, p.z * (0.7 if p.z < 0 else 1.0))))
# ---- bones (same 14 as every rider) ----
BONES = [('root', (0, 0, -0.2), (0, 0, -0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.45), 'root'),
         ('head', (0, -0.02, 0.45), (0, -0.02, 0.70), 'body'), ('hat', (0, 0.02, 0.50), (0, 0.02, 0.85), 'head')]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], L[2][1] - 0.10, L[2][2] - 0.06), 'shin_' + k)]

# ---- standing posture: horse stance, fists chambered at the hips ----
def stand(rig):
    P = Poser(rig, ['shoe_l', 'shoe_r'])
    P.setq('body', Quaternion())
    P.setq('head', Quaternion((1, 0, 0), math.radians(STAND_NOD))); P.setq('hat', P.DQ['head'])
    a, b = math.radians(HORSE_THIGH), math.radians(HORSE_TURN)
    for k, sg in (('l', 1), ('r', -1)):
        L = [Vector(p) for p in (LEG if sg > 0 else mirror_x(LEG))]
        P.setq('thigh_' + k, (L[1] - L[0]).rotation_difference(Vector((sg * math.sin(a) * math.cos(b), -math.sin(a) * math.sin(b), -math.cos(a)))))
        P.setq('shin_' + k, (L[2] - L[1]).rotation_difference(Vector((-sg * 0.06, 0.05, -1))))
        P.setq('foot_' + k, Quaternion((0, 0, 1), math.radians(sg * HORSE_TOE)))
    off = Vector((0, 0, STAND_TUCK))
    for it in range(4):
        for k in 'lr': P.setloc('thigh_' + k, P.DQ['body'] @ off)
        P.upd(); P.floor_fix(['shoe_l', 'shoe_r']); Mb = P.deform('body'); short = {}
        for k, sg in (('l', 1), ('r', -1)):
            A = ARM if sg > 0 else mirror_x(ARM)
            fp, fn = stick_dir([PARTS['suit'][0]], (sg * 1.0, FIST[1], FIST[2]), (-sg, 0, 0))
            short[k] = P.arm_ik(k, A, (sg * HAND_C[0], HAND_C[1], HAND_C[2]), Mb @ (fp + fn * HAND_R[0] * 1.05), (sg * FIST_POLE[0], FIST_POLE[1], FIST_POLE[2]))
        com, pads = P.balance(); ps = pads['shoe_l'] + pads['shoe_r']
        tx = (min(q.x for q in ps) + max(q.x for q in ps)) / 2; ty = (min(q.y for q in ps) + max(q.y for q in ps)) / 2
        off += Vector((0, com.y - ty, 0))
    com, pads = P.balance(); ps = pads['shoe_l'] + pads['shoe_r']; xs, ys = [q.x for q in ps], [q.y for q in ps]
    knee = {k: round(P.PB['shin_' + k].tail.y - P.PB['shin_' + k].head.y, 4) for k in 'lr'}
    soles = {k: round(abs(P.sole(['shoe_' + k]) - P.FLOOR), 4) for k in 'lr'}
    feet = [sum(P.posed('shoe_' + k), Vector()) / len(P.posed('shoe_' + k)) for k in 'lr']
    hip_w = (P.PB['thigh_l'].head - P.PB['thigh_r'].head).length
    c = {'com': [round(v, 4) for v in com], 'support_x': [round(min(xs), 4), round(max(xs), 4)], 'support_y': [round(min(ys), 4), round(max(ys), 4)],
         'balanced': min(xs) + 0.015 <= com.x <= max(xs) - 0.015 and min(ys) - 0.01 <= com.y <= max(ys) + 0.01,
         'soles_on_floor': soles, 'knee_ahead_of_ankle': knee, 'stance_width_x_hips': round((feet[0] - feet[1]).length / hip_w, 2),
         'knee_bend_deg': round(math.degrees((P.PB['thigh_l'].tail - P.PB['thigh_l'].head).angle(P.PB['shin_l'].tail - P.PB['shin_l'].head)), 1),
         'fist_sink': P.sink(['hand_l', 'hand_r', 'thumb_l', 'thumb_r'], ['suit']), 'hand_short_of_target': short}
    c['pass'] = (c['balanced'] and max(soles.values()) < 0.004 and min(knee.values()) >= 0 and c['stance_width_x_hips'] >= 1.8
                 and c['knee_bend_deg'] >= 30 and c['fist_sink'] < 0.02 and max(short.values()) < 0.005)
    return c

finish('lion', BONES, stand, BUDGET, os.path.join(HERE, 'out'))
