# Joins the parallel perf-gpu jobs (owner 2026-12-16 14:24: one Mac job took about an hour). Each part's folder holds its
# perf.txt and perf.json (tests/perf_gpu.py with PERF_PART). Writes one perf.txt and perf.json for the round: every part's
# lines in order, then the lines only the whole round can decide: every planned part returned, and the Kid coverage (every
# required size and globe measured). A part that did not return is a FAIL, never a silent gap.
# Usage: python3 -I tests/perf_merge.py <dir with one folder per part> <out dir> <part,part,...>
import json, os, sys
SRC, OUT, PARTS = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
KID_REQUIRED_SIZES = ['1920x1080x1', '2560x1440x1', '800x305x2.625t']
KID_REQUIRED_TRACKS = ['workshop', 'village', 'lny']
os.makedirs(OUT, exist_ok=True)
txt, merged, gates, missing = [], {'parts': {}}, [], []
for part in PARTS:
    d = os.path.join(SRC, 'perf-' + part)
    t, j = os.path.join(d, 'perf.txt'), os.path.join(d, 'perf.json')
    if not os.path.exists(t): missing.append(part); continue
    txt.append(f'===== part {part} ====='); txt += open(t).read().rstrip('\n').split('\n')
    if os.path.exists(j):
        r = json.load(open(j)); merged['parts'][part] = r
        for g in r.get('gates', []): gates.append(dict(g, part=part))
    else: missing.append(part + ' (no perf.json)')
def gate(name, ok, detail): gates.append({'gate': name, 'pass': bool(ok), 'detail': detail, 'part': 'merge'}); return ('PASS ' if ok else 'FAIL ') + name + ': ' + detail
end = ['===== merge =====', gate('every part returned its results', not missing, 'missing: ' + ', '.join(missing) if missing else f'{len(PARTS)} of {len(PARTS)}')]
have = set()
for r in merged['parts'].values():
    for k in r:
        if k.startswith('kidrace_') and k.endswith('_split'): have.add(k)
miss = [f'{t} {sz}' for sz in KID_REQUIRED_SIZES for t in KID_REQUIRED_TRACKS if f'kidrace_{t}_kid_{sz}_split' not in have]
need = len(KID_REQUIRED_SIZES) * len(KID_REQUIRED_TRACKS)
end.append(gate('Kid coverage: every required size and globe measured', not miss, 'missing: ' + ', '.join(miss) if miss else f'{need} of {need}'))
nf = sum(1 for g in gates if not g['pass'])
end.append(f'perf gate (all parts): {len(gates) - nf} of {len(gates)} pass, {nf} FAIL')
merged['gates'] = gates
open(os.path.join(OUT, 'perf.txt'), 'w').write('\n'.join(txt + end) + '\n')
json.dump(merged, open(os.path.join(OUT, 'perf.json'), 'w'), indent=1)
print('\n'.join(end))
