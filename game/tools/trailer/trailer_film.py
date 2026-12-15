# Trailer footage (owner 2026-12-15 23:13): the race canvas only (no HUD), film camera (?cine=1), clock stepped at 30 fps,
# autopilot races seed 5. Shots are cut to the trailer music's beats (tools/trailer/trailer_music.py grid): each shot fills
# its slot exactly (frames = slot boundaries x 30, rounded once). Travel between shots at 320 x 180; shots at 1920 x 1080.
# Usage (from game/, server on 8765): python3 -I tools/trailer/trailer_film.py <grid.json> <out dir> [globes]
import sys, os, json, base64
from playwright.sync_api import sync_playwright
# --vertical: the YouTube Short (owner 2026-12-16 00:27 "i need short"): 1080 x 1920 and a wider lens per camera (CAM_V)
VERT = '--vertical' in sys.argv; A = [a for a in sys.argv[1:] if a != '--vertical']
G = json.load(open(A[0])); OUT = A[1]; ONLY = A[2].split(',') if len(A) > 2 else None
W, H = (1080, 1920) if VERT else (1920, 1080)
P, D0 = G['period'], G['drop']; B0 = G['beats'][0]
# ---- CONFIG: cameras (film-camera offsets from the player's kart, world units; fov in degrees, the game's is 68)
CAM = {
    # test cut (LNY): 0.010 back left the kart small and a rival drove through the lens: closer and a little higher
    'chaseLow': {'back': 0.0072, 'up': 0.0042, 'side': 0.002, 'look': 0.016, 'lookUp': 0.0, 'ease': 16, 'turn': 5},
    'chaseHigh': {'back': 0.014, 'up': 0.008, 'side': 0.0, 'look': 0.02, 'lookUp': 0.0, 'ease': 10, 'turn': 4},
    'front': {'back': -0.012, 'up': 0.0055, 'side': 0.004, 'look': 0.0, 'lookUp': 0.003, 'fov': 80, 'ease': 10, 'turn': 4},
    # test cut (LNY ride): 0.016 to the side ended inside the dragon prop: nearer the kart
    'side': {'back': 0.003, 'up': 0.005, 'side': 0.010, 'look': 0.008, 'lookUp': 0.001, 'ease': 10, 'turn': 4},
    'kidWide': {'back': -0.012, 'up': 0.0065, 'side': 0.005, 'look': 0.0, 'lookUp': 0.004, 'fov': 84, 'ease': 8, 'turn': 4},
}
# vertical lens (degrees, vertical field) per camera: 68 in a 9:16 frame leaves about 41 degrees across
CAM_V = {'chaseLow': 90, 'chaseHigh': 90, 'front': 96, 'side': 92, 'kidWide': 100}
if VERT:
    for k, v in CAM_V.items(): CAM[k] = dict(CAM[k], fov=v)
# slots in music time: intro cuts every 8 beats from the first beat, the last intro shot runs into the drop; then 16 shots
# of 4 beats from the drop
cuts = [0.0, B0 + 8 * P, B0 + 16 * P, B0 + 24 * P, D0] + [D0 + 4 * P * k for k in range(1, 17)]
# shot: (slot index, globe, race time it starts, camera); the race plays 1:1 for the slot's length
SHOTS = [
    (0, 'shelf', 0, None),
    (1, 'halloween', 5.6, 'chaseHigh'), (2, 'village', 10.3, 'kidWide'), (3, 'lny', 3.52, 'chaseLow'),
    (4, 'lny', 6.32, 'chaseLow'), (5, 'valentine', 6.0, 'front'), (6, 'ice', 4.5, 'chaseHigh'), (7, 'halloween', 11.6, 'side'),
    (8, 'nye', 4.3, 'chaseHigh'), (9, 'workshop', 4.0, 'chaseLow'), (10, 'workshop', 6.3, 'front'), (11, 'village', 18.12, 'chaseLow'),
    (12, 'lny', 18.5, 'side'), (13, 'halloween', 13.8, 'kidWide'), (14, 'valentine', 9.1, 'chaseHigh'), (15, 'ice', 0.8, 'front'),
    (16, 'easter', 16.3, 'chaseLow'), (17, 'village', 21.0, 'chaseHigh'), (18, 'nye', 6.0, 'front'), (19, 'village', 30.7, 'chaseLow'),
]
# review of the first cut: ice 4.5 chaseLow opened on rivals in the lens; Easter 12.6 chaseLow sat on the Kid's face inside a
# prop and 13.95 chaseHigh left the kart a dot in the air: slot 9 is the workshop tilt and knock (4.0 s, knock 4.82)
PRE = 0.8
INIT = ("window.__cb = null; window.__film = false; const RAF = window.requestAnimationFrame.bind(window);"
        "window.requestAnimationFrame = (f) => { if (!window.__film) return RAF(f); window.__cb = f; return 1; };")
TICK = """([cine, save]) => { window.__cine = cine; window.__now += 1000 / 30; const f = window.__cb; window.__cb = null; if (f) f(window.__now);
  const s = __race.state(); const out = { t: +s.t.toFixed(3) }; if (save) out.jpg = document.querySelector('canvas').toDataURL('image/jpeg', 0.92); return out; }"""
frames = lambda k: round(cuts[k + 1] * 30) - round(cuts[k] * 30)
plan = {}
for s in SHOTS:
    if s[1] != 'shelf' and (not ONLY or s[1] in ONLY): plan.setdefault(s[1], []).append(s)
log = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for g, shots in plan.items():
        shots.sort(key=lambda s: s[2]); pg = b.new_page(viewport={'width': 320, 'height': 180}); pg.add_init_script(INIT)
        pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&seed=5&auto=1&hints=0&teach=0&film=0&tier=lock&cine=1')
        pg.wait_for_function('window.__race && __race.state().phase', timeout=600000, polling=300)
        pg.wait_for_timeout(3000); pg.evaluate('window.__film = true; window.__now = performance.now()')
        for _ in range(300):
            if pg.evaluate('typeof window.__cb') == 'function': break
            pg.wait_for_timeout(200)
        t, big = -9, False
        for k, _, t0, cam in shots:
            n = frames(k); d = f'{OUT}/s{k:02d}'; os.makedirs(d, exist_ok=True)
            while t < t0 - PRE:
                if big: pg.set_viewport_size({'width': 320, 'height': 180}); big = False
                t = pg.evaluate(TICK, [None, False])['t']
            if not big: pg.set_viewport_size({'width': W, 'height': H}); big = True
            c = dict(CAM[cam], snap=True)
            while t < t0 - 1e-6:
                t = pg.evaluate(TICK, [c, False])['t']; c = dict(CAM[cam])
            for i in range(n):
                st = pg.evaluate(TICK, [c, True]); c = dict(CAM[cam]); t = st['t']
                open(f'{d}/f{i:04d}.jpg', 'wb').write(base64.b64decode(st['jpg'].split(',', 1)[1]))
            log[k] = {'globe': g, 't0': t0, 'tEnd': t, 'frames': n, 'cam': cam}; print(k, log[k], flush=True)
        pg.close()
    b.close()
json.dump({'cuts': cuts, 'log': log}, open(f'{OUT}/film_{"_".join(ONLY) if ONLY else "all"}.json', 'w'))
