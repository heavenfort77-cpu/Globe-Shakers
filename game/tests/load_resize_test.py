# b77b check (suite77 results_board page error "Cannot access 'snow' before initialization"): the race page is resized again and
# again while it loads (a phone turned during loading); then
#  1. no page errors
#  2. the race opens
#  3. after the last resize the snow is sized for the screen (its vh = height x pixel ratio)
# --mutate serves race.js with the b77 resize listener (snow touched at the top of the file): line 1 must FAIL.
# Usage (from game/, server on 8765): python3 -I tests/load_resize_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv
OLD = "addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); if (snow) snow.uniforms.vh.value = innerHeight * pixelRatio; if (slideSnow) slideSnow.uniforms.vh.value = innerHeight * pixelRatio; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });"
NEW = "addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });"
def mutate(route):
    r = route.fetch(); body = r.text(); assert body.count(NEW) == 1; route.fulfill(response=r, body=body.replace(NEW, OLD))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    if MUT: pg.route('**/race.js', mutate)
    pg.goto('http://127.0.0.1:8765/race.html?track=village&seed=5&auto=1&hints=0&teach=0&film=0&tier=lock', wait_until='commit')
    # resize while loading, until the race page is up (a game condition), at most 400 times
    sizes = [(800, 305), (305, 800)]; n = 0
    while n < 400 and not pg.evaluate('!!(window.__race && window.__race.state)'):
        pg.set_viewport_size({'width': sizes[n % 2][0], 'height': sizes[n % 2][1]}); n += 1; pg.wait_for_timeout(50)
    pg.set_viewport_size({'width': 800, 'height': 305})
    opened = pg.evaluate('!!(window.__race && window.__race.state)')
    pg.wait_for_function('window.__race && __race.state().t > 0.5', timeout=600000, polling=300)
    vh = pg.evaluate('__race.snowVh()'); want = pg.evaluate('innerHeight * __race.pixelRatio()')
    b.close()
print(f'resized {n} times while loading')
checks = [('no page errors', not errs, errs[:2]), ('the race opens', opened, ''), (f'snow sized for the screen after the last resize ({vh} vs {want})', abs(vh - want) < 0.5, '')]
for name, ok, why in checks: print(('PASS ' if ok else 'FAIL ') + name + (f'  {why}' if why and not ok else ''))
k = sum(ok for _, ok, _ in checks)
print(f'load resize{" (mutated)" if MUT else ""}: {"PASS" if k == len(checks) else "FAIL"} ({k} of {len(checks)})')
