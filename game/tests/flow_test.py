# Headless flow and count checks for the select scene (Linux, software GPU: correctness and counts only, never fps).
# Usage: python3 -I tests/flow_test.py <url> <strip_out.png>
# Waits on game conditions (stage, busy), never on wall-clock sleeps; timeouts are upper bounds only.
import json, sys
from playwright.sync_api import sync_playwright

URL, STRIP = sys.argv[1], sys.argv[2]
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
results = []
def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))

SAMPLER = """() => { window.__peak = {calls: 0, tris: 0}; const f = () => { const i = window.__game.info();
  if (i.calls > __peak.calls) __peak.calls = i.calls; if (i.tris > __peak.tris) __peak.tris = i.tris; requestAnimationFrame(f); }; f(); }"""

def wait_idle(page, stage):
    page.wait_for_function(f"window.__game && window.__game.stage === '{stage}' && !window.__game.busy", timeout=60000)

def pick3(page, g):
    for k in range(3):
        page.evaluate(f'window.__game.select({(g + k) % 8})'); wait_idle(page, 'track')

def full_run(page, g, shots=None):
    pick3(page, g)
    if shots is not None: shots.append(page.screenshot())
    page.evaluate('window.__game.go()')
    wait_idle(page, 'driver')
    if shots is not None: shots.append(page.screenshot())
    page.evaluate('window.__game.select(window.__game.focus)')
    wait_idle(page, 'vehicle')
    if shots is not None: shots.append(page.screenshot())
    page.evaluate('window.__game.select(window.__game.focus)')
    if shots is not None:
        page.wait_for_function("window.__game.stage === 'snap' || window.__game.stage === 'done'"); shots.append(page.screenshot())
    wait_idle(page, 'done')
    if shots is not None: shots.append(page.screenshot())

