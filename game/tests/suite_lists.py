# Check lists for the GitHub suite (suite.yml): every "run <name>" of tests/run_all.sh, or, when the commit message
# (MSG env) holds "[lists: a,b*,c]", only those names (a name ending in * is a prefix). Prints a JSON list.
import json, os, re, sys
m = re.search(r'\[lists: ([^\]]+)\]', os.environ.get('MSG', ''))
want = [w.strip() for w in m.group(1).split(',')] if m else None
names = [l.split()[1] for l in open(sys.argv[1]) if l.startswith('run ')]
print(json.dumps([n for n in names if not want or any(n == w or (w.endswith('*') and n.startswith(w[:-1])) for w in want)]))
