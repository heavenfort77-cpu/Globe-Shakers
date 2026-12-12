# per take: median pitch (Hz), pitch movement (st. dev. in semitones), loud/quiet contrast (dB), words heard by Whisper
import glob, sys, numpy as np, parselmouth
from parselmouth.praat import call
from faster_whisper import WhisperModel
import soundfile as sf, librosa
asr = WhisperModel('base.en', device='cpu', compute_type='int8')
for f in sorted(glob.glob(sys.argv[1])):
    s = parselmouth.Sound(f); p = s.to_pitch(0.01, 120, 700); f0 = p.selected_array['frequency']; f0 = f0[f0 > 0]
    st = 12 * np.log2(f0 / np.median(f0)); it = s.to_intensity(); db = it.values[0]; db = db[db > db.max() - 40]
    a, r = sf.read(f, dtype='float32'); a = a if a.ndim == 1 else a.mean(1); segs, _ = asr.transcribe(librosa.resample(a, orig_sr=r, target_sr=16000), language='en'); words = ' '.join(x.text.strip() for x in segs)
    print(f"{f.split('/')[-1]:16} pitch {np.median(f0):4.0f} Hz  movement {st.std():4.1f} st  range {np.percentile(st,95)-np.percentile(st,5):4.1f} st  loud-quiet {np.percentile(db,95)-np.percentile(db,20):4.1f} dB | {words}")
