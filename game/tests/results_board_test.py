# b76 result boards check (owner 2026-12-15 11:04 "score board per round very bare. should be with theme of globe. after 3
# race should have a score board on placing"). Phone (800 x 305, touch), a whole 3-globe cup on autopilot at fast speed,
# going on by the board's own "Next globe" link. Each race: the board shows in the globe's colour with its name and
# "Race n of 3", 8 rows with 1st-8th medals, the player's row marked, cup points 10 8 6 5 4 3 2 1 (GDD start values, held
# here on their own, not read from the game), its buttons reachable without scrolling; the next link carries this race's
# placings. After race 3: "Cup standings" opens the cup board; totals equal the points from the three boards, sorted, the
# player's row marked, a place column per globe.
# --mutate serves race_config.js with other cup points: the points and totals lines must FAIL.
# Usage (from game/, server on 8765): python3 -I tests/results_board_test.py [out dir] [--mutate]
import sys, os
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; ARGS = [a for a in sys.argv[1:] if a != '--mutate']; OUT = ARGS[0] if ARGS else None
if OUT: os.makedirs(OUT, exist_ok=True)
PTS = [10, 8, 6, 5, 4, 3, 2, 1]
CUP = ['village', 'ice', 'lny']; BASE = {'village': '#b8323c', 'ice': '#3e6fbf', 'lny': '#a40d26'}
NAME = {'village': 'Christmas village', 'ice': 'Ice palace', 'lny': 'Lunar New Year'}
B = 'http://127.0.0.1:8765/'
res = []
def check(name, ok, detail=''): res.append((bool(ok), name + ('' if ok else ': ' + detail))); print(('PASS ' if ok else 'FAIL ') + res[-1][1], flush=True)
BOARD = """() => { const c = document.getElementById('resCard'), rows = [...document.querySelectorAll('#resList li')], btns = c.querySelector('.resBtns').getBoundingClientRect();
  return { gb: getComputedStyle(c).getPropertyValue('--gb').trim(), globe: resGlobe.textContent, round: resRound.textContent, title: resTitle.textContent,
    rows: rows.map((li) => ({ medal: li.querySelector('.medal').textContent, who: li.querySelector('.who').firstChild.textContent, pts: li.querySelector('.pts').textContent, me: li.classList.contains('me') })),
    btnsIn: btns.bottom <= innerHeight + 1 && btns.top >= 0, next: document.getElementById('toNext').getAttribute('href') || '', cupBtn: getComputedStyle(btnCup).display !== 'none' }; }"""
