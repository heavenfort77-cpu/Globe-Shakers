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
# right; look = aim this far ahead of the kart; ease = how fast the camera follows, turn = how fast it turns with the
# kart, both 1/s)
SHOTS = [
    # b75d (owner 09:06 "santa look like he was thrown in and the whole thing cut before anything could be learn"): each
    # move has a lead-in showing its cue, the key moment is slowed (slow: race-time spans and playback rate), and the
    # camera starts PRE s before each shot so it is settled, not snapped on
    # the Kid tips the globe (eyes 11.8 s, mittens 12.4 s, tip 13.0 s): side on, so he fills the top of the shot
    ('tip', 11.5, 13.5, {'back': 0.002, 'up': 0.006, 'side': 0.018, 'look': 0.008, 'lookUp': 0.002, 'ease': 8, 'turn': 4}),
    # GRIP on the tipped floor (from 16.9 s), the fill rising; the last half second before the release slowed
    ('grip', 16.3, 18.12, {'back': 0.004, 'up': 0.005, 'side': 0.012, 'look': 0.008, 'lookUp': 0.002, 'ease': 8, 'turn': 4, 'slow': [(17.6, 18.12, 0.5)]}),
    # SLINGSHOT (18.13 s): close chase, a little high to clear the rival behind, keeping up so the sleigh stays big; the
    # release slowed, then full speed
    ('sling', 18.12, 19.8, {'back': 0.010, 'up': 0.008, 'side': 0.004, 'look': 0.02, 'lookUp': 0.0, 'ease': 16, 'turn': 5, 'slow': [(18.12, 18.7, 0.4)]}),
    # BOOST: "Boost ready" from 29.7 s (the blue bar full), BOOSTING from 30.7 s; the boost at 28.7 s came straight off a
    # snow ride's landing and read as the sleigh thrown in
    ('boost', 29.5, 32.6, {'back': 0.009, 'up': 0.0045, 'side': -0.005, 'look': 0.02, 'lookUp': 0.002, 'ease': 10, 'turn': 4}),
]
PRE = 0.8
INIT = ("window.__cb = null; window.__film = false; const RAF = window.requestAnimationFrame.bind(window);"
        "window.requestAnimationFrame = (f) => { if (!window.__film) return RAF(f); window.__cb = f; return 1; };")
TICK = """([cine, save, rate]) => { window.__cine = cine; window.__now += 1000 / 30 * rate; const f = window.__cb; window.__cb = null; if (f) f(window.__now);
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
            st = pg.evaluate(TICK, [None, False, 1]); t = st['t']
            key = (st['item'].split(' ')[0], st['tilt'], st['kid'], st['shake'])
            if key != prevKey: seen.append(f"{t:6.2f} item {key[0]:11} tilt {key[1]:5} kid {key[2]!s:5} shake {key[3]}"); prevKey = key
        print('\n'.join(seen)); b.close(); raise SystemExit(0)
    log, t, n, prev = {}, -9, 0, None
    while t <= last:
        shot = next((s for s in SHOTS if s[1] - PRE <= t <= s[2]), None); save = bool(shot) and t >= shot[1]
        cine = {k: v for k, v in shot[3].items() if k != 'slow'} if shot else None
        if cine: cine['snap'] = shot is not prev
        rate = next((r for a, b, r in (shot[3].get('slow', []) if shot else []) if a <= t < b), 1)
        st = pg.evaluate(TICK, [cine, save, rate])
        if save:
            d = f'{OUT}/{shot[0]}'; os.makedirs(d, exist_ok=True); k = len(log.get(shot[0], []))
            open(f'{d}/f{k:05d}.jpg', 'wb').write(base64.b64decode(st.pop('jpg').split(',', 1)[1]))
            log.setdefault(shot[0], []).append({'n': n, 'tAt': t, **st})
        prev = shot; t = st['t']; n += 1
        if n % 200 == 0: print(n, t, flush=True)
    json.dump({'shots': [s[:3] for s in SHOTS], 'log': log}, open(f'{OUT}/shots.json', 'w'))
    print('filmed', {k: len(v) for k, v in log.items()}, {k: sorted({x['item'] for x in v}) for k, v in log.items()}, 'Kid in frames', {k: sum(1 for x in v if x['kid']) for k, v in log.items()})
    b.close()
