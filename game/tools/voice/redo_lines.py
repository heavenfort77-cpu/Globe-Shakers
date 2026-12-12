# Redo named lines with a phonetic spoken text (the caption stays as written). Usage: redo_lines.py <ref> <out>
import sys, json, difflib, re, torch, numpy as np, soundfile as sf, librosa, parselmouth
from qwen_tts import Qwen3TTSModel
from faster_whisper import WhisperModel
REF, OUT = sys.argv[1], sys.argv[2]
REF_TEXT = "And they're upside down on the ceiling! Nobody's ever done that in my snow globe! Wait. Wait. You fall off! You fall off my globe! Mom! They fall off!"
# key_n: (caption, spoken, words the recogniser must hear)
REDO = {'hitYou_1': ('Splat! You got bonked!', 'Splaaat! You got bonked!', 'splat you got bonked'),
        'fall_2': ('Off you pop... back on!', 'Off you pop! ... Back on!', 'off you pop back on'),
        'tilt_1': ('Tilty time!', 'Tilt-y tilt-y time!', 'tilty tilty time')}
torch.set_num_threads(2)
m = Qwen3TTSModel.from_pretrained('/tmp/qwen_base', dtype=torch.bfloat16, device_map='cpu'); prompt = m.create_voice_clone_prompt(ref_audio=REF, ref_text=REF_TEXT)
asr = WhisperModel('base.en', device='cpu', compute_type='int8')
norm = lambda t: re.sub(r'[^a-z ]', '', t.lower().replace('-', '')).split()
for kn, (cap, spoken, want) in REDO.items():
    best = None
    for seed in (31, 32, 33, 34):
        torch.manual_seed(seed); w, sr = m.generate_voice_clone(text=spoken, language='English', voice_clone_prompt=prompt, do_sample=True, temperature=0.9, max_new_tokens=110); w = w[0]
        heard = ' '.join(x.text.strip() for x in asr.transcribe(librosa.resample(w.astype(np.float32), orig_sr=sr, target_sr=16000), language='en')[0])
        sim = difflib.SequenceMatcher(None, want.split(), norm(re.sub(r'(.)\1{2,}', r'\1', heard))).ratio()
        if best is None or sim > best[0]: best = (sim, heard, w, sr, seed)
        if sim >= 0.85: break
    sf.write(f'{OUT}/{kn}.wav', best[2], best[3])
    json.dump(dict(key=kn.split('_')[0], n=int(kn.split('_')[1]), text=cap, spoken=spoken, heard=best[1], sim=round(best[0], 2), seed=best[4]), open(f'{OUT}/{kn}.json', 'w'))
    print(kn, 'PASS' if best[0] >= 0.85 else 'FAIL', round(best[0], 2), '|', spoken, '->', best[1], flush=True)
