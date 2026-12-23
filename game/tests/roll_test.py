# b83 gate (owner 2026-12-20: G1 loose things roll on a tilt; chose "roll out beside the road"); b84: every globe with a set
# (village baubles, Easter eggs, workshop presents, Halloween pumpkins), seed 5, autopilot, 960x540 for part 1.
# Part 1 (laptop 1366x768, fast 4, 60 s of race, sampled every frame): at least 3 sources, each 4-30 mm from the road;
# balls are let go (releases > 0) and go out again (vanished > 0); never more in play than the pool; none in play on the grid;
# none past the foot of the glass; none older than lifeMax + popOut + 0.2 s; the mesh's own culling sphere covers the floor
# (b83c: it was a 2.6 mm sphere at the centre, so balls vanished from view); a ball within 30 mm of the player in at least 5%
# of frames and touching a kart in at least 0.5% (sample measured 11.0% and 2.1%: the lines say the effect is still there).
# b89: the near/touch lines moved to tests/roll_report.mjs --gate (30 seeds, node): one seed ranges 0-20% at every build,
# so seed 5 flipped when b85/b86 reshuffled its race (suite-b86final). Near/touch here are INFO only.
# Part 2 (fast 8, whole race, balls on and roll=0 off): every kart finishes; put-backs with balls no more than off + 2.
# No page errors. --mutate: roll=0 in part 1: the lines that need balls must fail.
# Usage (from game/, server on 8765): python3 -I tests/roll_test.py [--mutate]
import sys, math
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv
# b84: every globe with a set: (sources at least, farthest source from the road, near-you share at least, touching-a-kart share at
# least): half of what b84 measured (fast 4, 60 s, seed 5: village 11.0/7.5%, workshop 9.4/6.9%, halloween 3.2/4.5%, easter 2.7/6.3%)
GLOBES = {'village': (3, 0.03), 'workshop': (3, 0.03), 'halloween': (3, 0.03), 'easter': (3, 0.06)}
# b84s: an optional first argument names the globes to run (e.g. village,workshop), so the suite runs one globe per
# job under the 60-minute job limit; every globe stays covered by the lists in run_all.sh
PICK = [a for a in sys.argv[1:] if not a.startswith('--')]
if PICK: GLOBES = {k: GLOBES[k] for k in PICK[0].split(',')}
BASE = 'http://127.0.0.1:8765/race.html?track=%T%&driver=santa&vehicle=sleigh&tier=lock&auto=1&hints=0&film=0&teach=0&seed=5'
RIM, RAD, LIFE, POP = 0.224, 0.0026, 7, 0.25
JS = """() => { const S = window.__rl = { f: 0, near: 0, touch: 0, overPool: 0, grid: 0, gridOn: 0, pastRim: 0, tooOld: 0, onMax: 0 };
  const f = () => { const r = __race.roll(), m = __race.motion(), st = __race.state();
    if (r) { const on = r.on.reduce((a, b) => a + b, 0); S.onMax = Math.max(S.onMax, on); if (on > r.n) S.overPool++;
      if (st.phase === 'countdown') { S.grid++; if (on) S.gridOn++; }
      if (st.phase === 'race') { S.f++; const me = m.karts[m.me]; let near = false, touch = false;
        for (let i = 0; i < r.n; i++) { if (!r.on[i]) continue; if (Math.hypot(r.x[i], r.z[i]) > %RIM% - %RAD% + 1e-6) S.pastRim++; if (r.age[i] > %OLD%) S.tooOld++;
          if (Math.hypot(r.x[i] - me[0], r.z[i] - me[1]) < 0.03) near = true;
          for (const k of m.karts) if (Math.hypot(r.x[i] - k[0], r.z[i] - k[1]) < %RAD% + 0.0035) touch = true; }
        if (near) S.near++; if (touch) S.touch++; } }
    else if (st.phase === 'race') S.f++;
    if (st.t < 60) requestAnimationFrame(f); }; requestAnimationFrame(f); }""".replace('%RIM%', str(RIM)).replace('%RAD%', str(RAD)).replace('%OLD%', str(LIFE + POP + 0.2))
checks = []
def check(name, ok, detail=''):
    checks.append((ok, name + (': ' + str(detail) if detail != '' and not ok else '')))
