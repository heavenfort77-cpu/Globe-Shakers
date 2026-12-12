# b61 gate (owner 2026-12-13: "audio gone"). Chrome with its normal autoplay rule (no --autoplay-policy flag, unlike
# sound_test.py): a phone-size touch page gets one real touch (CDP touchStart + touchEnd on the steer pad), a laptop page
# one key press; then the sound must be running: audio context 'running' and the song playing.
# Usage (from game/, server on 8765): python3 -I tests/audio_unlock_test.py
import sys
from playwright.sync_api import sync_playwright
URL = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&tier=lock&hints=0&teach=0'
checks = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for name, w, h, touch in [('phone touch', 800, 305, True), ('laptop key', 1366, 768, False)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_function('window.__race', timeout=300000); pg.wait_for_timeout(1000)
        if touch:
            cdp = ctx.new_cdp_session(pg); pt = [{'x': 120, 'y': h - 60}]
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt}); pg.wait_for_timeout(120)
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        else:
            pg.keyboard.press('ArrowLeft')
        pg.wait_for_function('window.__race.sound().ready', timeout=60000); pg.wait_for_timeout(1500)
        s = pg.evaluate('window.__race.sound()')
        checks.append((s['ctx'] == 'running' and s['playing'] and s['time'] > 0.2, f"{name}: after one {'touch' if touch else 'key press'} the sound runs (context {s['ctx']}, song playing {s['playing']}, at {s['time']:.2f} s)"))
        checks.append((not errs, f"{name}: no page errors {'; '.join(errs)[:160]}"))
        ctx.close()
    b.close()
for ok, msg in checks: print(('PASS ' if ok else 'FAIL ') + msg)
print(f"audio unlock: {'PASS' if all(c[0] for c in checks) else 'FAIL'} ({sum(c[0] for c in checks)} of {len(checks)})")
