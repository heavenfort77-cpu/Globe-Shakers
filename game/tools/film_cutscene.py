# b75 (owner 2026-12-15 07:28 "render a cutscene of boost, grip and slingshot to play bake that in. for loading screen"):
# films the three moves from a real autopilot race (village, seed 5, the same race every time) with a directed camera
# (race.html?cine=1, race.js cineCamera), at a fixed 30 fps clock (requestAnimationFrame driven by hand), canvas only.
# Shots are chosen by race time, from a scout pass of the same race (--scout below).
# Writes <out>/<shot>/f00000.jpg ... and <out>/shots.json. Encode with tools/cutscene_encode.py.
# Usage (from game/, server on 8765): python3 -I tools/film_cutscene.py <out> [w h]
#   --scout <seconds>: no frames; prints when each move and each Kid tell happens, to time the shots
import sys, json, base64, os
from playwright.sync_api import sync_playwright

SCOUT = float(sys.argv[sys.argv.index('--scout') + 1]) if '--scout' in sys.argv else 0
ARGS = [a for i, a in enumerate(sys.argv) if a != '--scout' and (i == 0 or sys.argv[i - 1] != '--scout')]
OUT = ARGS[1]; W = int(ARGS[2]) if len(ARGS) > 2 else 960; H = int(ARGS[3]) if len(ARGS) > 3 else 540
if SCOUT: W, H = 320, 180
# shot: name, race time from, race time to (s), camera (world units: back along the kart's heading, up its normal, side to its
# right; look = aim this far ahead of the kart; ease = how fast the camera follows, 1/s)
SHOTS = [
    # the Kid tips the globe (eyes 11.8 s, mittens 12.4 s, tip 13.0 s): side on, so he fills the top of the shot
    ('tip', 11.6, 13.4, {'back': 0.002, 'up': 0.006, 'side': 0.018, 'look': 0.008, 'lookUp': 0.002, 'ease': 14}),
    # GRIP on the tipped floor (from 16.9 s): close side on while the kart winds up
    ('grip', 16.5, 18.05, {'back': 0.004, 'up': 0.005, 'side': 0.012, 'look': 0.008, 'lookUp': 0.002, 'ease': 14}),
    # SLINGSHOT (18.1 s): raised behind and to the side, over the rival right behind it; a little lag as the kart shoots away
    ('sling', 18.08, 20.0, {'back': 0.011, 'up': 0.012, 'side': 0.011, 'look': 0.02, 'lookUp': 0.0, 'ease': 9}),
    # BOOST (BOOSTING from 28.6 s): close chase, held tight at boost speed
    ('boost', 27.7, 30.2, {'back': 0.009, 'up': 0.0045, 'side': -0.005, 'look': 0.02, 'lookUp': 0.002, 'ease': 22}),
]
INIT = ("window.__cb = null; window.__film = false; const RAF = window.requestAnimationFrame.bind(window);"
        "window.requestAnimationFrame = (f) => { if (!window.__film) return RAF(f); window.__cb = f; return 1; };")
TICK = """([cine, save]) => { window.__cine = cine; window.__now += 1000 / 30; const f = window.__cb; window.__cb = null; if (f) f(window.__now);
  const s = __race.state(); const out = { t: +s.t.toFixed(3), item: document.getElementById('item').textContent, kid: __race.kid().inScene, tilt: s.tilt, shake: s.shake };
  if (save) out.jpg = document.querySelector('canvas').toDataURL('image/jpeg', 0.92); return out; }"""
last = max(s[2] for s in SHOTS)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': W, 'height': H}); pg.add_init_script(INIT)
    pg.goto('http://127.0.0.1:8765/race.html?track=village&seed=5&auto=1&hints=0&teach=0&tier=lock&cine=1')
    pg.wait_for_function('window.__race && __race.state().phase', timeout=600000)
    # settle, then hold the loop's frame requests and drive them (Playwright's own waits poll on rAF: plain polling here)
    pg.wait_for_timeout(3000); pg.evaluate('window.__film = true; window.__now = performance.now()')
    for _ in range(300):
        if pg.evaluate('typeof window.__cb') == 'function': break
        pg.wait_for_timeout(200)
    else: raise SystemExit('race loop never asked for a frame')
    if SCOUT:
        seen, t, prevKey = [], -9, None
        while t <= SCOUT:
            st = pg.evaluate(TICK, [None, False]); t = st['t']
            key = (st['item'].split(' ')[0], st['tilt'], st['kid'], st['shake'])
            if key != prevKey: seen.append(f"{t:6.2f} item {key[0]:11} tilt {key[1]:5} kid {key[2]!s:5} shake {key[3]}"); prevKey = key
        print('\n'.join(seen)); b.close(); raise SystemExit(0)
    log, t, n, prev = {}, -9, 0, None
    while t <= last:
        shot = next((s for s in SHOTS if s[1] <= t <= s[2]), None)
        cine = dict(shot[3], snap=(shot is not prev)) if shot else None
        st = pg.evaluate(TICK, [cine, bool(shot)])
        if shot:
            d = f'{OUT}/{shot[0]}'; os.makedirs(d, exist_ok=True); k = len(log.get(shot[0], []))
            open(f'{d}/f{k:05d}.jpg', 'wb').write(base64.b64decode(st.pop('jpg').split(',', 1)[1]))
            log.setdefault(shot[0], []).append({'n': n, 'tAt': t, **st})
        prev = shot; t = st['t']; n += 1
        if n % 200 == 0: print(n, t, flush=True)
    json.dump({'shots': [s[:3] for s in SHOTS], 'log': log}, open(f'{OUT}/shots.json', 'w'))
    print('filmed', {k: len(v) for k, v in log.items()}, {k: sorted({x['item'] for x in v}) for k, v in log.items()}, 'Kid in frames', {k: sum(1 for x in v if x['kid']) for k, v in log.items()})
    b.close()