def mutate(route):
    r = route.fetch(); route.fulfill(response=r, body=r.text().replace('cupPoints: [10, 8, 6, 5, 4, 3, 2, 1],', 'cupPoints: [10, 8, 6, 5, 4, 3, 2, 0],'))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); errs = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    if MUT: pg.route('**/race_config.js', mutate)
    url = B + 'race.html?cup=' + ','.join(CUP) + '&n=0&driver=santa&vehicle=sleigh&auto=1&fast=8&hints=0&teach=0&tier=lock&film=0&finbanner=0'
    tot = {}
    for n, g in enumerate(CUP):
        # the race's own results-open state (the board is also shown at 1% for three frames in the load warm-up, b76b)
        pg.goto(url); pg.wait_for_function("window.__race && __race.motion().resultsOpen && getComputedStyle(document.getElementById('results')).display === 'flex'", timeout=900000, polling=1000)
        bd = pg.evaluate(BOARD)
        if OUT: pg.screenshot(path=f'{OUT}/board {n + 1} {g}.png')
        check(f'race {n + 1} {g}: board in the globe colour with its name and "Race {n + 1} of 3"', bd['gb'] == BASE[g] and bd['globe'] == NAME[g] and bd['round'] == f'Race {n + 1} of 3', str({k: bd[k] for k in ('gb', 'globe', 'round')}))
        meds = [r['medal'] for r in bd['rows']]
        check(f'race {n + 1}: 8 rows, 1st-8th, one marked as the player', meds == ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'] and sum(r['me'] for r in bd['rows']) == 1, str(meds))
        check(f'race {n + 1}: cup points by place 10 8 6 5 4 3 2 1', [r['pts'] for r in bd['rows']] == ['+' + str(x) for x in PTS], str([r['pts'] for r in bd['rows']]))
        check(f'race {n + 1}: buttons on screen without scrolling', bd['btnsIn'], '')
        for i, r in enumerate(bd['rows']): tot[r['who']] = tot.get(r['who'], 0) + PTS[i]
        if n < 2:
            nxt = bd['next']; seg = nxt.split('res=')[1].split('&')[0] if 'res=' in nxt else ''
            check(f'race {n + 1}: the next link carries {n + 1} race placings', len(seg.split('.')) == n + 1 and all(len(s) == 8 and len(set(s)) == 8 for s in seg.split('.')) and f'n={n + 1}' in nxt, nxt)
            url = B + nxt
        else:
            check('race 3: "Cup standings" button shown', bd['cupBtn'], '')
            pg.click('#btnCup'); pg.wait_for_timeout(300)
            cb = pg.evaluate("""() => ({ title: resTitle.textContent, head: [...document.querySelectorAll('#cupTable th')].map((t) => t.textContent),
              rows: [...document.querySelectorAll('#cupTable tr')].slice(1).map((tr) => ({ who: tr.children[1].textContent.trim(), pts: +tr.lastChild.textContent, cells: [...tr.children].slice(2, 5).map((c) => c.textContent), me: tr.classList.contains('me') })),
              listHidden: !document.getElementById('resList').checkVisibility(), tableShown: document.getElementById('cupTable').checkVisibility(),
              btnsIn: (() => { const r = document.querySelector('#resCard .resBtns').getBoundingClientRect(), t = document.getElementById('cupTable').getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(document.getElementById('resTitle')); const h = rg.getBoundingClientRect();
                const apart = (a, b) => a.bottom <= b.top + 1 || b.bottom <= a.top + 1 || a.right <= b.left + 1 || b.right <= a.left + 1;
                return r.bottom <= innerHeight + 1 && t.bottom <= innerHeight + 1 && r.top >= 0 && apart(r, t) && apart(r, h); })() })""")
            if OUT: pg.screenshot(path=f'{OUT}/cup board.png')
            got = {r['who']: r['pts'] for r in cb['rows']}
            check('cup board: totals equal the three boards\' points', got == tot, f'board {got} vs boards {tot}')
            pts = [r['pts'] for r in cb['rows']]
            check('cup board: 8 rows, most points first, player marked, a place column per globe', len(pts) == 8 and pts == sorted(pts, reverse=True) and sum(r['me'] for r in cb['rows']) == 1 and cb['head'][2:5] == [NAME[x] for x in CUP] and all(len(r['cells']) == 3 and all(c.endswith(('st', 'nd', 'rd', 'th')) for c in r['cells']) for r in cb['rows']), str(cb['head']) + ' ' + str(pts))
            check('cup board: title names the player\'s cup place; the race list is gone and the table shows (as seen, not just flagged)', (cb['title'] == 'You win the cup!' or cb['title'].startswith('Cup: you came')) and cb['listHidden'] and cb['tableShown'], f"{cb['title']} list hidden {cb['listHidden']} table {cb['tableShown']}")
            check('cup board: the whole table and the buttons on screen without scrolling, nothing overlapping', cb['btnsIn'], '')
    check('no page errors', not errs, ' | '.join(errs[:2]))
    b.close()
if MUT:
    bad = [r for r in res if not r[0] and ('points' in r[1] or 'totals' in r[1])]
    print(f'results board mutation: {"PASS" if bad else "FAIL"} ({len(bad)} points/totals lines fail)'); sys.exit(0 if bad else 1)
n = sum(r[0] for r in res); print(f'results board: {"PASS" if n == len(res) else "FAIL"} ({n} of {len(res)})'); sys.exit(0 if n == len(res) else 1)
