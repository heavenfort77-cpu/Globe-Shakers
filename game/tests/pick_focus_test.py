# b80 (player report 2026-12-18: after the first pick the mouse put the focus on the picked globe: empty shelf, only "Put back").
# While fewer than three globes are picked, the focus never rests on a picked globe, whatever the mouse does;
# one tap on a picked globe on the table sends it back (GDD section 7).
# Usage: python3 -I tests/pick_focus_test.py <url> [--mutate]   (--mutate: main.js is served with the b80 focus guard taken out; the test must then fail)
# Waits on game conditions (stage, busy, focus), never on wall-clock sleeps; timeouts are upper bounds only.
import sys
from playwright.sync_api import sync_playwright

URL, MUT = sys.argv[1], '--mutate' in sys.argv
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
results = []
def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
def idle(pg):
    pg.wait_for_function("window.__game.stage === 'track' && !window.__game.busy", timeout=120000)
def sweep(pg, w, h):
    # move the mouse over the whole screen; return the points where the focus sat on a picked globe
    bad = []
    for y in range(20, h, 60):
        for x in range(20, w, 90):
            pg.mouse.move(x, y)
            st = pg.evaluate('({f: window.__game.focus, cup: window.__game.picks.cup})')
            if st['f'] in st['cup']: bad.append((x, y))
    return bad

GUARDS = (' && focusOk(i)) { S.focus = i; updateHud(); }', 'else if (focusOk(i)) { S.focus = i; updateHud(); } else unpick(i);')
def unguard(route):
    r = route.fetch(); t = r.text()
    assert all(t.count(g) == 1 for g in GUARDS), 'guard text not found in main.js'
    t = t.replace(GUARDS[0], ') { S.focus = i; updateHud(); }').replace(GUARDS[1], 'else { S.focus = i; updateHud(); }')
    route.fulfill(response=r, body=t)
taps = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for w, h, g in ((1366, 768, 3), (1366, 768, 0), (1366, 768, 6), (1920, 1080, 3)):
        if True:
            pg = b.new_page(viewport={'width': w, 'height': h})
            if MUT: pg.route('**/main.js*', unguard)
            pg.goto(URL + '?skipintro=1&norace=1&speed=8&tier=medium')
            pg.wait_for_function('window.__game && window.__game.ready', timeout=120000); idle(pg)
            pg.keyboard.press('ArrowRight'); pg.wait_for_function('window.__game.focus === 1')
            det = pg.evaluate("({t: document.getElementById('detail').textContent, shown: getComputedStyle(document.getElementById('detail')).display !== 'none' && document.getElementById('detail').getBoundingClientRect().width > 0})")
            check(f'{w}x{h}: the picking screen says which globe of 8 this is (b80b)', det['shown'] and 'Globe 2 of 8' in det['t'], str(det))
            pg.evaluate(f'window.__game.select({g})')
            pg.wait_for_function('window.__game.picks.cup.length === 1 && !window.__game.busy', timeout=120000)
            f0 = pg.evaluate('window.__game.focus')
            bad = sweep(pg, w, h)
            check(f'{w}x{h} globe {g}: after the first pick the focus is on a shelf globe', f0 != g, f'focus {f0}')
            check(f'{w}x{h} globe {g}: mouse over the whole screen never focuses the picked globe', not bad, f'{len(bad)} points, first {bad[:3]}')
            card = pg.evaluate("({grab: document.getElementById('grab').textContent, card: getComputedStyle(document.getElementById('gcard')).display})")
            check(f'{w}x{h} globe {g}: the button still offers a pick and the globe card shows', card['grab'] != 'Put back' and card['card'] != 'none', str(card))
            # one tap on the picked globe on the table sends it back to the shelf
            pos = pg.evaluate(f"window.__game.screenOf('globe', {g})")
            if 0 <= pos['x'] < w and 0 <= pos['y'] < h:
                pg.mouse.click(pos['x'], pos['y'])
                try: pg.wait_for_function('window.__game.picks.cup.length === 0 && !window.__game.busy', timeout=60000); back = pg.evaluate('window.__game.focus') == g
                except Exception: back = False
                check(f'{w}x{h} globe {g}: one tap on the table globe puts it back', back); taps += 1
            pg.close()
    b.close()
check('the table tap was tested at least once', taps > 0, f'{taps} taps')

fails = [r for r in results if not r[1]]
for n, okk, d in results:
    if not okk: print('FAIL ' + n + (f' ({d})' if d else ''))
print(f'pick focus test: {len(results) - len(fails)} of {len(results)} pass')
if MUT:
    print('mutation ' + ('caught' if fails else 'NOT caught')); sys.exit(0 if fails else 1)
sys.exit(1 if fails else 0)
