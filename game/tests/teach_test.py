# b60 gate (owner 2026-12-13: teach the three skills; prompts in the first race with slow motion). Headless, the
# autopilot drives (test-only teach=1 turns the prompts on with auto=1). Per device (phone 800x305 touch, laptop
# 1366x768): every skill's prompt shows; the race keeps its normal speed while one is up (b79t; was TEACH.slow); the prompt names this
# device's key or button (and the phone button pulses); a skill done is remembered and not prompted again on reload.
# Usage (from game/, server on 8765): python3 -I tests/teach_test.py [seconds] [phone,laptop]
import json, sys
from playwright.sync_api import sync_playwright
LIM = float(sys.argv[1]) if len(sys.argv) > 1 else 90
URL = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&tier=lock&auto=1&hints=0'
JS = """() => { const S = window.__tt = { seen: {}, texts: {}, pulse: {}, inT: 0, inR: 0, outT: 0, outR: 0 }; let lastT = null, lastR = null;
  const f = () => { const s = window.__race.state(), now = performance.now();
    // b79t: race time per frame time as the game counts it (each frame capped at RACE.maxFrame 0.05 s), so a slow test
    // machine does not read as a slow-motion race
    if (lastT !== null && s.phase === 'race') { const dT = s.t - lastT, dR = Math.min((now - lastR) / 1000, 0.05); if (dR > 0) { if (s.teach) { S.inT += dT; S.inR += dR; } else { S.outT += dT; S.outR += dR; } } }
    lastT = s.t; lastR = now;
    if (s.teach) { S.seen[s.teach] = (S.seen[s.teach] || 0) + 1; const t = document.getElementById('teachKey').textContent; (S.texts[s.teach] = S.texts[s.teach] || []).includes(t) || S.texts[s.teach].push(t);
      const b = { surf: 'btnItem', grip: 'btnGrip' }[s.teach]; if (document.getElementById(b).classList.contains('teach')) S.pulse[s.teach] = true; }
    if (s.phase !== 'done') requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
checks = []
def check(name, ok, detail=''):
    checks.append((ok, name + (': ' + detail if detail and not ok else '')))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    SIZES = [('phone', 800, 305, True), ('laptop', 1366, 768, False)]
    if len(sys.argv) > 2: SIZES = [x for x in SIZES if x[0] in sys.argv[2].split(',')]
    for name, w, h, touch in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL + '&teach=1'); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(JS)
        # b62: two skills to teach (b74: LEAP deleted), and LEAP is never prompted
        skills = ('surf', 'grip')
        # b80d: the end of the wait is reported (race time, phase, skills taught, wall seconds, frames per wall second),
        # so a timeout says how far the race got instead of a bare traceback
        w0 = pg.evaluate('[performance.now(), window.__race.state().t]')
        try:
            # b80d: the wait ends on what this check claims (every prompt shown, a skill remembered), not on the autopilot doing
            # both skills: that depended on the race's random seed (runner suite-b80d laptop: GRIP prompt shown, not done by t 50.9)
            pg.wait_for_function(f"(() => {{ const S = window.__tt, st = window.__race.state(); return st.phase === 'done' || st.t > {LIM} || ({' && '.join(f'S.seen.{k} > 0' for k in skills)} && st.taught.split(',').filter(Boolean).length >= 1); }})()", timeout=1500000, polling=2000); ended = True
        except Exception:
            ended = False
        S = pg.evaluate('window.__tt'); st = pg.evaluate('window.__race.state()'); w1 = pg.evaluate('performance.now()')
        frames = sum(S['seen'].values()); wall = (w1 - w0[0]) / 1000
        print(f"INFO {name}: wait ended={ended} race t {w0[1]:.1f} -> {st['t']:.1f} s, phase {st['phase']}, taught '{st['taught']}', wall {wall:.0f} s, race s per wall s {(st['t'] - w0[1]) / max(wall, 1e-3):.3f}, prompt frames {frames}", flush=True)
        check(f'{name}: the race reaches its end condition (done, t > {LIM:.0f} s, or every prompt shown and a skill remembered)', ended, f"race t {st['t']:.1f}, phase {st['phase']}, taught '{st['taught']}' after {wall:.0f} s")
        for k in skills: check(f'{name}: {k} prompt shown', S['seen'].get(k, 0) > 0, f"frames {S['seen']}, counts {st['teachCount']}")
        check(f'{name}: b62 no LEAP prompt', not S['seen'].get('leap'), str(S['seen']))
        rin = S['inT'] / S['inR'] if S['inR'] else 0; rout = S['outT'] / S['outR'] if S['outR'] else 0
        # b79t (owner 2026-12-16 07:53 "remove the slow motion for learning"): the race keeps its normal speed while a prompt is up
        check(f'{name}: race keeps normal speed while a prompt is up', S['inR'] > 0.5 and rout > 0 and 0.9 <= rin / rout <= 1.1, f'inside {rin:.2f}, outside {rout:.2f} race s per capped frame s')
        allt = ' '.join(t for v in S['texts'].values() for t in v)
        want, wrong = (('Tap', 'Hold GRIP'), ('SPACE', 'SHIFT', 'mouse')) if touch else (('Right-click', 'Hold left mouse'), ('Tap', 'Hold GRIP'))
        check(f"{name}: prompts name this device's controls", any(x in allt for x in want) and not any(x in allt for x in wrong), allt)
        if touch: check(f'{name}: the named button pulses', all(S['pulse'].get(k) for k in S['seen']), str(S['pulse']))
        taught = [x for x in st['taught'].split(',') if x]
        check(f'{name}: skills done are remembered', len(taught) >= 1, f"taught {taught}, done {st['teachDone']}")
        # reload without teach=1 forcing: a taught skill is not prompted again (auto would skip prompts, so force on but keep memory)
        pg.goto(URL + '&teach=keep'); pg.wait_for_function('window.__race', timeout=300000)
        check(f'{name}: memory survives a reload', pg.evaluate('window.__race.state().taught') == st['taught'], pg.evaluate('window.__race.state().taught') + ' vs ' + st['taught'])
        check(f'{name}: no page errors', not errs, '; '.join(errs)[:200])
        ctx.close()
    b.close()
for ok, msg in checks: print(('PASS ' if ok else 'FAIL ') + msg)
print(f"teach test: {'PASS' if all(c[0] for c in checks) else 'FAIL'} ({sum(c[0] for c in checks)} of {len(checks)})")
# b80d: the exit code carries the verdict (the suite reads it; before, FAIL lines exited 0 and only a timeout failed the list)
sys.exit(0 if all(c[0] for c in checks) else 1)
