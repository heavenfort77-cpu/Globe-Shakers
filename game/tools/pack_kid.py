# b54: the approved Kid model (art/kid/out/kid.glb, unchanged) packed as glTF JSON with its binary gzipped in a data URI,
# because artifacts cannot serve .glb (race.js loadGltfJson unpacks it). Run from game/: python3 -I tools/pack_kid.py
import json, struct, gzip, base64, hashlib
SRC, OUT = '../art/kid/out/kid.glb', 'assets/kid.json'
b = open(SRC, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl])
o = 20 + jl; bl = struct.unpack('<I', b[o:o + 4])[0]; assert b[o + 4:o + 8] == b'BIN\x00'; binc = b[o + 8:o + 8 + bl]
assert len(j['buffers']) == 1 and j['buffers'][0]['byteLength'] <= bl
j['buffers'][0]['uri'] = 'data:application/gzip;base64,' + base64.b64encode(gzip.compress(binc[:j['buffers'][0]['byteLength']], 9, mtime=0)).decode()
j.setdefault('extras', {})['source'] = {'file': 'art/kid/out/kid.glb', 'sha256': hashlib.sha256(b).hexdigest()}
open(OUT, 'w').write(json.dumps(j, separators=(',', ':')))
print(OUT, len(open(OUT).read()), 'bytes; source sha256', hashlib.sha256(b).hexdigest()[:16], 'images', len(j.get('images', [])))
