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
ARGS = ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-vsync', '--disable-frame-rate-limit'] if not ALLOW_SOFT else ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
SETTLE, TIMED = 6000, 20000
# race tracks measured on the real GPU: the heaviest by triangles (b50 headless counts) and the village
RACE_TRACKS = os.environ.get('PERF_TRACKS', 'lny,village').split(',')
# b51 measurement (env): PERF_REPEAT clean race benches per track (noise band inside one run, every one gated);
# PERF_PROFILE=1 adds one more race per track under the V8 sampling profiler (causes; its numbers are not gated);
# PERF_LADDER=1 adds controls: the reference scene again at the end (VM drift), and the village race with the select
# page left open in another window, as every run up to run 5 did (b51 found the select page was never closed).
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
        return f"{cf['functionName'] or '(anon)'} {f}:{cf['lineNumber'] + 1}", f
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
    def race_bench(t, tag, prof=False, extra=''):
        rp = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1); rerr = []; rp.on('pageerror', lambda e: rerr.append(str(e)))
        rp.on('console', lambda m: log('race console ' + m.type + ': ' + m.text[:200]) if m.type in ('error', 'warning') else None)
        try:
            rp.goto(BASE + f'/race.html?track={t}&bench=1{extra}', wait_until='domcontentloaded', timeout=120000); log(f'race {t} {tag} DOM ready')
            rp.wait_for_function('window.__race', timeout=180000); log(f'race {t} {tag} loaded')
            if prof:
                cdp = rp.context.new_cdp_session(rp); cdp.send('Profiler.enable'); cdp.send('Profiler.setSamplingInterval', {'interval': 250})
                rp.wait_for_function("window.__race.state().phase === 'race' && window.__race.state().t >= 6", timeout=240000, polling=50)
                cdp.send('Profiler.start'); rp.wait_for_timeout(TIMED); pr = cdp.send('Profiler.stop')['profile']
                res['profile_' + t] = summarize(pr, TIMED); log(f'race {t} profile: ' + json.dumps(res['profile_' + t]['files']))
            rp.wait_for_function('window.__race.bench()', timeout=240000)
        except Exception as e:
            gate(f'race {t} {tag} bench finished', False, str(e).split(chr(10))[0][:200]); rp.screenshot(path=OUT.replace('.json', f'_race_{t}_fail.png')); rp.close(); return None
        r = rp.evaluate('window.__race.bench()'); r['errors'] = rerr; log(f'race {t} {tag} measured: ' + json.dumps({k: v for k, v in r.items() if k != 'long'}))
        if tag == 'r1': rp.screenshot(path=OUT.replace('.json', f'_race_{t}.png'))
        rp.close(); return r
    for t in RACE_TRACKS:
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
    # b69 finish banner (owner 2026-12-14 09:42): frames from 1 s before the banner to 4 s after it, in a cup race played to the
    # end by the autopilot (fast=1: one race step per drawn frame). b69b: every frame over 50 ms is listed with its time from
    # the banner and the results card; the last lap to 4 s after the banner is CPU-profiled; env PERF_FIN_LADDER=1 adds the
    # controls (banner off; banner on, prefetch off) in the same job
    def finish_run(tag, extra, prof):
        fp = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1); ferr = []; fp.on('pageerror', lambda e: ferr.append(str(e)))
        fp.add_init_script("window.__fd = []; window.__resAt = -1; (() => { let l = 0; const f = (t) => { if (l) window.__fd.push([t, t - l]); l = t; if (window.__resAt < 0 && window.__race && window.__race.motion && window.__race.motion().resultsOpen) window.__resAt = t; requestAnimationFrame(f); }; requestAnimationFrame(f); })();")
        fp.goto(BASE + '/race.html?cup=village,ice,lny&n=0&driver=santa&vehicle=sleigh&auto=1&fast=1&hints=0&teach=0&tier=medium' + extra, wait_until='domcontentloaded', timeout=120000)
        fp.wait_for_function('window.__race && window.__race.motion && window.__race.motion().plap >= 2', timeout=400000, polling=200)
        if prof: cdp = fp.context.new_cdp_session(fp); cdp.send('Profiler.enable'); cdp.send('Profiler.setSamplingInterval', {'interval': 500}); cdp.send('Profiler.start')
        tr = tag.startswith('trace')
        if tr:
            fp.wait_for_function('window.__race.motion().finUp', timeout=400000, polling=20)
            b.start_tracing(page=fp, categories=['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'v8', 'gpu', 'cc', 'viz', 'blink', 'loading'])
            t_on = fp.evaluate('window.__race.motion().finFor')
        fp.wait_for_function('window.__race.motion().finFor >= 4 || (window.__race.motion().resultsOpen && window.__race.state().finished > 0 && window.__resAt > 0 && performance.now() - window.__resAt > 3000)', timeout=400000, polling=200)
        if prof:
            pr = cdp.send('Profiler.stop')['profile']; res['profile_finish_' + tag] = summarize(pr, 40000); log(f'finish {tag} profile: ' + json.dumps(res['profile_finish_' + tag]['files']))
        if tr:
            raw = b.stop_tracing(); ev = json.loads(raw)['traceEvents']
            names = {}
            for e in ev:
                if e.get('ph') == 'M' and e.get('name') == 'thread_name': names[(e['pid'], e['tid'])] = e['args']['name']
            t0 = min(e['ts'] for e in ev if e.get('ts')); longs = []
            for e in ev:
                if e.get('ph') == 'X' and e.get('dur', 0) > 40000:
                    th = names.get((e.get('pid'), e.get('tid')), '?')
                    longs.append([round((e['ts'] - t0) / 1000 + t_on * 1000), round(e['dur'] / 1000, 1), th, e.get('name'), json.dumps(e.get('args', {}))[:160]])
            longs.sort(key=lambda x: (x[0], -x[1])); res['trace_' + tag] = longs[:80]
            log(f'finish {tag} trace (ms from banner, ms, thread, event): ' + json.dumps(longs[:60]))
        fr = fp.evaluate("""(() => { const m = window.__race.motion(); const at = m.finFor >= 0 ? performance.now() - m.finFor * 1000 : (window.__finHome || window.__resAt - 3500);
            const w = window.__fd.filter((x) => x[0] >= at - 1000 && x[0] <= at + 4000), d = w.map((x) => x[1]).sort((a, b) => a - b);
            return { frames: d.length, p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d[d.length - 1].toFixed(1), over100: d.filter((x) => x > 100).length,
              long: window.__fd.filter((x) => x[1] > 50 && x[0] >= at - 20000).map((x) => [Math.round(x[0] - at), +x[1].toFixed(1)]), resultsAfterBanner: window.__resAt > 0 ? Math.round(window.__resAt - at) : null, prefetch: window.__finPrefetch || null, warm: window.__finWarm }; })()""")
        res['finish_' + tag] = fr; log(f'finish {tag} measured: ' + json.dumps(fr)); fp.screenshot(path=OUT.replace('.json', f'_finish_{tag}.png')); fp.close(); return fr, ferr
    try:
        fr, ferr = finish_run('banner', '', PROFILE)
        gate('finish banner p95 <= 20 ms', fr['p95'] <= 20, f"{fr['p95']} ms over {fr['frames']} frames (1 s before to 4 s after)")
        gate('finish banner worst <= 100 ms, no page errors', fr['worst'] <= 100 and not ferr, f"{fr['worst']} ms, {fr['over100']} over 100 ms; long frames [ms from banner, ms]: {fr['long']}; {'; '.join(ferr)[:160]}")
        if os.environ.get('PERF_FIN_LADDER'):
            # b69b: each control in a fresh browser (cold HTTP and GPU caches), so every run is a first finish
            launch = lambda: p.chromium.launch(args=ARGS, headless=ALLOW_SOFT, **({'executable_path': '/usr/bin/google-chrome'} if ALLOW_SOFT else {}))
            b0 = b
            for tag, extra in (('trace1', '&finprefetch=0'), ('trace2', '&finprefetch=0'), ('trace3', '&finprefetch=0'), ('trace4', '&finprefetch=0')):
                b = launch(); finish_run(tag, extra, False); b.close()
            b = b0
    except Exception as e:
        gate('finish banner measured', False, str(e).split(chr(10))[0][:200])
    # b51 GPU ladder (env PERF_HIDE_LADDER=part,...): the village race with one part hidden at a time, GPU time per
    # frame by timer query; 'none' first as the same-session baseline. Info only, not gated.
    for part in (['none'] + os.environ['PERF_HIDE_LADDER'].split(',')) if os.environ.get('PERF_HIDE_LADDER') else []:
        r = race_bench('village', 'hide-' + part, extra='' if part == 'none' else '&hide=' + part)
        if r: res['hide_' + part] = r
    if LADDER:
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
print(f"perf gate: {sum(g['pass'] for g in res['gates'])} of {len(res['gates'])} pass")
sys.exit(1 if fails else 0)
