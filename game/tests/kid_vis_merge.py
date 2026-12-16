# b79v (owner 2026-12-16 ~15:20: props cover him, test heights): joins kid_visibility.py jobs (one log per globe x eye
# height) into one table per height: per globe the median share of his eyes not hidden by props and the floor during
# tells, and in how many tells under half his eyes showed. Usage: python3 -I tests/kid_vis_merge.py <dir> <out.txt>
import json, os, sys
rows, miss = {}, []
for root, _, files in os.walk(sys.argv[1]):
    for f in files:
        if not f.endswith('.txt'): continue
        js = [l[5:] for l in open(os.path.join(root, f)) if l.startswith('JSON ')]
        if not js: miss.append(f); continue
        r = json.loads(js[-1]); rows.setdefault(r['eye'], []).append(r)
out = ['KID VISIBILITY with props covering him (natural depth), during tells, phone size']
for eye in sorted(rows):
    out.append(f'== eye height {eye}')
    allE = []
    for r in sorted(rows[eye], key=lambda x: x['track']):
        es = sorted(t['eyes'] for t in r['tells']); sh = sorted(t['share'] for t in r['tells']); allE += es
        if es: out.append(f"  {r['track']:10s} {len(es)} tells: eyes median {es[len(es)//2]:.2f} (min {es[0]:.2f}), whole Kid median {sh[len(sh)//2]:.2f}; eyes under half in {sum(1 for x in es if x < 0.5)} of {len(es)}; errors {len(r['errors'])}")
        else: out.append(f"  {r['track']:10s} no tells sampled")
    if allE: allE.sort(); out.append(f'  ALL: {len(allE)} tells, eyes median {allE[len(allE)//2]:.2f}, eyes under half in {sum(1 for x in allE if x < 0.5)} of {len(allE)}')
out.append(('FAIL logs without a result: ' + ', '.join(miss)) if miss else 'PASS every job returned a result')
open(sys.argv[2], 'w').write('\n'.join(out) + '\n'); print('\n'.join(out))
