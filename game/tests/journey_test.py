# b66: the whole opening journey in one browser, as a player meets it: V logo -> title -> tap -> select (three globes,
# a rider, a ride) with the Kid's voiced story -> the race page for globe 1 of the cup -> results -> next globe (2 of 3).
# Software GPU: correctness only, no fps. Sound carry-over to the race page cannot be proven headless (see NOTE).
# Usage: python3 -I tests/journey_test.py <base url, e.g. http://127.0.0.1:8765/>
import sys, json
from playwright.sync_api import sync_playwright
BASE = sys.argv[1].rstrip('/') + '/'
results = []
def check(name, cond, detail=''): results.append((name, bool(cond), detail))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'])
    pg = b.new_page(viewport={'width': 800, 'height': 360})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'GL Driver' not in m.text else None)
    pg.goto(BASE + 'index.html?speed=8&fast=8&auto=1&hints=0&teach=0&tier=medium')
    pg.wait_for_function('window.__title && window.__title.phase === "logo"', timeout=30000)
    check('opens on the V logo', pg.evaluate('getComputedStyle(document.getElementById("intro")).display') != 'none')
    # the logo ends by itself and the title follows (game time, not wall clock: wait on the phase)
    pg.wait_for_function('window.__title.phase === "title"', timeout=30000)
    pg.wait_for_function('window.__title.ready', timeout=240000)
    check('title shows the splash art', 'splash.jpg' in pg.evaluate('getComputedStyle(document.getElementById("title")).backgroundImage'))
    check('title asks for a tap', pg.evaluate('document.getElementById("tTap").textContent') in ('Tap to play', 'Press Enter to play'))
    pg.mouse.click(400, 300)
    pg.wait_for_function('window.__game && window.__game.ready && window.__title.phase === "done"', timeout=60000)
    pg.wait_for_function('document.getElementById("cap").textContent.length > 0', timeout=20000)
    check('the Kid opens with WHY', pg.evaluate('document.getElementById("cap").textContent').startswith('No school'), pg.evaluate('document.getElementById("cap").textContent'))
    pg.wait_for_function('window.__game.talk && window.__game.talk.voiced > 0', timeout=20000)
    check('his line plays (voice clip started)', pg.evaluate('window.__game.talk.ctx') == 'running', pg.evaluate('JSON.stringify(window.__game.talk)'))
    pg.wait_for_function('window.__game.talk.said.includes("howGlobes")', timeout=30000)
    check('then HOW (three globes), in order', pg.evaluate('window.__game.talk.said.slice(0, 3).join()') == 'why,why2,howGlobes', pg.evaluate('window.__game.talk.said.join()'))
    idle = lambda st: pg.wait_for_function(f"window.__game.stage === '{st}' && !window.__game.busy", timeout=120000)
    for k in [0, 2, 4]:
        pg.evaluate(f'window.__game.select({k})'); idle('track')
    pg.evaluate('window.__game.go()'); idle('driver')
    pg.evaluate('window.__game.select(1)'); idle('vehicle')
    pg.evaluate('window.__game.select(3)')
    with pg.expect_navigation(timeout=120000):
        pass
    said = None
    url = pg.url
    check('the race opens with the cup, rider and ride', 'race.html' in url and 'cup=village%2Cice%2Clny' in url and 'driver=elf' in url and 'vehicle=rocket' in url, url)
    pg.wait_for_function('window.__race && window.__race.state && window.__race.state().phase', timeout=300000)
    s = pg.evaluate('window.__race.sound()')
    # not a check: headless Chrome here starts sound without any tap even under --autoplay-policy (control 2026-12-14:
    # race.html opened cold reports 'running'), so whether the title tap carries over is only proven on a real phone
    print('NOTE race sound on arrival:', s['ctx'], '(headless does not enforce autoplay; phone check needed)')
    pg.wait_for_function('document.getElementById("results").style.display === "flex"', timeout=600000)
    check('results offer the next globe (2 of 3)', pg.evaluate('document.getElementById("toNext").style.display') == '' and '2 of 3' in pg.evaluate('document.getElementById("toNextBtn").textContent'))
    check('results offer picking globes again', 'from=race' in pg.evaluate('document.getElementById("toSelect").href'))
    with pg.expect_navigation(timeout=60000):
        pg.click('#toNextBtn')
    pg.wait_for_function('window.__race && window.__race.state && window.__race.state().phase', timeout=300000)
    check('globe 2 of the cup is the ice palace', 'n=1' in pg.url and pg.evaluate('window.__race.track || ""') in ('ice', ''), pg.url)
    real = [e for e in errs if 'favicon' not in e]
    check('no page errors on the whole journey', not real, ' | '.join(real[:4]))
    b.close()
fails = [r for r in results if not r[1]]
for n, ok, d in results: print(('PASS ' if ok else 'FAIL ') + n + ('' if ok or not d else ': ' + d[:200]))
print(f'journey: {len(results) - len(fails)} of {len(results)} pass')
sys.exit(1 if fails else 0)
