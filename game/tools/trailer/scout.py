# trailer scout: each globe's autopilot race (seed 5) on the stepped 30 fps film clock at a small size; prints when the HUD
# moment (SLINGSHOT!, SNOW RIDE!, BOOST...), the Kid, the tilt and knocks change, so trailer shots land on action
# Usage (from game/, server on 8765): python3 -I tools/trailer/scout.py <globes> <until s>
import sys, json
from playwright.sync_api import sync_playwright
GLOBES, UNTIL = sys.argv[1].split(','), float(sys.argv[2])
INIT = ("window.__cb = null; window.__film = false; const RAF = window.requestAnimationFrame.bind(window);"
        "window.requestAnimationFrame = (f) => { if (!window.__film) return RAF(f); window.__cb = f; return 1; };")
TICK = """() => { window.__now += 1000 / 30; const f = window.__cb; window.__cb = null; if (f) f(window.__now);
  const s = __race.state(), m = __race.motion(); return [+s.t.toFixed(2), document.getElementById('item').textContent, __race.kid().inScene, s.tilt, s.shake, __race.knock().n, __race.ribbons().inScene, m.plap]; }"""
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for g in GLOBES:
        pg = b.new_page(viewport={'width': 320, 'height': 180}); pg.add_init_script(INIT)
        pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&seed=5&auto=1&hints=0&teach=0&film=0&tier=lock&cine=1')
        pg.wait_for_function('window.__race && __race.state().phase', timeout=600000, polling=300)
        pg.wait_for_timeout(3000); pg.evaluate('window.__film = true; window.__now = performance.now()')
        for _ in range(300):
            if pg.evaluate('typeof window.__cb') == 'function': break
            pg.wait_for_timeout(200)
        t, prev, ev = -9, None, []
        while t < UNTIL:
            st = pg.evaluate(TICK); t = st[0]; key = (st[1].split(' ')[0], st[2], st[3], st[4], st[5], st[6])
            if key != prev: ev.append(st); prev = key
        out[g] = ev; pg.close()
        print(g, ' | '.join(f"{e[0]}:{e[1] or '-'}{' KID' if e[2] else ''} tilt={e[3]}{' SHAKE' if e[4] else ''} kn{e[5]} rb{e[6]}" for e in ev if e[0] > 0)[:1800], flush=True)
    b.close()
json.dump(out, open('/tmp/trailer/scout.json', 'w'))
