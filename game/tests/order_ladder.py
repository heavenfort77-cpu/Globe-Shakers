# b123 measurement only (2026-12-26): in four speed runs the LAST Shake race of a browser went over 100 ms in 6 of 11 and the one
# before it in 0 of 11, whichever globe it was. Which of these is it: the race's place in the browser, the game, or the machine?
#   N New Year's race with a Globe Shake (the gate's own page), V Village with a Shake, W workshop, L lny, R the plain three.js scene
#   arm A one browser: N W V L N R     arm B one browser: R W V L R N     arm C a fresh browser for every page: N R N R N R
# Decision, set before the data (share of 20 s windows with a frame over 100 ms):
#   N late (A5, B6) high, N early (A1) and N fresh (C) low, R late (A6, B5) low  -> the game leaves something behind: our fault
#   N late and R late both high, fresh ones low                                  -> an ageing browser, not one page's work
#   N fresh as high as N late                                                    -> not the order at all
#   R as high as N everywhere                                                    -> the machine
# Also kept each second: swap used, memory of all browser processes, the busiest processes, so a long frame can be laid beside them.
# Usage: python3 -I tests/order_ladder.py <base url> <out.json> <A|B|C> [--allow-software]
import json, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright
BASE, OUT, ARM = sys.argv[1].rstrip('/'), sys.argv[2], sys.argv[3]
SOFT = '--allow-software' in sys.argv
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if SOFT else ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu']
ORDER = {'A': 'NWVLNR', 'B': 'RWVLRN', 'C': 'NRNRNR'}[ARM]
Q = {'N': 'nye&bench=1&shake=8', 'V': 'village&bench=1&shake=8', 'W': 'workshop&bench=1', 'L': 'lny&bench=1'}
REC = """() => { const L = []; let n = 0, last = 0, on = false; window.__rec = { start() { L.length = 0; n = 0; last = 0; on = true; },
  stop() { on = false; const w = L.map((x) => x[1]); return { frames: n, worst: w.length ? Math.max(...w) : 0, over50: w.filter((v) => v > 50).length, over100: w.filter((v) => v > 100).length, long: L.slice(0, 80) }; } };
  const f = (t) => { if (on && last) { n++; const d = t - last; if (d > 33) L.push([Math.round(performance.timeOrigin + t), +d.toFixed(1)]); } last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
samples, stop = [], threading.Event()
def sh(*c):
    try: return subprocess.run(c, capture_output=True, text=True, timeout=5).stdout
    except Exception: return ''
def sampler():
    while not stop.wait(1.0):
        rows = [r.split(None, 2) for r in sh('ps', '-A', '-o', 'pcpu=,rss=,comm=').splitlines()]
        rows = [(float(r[0]), int(r[1]) / 1024, r[2].rsplit('/', 1)[-1][:40]) for r in rows if len(r) == 3]
        br = sum(r[1] for r in rows if 'chrom' in r[2].lower())
        sw = sh('sysctl', '-n', 'vm.swapusage').split('used =')[-1].split('free')[0].strip() if sys.platform == 'darwin' else ''
        samples.append([round(time.time() * 1000), sw, round(br), [[round(r[0]), r[2]] for r in sorted(rows, reverse=True)[:5]]])
res = {'arm': ARM, 'pages': []}
with sync_playwright() as p:
    launch = lambda: p.chromium.launch(args=ARGS, headless=SOFT, **({'executable_path': '/usr/bin/google-chrome'} if SOFT else {}))
    threading.Thread(target=sampler, daemon=True).start()
    b = None
    for i, k in enumerate(ORDER):
        if b is None or ARM == 'C':
            if b: b.close()
            b = launch()
        pg = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        row = {'arm': ARM, 'place': i + 1, 'page': k}
        try:
            pg.goto(BASE + ('/tests/ref.html' if k == 'R' else f'/race.html?track={Q[k]}'), wait_until='domcontentloaded', timeout=120000)
            pg.wait_for_function('window.__ready' if k == 'R' else "window.__race && window.__race.state().phase === 'race'", timeout=240000, polling=200)
            pg.evaluate(REC); pg.wait_for_timeout(6000); t0 = time.time(); pg.evaluate('window.__rec.start()'); pg.wait_for_timeout(20000)
            row.update(pg.evaluate('window.__rec.stop()')); row['at'] = round(t0 * 1000)
            row['gpu'] = pg.evaluate("() => { const g = document.createElement('canvas').getContext('webgl2'), x = g && g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'none'; }")
            if k != 'R':
                try: pg.wait_for_function('window.__race.bench()', timeout=60000); row['benchLong'] = [x for x in pg.evaluate('window.__race.bench().long') if x['ms'] > 50]
                except Exception: row['benchLong'] = None
        except Exception as e: row['error'] = str(e).split(chr(10))[0][:200]
        row['errs'] = errs; res['pages'].append(row); pg.close()
        print(f"{ARM}{i + 1} {k}: worst {row.get('worst')} over100 {row.get('over100')} over50 {row.get('over50')} frames {row.get('frames')} {row.get('error', '')} {errs[:1]}", flush=True)
    b.close()
stop.set(); res['samples'] = samples
json.dump(res, open(OUT, 'w'))
