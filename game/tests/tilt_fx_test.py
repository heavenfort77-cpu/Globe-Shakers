# b82 gate (owner 2026-12-20 picks T3 snow piles up on the low side, T4 tilt gauge; 08:07 "go"). Headless village race on
# autopilot (seed 5), laptop 1366x768 and phone 800x305 touch, 40 s of race time (waits on race time, not the clock).
# Sampled every frame in the page. Gauge: on screen during the race; the floor angle and arrow written to the page equal the
# hook's values; the floor angle never passes the tilt limit; level (tilt share < 0.02): floor flat and no arrow; a big tilt
# (share >= 0.5): arrow shown and the floor tipped at least 3 degrees in some frames; hidden on the finish banner.
# Pile: grows past 0.4 when a big tilt has held for 1.5 s; points downhill then (direction . downhill >= 0.7); flat and
# hidden on the grid (level); while level never grows above 0.02 (it follows a starting tilt's size) (b82: village seed 5 is never level for 5 s,
# so a settle-after-5-s line could not be observed); never above 1. No page errors.
# --mutate: race.html?tiltfx=0 (pile and gauge off): the lines that need them must fail.
# Usage (from game/, server on 8765): python3 -I tests/tilt_fx_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv
URL = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&tier=lock&auto=1&hints=0&film=0&teach=0&seed=5' + ('&tiltfx=0' if MUT else '')
JS = """() => { const S = window.__tf = { n: 0, gaugeOn: 0, writeBad: 0, overLimit: 0, levelN: 0, levelBad: 0, bigN: 0, bigArrow: 0, bigTip: 0,
    pileMax: 0, pileHeld: 0, pileDirBad: 0, pileOver: 0, levelGrow: 0, levelStreak: 0, grid: 0, gridBad: 0, opOk: 0 };
  const svgF = document.getElementById('tgFloor'), svgA = document.getElementById('tgArrow'), el = document.getElementById('tiltG');
  let bigFor = 0, levelFor = 0, last = performance.now(), lastPile = -1;
  const f = () => { const r = window.__race, st = r.state(), x = r.tiltfx(), now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (st.phase === 'race') { S.n++;
      const g = x.g, hz = Math.hypot(g[0], g[2]), share = Math.min(1, hz / (0.0115 * Math.sin(25 * Math.PI / 180)));
      if (el && +getComputedStyle(el).opacity > 0) S.gaugeOn++;
      if (x.gauge && x.op === 1) S.opOk++;
      if (svgF && x.gauge && (svgF.getAttribute('transform') !== `rotate(${x.side})` || svgA.getAttribute('transform') !== `rotate(${x.arrow})`)) S.writeBad++;
      if (Math.abs(x.side) > 26) S.overLimit++;
      if (share < 0.02) { S.levelN++; if (x.side !== 0 || x.arrowOp !== 0) S.levelBad++; levelFor += dt; S.levelStreak = Math.max(S.levelStreak, levelFor); if (lastPile >= 0 && x.pile > lastPile + 1e-6 && x.pile > 0.02) S.levelGrow++; } else levelFor = 0;
      if (share >= 0.5) { S.bigN++; bigFor += dt; if (x.arrowOp === 1) S.bigArrow++; if (Math.abs(x.side) >= 3 && Math.abs(x.side) <= 26) S.bigTip++;
        if (bigFor >= 1.5) { S.pileHeld++; S.pileMax = Math.max(S.pileMax, x.pile); if (x.pile > 0.2 && (x.dir[0] * g[0] + x.dir[1] * g[2]) / hz < 0.7) S.pileDirBad++; } } else bigFor = 0;
      if (x.pile > 1) S.pileOver++; lastPile = x.pile; }
    if (st.phase === 'countdown') { S.grid++; if (x.pile !== 0 || x.pileOn) S.gridBad++; }
    if (st.phase !== 'done' && st.t < 40) requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
checks = []
def check(name, ok, detail=''):
    checks.append((ok, name + (': ' + str(detail) if detail != '' and not ok else '')))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for name, w, h, touch in [('laptop', 1366, 768, False), ('phone', 800, 305, True)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_function('window.__race && window.__race.tiltfx', timeout=300000)
        pg.evaluate(JS)
        pg.wait_for_function("window.__race.state().phase === 'done' || window.__race.state().t >= 40", timeout=2400000, polling=1000)
        S = pg.evaluate('window.__tf'); t = pg.evaluate('window.__race.state().t')
        print(f"INFO {name}: race t {t:.1f}, {S}", flush=True)
        check(f'{name}: the race ran 40 s', t >= 40 or pg.evaluate("window.__race.state().phase") == 'done', t)
        check(f'{name}: gauge on screen through the race', S['n'] > 0 and S['gaugeOn'] >= S['n'] * 0.95, f"{S['gaugeOn']} of {S['n']}")
        # b82d (owner 2026-12-20 11:27): full strength always, on a solid backing, so it reads over any prop
        bk = pg.evaluate("getComputedStyle(document.querySelector('#tiltG circle')).fill")
        check(f'{name}: gauge at full strength through the race', S['n'] > 0 and S['opOk'] == S['n'], f"{S['opOk']} of {S['n']}")
        check(f'{name}: gauge backing solid (no see-through)', bk.startswith('rgb(') , bk)
        check(f'{name}: gauge page values equal the hook (written on change)', S['writeBad'] == 0, S['writeBad'])
        check(f'{name}: gauge floor angle within the tilt limit', S['overLimit'] == 0, S['overLimit'])
        check(f'{name}: level globe: floor flat, no arrow', S['levelN'] > 0 and S['levelBad'] == 0, f"{S['levelBad']} of {S['levelN']}")
        check(f'{name}: big tilt: arrow shown', S['bigN'] > 0 and S['bigArrow'] >= S['bigN'] * 0.95, f"{S['bigArrow']} of {S['bigN']}")
        check(f'{name}: big tilt: gauge floor tipped 3+ degrees in some frames', S['bigTip'] > 0, S['bigTip'])
        check(f'{name}: pile grows past 0.4 in a held big tilt', S['pileHeld'] > 0 and S['pileMax'] >= 0.4, f"max {S['pileMax']} over {S['pileHeld']} frames")
        check(f'{name}: pile points downhill (and is up)', S['pileHeld'] > 0 and S['pileMax'] > 0.2 and S['pileDirBad'] == 0, f"bad {S['pileDirBad']}, max {S['pileMax']}")
        check(f'{name}: pile flat and hidden on the grid (level)', S['grid'] > 0 and S['gridBad'] == 0, f"{S['gridBad']} of {S['grid']}")
        check(f'{name}: while level the pile never grows above the level share (0.02; it follows a starting tilt)', S['levelN'] > 0 and S['levelGrow'] == 0, f"{S['levelGrow']} of {S['levelN']}")
        check(f'{name}: pile never above 1', S['pileOver'] == 0, S['pileOver'])
        # the finish banner hides the gauge (CSS): the page's own rule, checked by setting the class
        hid = pg.evaluate("() => { document.body.classList.add('fin'); const d = getComputedStyle(document.getElementById('tiltG')).display; document.body.classList.remove('fin'); return d; }")
        check(f'{name}: gauge hidden at the finish', hid == 'none', hid)
        check(f'{name}: no page errors', not errs, '; '.join(errs)[:300])
        ctx.close()
    b.close()
for ok, msg in checks: print(('PASS ' if ok else 'FAIL ') + msg)
n = sum(c[0] for c in checks)
if MUT:
    need = [m for ok, m in checks if any(k in m for k in ('gauge on screen', 'full strength', 'big tilt: arrow', 'tipped 3+', 'pile grows', 'pile points'))]
    missed = [m for ok, m in checks if ok and m in need]
    print(f"tilt fx mutation: {'CAUGHT' if not missed else 'MISSED'} ({len(need) - len(missed)} of {len(need)} part-on lines failed)")
    sys.exit(0 if not missed else 1)
print(f"tilt fx test: {'PASS' if n == len(checks) else 'FAIL'} ({n} of {len(checks)})")
sys.exit(0 if n == len(checks) else 1)