def whole_race(b, T, extra):
    pg = b.new_page(viewport={'width': 480, 'height': 270}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE.replace('%T%', T) + '&fast=8' + extra); pg.wait_for_function('window.__race && window.__race.state', timeout=600000)
    pg.wait_for_function("window.__race.state().phase === 'done'", timeout=2400000, polling=2000)
    st = pg.evaluate('window.__race.state()'); pg.close(); return st, errs
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for T, (SMIN, RMAX) in GLOBES.items():
        pg = b.new_page(viewport={'width': 960, 'height': 540}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE.replace('%T%', T) + '&fast=4' + ('&roll=0' if MUT else '')); pg.wait_for_function("window.__race && typeof window.__race.roll === 'function'", timeout=600000)  # a string that evaluates to a function is called by Playwright: roll() is null with roll=0
        pg.evaluate(JS)
        # b93: 60 s, and on until a ball has gone out (at most to 110 s): the Kid's glances (b91) moved seed 5's first long tilt on
        # Halloween to 49 s, so at 60 s 7 balls were out and none had ended yet (node, 10 seeds: balls roll and go out in every race)
        pg.wait_for_function('(() => { const t = window.__race.state().t, r = window.__race.roll(); return t >= 60 && (!r || r.vanished > 0 || t >= 110 || window.__race.state().phase === "done"); })()', timeout=2400000, polling=1000)
        S = pg.evaluate('window.__rl'); R = pg.evaluate('window.__race.roll()'); D = pg.evaluate('window.__race.rollDraw()'); f = max(1, S['f'])
        print(f"INFO {T} part 1: frames {S['f']}, near {100 * S['near'] / f:.1f}%, touch {100 * S['touch'] / f:.1f}%, in play max {S['onMax']}, roll {R and {k: R[k] for k in ('n', 'releases', 'released', 'vanished', 'full', 'hits')}}, draw bound {D and D['bound']}", flush=True)
        src = R['src'] if R else []
        def road_d(sc):
            cx, cz, hx, hz, rx, rz = sc
            return math.hypot(max(0, abs(rx - cx) - hx), max(0, abs(rz - cz) - hz))
        check(f'{T}: at least {SMIN} sources, each 4-{RMAX * 1000:.0f} mm from the road', len(src) >= SMIN and all(0.004 - 1e-6 <= road_d(s) <= RMAX + 1e-6 for s in src), [round(road_d(s) * 1000, 1) for s in src])
        check(f'{T}: balls are let go and go out again', bool(R) and R['releases'] > 0 and R['vanished'] > 0, R and (R['releases'], R['vanished']))
        check(f'{T}: never more in play than the pool', bool(R) and S['overPool'] == 0 and S['onMax'] <= R['n'], (S['overPool'], S['onMax']))
        check(f'{T}: none in play on the grid', S['grid'] > 0 and S['gridOn'] == 0, (S['grid'], S['gridOn']))
        check(f'{T}: none past the foot of the glass', bool(R) and S['pastRim'] == 0, S['pastRim'])
        check(f'{T}: none older than lifeMax + popOut', bool(R) and S['tooOld'] == 0, S['tooOld'])
        check(f'{T}: the culling sphere covers the floor (b83c)', bool(D) and D['bound'] >= D['globeR'] * 0.9, D and (D['bound'], D['globeR']))
        check(f'{T}: no page errors (part 1)', not errs, '; '.join(errs)[:300])
        pg.close()
        if not MUT:
            on, e1 = whole_race(b, T, ''); off, e2 = whole_race(b, T, '&roll=0')
            print(f"INFO {T} part 2: with balls finished {on['finished']} put-backs {on['putBacks']}; without finished {off['finished']} put-backs {off['putBacks']}", flush=True)
            check(f'{T}: every kart finishes with balls on', on['finished'] == 8, on['finished'])
            check(f'{T}: put-backs with balls no more than without + 2', on['putBacks'] <= off['putBacks'] + 2, (on['putBacks'], off['putBacks']))
            check(f'{T}: no page errors (part 2)', not e1 and not e2, '; '.join(e1 + e2)[:300])
    b.close()
for ok, msg in checks: print(('PASS ' if ok else 'FAIL ') + msg)
n = sum(c[0] for c in checks)
if MUT:
    need = [m for ok, m in checks if any(k in m for k in ('sources', 'let go', 'culling'))]
    missed = [m for ok, m in checks if ok and m in need]
    print(f"roll mutation: {'CAUGHT' if not missed else 'MISSED'} ({len(need) - len(missed)} of {len(need)} ball lines failed)")
    sys.exit(0 if not missed else 1)
print(f"roll test: {'PASS' if n == len(checks) else 'FAIL'} ({n} of {len(checks)})")
sys.exit(0 if n == len(checks) else 1)
