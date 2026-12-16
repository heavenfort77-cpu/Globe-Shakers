# b79c gate (owner 2026-12-16 13:18 "there are time when i lost control of direction and grip"; answers: when the Kid
# tilts, holding both thumbs, random during laggy moments; Android phone; 13:41 "do check laptop for lost of control as
# well"). The player steers left and holds GRIP the whole time, through the Kid's tilts (and a Globe Shake), and every
# drawn frame the race's own read of the controls (__race.input()) is sampled:
#   phone 800x305 touch: two real touches (CDP), one dragged 45 px left on the steering pad, one held on GRIP;
#   laptop 1366x768 keyboard: Left arrow and S held down.
# Pass: the controls the race reads match what is held in every frame while the race runs and is not paused (steer to
# the left, grip on), through at least 2 tilts. Frames where they do not are listed with race time and Kid phase.
# --mutate: the same with a page script that drops the GRIP touch / key once mid-race: the check must see it.
# Server on 127.0.0.1:8765 from game/. Usage: python3 -I tests/control_hold_test.py [phone,laptop] [--mutate]
import sys, json
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; A = [a for a in sys.argv[1:] if a != '--mutate']
DEVICES = A[0].split(',') if A else ['phone', 'laptop']
URL = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&shake=12'
SAMPLER = """() => { const S = window.__ch = { n: 0, bad: [], tilts: 0, lastTilt: '', maxT: 0, noGrip: 0, why: {} }; const f = () => {
  const st = window.__race.state(), q = window.__race.input();
  if (st.phase === 'race' && !q.paused) { S.n++; S.maxT = st.t;
    const tp = window.__race.kid().shot ? 'tell' : ''; if (st.tilt !== S.lastTilt && st.tilt === 'tilt') S.tilts++; S.lastTilt = st.tilt;
    const ok = q.steer > 0.5 && q.grip; if (!ok && S.bad.length < 40) S.bad.push({ t: +st.t.toFixed(2), steer: +q.steer.toFixed(2), grip: q.grip, tilt: st.tilt, kid: tp, shake: st.shake }); else if (!ok) S.bad.push(null);
    // held but the kart is not gripping: count it by what it was doing (information: the sim's own rules decide)
    if (q.grip && !q.gripIn) { S.noGrip++; const w = q.hop ? 'ride' : q.air ? 'air' : st.shake ? 'shake' : st.tilt; S.why[w] = (S.why[w] || 0) + 1; } }
  requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
checks = []
def check(name, ok, detail): checks.append(ok); print(('PASS ' if ok else 'FAIL ') + name + ': ' + detail, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for dev in DEVICES:
        touch = dev == 'phone'
        ctx = b.new_context(viewport={'width': 800, 'height': 305} if touch else {'width': 1366, 'height': 768}, device_scale_factor=2.625 if touch else 1, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL, timeout=120000); pg.wait_for_function('window.__race && window.__race.input', timeout=300000, polling=500)
        cdp = ctx.new_cdp_session(pg)
        if touch:
            pad = pg.evaluate("(() => { const r = document.getElementById('steerPad').getBoundingClientRect(); return [r.left + r.width * 0.55, r.top + r.height * 0.6]; })()")
            gb = pg.evaluate("(() => { const r = document.getElementById('btnGrip').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
            P = lambda x: {'x': x[0], 'y': x[1], 'id': 0}
            G2 = {'x': gb[0], 'y': gb[1], 'id': 1}
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [P(pad)]})
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [P(pad), G2]})
            for dx in range(5, 50, 5): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [P((pad[0] - dx, pad[1])), G2]})
        else:
            pg.keyboard.down('ArrowLeft'); pg.keyboard.down('KeyS')
        pg.wait_for_function("window.__race.state().phase === 'race'", timeout=300000, polling=200)
        pg.evaluate(SAMPLER)
        if MUT:
            # the mutation: one dropped GRIP mid-race (touch released or key up, then held again 0.3 s of race time later)
            pg.wait_for_function('window.__race.state().t > 5', timeout=600000, polling=100)
            if touch: cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': [P((pad[0] - 45, pad[1]))]})
            else: pg.keyboard.up('KeyS')
            t0 = pg.evaluate('window.__race.state().t'); pg.wait_for_function(f'window.__race.state().t > {t0 + 0.3}', timeout=600000, polling=50)
            if touch: cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [P((pad[0] - 45, pad[1])), G2]})
            else: pg.keyboard.down('KeyS')
        # through at least 2 of the Kid's tilts and the Globe Shake at 12 s, by race time
        pg.wait_for_function('window.__ch.tilts >= 2 && window.__ch.maxT > 13', timeout=1200000, polling=500)
        S = pg.evaluate('window.__ch'); bad = [x for x in S['bad'] if x]
        name = f'{dev} ({"two touches: steer + GRIP" if touch else "keys: Left + S"})'
        if MUT: check(f'{name} mutation caught (one dropped GRIP is seen)', len(S['bad']) > 0, f"{len(S['bad'])} frames off of {S['n']}; first {json.dumps(bad[:3])}")
        else: check(f'{name}: controls held every frame through {S["tilts"]} tilts and a shake', S['n'] > 50 and not S['bad'] and S['tilts'] >= 2, f"{len(S['bad'])} frames off of {S['n']} sampled to race t {S['maxT']:.1f}; first {json.dumps(bad[:6])}")
        print(f"INFO {dev}: GRIP held but kart not gripping in {S['noGrip']} of {S['n']} frames, by state: {json.dumps(S['why'])}", flush=True)
        check(f'{dev}: no page errors', not errs, '; '.join(errs)[:200])
        ctx.close()
    b.close()
n = sum(checks)
print(f"control hold{' mutation' if MUT else ''}: {'PASS' if n == len(checks) else 'FAIL'} ({n} of {len(checks)})")
