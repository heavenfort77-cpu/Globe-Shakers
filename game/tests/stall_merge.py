# b79s: joins the stall-ladder jobs (one folder per job, ladder.json inside) into one table: per runner image and rung,
# frames and frames over 25 / 50 / 100 ms per 1000, summed over the repeats; a job that did not return is listed.
# Usage: python3 -I tests/stall_merge.py <dir with job folders> <out.txt> <expected job names, comma separated>
import json, os, sys
SRC, OUT, NAMES = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
tot, lines, missing = {}, [], []
for n in NAMES:
    f = os.path.join(SRC, 'ladder-' + n, 'ladder.json')
    if not os.path.exists(f): missing.append(n); continue
    r = json.load(open(f)); img = n.rsplit('-', 1)[0]
    lines.append(f"job {n}: order {','.join(r['order'])}")
    for rung, v in r['rungs'].items():
        if 'error' in v: lines.append(f'  {rung}: ERROR {v["error"]}'); continue
        lines.append(f"  {rung}: {v['frames']} frames, p95 {v['p95']:.1f}, worst {v['worst']:.1f}, >25 {v['over25']}, >50 {v['over50']}, >100 {v['over100']}, errors {len(v['errors'])}, gpu {v['gpu'][:50]}")
        t = tot.setdefault(img, {}).setdefault(rung.split('.')[0], [0, 0, 0, 0]); t[0] += v['frames']; t[1] += v['over25']; t[2] += v['over50']; t[3] += v['over100']
out = ['STALL LADDER (capped like players): frames over 25 / 50 / 100 ms per 1000 frames, all repeats summed']
for img, rr in sorted(tot.items()):
    for rung in ('R0', 'R1', 'R2', 'R3', 'R4', 'V', 'N', 'S', 'P'):
        if rung in rr: f, a, b, c = rr[rung]; out.append(f'{img} {rung}: {f} frames  >25 {1000 * a / max(1, f):.2f}  >50 {1000 * b / max(1, f):.2f}  >100 {1000 * c / max(1, f):.2f}')
out.append(('FAIL jobs missing: ' + ', '.join(missing)) if missing else f'PASS all {len(NAMES)} jobs returned')
open(OUT, 'w').write('\n'.join(out + [''] + lines) + '\n'); print('\n'.join(out))
