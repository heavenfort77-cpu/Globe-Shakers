# b111 lists what looks unused: exports, config keys, files, page parts, sounds, hooks. Built-up names (voice clips, shelf colours,
# per-globe lines) show up too: check each before deleting. Usage (from game/): python3 -I tools/dead_scan.py
import re,subprocess,os,collections
fs=subprocess.run(['git','ls-files'],capture_output=True,text=True).stdout.split()
T=lambda f:open(f,errors='ignore').read()
game=[f for f in fs if f.endswith('.js') and not f.startswith(('vendor','tests','tools'))]; tests=[f for f in fs if f.startswith(('tests/','tools/')) and f.endswith(('.mjs','.py','.sh','.html','.js'))]; html=[f for f in fs if f.endswith('.html') and '/' not in f]
strip=lambda s:re.sub(r'(?m)^\s*//.*$','',re.sub(r'(?<![:\'"])//[^\n\'"]*$','',s,flags=re.M))
G={f:strip(T(f)) for f in game+html}; X={f:strip(T(f)) for f in tests}
allg='\n'.join(G.values()); allx='\n'.join(X.values())
print('--- exports not used outside their file (game):')
for f in game:
    for n in re.findall(r'export (?:async )?(?:const|let|function|class) (\w+)',G[f]):
        o=sum(len(re.findall(r'\b%s\b'%n,G[g])) for g in G if g!=f); t=len(re.findall(r'\b%s\b'%n,allx)); s=len(re.findall(r'\b%s\b'%n,G[f]))
        if not o: print(f'  {f}: {n}  own {s-1}, tests/tools {t}')
print('--- config keys not read anywhere in the game:')
for f in ('race_config.js','config.js','tracks.js'):
    for k,c in collections.Counter(re.findall(r'(?m)^\s*(?:\{ )?(\w+):',G[f])+re.findall(r'[{,]\s*(\w+):',G[f])).items():
        body='\n'.join(v for g,v in G.items() if g!=f)+G[f]
        if not re.search(r'(\.|\?\.)%s\b|\[\'%s\'\]|\'%s\'|"%s"|\{[^{}\n]*\b%s\b[^{}:\n]*\}\s*='%((k,)*5),body): print(f'  {f}: {k}  (tests: {len(re.findall(chr(92)+"b"+k+chr(92)+"b",allx))})')
print('--- files never named:')
A=allg+allx+T('package.json')+''.join(T(f) for f in subprocess.run('ls ../.github/workflows/*.yml',shell=True,capture_output=True,text=True).stdout.split())
for f in fs:
    b=os.path.basename(f)
    if f.startswith('vendor') : continue
    stem=os.path.splitext(b)[0]
    if b not in A and stem not in A: print('  ',f,os.path.getsize(f))
print('--- html ids without use:')
for f in html:
    s=T(f); 
    for i in set(re.findall(r'\bid="([\w-]+)"',s)):
        if len(re.findall(r'(?<![\w-])%s(?![\w-])'%re.escape(i),allg))<2: print('  ',f,i)
    css=' '.join(re.findall(r'<style>(.*?)</style>',s,flags=re.S))
    for i in set(re.findall(r'#([a-zA-Z][\w-]*)\s*[^;{}]*\{',css)):
        if not re.search(r'id="%s"'%i,s) and not re.search(r"['\"]%s['\"]"%i,allg): print('   css without element',f,'#'+i)
    for i in set(re.findall(r'\.([a-zA-Z][\w-]*)[^;{}]*\{',css)):
        if len(re.findall(r'(?<![\w-])%s(?![\w-])'%i,re.sub(r'<style>.*?</style>','',s,flags=re.S)+allg.replace(css,'')))<2: print('   css class rarely used',f,'.'+i)
print('--- sounds:'); snd=set(re.findall(r'SND\.(\w+)\s*=',allg)); 
for n in snd:
    if not re.search(r"'%s'"%n,allg): print('  never played',n)
print('--- hooks on __race nobody calls:')
r=G['race.js']; i=r.index('window.__race = {'); 
for n in re.findall(r'(?m)^  (\w+): ',r[i:]): 
    if not re.search(r'__race[\w.()!&| ]*\.%s\b|R\.%s\b|race\.%s\b'%(n,n,n),allx+T('race.html')) : print('  ',n, 'in game', len(re.findall(r'__race\.%s'%n,allg)))
