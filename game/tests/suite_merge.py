# Joins the per-check suite jobs (owner 2026-12-16: use GitHub fully; one job per check list of tests/run_all.sh).
# Each job's folder holds suite.log (its "=== <name> rc=N <s>s" line and summary lines) and out/<name>.txt.
# Writes one suite.log in run_all.sh order plus a summary: every list returned, its exit code, PASS/FAIL lines.
# A list whose job returned nothing is a FAIL. Usage: python3 -I tests/suite_merge.py <run_all.sh> <parts dir> <out dir>
import os, re, sys, shutil
RUN, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
names = [l.split()[1] for l in open(RUN) if l.startswith('run ')]
# a run limited by "[lists: ...]" in the commit message: judge only the lists that were asked for (LISTS env, JSON)
if os.environ.get('LISTS'): import json; names = [n for n in names if n in json.loads(os.environ['LISTS'])]
os.makedirs(os.path.join(OUT, 'out'), exist_ok=True)
log, rows, missing = [], [], []
for n in names:
    d = os.path.join(SRC, 'suite-' + n)
    f = os.path.join(d, 'suite.log')
    if not os.path.exists(f) or '=== ' + n not in open(f).read(): missing.append(n); rows.append(f'MISSING {n}'); continue
    text = open(f).read().rstrip('\n'); log.append(text)
    m = re.search(r'=== ' + re.escape(n) + r' rc=(\d+) (\d+)s', text); rc, secs = (int(m.group(1)), int(m.group(2))) if m else (-1, 0)
    nfail = sum(1 for l in text.split('\n') if l.startswith('FAIL'))
    # the exit code is the verdict: mutation and control lists print FAIL lines for the broken build they test (b79d)
    rows.append(f"{'OK  ' if rc == 0 else 'FAIL'} {n}: rc={rc} {secs}s, FAIL lines {nfail}")
    o = os.path.join(d, 'out', n + '.txt')
    if os.path.exists(o): shutil.copy(o, os.path.join(OUT, 'out', n + '.txt'))
bad = [r for r in rows if not r.startswith('OK')]
summary = [f'SUITE (one job per list): {len(names) - len(bad)} of {len(names)} lists clean'] + rows + [('FAIL lists missing: ' + ', '.join(missing)) if missing else 'PASS every list returned']
open(os.path.join(OUT, 'suite.log'), 'w').write('\n'.join(log) + '\n=== SUITE DONE\n')
open(os.path.join(OUT, 'summary.txt'), 'w').write('\n'.join(summary) + '\n'); print('\n'.join(summary))
