# itch.io zip: the 163 game files git tracks for the page (same set the prototype artifact serves) + credits.txt,
# index.html at the root. Usage: python3 -I make_zip.py <game dir> <list> <credits> <out.zip>
import sys, os, zipfile, hashlib
GAME, LIST, CRED, OUT = sys.argv[1:5]
files = [l.strip() for l in open(LIST) if l.strip()]
assert 'index.html' in files and 'race.html' in files
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in files:
        # mp3, mp4, jpg, png, wasm are already compressed: stored, not deflated
        st = zipfile.ZIP_STORED if f.rsplit('.', 1)[-1] in ('mp3', 'mp4', 'jpg', 'png') else zipfile.ZIP_DEFLATED
        z.write(os.path.join(GAME, f), f, compress_type=st)
    z.write(CRED, 'credits.txt')
with zipfile.ZipFile(OUT) as z:
    names = z.namelist(); total = sum(i.file_size for i in z.infolist())
print(f'{OUT}: {len(names)} files, {total / 1e6:.1f} MB unpacked, {os.path.getsize(OUT) / 1e6:.1f} MB zip, index.html at root: {"index.html" in names}')
