# cover source frames from the exact build: the race canvas only (no HUD), film camera (?cine=1), clock stepped at 30 fps
# Usage: python3 -I cover_frames.py <base url> <out dir>
import sys, os, base64, json
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
# race times to save (the Kid: eyes 11.8 s, mittens 12.4 s, tip 13.0 s) and camera variants (world units, as the film tool)
# owner 2026-12-15 15:52 (title shot and rim-peek gif as references): the Kid peeking over the rim, the toys in front;
# eyes only from 11.8 s, mittens from 12.4 s; camera ahead of the pack looking back at it and the Kid behind
# owner 2026-12-15 16:02: Santa must show over the sleigh (camera higher, looking down over its front) and the Kid further
# back, like his rim-peek gif (wider lens, fov in degrees; the game's is 68)
# cover v4 (owner 2026-12-15 16:02: Santa must show over the sleigh, the Kid further back, like his rim-peek gif): camera
# ahead of the pack, higher, wider lens (fov in degrees; the game's is 68), race time 13.0 s
# cover v5 (b116): Easter's start straight at 2.4 s, Santa in front; the Kid is held in view of this backward camera with the game's
# test switches (kidhold, kidspot=0), because in play he now stands ahead of the karts
TIMES = [2.4]
CAMS = {
    'wideA': {'back': -0.013, 'up': 0.0062, 'side': 0.005, 'look': 0.0, 'lookUp': 0.004, 'fov': 84},
}
INIT = ("window.__cb = null; window.__film = false; const RAF = window.requestAnimationFrame.bind(window);"
        "window.requestAnimationFrame = (f) => { if (!window.__film) return RAF(f); window.__cb = f; return 1; };")
TICK = """([cine, save, rate]) => { window.__cine = cine; window.__now += 1000 / 30 * rate; const f = window.__cb; window.__cb = null; if (f) f(window.__now);
  const s = __race.state(); const out = { t: +s.t.toFixed(3), kid: __race.kid().inScene };
  if (save) out.png = document.querySelector('canvas').toDataURL('image/png'); return out; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 1260, 'height': 1000}); pg.add_init_script(INIT)
    pg.goto(BASE + 'race.html?track=easter&driver=santa&vehicle=sleigh&seed=5&auto=1&hints=0&teach=0&film=0&tier=lock&cine=1&kidhold=1&kidspot=0')
    pg.wait_for_function('window.__race && __race.state().phase', timeout=600000, polling=300)
    pg.wait_for_timeout(3000); pg.evaluate('window.__film = true; window.__now = performance.now()')
    for _ in range(300):
        if pg.evaluate('typeof window.__cb') == 'function': break
        pg.wait_for_timeout(200)
    else: raise SystemExit('race loop never asked for a frame')
    t, log, i = -9, [], 0
    for want in TIMES:
        while t < want:
            st = pg.evaluate(TICK, [next(iter(CAMS.values())), False, 1]); t = st['t']
        for name, cam in CAMS.items():
            st = pg.evaluate(TICK, [dict(cam, ease=8, turn=4, snap=True), True, 0.0001])
            fn = f'{OUT}/t{want:.1f}_{name}.png'; open(fn, 'wb').write(base64.b64decode(st.pop('png').split(',', 1)[1]))
            log.append({'file': os.path.basename(fn), **st}); print(log[-1], flush=True)
    json.dump(log, open(f'{OUT}/frames.json', 'w')); b.close()
