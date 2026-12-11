"""Father Time rider (Globe Shakers GP), Globe Shakers Felt style. Seated kart pose as rest, 'stand' clip for the select screen.
Reference: owner's pick 2026-12-12, needle-felted "Father Time" doll (needle-felting tutorial listing, licence not stated; colours
and features only), without the dandelion (owner). Owner's choices 2026-12-12: bead eyes with bushy white brows; posture "checking
his pocket watch"; seated, the watch hangs at his belt. Two prop bones carry the two watches (belt shown seated, hand shown standing).
Run: python3 -I build_time.py  -> out/time.glb, out/time_info.json"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rider_kit import *
HERE = os.path.dirname(os.path.abspath(__file__))
# ---------------- CONFIG ----------------
# triangle ceiling at full detail (same as every rider)
BUDGET = 8000
# body (z, radius) from the seat up: grey trousers on the hips, cream shirt above the belt; depth; gentle belly
HIPS = [(0.0, 0.205), (0.07, 0.215), (0.16, 0.212)]
SHIRT = [(0.14, 0.212), (0.22, 0.205), (0.30, 0.19), (0.38, 0.17), (0.44, 0.145), (0.48, 0.10), (0.505, 0.04)]
DEPTH, BELLY, BELT_Z = 0.9, 0.06, 0.155
# open mauve waistcoat: front opening half-angle (deg); three amber shirt buttons (heights)
VEST_OPEN, BUTTONS = 26, (0.36, 0.30, 0.24)
# head; soft taupe hat: brim roll (height, radius, tube), crown profile (z, r), curled tip path and radii
HEAD_C, HEAD_R = (0.0, -0.02, 0.62), (0.13, 0.13, 0.135)
BRIM = (0.705, 0.158, 0.036)
CROWN = [(0.70, 0.158), (0.76, 0.152), (0.82, 0.128), (0.87, 0.088), (0.895, 0.04)]
TIP = [(0, 0.01, 0.88), (0, 0.03, 0.97), (0.035, 0.045, 1.035), (0.085, 0.04, 1.05), (0.105, 0.03, 1.015), (0.08, 0.025, 0.995), (0.065, 0.03, 1.02)]
TIP_R = [0.05, 0.036, 0.028, 0.022, 0.018, 0.013, 0.008]
# face: bead eyes, bushy white brows, long nose bulb, rosy cheeks (owner: bead eyes with bushy brows)
EYE_R, EYE_X, EYE_Z = 0.017, 0.048, 0.635
BROW = ((0.056, 0.668), (0.046, 0.02, 0.022))
NOSE = (0.61, (0.030, 0.040, 0.034))
CHEEK = (0.085, 0.60, (0.036, 0.014, 0.028))
# short bushy beard to the chest (shorter than Jack Frost's), grooves; moustache
BEARD_C, BEARD_R, BEARD_HUG, BEARD_FWD, GROOVES = (0.0, -0.095, 0.52), (0.15, 0.11, 0.15), 0.40, 0.06, (14, 0.009)
# arms (shoulder, elbow, wrist) in cream shirt sleeves; felt hands with thumbs
ARM, ARM_R = [(0.17, 0.0, 0.43), (0.23, -0.17, 0.34), (0.12, -0.36, 0.31)], [0.055, 0.05, 0.045]
HAND_C, HAND_R = (0.115, -0.405, 0.31), (0.040, 0.050, 0.044)
# grey trouser legs; pointed brown boots with turned-down cuffs and a brass gear charm
LEG, LEG_R = [(0.09, -0.04, 0.07), (0.10, -0.30, 0.07), (0.10, -0.36, -0.09)], [0.066, 0.056, 0.046]
BOOT = [(0, 0.04, -0.045), (0, -0.03, -0.06), (0, -0.11, -0.055), (0, -0.175, -0.042)]
BOOT_R = [0.05, 0.054, 0.038, 0.012]
# pocket watch: dial radius; seated it hangs at his right hip; standing it is held up in his left hand
WATCH_R = 0.07
WATCH_BELT, WATCH_BELT_N = (-0.175, -0.165, 0.14), (-0.35, -0.94, 0.0)
WATCH_HAND_UP = 0.075
# standing posture "checking his watch": stoop (deg), head looks down at the watch (deg), soft knees, feet apart, toes out
STAND_TUCK, STAND_LEAN, STAND_NOD, STAND_KNEE, STAND_SPLAY, STAND_TOE = 0.10, 5.0, 22.0, 4.0, 4.0, 10.0
# left hand holds the watch in front of his chin (body rest coords); right hand rests on his belly
WATCH_HAND, WATCH_POLE = (0.08, -0.37, 0.43), (1.0, 0.3, -1.0)
BELLY_HAND, BELLY_POLE = (-0.10, 0.25), (-1.0, 0.4, -0.6)
# ---------------- end CONFIG ----------------
reset_scene()
def frame(axis):
    a = Vector(axis).normalized(); u = a.orthogonal().normalized(); return a, u, a.cross(u)
def ring(name, c, axis, R, tube, m, bone, seg=18, rseg=5):
    a, u, v = frame(axis); rings = []
    for j in range(seg):
        th = 2 * math.pi * j / seg; d = u * math.cos(th) + v * math.sin(th)
        rings.append([Vector(c) + d * (R + tube * math.cos(2 * math.pi * k / rseg)) + a * tube * math.sin(2 * math.pi * k / rseg) for k in range(rseg)])
    V, F = rings_mesh(rings, loop=True); return make(name, V, F, m, bone)
belly = lambda z: BELLY * math.sin(math.pi * min(max(z / 0.45, 0), 1))
def bodyfn(x, y, z, th):
    return (x, y * (1 + belly(z) * max(0.0, -math.sin(th))))
shirt_r = lambda z: next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(SHIRT, SHIRT[1:]) if z0 <= z <= z1), SHIRT[-1][1])
# ---- body: trousers, shirt, belt, waistcoat, buttons, keys, chain (bone: body) ----
hips = lathe_fn('hips', HIPS, 'felt_time_trouser', 'body', seg=22, depth=DEPTH, fn=bodyfn)
shirt = lathe_fn('shirt', SHIRT, 'felt_time_shirt', 'body', seg=22, depth=DEPTH, fn=bodyfn)
belt = [(shirt_r(BELT_Z) + 0.006 + 0.012 * math.cos(a), BELT_Z + 0.014 * math.sin(a)) for a in [2 * math.pi * q / 5 for q in range(5)]]
lathe_loop('belt', belt, 'felt_time_boot', 'body', seg=18, depth=DEPTH, belly=belly)
vz = [0.15, 0.20, 0.27, 0.34, 0.40, 0.45, 0.48]
shell_arc('waistcoat', [(z, shirt_r(z) - 0.012, shirt_r(z) + 0.016) for z in vz], 'felt_time_vest', 'body', -90 + VEST_OPEN, 270 - VEST_OPEN, na=20, depth=DEPTH)
for i, z in enumerate(BUTTONS):
    p, nrm = stick([shirt], 0.0, z); ellipsoid('button_%d' % i, p + nrm * 0.004, (0.011, 0.006, 0.011), 'bead_amber', 'body', 8, 5, R=look(nrm))
p, nrm = stick([hips], 0.0, BELT_Z - 0.0)
ellipsoid('buckle', p + nrm * 0.02, (0.024, 0.008, 0.018), 'metal_brass', 'body', 8, 5, R=look(nrm))
for i, dx in enumerate((0.0, 0.016)):
    base = Vector((-0.20 + dx, -0.10, 0.12 - i * 0.01))
    sweep('key_%d' % i, [base, base + Vector((0, -0.004, -0.045))], [0.006, 0.004], 'metal_brass', 'body', seg=6, n=1)
    ring('key_bow_%d' % i, base + Vector((0, 0, 0.008)), (0.3, -1, 0), 0.010, 0.003, 'metal_brass', 'body', seg=8, rseg=3)
p0, _ = stick([shirt], 0.0, 0.30)
sweep('chain', [p0 + Vector((0, -0.01, 0)), (-0.07, -0.22, 0.23), (-0.14, -0.19, 0.18), Vector(WATCH_BELT) + Vector((0, 0, WATCH_R + 0.02))],
      [0.005, 0.005, 0.005, 0.005], 'metal_brass', 'body', seg=5, n=3)
# ---- head, hair, hat with curled tip (bones: head, hat) ----
head = ellipsoid('face', HEAD_C, HEAD_R, 'felt_time_skin', 'head', 16, 9)
def hair_fn(p):
    y = p.y * 0.25 if p.y < 0 else p.y; z = p.z * (1.25 if p.z < 0 else 1.0)
    if p.y > -0.02:
        a = math.atan2(p.x, p.y); w = math.sin(a * 12) * 0.009 * (0.4 + 0.6 * max(0.0, -p.z / HEAD_R[2]))
        return Vector((p.x + math.sin(a) * w, y + math.cos(a) * w, z))
    return Vector((p.x, y, z))
ellipsoid('hair', HEAD_C, tuple(r * 1.08 for r in HEAD_R), 'yarn_time_white', 'head', 16, 8, fn=hair_fn)
brim = [(BRIM[1] + BRIM[2] * math.cos(a), BRIM[2] * 0.8 * math.sin(a)) for a in [2 * math.pi * q / 6 for q in range(6)]]
lathe_loop('hat_brim', brim, 'felt_time_hat', 'hat', seg=20, c=(0, -0.005, BRIM[0]), tilt=4)
hat = lathe_fn('hat_crown', CROWN, 'felt_time_hat', 'hat', seg=20)
sweep('hat_tip', TIP, TIP_R, 'felt_time_hat', 'hat', seg=8, n=3)
# ---- face ----
for s in (1, -1):
    k = 'lr'[s < 0]
    p, nrm = stick([head], s * EYE_X, EYE_Z); ellipsoid('eye_' + k, p + nrm * 0.004, (EYE_R,) * 3, 'bead', 'head', 10, 6)
    p, nrm = stick([head], s * BROW[0][0], BROW[0][1])
    ellipsoid('brow_' + k, p + nrm * 0.008, BROW[1], 'yarn_time_white', 'head', 10, 5, R=look(nrm) @ Matrix.Rotation(math.radians(-s * 14), 3, 'Y'))
    p, nrm = stick([head], s * CHEEK[0], CHEEK[1]); ellipsoid('cheek_' + k, p + nrm * 0.002, CHEEK[2], 'felt_time_cheek', 'head', 10, 5, R=look(nrm))
p, nrm = stick([head], 0.0, NOSE[0]); ellipsoid('nose', p + nrm * 0.026, NOSE[1], 'felt_time_skin', 'head', 12, 7, R=look(nrm))
def beard_fn(p):
    zn = p.z / BEARD_R[2]; hug = BEARD_HUG + (1 - BEARD_HUG) * min(max((0.55 - zn) / 0.4, 0), 1)
    y = p.y * hug if p.y < 0 else p.y * 0.30; x = p.x * (1 - 0.40 * max(-zn, 0) ** 1.4)
    if zn < 0: y -= BEARD_FWD * (-zn)
    if p.y < 0:
        a = math.atan2(p.x, -p.y); w = math.sin(a * GROOVES[0] + zn * 2.5) * GROOVES[1] * min(1, -p.y / (BEARD_R[1] * 0.5))
        x += math.sin(a) * w; y -= math.cos(a) * w
    return Vector((x, y, p.z))
beard = ellipsoid('beard', BEARD_C, BEARD_R, 'yarn_time_white', 'head', 18, 11, fn=beard_fn)
for s in (1, -1):
    tips = [(0.0, 0.585, 0.024), (0.045, 0.578, 0.026), (0.09, 0.565, 0.02), (0.12, 0.575, 0.012)]
    pts = []
    for x, z, r in tips:
        p, nrm = stick([head, beard], s * x, z); pts.append(p + nrm * r * 0.55)
    sweep('moustache_' + 'lr'[s < 0], pts, [t[2] for t in tips], 'yarn_time_white', 'head', seg=8, n=3)
# ---- arms: cream sleeves, felt hands with thumbs (bones: upper, fore) ----
for s in (1, -1):
    k = 'lr'[s < 0]; A = ARM if s > 0 else mirror_x(ARM)
    ellipsoid('shoulder_' + k, A[0], (ARM_R[0] * 1.02,) * 3, 'felt_time_shirt', 'upper_' + k, 10, 6)
    sweep('upper_' + k, A[:2], ARM_R[:2], 'felt_time_shirt', 'upper_' + k, seg=10, n=3)
    ellipsoid('elbow_' + k, A[1], (ARM_R[1] * 0.98,) * 3, 'felt_time_shirt', 'upper_' + k, 10, 6)
    sweep('fore_' + k, A[1:], ARM_R[1:], 'felt_time_shirt', 'fore_' + k, seg=10, n=3)
    hc = Vector((s * HAND_C[0], HAND_C[1], HAND_C[2]))
    ellipsoid('hand_' + k, hc, HAND_R, 'felt_time_skin', 'fore_' + k, 12, 7)
    ellipsoid('thumb_' + k, hc + Vector((-s * 0.016, -0.004, 0.042)), (0.015, 0.017, 0.026), 'felt_time_skin', 'fore_' + k, 8, 6)
# ---- legs and pointed boots with cuffs and gear charms (bones: thigh, shin, foot) ----
for s in (1, -1):
    k = 'lr'[s < 0]; L = LEG if s > 0 else mirror_x(LEG)
    sweep('thigh_' + k, L[:2], LEG_R[:2], 'felt_time_trouser', 'thigh_' + k, seg=12, n=3)
    ellipsoid('knee_' + k, L[1], (LEG_R[1] * 0.98,) * 3, 'felt_time_trouser', 'thigh_' + k, 10, 6)
    sweep('shin_' + k, L[1:], LEG_R[1:], 'felt_time_trouser', 'shin_' + k, seg=12, n=3)
    an = Vector(L[2]); sweep('boot_' + k, [an + Vector(p) for p in BOOT], BOOT_R, 'felt_time_boot', 'foot_' + k, seg=10, n=3)
    cuff = [(0.062 + 0.02 * math.cos(a), 0.022 * math.sin(a)) for a in [2 * math.pi * q / 5 for q in range(5)]]
    lathe_loop('boot_cuff_' + k, cuff, 'felt_time_boot', 'foot_' + k, seg=12, c=(an.x, an.y - 0.005, an.z - 0.005), tilt=-8)
    ring('gear_' + k, an + Vector((s * 0.035, -0.075, -0.0)), (s * 0.5, -1, 0), 0.016, 0.005, 'metal_brass', 'foot_' + k, seg=8, rseg=3)
# ---- two pocket watches: at the belt (seated) and in the left hand (standing); dial is a shallow dome, rim, crown, ticks, hands ----
def watch(tag, c, nrm, bone):
    c, nrm = Vector(c), Vector(nrm).normalized(); Rm = look(nrm)
    up = Vector((0, 0, 1)) - nrm * nrm.z; up.normalize(); rt = nrm.cross(up)
    ellipsoid('dial_' + tag, c, (WATCH_R, 0.012, WATCH_R), 'felt_time_dial', bone, 16, 6, R=Rm)
    ring('rim_' + tag, c, nrm, WATCH_R + 0.004, 0.011, 'felt_time_rim', bone, seg=16, rseg=4)
    ellipsoid('crown_' + tag, c + up * (WATCH_R + 0.017), (0.012, 0.012, 0.012), 'felt_time_rim', bone, 6, 4)
    ring('bow_' + tag, c + up * (WATCH_R + 0.035), rt, 0.014, 0.004, 'felt_time_rim', bone, seg=8, rseg=3)
    face = c - nrm * 0.012
    for i, ang in enumerate((0, 90, 180, 270)):
        d = up * math.cos(math.radians(ang)) + rt * math.sin(math.radians(ang))
        ellipsoid('tick_%s_%d' % (tag, i), face + d * WATCH_R * 0.78, (0.007, 0.004, 0.007), 'bead', bone, 4, 3, R=Rm)
    for i, (ang, ln) in enumerate(((-60, 0.032), (60, 0.048))):
        d = up * math.cos(math.radians(ang)) + rt * math.sin(math.radians(ang))
        ellipsoid('hand_%s_%d' % (tag, i), face + d * ln * 0.5 - nrm * 0.002, (0.004, 0.003, ln * 0.5), 'bead_navy', bone, 6, 4,
                  R=Matrix((rt, nrm, up)).transposed() @ Matrix.Rotation(math.radians(-ang), 3, 'Y'))
watch('belt', WATCH_BELT, WATCH_BELT_N, 'prop_belt')
HAND_WATCH = Vector(HAND_C) + Vector((0, -0.01, WATCH_HAND_UP))
watch('hand', HAND_WATCH, (0, -1, 0), 'prop_hand')
# ---- bones: the 14 shared ones plus two prop bones for the watches ----
BONES = [('root', (0, 0, -0.2), (0, 0, -0.1), None), ('body', (0, 0, 0.05), (0, 0, 0.47), 'root'),
         ('head', (0, -0.02, 0.48), (0, -0.02, 0.72), 'body'), ('hat', (0, 0, 0.70), (0, 0.02, 0.97), 'head')]
for k, A, L in (('l', ARM, LEG), ('r', mirror_x(ARM), mirror_x(LEG))):
    BONES += [('upper_' + k, A[0], A[1], 'body'), ('fore_' + k, A[1], A[2], 'upper_' + k),
              ('thigh_' + k, L[0], L[1], 'body'), ('shin_' + k, L[1], L[2], 'thigh_' + k),
              ('foot_' + k, L[2], (L[2][0], L[2][1] - 0.16, L[2][2] - 0.05), 'shin_' + k)]
BONES += [('prop_belt', WATCH_BELT, tuple(Vector(WATCH_BELT) + Vector((0, 0, 0.08))), 'body'),
          ('prop_hand', tuple(HAND_WATCH), tuple(HAND_WATCH + Vector((0, 0, 0.08))), 'fore_l')]

# ---- standing posture: checking his pocket watch ----
def stand(rig):
    P = Poser(rig, ['boot_l', 'boot_r'])
    P.setq('body', Quaternion((1, 0, 0), math.radians(STAND_LEAN)))
    P.setq('head', Quaternion((1, 0, 0), math.radians(STAND_LEAN + STAND_NOD)) @ Quaternion((0, 1, 0), math.radians(-5))); P.setq('hat', P.DQ['head'])
    kb, sp = math.radians(STAND_KNEE), math.radians(STAND_SPLAY); off = Vector((0, 0, STAND_TUCK))
    for k, sg in (('l', 1), ('r', -1)):
        L = [Vector(p) for p in (LEG if sg > 0 else mirror_x(LEG))]
        P.setq('thigh_' + k, (L[1] - L[0]).rotation_difference(Vector((sg * math.sin(sp), -math.sin(kb), -math.cos(kb)))))
        P.setq('shin_' + k, (L[2] - L[1]).rotation_difference(Vector((sg * math.sin(sp), math.sin(kb), -math.cos(kb)))))
        P.setq('foot_' + k, Quaternion((0, 0, 1), math.radians(sg * STAND_TOE)))
    for it in range(4):
        for k in 'lr': P.setloc('thigh_' + k, P.DQ['body'] @ off)
        P.upd(); P.floor_fix(['boot_l', 'boot_r']); Mb = P.deform('body')
        short_l = P.arm_ik('l', ARM, HAND_C, Mb @ Vector(WATCH_HAND), WATCH_POLE)
        p, nrm = stick([PARTS['shirt'][0]], BELLY_HAND[0], BELLY_HAND[1])
        short_r = P.arm_ik('r', mirror_x(ARM), (-HAND_C[0], HAND_C[1], HAND_C[2]), Mb @ (p + nrm * HAND_R[1] * 0.85), BELLY_POLE)
        com, pads = P.balance(); ps = pads['boot_l'] + pads['boot_r']
        tx = (min(q.x for q in ps) + max(q.x for q in ps)) / 2; ty = (min(q.y for q in ps) + max(q.y for q in ps)) / 2
        off += P.DQ['body'].inverted() @ Vector((com.x - tx, com.y - ty, 0))
    # turn the held watch so its dial faces his eyes, twelve o'clock up
    P.setq('prop_hand', P.DQ['fore_l']); P.upd()
    W = P.deform('prop_hand') @ HAND_WATCH; eyes = P.deform('head') @ Vector((0, -0.12, EYE_Z)); want = (eyes - W).normalized()
    D = Vector((0, -1, 0)).rotation_difference(want); upr = D @ Vector((0, 0, 1)); upw = Vector((0, 0, 1)) - want * want.z
    ang = upr.angle(upw) if upw.length > 1e-6 else 0.0; sgn = 1 if want.dot(upr.cross(upw)) >= 0 else -1
    P.setq('prop_hand', Quaternion(want, sgn * ang) @ D); P.upd()
    W = P.deform('prop_hand') @ HAND_WATCH; nrm = (P.deform('prop_hand').to_quaternion() @ Vector((0, -1, 0)))
    com, pads = P.balance(); ps = pads['boot_l'] + pads['boot_r']; xs, ys = [q.x for q in ps], [q.y for q in ps]
    knee = {k: round(P.PB['shin_' + k].tail.y - P.PB['shin_' + k].head.y, 4) for k in 'lr'}
    soles = {k: round(abs(P.sole(['boot_' + k]) - P.FLOOR), 4) for k in 'lr'}
    c = {'com': [round(v, 4) for v in com], 'support_x': [round(min(xs), 4), round(max(xs), 4)], 'support_y': [round(min(ys), 4), round(max(ys), 4)],
         'balanced': min(xs) + 0.015 <= com.x <= max(xs) - 0.015 and min(ys) + 0.008 <= com.y <= max(ys) - 0.008,
         'soles_on_floor': soles, 'knee_ahead_of_ankle': knee,
         'dial_faces_eyes': round(nrm.dot((eyes - W).normalized()), 3), 'dial_to_eyes_m': round((eyes - W).length, 3),
         'belly_hand_sink': P.sink(['hand_r', 'thumb_r'], ['shirt', 'hips']),
         'watch_into_body': P.sink(['dial_hand', 'rim_hand', 'hand_l'], ['face', 'beard', 'shirt']),
         'hand_short_of_target': {'l': short_l, 'r': short_r}}
    c['pass'] = (c['balanced'] and max(soles.values()) < 0.004 and min(knee.values()) >= 0 and c['dial_faces_eyes'] > 0.95
                 and 0.12 <= c['dial_to_eyes_m'] <= 0.40 and c['belly_hand_sink'] < 0.02 and c['watch_into_body'] < 0.01 and max(short_l, short_r) < 0.005)
    return c

finish('time', BONES, stand, BUDGET, os.path.join(HERE, 'out'), hide={'seat': ['prop_hand'], 'stand': ['prop_belt']})