# the artifact viewer's rules that bit on 2026-12-11: no fetch of data: URIs; own files and blob: allowed
CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'"
def with_csp(route):
    r = route.fetch(); h = dict(r.headers); h['content-security-policy'] = CSP; route.fulfill(response=r, headers=h)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    b.new_context = (lambda orig: (lambda **kw: (lambda c: (c.route('**/index.html*', with_csp), c)[1])(orig(**kw))))(b.new_context)
    _np = b.new_page
    b.new_page = lambda **kw: b.new_context(**kw).new_page()
    # desktop master, fastest game speed, tier locked
    page = b.new_page(viewport={'width': 1280, 'height': 720})
    logs = []
    page.on('console', lambda m: logs.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: logs.append(str(e)))
    page.goto(URL + '?skipintro=1&norace=1&speed=8&tier=medium')
    page.wait_for_function('window.__game && window.__game.ready', timeout=60000)
    page.wait_for_function('window.__game.info().calls > 0')
    shelf = page.evaluate('window.__game.info()')
    warm = page.evaluate('window.__game.warm')
    check('desktop uses look B (blurred background)', page.evaluate('window.__game.dof') is True)
    shots = [page.screenshot()]
    page.evaluate(SAMPLER)

    # 1 full run with key-beat screenshots: shelf, grab, driver row, vehicle row, snap, done
    full_run(page, 2, shots)
    picks = page.evaluate('window.__game.picks')
    check('full run reaches the globe', page.evaluate('window.__game.stage') == 'done', json.dumps(picks))
    check('home driver and ride of the first picked globe preselected', (picks['globe'], picks['driver'], picks['vehicle'], picks['cup']) == (2, 2, 2, [2, 3, 4]), json.dumps(picks))

    # 2 back steps put things back; the three picks survive going back to the shelf, then Back unpicks the last one
    page.evaluate('window.__game.again()'); wait_idle(page, 'track')
    pick3(page, 5)
    full = page.evaluate("[getComputedStyle(document.getElementById('go')).display, document.getElementById('grab').textContent]")
    at = [page.evaluate(f'window.__game.globeAt({g})') for g in (5, 6, 7)]
    spots = [[-0.62, 0, 0.12], [0, 0, 0.12], [0.62, 0, 0.12]]
    # x and z exact; y within the focus bob (CONFIG bobH 0.03), since the focused globe bobs on its spot
    check('each picked globe goes straight onto the table, in pick order', all(abs(p[0] - q[0]) < 1e-3 and abs(p[2] - q[2]) < 1e-3 and -1e-3 < p[1] - q[1] < 0.031 for p, q in zip(at, spots)), str(at))
    page.evaluate('window.__game.go()'); wait_idle(page, 'driver')
    page.evaluate('window.__game.select(window.__game.focus)'); wait_idle(page, 'vehicle')
    page.evaluate('window.__game.back()'); wait_idle(page, 'driver')
    ok1 = page.evaluate('window.__game.picks.driver') == -1
    page.evaluate('window.__game.back()'); wait_idle(page, 'track')
    ok2 = page.evaluate('window.__game.picks.cup') == [5, 6, 7]
    page.evaluate('window.__game.back()'); wait_idle(page, 'track')
    home7 = page.evaluate('window.__game.globeAt(7)')
    check('back: vehicle -> driver -> table keeps the 3 picks; Back then sends the last one home to its shelf', ok1 and ok2 and page.evaluate('window.__game.picks.cup') == [5, 6] and abs(home7[2] - (-0.42)) < 1e-3, str(page.evaluate('window.__game.picks')))
    check('with 3 picked: "Race these 3" shows', full[0] != 'none', str(full))
    page.evaluate('window.__game.select(5)'); wait_idle(page, 'track')
    ok3 = page.evaluate('window.__game.picks.cup') == [6]
    page.evaluate('window.__game.chip(1)'); wait_idle(page, 'track')
    check('tap a picked globe or its tray chip: it goes back to the shelf (reselect)', ok3 and page.evaluate('window.__game.picks.cup') == [])
    page.evaluate('window.__game.again()'); wait_idle(page, 'track')

    # 3 keyboard path
    f0 = page.evaluate('window.__game.focus')
    page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowDown')
    check('arrow keys move focus (right +1, down +4)', page.evaluate('window.__game.focus') == (f0 + 5) % 8, f'from {f0}')
    page.keyboard.press('Enter'); wait_idle(page, 'track')
    picked = page.evaluate('window.__game.picks.cup') == [(f0 + 5) % 8]
    page.keyboard.press('Escape'); wait_idle(page, 'track')
    check('Enter picks, Esc puts it back', picked and page.evaluate('window.__game.picks.cup') == [])

    # 4 shelf switch: one shelf in view; the cup button and a swipe each switch shelves; then tap a globe twice (focus, then grab)
    def on_screen(pg, idx):
        return pg.evaluate("(ix) => ix.every(i => { const s = window.__game.screenOf('globe', i); return s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight && s.z > -1 && s.z < 1; })", idx)
    def spread(pg, a, b):
        return (pg.evaluate(f"window.__game.screenOf('globe', {b}).x") - pg.evaluate(f"window.__game.screenOf('globe', {a}).x")) / pg.evaluate('innerWidth')
    # one globe at a time (owner 2026-12-11): the focused globe sits in the middle and is big; Right slides to the next
    # big = at least half the screen high; on an upright phone the width limits it, so at least a third
    def centred(pg, i):
        return pg.evaluate(f"(() => {{ const s = window.__game.screenOf('globe', {i}); return Math.abs(s.x / innerWidth - 0.5) < 0.06 && window.__game.spanOf({i}) >= (innerWidth < innerHeight ? 0.34 : 0.5); }})()")
    def settle(pg, i):
        pg.wait_for_function(f"Math.abs(window.__game.screenOf('globe', {i}).x / innerWidth - 0.5) < 0.06", timeout=30000)
    page.evaluate('window.__game.again()'); wait_idle(page, 'track')
    page.wait_for_function('window.__game.camRow < 0.01'); settle(page, 0); first = centred(page, 0); span0 = page.evaluate('window.__game.spanOf(0)')
    page.keyboard.press('ArrowRight'); settle(page, 1); nxt = centred(page, 1)
    page.keyboard.press('ArrowLeft'); settle(page, 0)
    # arrow buttons and the details card (owner 2026-12-11): next and back with the on-screen arrows; the card shows the globe's driver
    # (b74: the never-built hazard row is deleted; the workshop's driver is the Elf)
    page.click('#next'); settle(page, 1); card1 = page.evaluate("document.getElementById('gcard').textContent")
    page.click('#prev'); settle(page, 0)
    check('arrow buttons move between globes; details card shows the globe in the middle', 'Elf' in card1 and page.evaluate('window.__game.focus') == 0, card1[:80])
    page.click('#cup'); page.wait_for_function('window.__game.camRow > 0.99'); settle(page, 4)
    check('one globe at a time: centred and at least half the screen high (a third upright); Right slides to the next; cup button shows the other shelf',
          first and nxt and centred(page, 4) and page.evaluate('window.__game.focus') == 4, f'span {span0:.2f}')
    page.mouse.move(640, 300); page.mouse.down(); page.mouse.move(640, 420, steps=4); page.mouse.up()
    page.wait_for_function('window.__game.camRow < 0.01')
    page.mouse.move(640, 420); page.mouse.down(); page.mouse.move(640, 300, steps=4); page.mouse.up()
    page.wait_for_function('window.__game.camRow > 0.99')
    check('swipe down shows the top shelf, swipe up the bottom one', page.evaluate('window.__game.focus') == 4)
    # globe alone (owner 2026-12-11): once the slide ends only the focused globe shows; tapping it picks it
    page.wait_for_function('JSON.stringify(window.__game.shownGlobes()) === "[4]"', timeout=30000)
    pos = page.evaluate("window.__game.screenOf('globe', 4)")
    page.mouse.click(pos['x'], pos['y'])
    page.wait_for_function('window.__game.picks.cup.length === 1 && !window.__game.busy')
    check('globe alone: only the focused globe shows; tapping it picks it', page.evaluate('window.__game.picks.cup') == [4])
    page.evaluate('window.__game.back()'); wait_idle(page, 'track')

    # 5 memory flat over 10 full runs in the same page
    m0 = page.evaluate('window.__game.info()')
    for k in range(10):
        page.evaluate('window.__game.again()'); wait_idle(page, 'track'); full_run(page, k % 8)
    m1 = page.evaluate('window.__game.info()')
    check('warm-up uploaded everything: geometries and programs after load = after 10 runs', (warm['geometries'], warm['programs']) == (m1['geometries'], m1['programs']), f"warm {warm} end geo {m1['geometries']} prog {m1['programs']}")
    check('memory flat over 10 runs', (m0['geometries'], m0['textures'], m0['programs']) == (m1['geometries'], m1['textures'], m1['programs']),
          f"geo {m0['geometries']}->{m1['geometries']} tex {m0['textures']}->{m1['textures']} prog {m0['programs']}->{m1['programs']}")
    peak = page.evaluate('window.__peak')
    check('draw calls under 500 (peak)', peak['calls'] < 500, f"shelf {shelf['calls']}, peak {peak['calls']}")
    check('triangles under 0.5M (peak)', peak['tris'] < 500000, f"shelf {shelf['tris']}, peak {peak['tris']}")
    import os
    size = os.path.getsize(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'interiors.json'))
    check('baked interiors load (not the plain stand-ins); interiors file under 2 MB', page.evaluate('window.__game.baked') is True and size < 2_000_000, f'{size} bytes')
    check('no page errors', not logs and not page.evaluate('window.__game.errors'), '; '.join(logs)[:300])
    page.close()

    # 6 phone sizes: both ways up, every globe on screen, no errors
    for w, h, nm in ((844, 390, 'phone sideways'), (390, 844, 'phone upright')):
        pg = b.new_page(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL + '?skipintro=1&norace=1&speed=8&tier=medium'); pg.wait_for_function('window.__game && window.__game.ready', timeout=60000)
        pg.wait_for_function('window.__game.info().calls > 0')
        pg.wait_for_function('window.__game.camRow < 0.01'); settle(pg, 0); inside = centred(pg, 0)
        # the details card stays clear of the globe and the track loop above it (owner phone, upright: it touched the loop)
        clear = pg.evaluate('''(() => { const c = window.__game.screenOf('globe', 0), r = window.__game.spanOf(0) * innerHeight / 2, k = document.getElementById('gcard').getBoundingClientRect();
          const g = { l: c.x - r, r: c.x + r, t: c.y - 1.5 * r, b: c.y + 1.1 * r }; return !(Math.min(g.r, k.right) > Math.max(g.l, k.left) && Math.min(g.b, k.bottom) > Math.max(g.t, k.top)); })()''')
        check(f'{nm}: details card clear of the globe and its track loop', clear)
        pg.mouse.move(w * 0.7, h * 0.4); pg.mouse.down(); pg.mouse.move(w * 0.3, h * 0.4, steps=4); pg.mouse.up(); settle(pg, 1); inside = inside and centred(pg, 1)
        pg.mouse.move(w * 0.3, h * 0.4); pg.mouse.down(); pg.mouse.move(w * 0.7, h * 0.4, steps=4); pg.mouse.up(); settle(pg, 0)
        # b116: tapped as a player does, until the globe is on the table: the mouse left over from the swipes can put the focus on the
        # next globe, and then the first tap only focuses and the second grabs (one tap: suite-b115 timed out; two blind taps:
        # suite-b111 did, the second sent the globe back). Each tap waits until nothing moves
        for _ in range(4):
            pos = pg.evaluate("window.__game.screenOf('globe', 0)"); pg.touchscreen.tap(pos['x'], pos['y'])
            pg.wait_for_function('!window.__game.busy', timeout=240000)
            if pg.evaluate('window.__game.picks.cup.length') == 1: break
        check(f'{nm}: the globe in focus is grabbed by tapping it', pg.evaluate('window.__game.picks.cup.length') == 1, str(pg.evaluate('window.__game.focus')))
        check(f'{nm}: focused globe centred and big, swipe sideways browses, tap grabs, no errors, look A (no blur)', inside and not errs and pg.evaluate('window.__game.dof') is False, '; '.join(errs)[:200])
        shots.append(pg.screenshot())
        pg.close()
    # 8 phone HUD (owner screenshot 2026-12-11: chips over the info card, table globes covered): with three picked,
    # no two HUD boxes overlap, all sit inside the screen, and no HUD box covers a picked globe's centre
    HUD = '''() => { const out = []; for (const el of document.querySelectorAll('#tray .chip, #info, #hud button, #gcard, .arrow')) {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0) continue;
      out.push({ id: el.id || el.textContent.slice(0, 12), l: r.left, t: r.top, r: r.right, b: r.bottom }); } return out; }'''
    for w, h, nm in ((800, 305, 'Claude app sideways'), (844, 390, 'phone sideways'), (390, 844, 'phone upright')):
        pg = b.new_page(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
        pg.goto(URL + '?skipintro=1&norace=1&speed=8&tier=medium'); pg.wait_for_function('window.__game && window.__game.ready', timeout=60000)
        pick3(pg, 0); pg.wait_for_function("!window.__game.busy", timeout=60000)
        boxes = pg.evaluate(HUD); bad = []
        for i, p1 in enumerate(boxes):
            if p1['l'] < -1 or p1['t'] < -1 or p1['r'] > w + 1 or p1['b'] > h + 1: bad.append(p1['id'] + ' off screen')
            for p2 in boxes[i + 1:]:
                if min(p1['r'], p2['r']) - max(p1['l'], p2['l']) > 1 and min(p1['b'], p2['b']) - max(p1['t'], p2['t']) > 1: bad.append(p1['id'] + ' over ' + p2['id'])
        for gi in pg.evaluate('window.__game.picks.cup'):
            c = pg.evaluate(f"window.__game.screenOf('globe', {gi})")
            for p1 in boxes:
                if p1['l'] <= c['x'] <= p1['r'] and p1['t'] <= c['y'] <= p1['b']: bad.append(f"{p1['id']} covers globe {gi}")
        check(f'{nm} {w}x{h}: HUD boxes do not overlap and leave the picked globes clear', not bad, '; '.join(bad)[:300])
        shots.append(pg.screenshot()); pg.close()
    # 7 the mitten file blocked: retry, then the plain stand-in; the game still plays, no error card
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.context.route('**/assets/mittens.json', lambda r: r.abort())
    pg.goto(URL + '?skipintro=1&norace=1&speed=8&tier=medium'); pg.wait_for_function('window.__game && window.__game.ready', timeout=60000)
    pick3(pg, 0); pg.evaluate('window.__game.go()'); pg.wait_for_function("window.__game.stage === 'driver' && !window.__game.busy", timeout=60000)
    check('mitten file blocked: stand-in used, game plays', not pg.evaluate('window.__game.errors') and pg.evaluate("getComputedStyle(document.getElementById('err')).display") == 'none')
    pg.close()
    b.close()

# strip of key beats (look once)
from PIL import Image
import io
ims = [Image.open(io.BytesIO(s)).convert('RGB') for s in shots]
H = 300; ims = [im.resize((round(im.width * H / im.height), H)) for im in ims]
strip = Image.new('RGB', (sum(i.width for i in ims) + 6 * (len(ims) - 1), H), (20, 12, 8)); x = 0
for im in ims: strip.paste(im, (x, 0)); x += im.width + 6
strip.save(STRIP)

fails = [r for r in results if not r[1]]
for n, okk, d in results: print(('PASS ' if okk else 'FAIL ') + n + (f' ({d})' if d else ''))
print(f'flow test: {len(results) - len(fails)} of {len(results)} pass')
sys.exit(1 if fails else 0)
