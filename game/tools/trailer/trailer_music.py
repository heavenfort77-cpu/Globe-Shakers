# Trailer music (owner 2026-12-15 23:13 "use the dance mix with driving scene to create a trailer music use the Chinese song"):
# the LNY song (assets/music/gemini_music.mp3, 油门到底) cut to its break and drop, with a dance layer made in code on its own
# beat grid: kick on every beat and offbeat hats from the drop, claps on 2 and 4, the song ducked under each kick, a riser
# and snare roll into the drop, an impact on the drop and on the last bar, then a fade.
# Usage (from game/): python3 -I tools/trailer/trailer_music.py <out.wav>   prints the beat grid used (seconds into the cut)
import sys, subprocess, numpy as np, librosa, json
OUT = sys.argv[1]; SR = 44100
# ---- CONFIG: the cut (s into the song), found by bar energy and bass: break from 51.34, drop (bass back) at 64.11
A, DROP, LAST, FADE = 51.34, 64.11, 89.72, 2.0
# layer levels (linear, of full scale) and the duck depth under each kick
KICK, CLAP, HAT, RISE, ROLL, BOOM, DUCK = 0.55, 0.22, 0.07, 0.18, 0.16, 0.5, 0.35
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'assets/music/gemini_music.mp3', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
song = np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
y = librosa.to_mono(song.T); _, bf = librosa.beat.beat_track(y=y, sr=SR, hop_length=256); bt = librosa.frames_to_time(bf, sr=SR, hop_length=256)
period = float(np.median(np.diff(bt)))
# the grid: one beat on the drop, then evenly spaced at the song's median beat (the tracker wobbles by a frame or two)
d0 = bt[np.argmin(np.abs(bt - DROP))]
grid = d0 + period * np.arange(int((A - d0) / period) - 1, int((LAST + FADE - d0) / period) + 2)
grid = grid[(grid >= A) & (grid <= LAST + FADE)]
end = LAST + FADE; cut = song[int(A * SR):int(end * SR)].copy(); n = len(cut); T = lambda s: int((s - A) * SR)
rng = np.random.default_rng(7)
def env(L, k): return np.exp(-np.arange(L) / (k * SR))
def add(buf, at, x):
    i = T(at); j = min(n, i + len(x))
    if 0 <= i < n: buf[i:j] += x[:j - i, None] if x.ndim == 1 else x[:j - i]
lay = np.zeros_like(cut); duck = np.ones(n)
L = int(0.22 * SR); tt = np.arange(L) / SR
kick = np.sin(2 * np.pi * np.cumsum(48 + 110 * np.exp(-tt / 0.03)) / SR) * env(L, 0.07)
def bandnoise(L, lo, hi):
    x = rng.standard_normal(L); X = np.fft.rfft(x); f = np.fft.rfftfreq(L, 1 / SR); X[(f < lo) | (f > hi)] = 0; x = np.fft.irfft(X, L); return x / np.abs(x).max()
clap = bandnoise(int(0.14 * SR), 1200, 4000) * env(int(0.14 * SR), 0.035)
hat = bandnoise(int(0.05 * SR), 7000, 15000) * env(int(0.05 * SR), 0.012)
for i, g in enumerate(grid):
    if g >= d0 - 1e-6 and g <= LAST + 0.01:
        add(lay, g, KICK * kick); dk = 1 - DUCK * env(int(0.3 * SR), 0.09); i0 = T(g); j0 = min(n, i0 + len(dk)); duck[i0:j0] = np.minimum(duck[i0:j0], dk[:j0 - i0])
        add(lay, g + period / 2, HAT * hat)
        if round((g - d0) / period) % 2 == 1: add(lay, g, CLAP * clap)
# build: riser (noise, rising level and brightness) over the 2 bars before the drop, snare roll 8ths then 16ths
b0 = d0 - 8 * period; Lr = T(d0) - T(b0); u = np.linspace(0, 1, Lr)
ris = bandnoise(Lr, 400, 9000) * u ** 2.2 * RISE; add(lay, b0, np.stack([ris, ris], 1))
s = b0
while s < d0 - 1e-3:
    q = 0.5 if s < d0 - 4 * period else 0.25; add(lay, s, ROLL * (0.5 + 0.5 * (s - b0) / (d0 - b0)) * clap); s += q * period
# impacts: low boom + bright crash on the drop and on the last bar
Lb = int(1.6 * SR); tb = np.arange(Lb) / SR; boom = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-tb / 0.06)) / SR) * env(Lb, 0.45) + 0.35 * bandnoise(Lb, 3000, 14000) * env(Lb, 0.35)
add(lay, d0, BOOM * boom); add(lay, LAST, BOOM * boom)
mix = cut * duck[:, None] + lay
fade = np.ones(n); f0 = T(LAST + 0.4); fade[f0:] = np.linspace(1, 0, n - f0) ** 1.5; mix *= fade[:, None]
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix *= 0.95 / np.abs(mix).max()
import wave
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print(json.dumps({'length': round(n / SR, 3), 'period': round(period, 4), 'bpm': round(60 / period, 1), 'drop': round(d0 - A, 3), 'last': round(LAST - A, 3), 'beats': [round(g - A, 3) for g in grid]}))
