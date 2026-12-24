# b74 (owner 2026-12-15 05:29 "also loading screen i keep seeing older settings like leap"): no retired feature name may be visible
# on any screen. Reads the text actually visible (display, visibility, opacity, hidden) at each moment: the race page with
# scripts off (what shows before race.js runs), while it loads, on the How to race card, mid-race; the title and the select
# screen. Retired (race model 2, b62/b64): LEAP, loops, SURF (renamed BOOST), drift, items, rocket start.
# Usage (from game/, server on 8765): python3 -I tests/retired_words_test.py [--mutate]   (--mutate shows LEAP again: must FAIL)
import re, sys
from playwright.sync_api import sync_playwright
RETIRED = re.compile(r'\b(leap|loops?|surf(ing)?|drift(ing)?|item ?box(es)?|items?|rocket start)\b', re.I)
VISIBLE = """() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent.trim(); if (!t) continue; const e = n.parentElement;
    if (e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[hidden]')) out.push((e.id || e.tagName) + ': ' + t); }
  return out; }"""
# --mutate puts a LEAP button back on the race page (as it was before b74): every race-page look must FAIL
MUT = "const d = document.createElement('div'); d.className = 'btn'; d.style.display = 'flex'; d.textContent = 'LEAP'; document.body.appendChild(d);" if '--mutate' in sys.argv else ''
B = 'http://127.0.0.1:8765/'
lines = []
def look(pg, where):
    if MUT and 'race' in where: pg.evaluate(MUT)
    seen = pg.evaluate(VISIBLE); bad = [s for s in seen if RETIRED.search(s.split(': ', 1)[1])]
    lines.append(f"{'FAIL' if bad else 'PASS'} {where}: {len(seen)} visible texts" + (f", retired: {bad[:4]}" if bad else '')); print(lines[-1], flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for vw, vh, mob in ((800, 305, True), (1280, 720, False)):
        tag = 'phone' if mob else 'desktop'
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, has_touch=mob, is_mobile=mob, java_script_enabled=False); pg = ctx.new_page()
        pg.goto(B + 'race.html?track=village', wait_until='load'); look(pg, f'{tag} race page, scripts off'); ctx.close()
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, has_touch=mob, is_mobile=mob); pg = ctx.new_page()
        pg.goto(B + 'race.html?track=village&seed=5', wait_until='commit'); pg.wait_for_selector('body'); pg.wait_for_timeout(300); look(pg, f'{tag} race loading')
        # b75d: a first visit shows the loading film ("Tap to skip") until it has played once, then the controls card
        pg.wait_for_function('window.__race && window.__raceReady', timeout=900000, polling=200); pg.wait_for_timeout(500); look(pg, f'{tag} race film wait')
        pg.wait_for_function("document.getElementById('loadFilm').hidden", timeout=60000, polling=200); pg.wait_for_timeout(500); look(pg, f'{tag} race card / start')
        if pg.evaluate("getComputedStyle(document.getElementById('hints')).display") != 'none': pg.click('#btnGo')
        pg.wait_for_function('__race.state().t > 8', timeout=900000); look(pg, f'{tag} mid-race')
        ctx.close()
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, has_touch=mob, is_mobile=mob); pg = ctx.new_page()
        pg.goto(B + 'index.html', wait_until='load'); pg.wait_for_timeout(1500); look(pg, f'{tag} title')
        pg.goto(B + 'index.html?skipintro=1&norace=1&speed=8', wait_until='load'); pg.wait_for_function('window.__game && window.__game.ready', timeout=180000); pg.wait_for_timeout(1500); look(pg, f'{tag} select')
        ctx.close()
    b.close()
n = sum(l.startswith('PASS') for l in lines)
if MUT:
    nr = sum(1 for l in lines if 'race' in l); caught = sum(1 for l in lines if 'race' in l and l.startswith('FAIL'))
    print(f'retired words mutation: {"PASS" if caught == nr else "FAIL"} ({caught} of {nr} race-page looks caught)'); sys.exit(0 if caught == nr else 1)
print(f'retired words: {"PASS" if n == len(lines) else "FAIL"} ({n} of {len(lines)})'); sys.exit(0 if n == len(lines) else 1)
