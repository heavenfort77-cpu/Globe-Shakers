# b80c (owner 2026-12-18: on the laptop his kart "was stuck in place"): with a keyboard and no key held, the player's kart
# sets off by itself on every globe, like the phone kart (RACE.keyAutoGo). Each rider is used once.
# Usage: python3 -I tests/key_go_test.py <base url>/ [--mutate]   (--mutate: race.js served without keyAutoGo; must fail)
# Waits on race time, never on wall-clock sleeps; timeouts are upper bounds only.
import sys, math
from playwright.sync_api import sync_playwright
BASE, MUT = sys.argv[1], '--mutate' in sys.argv
CASES = [('village', 'santa', 'sleigh'), ('workshop', 'elf', 'tincar'), ('ice', 'frost', 'skate'), ('nye', 'time', 'rocket'),
         ('lny', 'lion', 'dragon'), ('valentine', 'cupid', 'choco'), ('easter', 'bunny', 'egg'), ('halloween', 'jack', 'cauldron')]
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio']
GUARD = 'touchMode || R.keyAutoGo || keys.ArrowUp'
def unguard(route):
    r = route.fetch(); t = r.text(); assert t.count(GUARD) == 1, 'guard text not found in race.js'
    route.fulfill(response=r, body=t.replace(GUARD, 'touchMode || keys.ArrowUp'))
fails = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    for k, (tr, d, v) in enumerate(CASES[:2] if MUT else CASES):
        pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:150]))
        if MUT: pg.route('**/race.js*', unguard)
        pg.goto(f'{BASE}race.html?track={tr}&driver={d}&vehicle={v}&fast=8&tier=lock&teach=0&hints=0&film=0&seed={k + 1}')
        pg.wait_for_function('window.__race && __race.state().phase === "race" && __race.state().t > 0.5', timeout=600000, polling=300)
        m0 = pg.evaluate('window.__race.motion()')
        pg.wait_for_function('__race.state().t > 3', timeout=600000, polling=300)
        m1 = pg.evaluate('window.__race.motion()'); me = m0['me']
        mm = math.hypot(m0['karts'][me][0] - m1['karts'][me][0], m0['karts'][me][1] - m1['karts'][me][1]) * 1000
        # setting off: straight-line distance from 0.5 s to 3 s of race time, before an unsteered kart reaches a wall
        # (first version measured 1 s to 9 s: ice 97 mm net, the unsteered kart had turned back off a prop). Without the
        # switch the same window gives under 10 mm (mutation).
        ok = mm >= 40 and not errs
        if not ok: fails += 1; print(f'FAIL {tr} {d} {v} seed {k + 1} slot {me}: no key held, player moved {mm:.0f} mm from 0.5 s to 3 s {errs[:1]}')
        print(f'{tr} {d}: {mm:.0f} mm'); pg.close()
    b.close()
n = 2 if MUT else len(CASES)
print(f'key go test: {n - fails} of {n} pass')
if MUT: print('mutation ' + ('caught' if fails else 'NOT caught')); sys.exit(0 if fails else 1)
sys.exit(1 if fails else 0)
