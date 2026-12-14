# b67 narrator check (owner 2026-12-14: more lines, name who and where, the moments the race has now). Full auto races
# on three globes at fast speed; reads the keys the Kid said (__race.said()). Checks: the first line names this globe;
# over the three races at least one pass names the rider; every key said is a current RACE_CALLS key; at least four
# kinds of moment were called. Usage (from game/, server on 8765): python3 -I tests/narrator_test.py
import json
from playwright.sync_api import sync_playwright
results = []
def check(name, cond, detail=''): results.append((name, bool(cond), detail))
TRACKS = ['village', 'lny', 'easter']
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    allsaid, errs = [], []
    for tr in TRACKS:
        pg = b.new_page(viewport={'width': 800, 'height': 360})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:8765/race.html?track={tr}&auto=1&fast=8&hints=0&teach=0&tier=lock&seed=5')
        pg.wait_for_function('window.__race && window.__race.state && window.__race.state().phase', timeout=300000)
        keys = pg.evaluate('import("./race_config.js").then((m) => Object.keys(m.RACE_CALLS))')
        pg.wait_for_function('window.__race.state().phase === "done" || window.__race.state().finished >= 8', timeout=900000, polling=1000)
        said = pg.evaluate('window.__race.said()'); allsaid += said
        check(f'{tr}: the first line names the globe', said[:1] == ['start_' + tr], json.dumps(said[:3]))
        bad = [k for k in said if k not in keys]
        check(f'{tr}: every line said is a current line', not bad, json.dumps(bad[:4]))
        pg.close()
    # b75 (owner 2026-12-15 07:28 "narrator was not speaking"): a race opened from the flow is a cup race, whose sound
    # starts before the voice files arrive; every line the Kid says there must start a voice (the lines-said checks above
    # never heard a sound). Old b74 build: 0 voices decoded, 3 lines said, 0 started
    pg = b.new_page(viewport={'width': 800, 'height': 360}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8765/race.html?cup=village,lny,easter&n=0&auto=1&hints=0&teach=0&tier=lock&seed=5')
    pg.wait_for_function('window.__race && window.__race.state && window.__race.state().phase', timeout=300000)
    pg.wait_for_function('window.__race.said().length >= 4', timeout=900000, polling=1000)
    snd = pg.evaluate('window.__race.sound()'); n_said = len(pg.evaluate('window.__race.said()'))
    check('cup race (from the flow): voices loaded and every line said is heard', snd['voices'] > 0 and snd['voiceCount'] >= n_said, f"voices {snd['voices']}, said {n_said}, started {snd['voiceCount']}, ctx {snd['ctx']}")
    pg.close()
    named = [k for k in allsaid if k.startswith('passed_') or k.startswith('passedBy_')]
    check('a pass names the rider', len(named) >= 1, f'{len(named)} named of {len([k for k in allsaid if "assed" in k or k.startswith("overtak")])} passes')
    kinds = {k.split('_')[0] for k in allsaid}
    check('at least four kinds of moment called', len(kinds) >= 4, ', '.join(sorted(kinds)))
    check('no page errors', not errs, ' | '.join(errs[:3]))
    print('said:', ', '.join(allsaid))
    b.close()
fails = [r for r in results if not r[1]]
for n, ok, d in results: print(('PASS ' if ok else 'FAIL ') + n + ('' if not d else ': ' + d[:200]))
print(f'narrator: {len(results) - len(fails)} of {len(results)} pass')
raise SystemExit(1 if fails else 0)
