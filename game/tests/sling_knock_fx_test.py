# b77 check (owner 2026-12-15 16:02 "do it": slingshot ribbon trails; hit-stop and white flash on tilt knocks), on the real page:
#  1-3. every tilt knock that reaches the player starts one hit-stop and one flash, and the hold covers at least one frame
#  4. a slingshot drew a ribbon (8 points or more), its points laid by distance (the kart never more than one gap ahead
#     of the last laid point, so the length does not grow on slow frames)
#  5. after the race no ribbon and no flash is left in the scene (idle pooled pieces leave it)
#  6. the race result is the same with all three switched off (the hold stops the race clock; nothing changes the race)
#  7. no page errors
# --mutate serves race_config.js with the three switched off: lines 1-4 must FAIL.
# Usage (from game/, server on 8765): python3 -I tests/sling_knock_fx_test.py [track] [seed] [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; A = [a for a in sys.argv[1:] if a != '--mutate']
TRACK = A[0] if A else 'lny'; SEED = A[1] if len(A) > 1 else '5'
OFF = [('hitStop: 0.05,', 'hitStop: 0,'), ("knockFlash: { on: true,", "knockFlash: { on: false,"), ('slingRibbon: { on: true,', 'slingRibbon: { on: false,')]
def off(route):
    r = route.fetch(); body = r.text()
    for a, b in OFF:
        assert body.count(a) == 1, a
        body = body.replace(a, b)
    route.fulfill(response=r, body=body)
def race(b, features_off):
    pg = b.new_page(viewport={'width': 800, 'height': 305}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    if features_off: pg.route('**/race_config.js', off)
    pg.goto(f'http://127.0.0.1:8765/race.html?track={TRACK}&seed={SEED}&auto=1&fast=4&tier=lock&hints=0&teach=0&film=0&finbanner=0')
    pg.wait_for_function('window.__race && __race.state', timeout=600000, polling=300)
    # waits on game conditions: the player's finish, then the ribbons' tail time in race frames
    pg.wait_for_function('__race.motion().phase === "done"', timeout=1800000, polling=500)
    pg.wait_for_timeout(1500)
    out = pg.evaluate('({ k: __race.knock(), r: __race.ribbons(), times: __race.hits().map((k) => k.finished ? +k.finishT.toFixed(4) : null) })')
    out['errs'] = errs; pg.close(); return out
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    on = race(b, MUT)
    offr = race(b, True) if not MUT else None
    b.close()
k, r = on['k'], on['r']
print(f'{TRACK} seed {SEED}: knocks {k["n"]}, hit-stops {k["hitStops"]}, flashes {k["flashes"]}, held frames {k["held"]}, ribbon max points {r["maxPoints"]}, left in scene: ribbons {r["inScene"]}, flash {k["flashOn"]}')
checks = [
    ('every knock on the player starts one hit-stop', k['n'] >= 1 and k['hitStops'] == k['n']),
    ('every knock on the player flashes once', k['n'] >= 1 and k['flashes'] == k['n']),
    ('the hold covers at least one frame per hit-stop', k['hitStops'] >= 1 and k['held'] >= k['hitStops']),
    ('a slingshot drew a ribbon (8+ points), laid by distance', r['maxPoints'] >= 8 and r['lead'] < r['gap']),
    ('no ribbon or flash left in the scene after the race', r['inScene'] == 0 and not k['flashOn']),
]
if offr: checks.append((f'race result unchanged with the three off ({on["times"]} vs {offr["times"]})', on['times'] == offr['times'] and all(t is not None for t in on['times'])))
checks.append(('no page errors', not on['errs'] and not (offr or {}).get('errs')))
for name, ok in checks: print(('PASS ' if ok else 'FAIL ') + name)
n = sum(ok for _, ok in checks)
print(f'sling knock fx{" (mutated)" if MUT else ""}: {"PASS" if n == len(checks) else "FAIL"} ({n} of {len(checks)})')
