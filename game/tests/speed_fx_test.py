# b81 gate (owner 2026-12-20 00:46 picks S1 S2 S3 S4 S6 S7: "no sense of speed"). Headless village race on autopilot, laptop
# 1366x768 and phone 800x305 touch. Waits on race time, not the clock. Per size: the floor detail is installed; the rhythm posts
# stand on the border; while the kart runs at speed the spray has live flakes (never more than its pool), the view is wider
# than the base 68 degrees with no boost, the streaks show and the wind is up; on the grid (countdown) there is no spray and
# no wind; a swoosh plays at least once in 25 s of racing; no page errors.
# --mutate runs the same with race.html?speedfx=0 (every part off): the "on" lines must fail.
# Usage (from game/, server on 8765): python3 -I tests/speed_fx_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv
URL = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&tier=lock&auto=1&hints=0&film=0&teach=0' + ('&speedfx=0' if MUT else '')
# sampled every frame in the page: the most seen while racing at speed share >= 0.6 without boost, and on the grid
JS = """() => { const S = window.__sf = { n: 0, fast: 0, liveMax: 0, fovFast: 0, streakFast: 0, windFast: 0, gridLive: 0, gridWind: 0, poolOver: 0, grid: 0 };
  const f = () => { const r = window.__race, st = r.state(), x = r.speedfx();
    if (st.phase === 'countdown') { S.grid++; S.gridLive = Math.max(S.gridLive, x.live); S.gridWind = Math.max(S.gridWind, x.wind || 0); }
    if (st.phase === 'race') { S.n++; if (x.live > x.pool) S.poolOver++;
      if (x.spd >= 0.6 && x.boost < 0.05) { S.fast++; S.liveMax = Math.max(S.liveMax, x.live); S.fovFast = Math.max(S.fovFast, x.fov); if (x.streaks) S.streakFast++; S.windFast = Math.max(S.windFast, x.wind || 0); } }
    if (st.phase !== 'done') requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
checks = []
def check(name, ok, detail=''):
    checks.append((ok, name + (': ' + detail if detail and not ok else '')))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    for name, w, h, touch in [('laptop', 1366, 768, False), ('phone', 800, 305, True)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_function('window.__race && window.__race.speedfx', timeout=300000)
        # sound starts on a key or tap (as for a player)
        if touch: pg.touchscreen.tap(w // 2, h // 2)
        else: pg.keyboard.press('ArrowUp')
        pg.evaluate(JS)
        pg.wait_for_function("window.__race.state().phase === 'done' || window.__race.state().t > 25", timeout=1500000, polling=1000)
        S = pg.evaluate('window.__sf'); x = pg.evaluate('window.__race.speedfx()'); snd = pg.evaluate('window.__race.sound()')
        t = pg.evaluate('window.__race.state().t')
        print(f"INFO {name}: race t {t:.1f}, frames racing {S['n']}, fast frames {S['fast']}, live max {S['liveMax']}, fov max {S['fovFast']}, streak frames {S['streakFast']}, wind max {S['windFast']}, swooshes {x['swooshes']}, posts {x['posts']}", flush=True)
        check(f'{name}: floor detail installed', x['floor'])
        check(f'{name}: rhythm posts on the border', x['posts'] > 0, str(x['posts']))
        check(f'{name}: the race ran at speed (>= 0.6 of top) for 30+ frames', S['fast'] >= 30, str(S['fast']))
        check(f'{name}: spray has live flakes at speed', S['liveMax'] >= 10, str(S['liveMax']))
        check(f'{name}: spray never exceeds its pool', S['poolOver'] == 0, str(S['poolOver']))
        check(f'{name}: view wider than 68 deg at speed without boost', S['fovFast'] >= 68 + 3, str(S['fovFast']))
        check(f'{name}: streaks show at speed in a share of frames', S['streakFast'] >= S['fast'] * 0.5 and S['fast'] > 0, f"{S['streakFast']} of {S['fast']}")
        check(f'{name}: wind up at speed', S['windFast'] >= 0.1, str(S['windFast']))
        check(f'{name}: no spray and no wind on the grid', S['grid'] > 0 and S['gridLive'] == 0 and S['gridWind'] <= 0.01, f"grid frames {S['grid']}, live {S['gridLive']}, wind {S['gridWind']}")
        check(f'{name}: a pass-by swoosh played', x['swooshes'] >= 1, str(x['swooshes']))
        check(f'{name}: swoosh is a named effect', 'swoosh' in snd.get('peaks', {}), str(list(snd.get('peaks', {}))))
        check(f'{name}: no page errors', not errs, '; '.join(errs)[:300])
        ctx.close()
    # b81 fix: the floor detail must reach the floor's pixels (sample 1 installed the shader but matched no floor; the line above
    # passed). Laptop size, on the grid (camera close over the kart), same build with speedfx on and off: fine detail of floor
    # pixels only (bright, unsaturated, 4 px from any prop edge, lower 55% of the view; high-pass std, 4 px blur) must be at least
    # 1.3x with it on (film frames village seed 5: 1.4-2.4x on the floor; a detail that misses the floor gives about 1.0x)
    import numpy as np, cv2
    def floor_detail(png):
        im = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR); hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
        m = cv2.erode(((hsv[..., 2] > 170) & (hsv[..., 1] < 40)).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0; m[:int(im.shape[0] * 0.45)] = False
        return float((g - cv2.GaussianBlur(g, (0, 0), 4))[m].std()) if m.sum() > 5000 else 0.0, int(m.sum())
    fd = {}
    for mode in ('on', 'off'):
        pg = b.new_page(viewport={'width': 1366, 'height': 768})
        pg.goto(URL + '&seed=5&dive=0' + ('&speedfx=0' if mode == 'off' and not MUT else '')); pg.wait_for_function('window.__race && window.__race.speedfx', timeout=300000)
        pg.wait_for_function("window.__race.state().phase === 'countdown' || window.__race.state().phase === 'race'", timeout=300000); pg.wait_for_timeout(500)
        # b113: both pictures of the same grid: no seed was set, so each load drew its own (285,636 against 325,311 floor pixels
        # in suite-b108) and two views were compared. The camera stands still through the countdown
        # b122: dive=0: since b120 the countdown opens outside the globe, so the picture held 7 thousand floor pixels, all far away
        # b82c: the frame is read from the game's canvas inside an animation frame queued after the game's own (it draws first,
        # and the buffer is still the one just drawn): page screenshots on the GitHub runner caught blank or flat frames (suite
        # run 11: 0 floor pixels; run 13: 'on' flat 0.05). Up to 5 frames 0.3 s apart until the floor mask has pixels; none = 0 px
        import base64
        for _ in range(5):
            url = pg.evaluate("() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(document.querySelector('canvas').toDataURL('image/png')))))")
            fd[mode] = floor_detail(base64.b64decode(url.split(',', 1)[1]))
            if fd[mode][1] > 5000: break
            pg.wait_for_timeout(300)
        pg.close()
    print(f"INFO floor detail: high-pass std of floor pixels on {fd['on'][0]:.2f} ({fd['on'][1]} px), off {fd['off'][0]:.2f} ({fd['off'][1]} px)", flush=True)
    check('floor detail reaches the floor pixels (>= 1.3x the fine detail with it on)', fd['off'][0] > 0 and fd['on'][0] >= 1.3 * fd['off'][0], f"on {fd['on'][0]:.2f}, off {fd['off'][0]:.2f}")
    b.close()
for ok, msg in checks: print(('PASS ' if ok else 'FAIL ') + msg)
n = sum(c[0] for c in checks)
if MUT:
    # every part off: the lines that need a part on must fail (the grid, pool and page-error lines still pass)
    need = [m for ok, m in checks if any(k in m for k in ('floor detail', 'rhythm posts', 'live flakes', 'wider than', 'streaks show', 'wind up', 'swoosh'))]
    missed = [m for ok, m in checks if ok and m in need]
    print(f"speed fx mutation: {'CAUGHT' if not missed else 'MISSED'} ({len(need) - len(missed)} of {len(need)} part-on lines failed)")
    sys.exit(0 if all(not ok for ok, m in checks if m in need) else 1)
print(f"speed fx test: {'PASS' if n == len(checks) else 'FAIL'} ({n} of {len(checks)})")
sys.exit(0 if n == len(checks) else 1)
