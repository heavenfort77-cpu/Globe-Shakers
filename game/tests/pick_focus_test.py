# b80 (player report 2026-12-18: after the first pick the mouse put the focus on the picked globe: empty shelf, only "Put back").
# While fewer than three globes are picked, the focus never rests on a picked globe, whatever the mouse does;
# one tap on a picked globe on the table sends it back (GDD section 7).
# b124: a mouse swipe moves exactly one globe, also when the shelf is still sliding and a globe passes under the pointer.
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

GUARDS = (' && focusOk(i)) { S.focus = i; updateHud(); }', 'else if (focusOk(i)) { S.focus = i; updateHud(); } else unpick(i);',
    " || e.buttons || (leaving >= 0 && S.stage === 'track' && S.cup.length < C.cupSize)")
def unguard(route):
    r = route.fetch(); t = r.text()
    assert all(t.count(g) == 1 for g in GUARDS), 'guard text not found in main.js'
    t = t.replace(GUARDS[0], ') { S.focus = i; updateHud(); }').replace(GUARDS[1], 'else { S.focus = i; updateHud(); }').replace(GUARDS[2], '')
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
    # b124: swipe left, then straight back while the shelf slides; a frame is drawn after every move, as on a slow machine
    pg = b.new_page(viewport={'width': 844, 'height': 390}); MUT and pg.route('**/main.js*', unguard)
    pg.goto(URL + '?skipintro=1&norace=1&tier=medium'); pg.wait_for_function('window.__game && window.__game.ready && window.__game.camRow < 0.01', timeout=180000)
    for d in (0.25, 0.12, 0.06, 0.02):
        pg.evaluate('window.__game.again()'); pg.wait_for_function("!window.__game.busy && window.__game.stage === 'track' && window.__game.focus === 0 && Math.abs(window.__game.screenOf('globe', 0).x / innerWidth - 0.5) < 0.004", timeout=120000)
        r = pg.evaluate("""async (d) => { const G = window.__game, c = document.querySelector('canvas'), w = innerWidth, frame = () => new Promise(requestAnimationFrame), seen = [];
          const ev = (t, x, b) => c.dispatchEvent(new PointerEvent(t, { pointerType: 'mouse', clientX: x * w, clientY: 0.4 * innerHeight, buttons: b, bubbles: true }));
          ev('pointerdown', 0.7, 1); ev('pointerup', 0.3, 0); while (Math.abs(G.screenOf('globe', 1).x / w - 0.5) > d) await frame();
          ev('pointermove', 0.3, 0); seen.push(G.focus); ev('pointerdown', 0.3, 1);
          for (const q of [0.4, 0.5, 0.6, 0.7]) { ev('pointermove', q, 1); seen.push(G.focus); await frame(); await frame(); }
          ev('pointerup', 0.7, 0); return { seen, end: G.focus }; }""", d)
        check(f'a mouse swipe back while the shelf slides ({d} of the width to go) moves one globe', r['end'] == 0 and set(r['seen']) == {1}, str(r))
    # with three globes on the table the mouse still puts the focus on the one under it
    pg.evaluate('window.__game.again()'); idle(pg)
    for k in range(3):
        pg.evaluate(f'window.__game.select({k})'); pg.wait_for_function(f'window.__game.picks.cup.length === {k + 1} && !window.__game.busy', timeout=120000)
    pg.wait_for_function('window.__game.focus === window.__game.picks.cup[0]', timeout=60000); pg.wait_for_timeout(1000)
    other = pg.evaluate('window.__game.picks.cup[1]'); q = pg.evaluate(f"window.__game.screenOf('globe', {other})"); pg.mouse.move(q['x'] - 3, q['y']); pg.mouse.move(q['x'], q['y'])
    check('three on the table: the mouse focuses the globe under it', pg.evaluate('window.__game.focus') == other, str(q)); pg.close()
    b.close()
check('the table tap was tested at least once', taps > 0, f'{taps} taps')

fails = [r for r in results if not r[1]]
for n, okk, d in results:
    if not okk: print('FAIL ' + n + (f' ({d})' if d else ''))
print(f'pick focus test: {len(results) - len(fails)} of {len(results)} pass')
if MUT:
    # both guards out: each must be missed by its own lines
    fails = any('picked globe' in r[0] for r in fails) and any('swipe back' in r[0] for r in fails)
    print('mutation ' + ('caught' if fails else 'NOT caught')); sys.exit(0 if fails else 1)
sys.exit(1 if fails else 0)
