# b65a knock page check (owner 2026-12-13 16:42 "feel weak"): on the real page, a tilt knock reaches the player (event
# counted, bump sound asked for) and the camera jolt is drawn, no bigger than knockCam x the largest lean change.
# Usage (server on, from game/): python3 -I tests/knock_page.py [track] [seed]
import sys
from playwright.sync_api import sync_playwright
TRACK = sys.argv[1] if len(sys.argv) > 1 else 'lny'
SEED = sys.argv[2] if len(sys.argv) > 2 else '5'
fails = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 800, 'height': 305})
    pg.goto(f'http://127.0.0.1:8765/race.html?track={TRACK}&seed={SEED}&auto=1&fast=4&tier=lock&hints=0&teach=0')
    pg.wait_for_function('window.__race', timeout=240000)
    # waits on race time (game condition), not the clock: stop at the first knock that drew a jolt, or race time 150 s
    pg.wait_for_function('__race.knock().jolt > 0 || __race.state().phase === "done" || __race.state().t > 150', timeout=900000, polling=200)
    k = pg.evaluate('__race.knock()'); t = pg.evaluate('__race.state().t')
    cap = pg.evaluate('import("./race_config.js").then((m) => m.DOME.knockCam * m.DOME.knockMaxScale)')
    b.close()
print(f'race time {t:.1f} s: knocks {k["n"]}, largest jolt {k["jolt"] * 1000:.2f} mm (cap {cap * 1000:.2f} mm)')
if k['n'] < 1: fails.append('no knock reached the player')
if not 0 < k['jolt'] <= cap + 1e-9: fails.append(f'jolt {k["jolt"]} outside (0, {cap}]')
for f in fails: print('FAIL', f)
print(f'knock page: {"PASS" if not fails else "FAIL"} ({2 - len(fails)} of 2)')
