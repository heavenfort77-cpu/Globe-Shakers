# Real-GPU frame-rate gate (owner rules 24-25): run on a GitHub macOS runner, never trusted on a software GPU.
# Measures, at 1920x1080, tier medium locked, real speed:
#   ref   : a blank three.js page (the runner's ceiling, same run)
#   shelf : the select scene idle on the shelf (bob, flakes), 6 s settle, 20 s timed
#   play  : a bot playing the select flow over and over (grabs, hops, camera moves), 6 s settle, 20 s timed
# Usage: python3 -I tests/perf_gpu.py <base url> <out.json> [--allow-software]
# Exit 1 on any FAIL line. Gates (owner): renderer is a real GPU; play and shelf mean fps >= 55 and >= 0.9 x ref;
# p95 frame <= 20 ms; worst frame <= 100 ms; draw calls < 500; triangles < 0.5M; memory counts flat.
import json, os, sys, time, urllib.request
from collections import defaultdict
T0 = time.time()
def log(msg): print(f'[{time.time() - T0:6.1f}s] {msg}', flush=True)
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1].rstrip('/'), sys.argv[2]
ALLOW_SOFT = '--allow-software' in sys.argv
# owner 2026-12-16 ~14:00 (run 77: capped 0 frames over 60 ms in 42 races, uncapped 16): the gate measures capped at the
# display rate like players (vsync on, frame limit on); PERF_UNCAPPED=1 measures uncapped for the stall hunt (information)
UNCAPPED = os.environ.get('PERF_UNCAPPED') == '1'
ARGS = (['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] + (['--disable-gpu-vsync', '--disable-frame-rate-limit'] if UNCAPPED else [])) if not ALLOW_SOFT else ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
SETTLE, TIMED = 6000, 20000
# race tracks measured on the real GPU: the heaviest by triangles (b50 headless counts) and the village
RACE_TRACKS = [t for t in os.environ.get('PERF_TRACKS', 'lny,village').split(',') if t]
# b79m (player report 2026-12-16: about 27 fps "mainly when the kid comes into view"): PERF_KID lists screen sizes as
# WxHxDPR, a trailing t = touch phone (e.g. 800x305x2.625t); for each size and each PERF_KID_TRACKS globe, one normal race
# (frames split by Kid in view or not) and one with kidhold=1 (Kid on screen all race). Numbers are INFO lines, not gated.
# b79k gate (owner 2026-12-16 08:45 "whenever kid appear the frame rate not to spike"): by default every run measures the
# Kid at phone, laptop-1080p and 1440p sizes on three globes; each split race is gated (Kid-in-view p95 <= 20 ms, worst
# frame of his first 0.5 s on screen <= 25 ms, calls and triangles of both passes in budget), and a size or globe on the
# required list that was not measured is a FAIL (a check that did not run is not a pass)
KID_REQUIRED_SIZES = ['1920x1080x1', '2560x1440x1', '800x305x2.625t']
KID_REQUIRED_TRACKS = ['workshop', 'village', 'lny']
KID_SIZES = [x for x in os.environ.get('PERF_KID', ','.join(KID_REQUIRED_SIZES)).split(',') if x]
KID_TRACKS = [t for t in os.environ.get('PERF_KID_TRACKS', ','.join(KID_REQUIRED_TRACKS)).split(',') if t]
KID_P95, KID_APPEAR = 20, 25
# b97c: every size also races through a whole Globe Shake (forced at race t 8, inside the bench window: natural ones come
# after about 36 s, so no run had ever measured one). Gated like a race; upMs proves karts really were on the ceiling
SHAKE_TRACKS = [t for t in os.environ.get('PERF_SHAKE_TRACKS', 'village,nye').split(',') if t]
# split gate (owner 2026-12-16 14:24 "it takes about an hour. even using git hub?"): PERF_PART picks what one job measures,
# so the workflow runs them as parallel Mac jobs and a merge job joins them (tests/perf_merge.py adds the coverage line).
# all (default, one job as before) | base (select shelf and play, races, ladders) | kid (Kid races, sizes from PERF_KID) | finish
PART = os.environ.get('PERF_PART', 'all')
DO_BASE, DO_KID, DO_FIN = PART in ('all', 'base'), PART in ('all', 'kid'), PART in ('all', 'finish')
# b51 measurement (env): PERF_REPEAT clean race benches per track (noise band inside one run, every one gated);
# PERF_PROFILE=1 adds one more race per track under the V8 sampling profiler (causes; its numbers are not gated);
# PERF_LADDER=1 adds controls: the reference scene again at the end (VM drift), and the village race with the select
# page left open in another window, as every run up to run 5 did (b51 found the select page was never closed).
# b77: PERF_HIDE_TRACK picks the globe the hide ladder races on (default village, as before)
HIDE_TRACK = os.environ.get('PERF_HIDE_TRACK', 'village')
REPEAT = int(os.environ.get('PERF_REPEAT', '1')); PROFILE = os.environ.get('PERF_PROFILE') == '1'; LADDER = os.environ.get('PERF_LADDER') == '1'
CAPS = """() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return {};
  return Object.fromEntries(['EXT_disjoint_timer_query_webgl2', 'KHR_parallel_shader_compile', 'WEBGL_debug_renderer_info'].map(e => [e, !!gl.getExtension(e)])); }"""

def summarize(prof, ms):
    # self and inclusive time per function from a V8 CPU profile; time per file; GC, idle and program shares
    nodes = {n['id']: n for n in prof['nodes']}; parent = {}
    for n in prof['nodes']:
        for c in n.get('children', []): parent[c] = n['id']
    def key(n):
        cf = n['callFrame']; f = cf['url'].rsplit('/', 1)[-1] or '-'
        return f"{cf['functionName'] or '(anon)'} {f}:{cf['lineNumber'] + 1}:{cf.get('columnNumber', 0) + 1}", f
    selfT, incT, fileT = defaultdict(float), defaultdict(float), defaultdict(float)
    smp, dts = prof['samples'], prof['timeDeltas']
    for i, sid in enumerate(smp):
        dt = (dts[i + 1] if i + 1 < len(dts) else 0) / 1000.0
        k, f = key(nodes[sid]); selfT[k] += dt; fileT[f if not k.startswith('(') else k.split(' ')[0]] += dt
        seen, cur = set(), sid
        while cur is not None:
            kk = key(nodes[cur])[0]
            if kk not in seen: seen.add(kk); incT[kk] += dt
            cur = parent.get(cur)
    tot = sum(selfT.values()) or 1
    top = lambda d, n: [[k, round(v, 1), round(100 * v / tot, 1)] for k, v in sorted(d.items(), key=lambda x: -x[1])[:n]]
    return {'sampled_ms': round(tot, 1), 'window_ms': ms, 'self': top(selfT, 25), 'inclusive': top({k: v for k, v in incT.items() if not k.startswith('(root)')}, 25), 'files': top(fileT, 12)}

RECORDER = """() => { const d = new Float64Array(20000); let n = 0, last = 0, on = false; window.__rec = { start() { n = 0; last = 0; on = true; },
  stop() { on = false; const a = Array.from(d.subarray(0, n)).sort((x, y) => x - y); const sum = a.reduce((s, v) => s + v, 0);
    return { frames: n, fps: n / (sum / 1000), p95: a[Math.floor(n * 0.95)] || 0, worst: a[n - 1] || 0, over100: a.filter(v => v > 100).length }; } };
  const f = (t) => { if (on && last) { if (n < d.length) d[n++] = t - last; } last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
GPU = """() => { const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return 'no webgl';
  const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }"""
BOT = """() => { const g = window.__game; window.__botOn = true; const step = () => { if (!window.__botOn) return;
  if (!g.busy) { if (g.stage === 'done') g.again(); else if (g.stage === 'track') { if (g.picks.cup.length >= 3) g.go(); else g.select((g.focus + 3) % 8); } else if (g.stage === 'driver' || g.stage === 'vehicle') g.select(g.focus); }
  setTimeout(step, 120); }; step(); }"""

res, fails = {}, []
# b78 (owner 2026-12-15 22:33 "how many time and you cant find it"): PERF_TRACE=1 records a Chrome trace of each race bench
# (from race time 4 s to the end of the timed window) and prints, for every main-thread task over TRACE_MS, what ran inside it
# by self time (GC, script functions, layout, GPU waits, shader compiles) and the 0.3 s around it is kept in the results.
TRACE = os.environ.get('PERF_TRACE') == '1'; TRACE_MS = float(os.environ.get('PERF_TRACE_MS', '80'))
# run 71: the full set made ~10 min of processing per race (4 races in 50 min): lighter set, parsed only when needed
TRACE_CATS = ['toplevel', 'devtools.timeline', 'disabled-by-default-v8.gc', 'v8.execute', 'gpu']
def trace_long_tasks(buf):
    ev = json.loads(buf)
    ev = ev['traceEvents'] if isinstance(ev, dict) else ev
    names = {(e.get('pid'), e.get('tid')): e['args']['name'] for e in ev if e.get('ph') == 'M' and e.get('name') == 'thread_name'}
    mains = {k for k, v in names.items() if v == 'CrRendererMain'}
    out = []
    for key in mains:
        xs = sorted((e for e in ev if (e.get('pid'), e.get('tid')) == key and e.get('ph') == 'X' and 'dur' in e), key=lambda e: (e['ts'], -e['dur']))
        tasks = [e for e in xs if e['name'] in ('RunTask', 'ThreadControllerImpl::RunTask', 'ThreadPool_RunTask') and e['dur'] >= TRACE_MS * 1000]
        done = []
        for tk in tasks:
            a, z = tk['ts'], tk['ts'] + tk['dur']
            # a task nested in one already listed (RunTask inside ThreadControllerImpl::RunTask) is the same frame
            if any(a >= d0 and z <= d1 for d0, d1 in done): continue
            done.append((a, z)); inner = [e for e in xs if a <= e['ts'] and e['ts'] + e['dur'] <= z and e is not tk]
            # self time per label: an event's time minus its direct children's (stack by start and end)
            selfs = defaultdict(float); stack = []
            def label(e):
                d = (e.get('args') or {}).get('data') or {}
                if e['name'] in ('FunctionCall', 'v8.callFunction') and (d.get('functionName') or d.get('url')): return f"{e['name']} {d.get('functionName', '')} {str(d.get('url', '')).rsplit('/', 1)[-1]}:{d.get('lineNumber', '')}"
                return e['name']
            for e in inner:
                while stack and stack[-1][1] <= e['ts']: stack.pop()
                if stack: selfs[stack[-1][0]] -= e['dur']
                lab = label(e); selfs[lab] += e['dur']; stack.append((lab, e['ts'] + e['dur']))
            top = sorted(selfs.items(), key=lambda kv: -kv[1])[:10]
            gpu = [e['name'] for e in ev if e.get('ph') == 'X' and a <= e.get('ts', 0) <= z and e.get('pid') != key[0] and e.get('dur', 0) >= 20000]
            out.append({'ms': round(tk['dur'] / 1000, 1), 'top': [[k, round(v / 1000, 1)] for k, v in top], 'otherProcLong': sorted(set(gpu))[:8],
                        'window': [e for e in ev if e.get('pid') == key[0] and a - 300000 <= e.get('ts', 0) <= z + 300000 and e.get('ph') in ('X', 'B', 'E', 'i', 'I')][:4000]})
    return out
def gate(name, ok, detail):
    res.setdefault('gates', []).append({'gate': name, 'pass': bool(ok), 'detail': detail})
    if not ok: fails.append(f'FAIL {name}: {detail}')

with sync_playwright() as p:
    # headed on the Mac runner so Chromium draws on the real GPU; software runs stay headless
    b = p.chromium.launch(args=ARGS, headless=ALLOW_SOFT, **({'executable_path': '/usr/bin/google-chrome'} if ALLOW_SOFT else {}))
    # b50 run 2 (5b3cf0e): goto of ref.html timed out after 30 s with no other output; cause not known. This run logs each
    # step with its time, checks the server first, waits for DOM ready (not every resource) and gives pages 120 s.
    for i in range(30):
        try: urllib.request.urlopen(BASE + '/tests/ref.html', timeout=5).read(); log('server answers'); break
        except Exception as e: log(f'server not ready: {e}'); time.sleep(1)
    log('browser launched: ' + b.version)
    pg = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
    pg.set_default_timeout(120000); pg.set_default_navigation_timeout(120000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: log('console ' + m.type + ': ' + m.text[:200]) if m.type in ('error', 'warning') else None)
    pg.on('requestfailed', lambda r: log('request failed: ' + r.url + ' ' + str(r.failure)))
    pg.goto(BASE + '/tests/ref.html', wait_until='domcontentloaded'); log('ref.html DOM ready')
    res['gpu'] = pg.evaluate(GPU); log('GPU: ' + res['gpu'])
    soft = any(k in res['gpu'] for k in ('SwiftShader', 'llvmpipe', 'Software'))
    gate('real GPU', ALLOW_SOFT or not soft, res['gpu'])
    res['caps'] = pg.evaluate(CAPS); log('caps: ' + json.dumps(res['caps']))

    # reference scene: the runner's ceiling in this same run
    pg.wait_for_function('window.__ready', timeout=120000); log('ref ready'); pg.evaluate(RECORDER); pg.wait_for_timeout(SETTLE)
    pg.evaluate('window.__rec.start()'); pg.wait_for_timeout(TIMED); res['ref'] = pg.evaluate('window.__rec.stop()'); log('ref measured: ' + json.dumps(res['ref']))

    if DO_BASE:
        pg.goto(BASE + '/index.html?skipintro=1&norace=1&tier=medium', wait_until='domcontentloaded'); pg.wait_for_function('window.__game && window.__game.ready', timeout=180000); log('select scene ready')
        pg.evaluate(RECORDER)
        for scene in ('shelf', 'play'):
            m0 = pg.evaluate('window.__game.info()')
            if scene == 'play': pg.evaluate(BOT)
            pg.wait_for_timeout(SETTLE); pg.evaluate('window.__rec.start()')
            peak = pg.evaluate("""(ms) => new Promise(r => { const pk = {calls: 0, tris: 0}, end = performance.now() + ms;
              const f = () => { const i = window.__game.info(); pk.calls = Math.max(pk.calls, i.calls); pk.tris = Math.max(pk.tris, i.tris);
              if (performance.now() < end) requestAnimationFrame(f); else r(pk); }; f(); })""", TIMED)
            r = pg.evaluate('window.__rec.stop()'); r.update(peak); m1 = pg.evaluate('window.__game.info()')
            r['memory'] = [m0['geometries'], m1['geometries'], m0['textures'], m1['textures'], m0['programs'], m1['programs']]
            res[scene] = r; log(scene + ' measured: ' + json.dumps(r))
            ref = res['ref']['fps']
            gate(f'{scene} fps >= 55 and >= 0.9 x ref', r['fps'] >= 55 and r['fps'] >= 0.9 * ref, f"{r['fps']:.1f} fps (ref {ref:.1f})")
            gate(f'{scene} p95 <= 20 ms', r['p95'] <= 20, f"{r['p95']:.1f} ms")
            gate(f'{scene} worst <= 100 ms', r['worst'] <= 100, f"{r['worst']:.1f} ms, {r['over100']} frames over 100 ms")
            gate(f'{scene} calls < 500, tris < 0.5M', r['calls'] < 500 and r['tris'] < 500000, f"{r['calls']} calls, {r['tris']} tris")
            if scene == 'play': gate('memory flat over play', m0['geometries'] == m1['geometries'] and m0['textures'] == m1['textures'], str(r['memory']))
        pg.evaluate('window.__botOn = false')
        res['tier'] = pg.evaluate('window.__game.tier'); res['errors'] = errs + pg.evaluate('window.__game.errors')
        gate('no page errors, tier stayed medium', not res['errors'] and res['tier'] == 'medium', f"tier {res['tier']}; {'; '.join(res['errors'])[:200]}")
        pg.screenshot(path=OUT.replace('.json', '.png'))
    # b51: close the select page before the races (it kept animating in its own window through every race bench up to run 5)
    pg.close()
    def race_bench(t, tag, prof=False, extra='', w=1920, h=1080, dpr=1, touch=False):
        rp = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch); rerr = []; rp.on('pageerror', lambda e: rerr.append(str(e)))
        rp.on('console', lambda m: log('race console ' + m.type + ': ' + m.text[:200]) if m.type in ('error', 'warning') else None)
        try:
            rp.goto(BASE + f'/race.html?track={t}&bench=1{extra}', wait_until='domcontentloaded', timeout=120000); log(f'race {t} {tag} DOM ready')
            rp.wait_for_function('window.__race', timeout=180000); log(f'race {t} {tag} loaded')
            if tag.endswith('_shake'): rp.evaluate("() => { window.__up = 0; setInterval(() => { if (!window.__race.bench() && window.__race.ceiling().ny < -0.5) window.__up += 100; }, 100); }")
            if prof:
                cdp = rp.context.new_cdp_session(rp); cdp.send('Profiler.enable'); cdp.send('Profiler.setSamplingInterval', {'interval': 250})
                rp.wait_for_function("window.__race.state().phase === 'race' && window.__race.state().t >= 6", timeout=240000, polling=50)
                cdp.send('Profiler.start'); rp.wait_for_timeout(TIMED); pr = cdp.send('Profiler.stop')['profile']
                pk = 'profile_' + t + ('' if tag == 'profiled' else '_' + tag); res[pk] = summarize(pr, TIMED); log(f'race {t} {tag} profile: ' + json.dumps(res[pk]['files']))
            if TRACE and not prof:
                rp.wait_for_function("window.__race.state().phase === 'race' && window.__race.state().t >= 4", timeout=240000, polling=50)
                b.start_tracing(page=rp, categories=TRACE_CATS)
            rp.wait_for_function('window.__race.bench()', timeout=240000)
            if TRACE and not prof:
                # parsed only when this race had a frame over TRACE_MS (a trace is tens of MB); its size is logged either way
                buf = b.stop_tracing(); worst = rp.evaluate('window.__race.bench().worst')
                lt = trace_long_tasks(buf) if worst >= TRACE_MS else []; res.setdefault('trace', {})[f'{t}_{tag}'] = lt
                log(f'race {t} {tag} trace: {len(buf) / 1e6:.0f} MB, worst frame {worst} ms, {len(lt)} main-thread tasks >= {TRACE_MS:.0f} ms' + ('' if worst >= TRACE_MS else ' (not parsed)'))
                for x in lt: log(f"  task {x['ms']} ms: " + '; '.join(f'{k} {v}' for k, v in x['top']) + (f" | other processes: {', '.join(x['otherProcLong'])}" if x['otherProcLong'] else ''))
        except Exception as e:
            gate(f'race {t} {tag} bench finished', False, str(e).split(chr(10))[0][:200]); rp.screenshot(path=OUT.replace('.json', f'_race_{t}_fail.png')); rp.close(); return None
        r = rp.evaluate('window.__race.bench()'); r['errors'] = rerr; r['upMs'] = rp.evaluate('window.__up || 0'); log(f'race {t} {tag} measured: ' + json.dumps({k: v for k, v in r.items() if k != 'long'}))
        if tag == 'r1': rp.screenshot(path=OUT.replace('.json', f'_race_{t}.png'))
        rp.close(); return r
    for t in (RACE_TRACKS if DO_BASE else []):
        for i in range(REPEAT):
            tag = f'r{i + 1}'; r = race_bench(t, tag)
            if r is None: continue
            res['race_' + t + ('' if i == 0 else '_' + tag)] = r; ref = res['ref']['fps']; nm = f'race {t}' + ('' if i == 0 else ' ' + tag)
            gate(f'{nm} fps >= 55 and >= 0.9 x ref', r['fps'] >= 55 and r['fps'] >= 0.9 * ref, f"{r['fps']:.1f} fps (ref {ref:.1f})")
            gate(f'{nm} p95 <= 20 ms', r['p95'] <= 20, f"{r['p95']:.1f} ms")
            gate(f'{nm} worst <= 100 ms', r['worst'] <= 100, f"{r['worst']:.1f} ms, {r['over100']} frames over 100 ms")
            gate(f'{nm} calls < 500, tris < 0.5M', r['calls'] < 500 and r['triangles'] < 500000, f"{r['calls']} calls, {r['triangles']} tris")
            gate(f'{nm} memory flat, no page errors', r['geometriesStart'] == r['geometriesEnd'] and not r['errors'], f"geometries {r['geometriesStart']} -> {r['geometriesEnd']}; {'; '.join(r['errors'])[:160]}")
        if PROFILE:
            r = race_bench(t, 'profiled', prof=True)
            if r: res['race_' + t + '_profiled'] = r
        # b81 (measurement only): PERF_SFX_CONTROL=1 races the same globe again with every speed-feel part off (speedfx=0) in
        # this job, so the cost of b81 is read against a same-job control. Info line, not gated (the race lines above gate b81)
        if os.environ.get('PERF_SFX_CONTROL') == '1':
            # b82m: PERF_SFX_CONTROL_Q sets the control's query (default speedfx=0; b82 uses tiltfx=0)
            c = race_bench(t, 'sfx-off', extra=os.environ.get('PERF_SFX_CONTROL_Q', '&speedfx=0'))
            if c:
                res['race_' + t + '_sfxoff'] = c; on = res.get('race_' + t) or {}
                log(f"SFX {t}: on fps {on.get('fps', 0):.1f} p95 {on.get('p95', 0):.1f} worst {on.get('worst', 0):.1f} cpuP95 {on.get('cpuP95', 0)} gpuP50 {on.get('gpuP50', 0)} calls {on.get('calls', 0)} / off fps {c['fps']:.1f} p95 {c['p95']:.1f} worst {c['worst']:.1f} cpuP95 {c.get('cpuP95', 0)} gpuP50 {c.get('gpuP50', 0)} calls {c['calls']}")
    for sz in (KID_SIZES if DO_KID else []):
        touch = sz.endswith('t'); w, h, dpr = sz.rstrip('t').split('x'); w, h, dpr = int(w), int(h), float(dpr)
        for t in KID_TRACKS:
            for hold in ((0, 1) if os.environ.get('PERF_KID_HOLD', '0') == '1' else (0,)):
                tag = f"kid_{sz}_{'hold' if hold else 'split'}"; r = race_bench(t, tag, extra='&kidhold=1' if hold else '', w=w, h=h, dpr=dpr, touch=touch)
                if r is None: continue
                res[f'kidrace_{t}_{tag}'] = r
                if not hold:
                    kq, ap = r.get('kid') or {}, r.get('kidAppear') or {}
                    gate(f'Kid {t} {sz} in-view p95 <= {KID_P95} ms', kq.get('frames', 0) >= 30 and kq['p95'] <= KID_P95, f"{kq.get('p95')} ms over {kq.get('frames', 0)} Kid frames (no-Kid p95 {(r.get('noKid') or {}).get('p95')})")
                    gate(f'Kid {t} {sz} appears without a spike (worst of first 0.5 s <= {KID_APPEAR} ms)', ap.get('n', 0) >= 1 and ap['worst'] <= KID_APPEAR, f"worst {ap.get('worst')} ms over {ap.get('n', 0)} appearances")
                    gate(f'Kid {t} {sz} calls < 500, tris < 0.5M', r['calls'] < 500 and r['triangles'] < 500000, f"{r['calls']} calls, {r['triangles']} tris")
        for t in list(SHAKE_TRACKS)[::-1]:
            tag = f'kid_{sz}_shake'; r = race_bench(t, tag, extra='&shake=8', w=w, h=h, dpr=dpr, touch=touch)
            if r is None: continue
            res[f'shakerace_{t}_{sz}'] = r
            gate(f'Shake {t} {sz} measured upside down for 3 s or more', r['upMs'] >= 3000, f"{r['upMs']} ms")
            gate(f'Shake {t} {sz} fps >= 55, p95 <= 20 ms', r['fps'] >= 55 and r['p95'] <= 20, f"{r['fps']:.1f} fps, p95 {r['p95']:.1f} ms, GPU p50 {r.get('gpuP50')}")
            gate(f'Shake {t} {sz} worst <= 100 ms', r['worst'] <= 100, f"{r['worst']:.1f} ms")
            gate(f'Shake {t} {sz} calls < 500, tris < 0.5M, memory flat, no errors', r['calls'] < 500 and r['triangles'] < 500000 and r['geometriesStart'] == r['geometriesEnd'] and not r['errors'], f"{r['calls']} calls, {r['triangles']} tris, geometries {r['geometriesStart']} -> {r['geometriesEnd']}; {'; '.join(r['errors'])[:160]}")
        # b79m4: PERF_KID_SPLIT_HIDE (e.g. kidall,kidkeep): split races (he comes and goes) with that switch, every globe
        for hp in [x for x in os.environ.get('PERF_KID_SPLIT_HIDE', '').split(',') if x]:
            for t in KID_TRACKS:
                tag = f'kid_{sz}_split-{hp}'; r = race_bench(t, tag, extra=f'&hide={hp}', w=w, h=h, dpr=dpr, touch=touch)
                if r: res[f'kidrace_{t}_{tag}'] = r
        # b79m3: PERF_KID_PROFILE=1 adds one kidhold race under the V8 sampling profiler at this size on the first globe
        if os.environ.get('PERF_KID_PROFILE') == '1':
            r = race_bench(KID_TRACKS[0], f'kid_{sz}_profiled', prof=True, extra='&kidhold=1', w=w, h=h, dpr=dpr, touch=touch)
            if r: res[f'kidrace_{KID_TRACKS[0]}_kid_{sz}_profiled'] = r
        # b79m: with PERF_KID_HIDE (e.g. kidfuzz,kideye), one kidhold race per part hidden, at this size on the first globe
        for hp in [x for x in os.environ.get('PERF_KID_HIDE', '').split(',') if x]:
            t = KID_TRACKS[0]; tag = f'kid_{sz}_hide-{hp}'; r = race_bench(t, tag, extra=f'&kidhold=1&hide={hp}', w=w, h=h, dpr=dpr, touch=touch)
            if r: res[f'kidrace_{t}_{tag}'] = r
    # b69 finish banner (owner 2026-12-14 09:42): frames from 1 s before the banner to 4 s after it, in a cup race played to the
    # end by the autopilot (fast=1: one race step per drawn frame). Every frame over 50 ms is listed with its time from the
    # banner. b69c: the banner's first paint and its blur effects cost 160-420 ms frames in 2 of 5 cold runs (perf-b69b
    # probes 2-5), so it is measured in this browser and in FIN_COLD fresh browsers, every run gated. Env PERF_FIN_LADDER=1
    # adds the controls (no banner; banner without the prefetch), each in a fresh browser.
    FIN_COLD = int(os.environ.get('PERF_FIN_COLD', '4'))
    def finish_run(tag, extra, br):
        fp = br.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1); ferr = []; fp.on('pageerror', lambda e: ferr.append(str(e)))
        fp.add_init_script("window.__fd = []; window.__resAt = -1; (() => { let l = 0; const f = (t) => { if (l) window.__fd.push([t, t - l]); l = t; if (window.__resAt < 0 && window.__race && window.__race.motion && window.__race.motion().resultsOpen) window.__resAt = t; requestAnimationFrame(f); }; requestAnimationFrame(f); })();")
        fp.goto(BASE + '/race.html?cup=village,ice,lny&n=0&driver=santa&vehicle=sleigh&auto=1&fast=1&hints=0&teach=0&tier=medium' + extra, wait_until='domcontentloaded', timeout=120000)
        fp.wait_for_function('window.__race && window.__race.motion && window.__race.motion().finUp', timeout=400000, polling=50)
        at = fp.evaluate('performance.now() - window.__race.motion().finFor * 1000')
        fp.wait_for_function(f'performance.now() > {at} + 4200', timeout=60000, polling=100)
        fr = fp.evaluate(f"""(() => {{ const at = {at}; const w = window.__fd.filter((x) => x[0] >= at - 1000 && x[0] <= at + 4000), d = w.map((x) => x[1]).sort((a, b) => a - b);
            return {{ frames: d.length, p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d[d.length - 1].toFixed(1), over100: d.filter((x) => x > 100).length,
              long: window.__fd.filter((x) => x[1] > 50 && x[0] >= at - 20000).map((x) => [Math.round(x[0] - at), +x[1].toFixed(1)]), prefetch: window.__finPrefetch || null, warm: window.__finWarm }}; }})()""")
        res['finish_' + tag] = fr; log(f'finish {tag} measured: ' + json.dumps(fr)); fp.screenshot(path=OUT.replace('.json', f'_finish_{tag}.png')); fp.close(); return fr, ferr
    def finish_gate(tag, fr, ferr):
        gate(f'finish banner {tag} p95 <= 20 ms', fr['p95'] <= 20, f"{fr['p95']} ms over {fr['frames']} frames (1 s before to 4 s after)")
        gate(f'finish banner {tag} worst <= 100 ms, warm-up ran, no page errors', fr['worst'] <= 100 and fr['warm'] == 3 and not ferr, f"{fr['worst']} ms, {fr['over100']} over 100 ms, warm-up frames {fr['warm']}; long frames [ms from banner, ms]: {[x for x in fr['long'] if x[0] >= -1000]}; {'; '.join(ferr)[:160]}")
    launch = lambda: p.chromium.launch(args=ARGS, headless=ALLOW_SOFT, **({'executable_path': '/usr/bin/google-chrome'} if ALLOW_SOFT else {}))
    if DO_FIN:
        try:
            finish_gate('this browser', *finish_run('banner', '', b))
            for i in range(FIN_COLD):
                bc = launch(); finish_gate(f'cold {i + 1}', *finish_run(f'cold_{i + 1}', '', bc)); bc.close()
            if os.environ.get('PERF_FIN_LADDER'):
                for tag, extra in (('nobanner', '&finbanner=0'), ('noprefetch', '&finprefetch=0')):
                    bc = launch(); finish_run(tag, extra, bc); bc.close()
        except Exception as e:
            gate('finish banner measured', False, str(e).split(chr(10))[0][:200])
    # b51 GPU ladder (env PERF_HIDE_LADDER=part,...): the village race with one part hidden at a time, GPU time per
    # frame by timer query; 'none' first as the same-session baseline. Info only, not gated.
    for part in (['none'] + os.environ['PERF_HIDE_LADDER'].split(',')) if os.environ.get('PERF_HIDE_LADDER') and DO_BASE else []:
        r = race_bench(HIDE_TRACK, 'hide-' + part, extra='' if part == 'none' else '&hide=' + part)
        if r: res['hide_' + part] = r
    miss = [f'{t} {sz}' for sz in KID_REQUIRED_SIZES for t in KID_REQUIRED_TRACKS if f'kidrace_{t}_kid_{sz}_split' not in res]
    if PART == 'all': gate('Kid coverage: every required size and globe measured', not miss, 'missing: ' + ', '.join(miss) if miss else f'{len(KID_REQUIRED_SIZES) * len(KID_REQUIRED_TRACKS)} of {len(KID_REQUIRED_SIZES) * len(KID_REQUIRED_TRACKS)}')
    if LADDER and DO_BASE:
        # control 1: the select page open and idle in another window during a village race (the old arrangement)
        sp = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1); sp.goto(BASE + '/index.html?skipintro=1&norace=1&tier=medium', wait_until='domcontentloaded')
        sp.wait_for_function('window.__game && window.__game.ready', timeout=180000); log('ladder: select page open')
        r = race_bench('village', 'with-select-open')
        if r: res['ladder_village_select_open'] = r
        sp.close()
        # control 2: the reference scene again at the end (did the VM slow down during the job?)
        rp = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1); rp.goto(BASE + '/tests/ref.html', wait_until='domcontentloaded')
        rp.wait_for_function('window.__ready', timeout=120000); rp.evaluate(RECORDER); rp.wait_for_timeout(SETTLE)
        rp.evaluate('window.__rec.start()'); rp.wait_for_timeout(TIMED); res['ref_end'] = rp.evaluate('window.__rec.stop()'); log('ref end: ' + json.dumps(res['ref_end'])); rp.close()
    b.close()

json.dump(res, open(OUT, 'w'), indent=1)
for g in res['gates']: print(('PASS ' if g['pass'] else 'FAIL ') + g['gate'] + ': ' + g['detail'])
for k, r in res.items():
    if k.startswith(('race_', 'hide_', 'ladder_')) and isinstance(r, dict): print(f"INFO {k}: fps {r['fps']}, p95 {r['p95']}, worst {r['worst']}, cpu p95 {r.get('cpuP95')}, gpu p50 {r.get('gpuP50', '-')} p95 {r.get('gpuP95', '-')} ({r.get('gpuFrames', '-')} frames), calls {r['calls']}, tris {r['triangles']}")
for k, r in res.items():
    if k.startswith('kidrace_') and isinstance(r, dict):
        for part in ('kid', 'noKid'):
            q = r.get(part) or {}
            print(f"KID {k} {part}: {q.get('frames')} frames, fps {q.get('fps')}, p50 {q.get('p50')}, p95 {q.get('p95')}, worst {q.get('worst')}, cpu p50 {q.get('cpuP50')} p95 {q.get('cpuP95')}, gpu p50 {q.get('gpuP50')} p95 {q.get('gpuP95')} ({q.get('gpuFrames')} gpu frames)")
        for sn, sv in (r.get('sections') or {}).items(): print(f"KIDSEC {k} {sn}: kid mean {sv['kidMean']} max {sv['kidMax']} | noKid mean {sv['noKidMean']} max {sv['noKidMax']}")
        print(f"KID {k} all: calls {r['calls']}, tris {r['triangles']}, screen {r['screen']}, pixelRatio {r['pixelRatio']}, worst {r['worst']}, gpu {r['gpu'][:60]}")
print(f"perf gate: {sum(g['pass'] for g in res['gates'])} of {len(res['gates'])} pass")
sys.exit(1 if fails else 0)
