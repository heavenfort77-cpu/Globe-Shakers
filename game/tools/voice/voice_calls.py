# Voice every RACE_CALLS line in the chosen Kid voice (owner 2026-12-12: the girl take "held more excitement").
# Qwen3-TTS 0.6B Base clones the reference take; Whisper base.en must hear the words (similarity >= 0.85), up to
# 4 seeds a line (each take capped at 110 codec steps, about 9 s: a runaway take hung the first run); among passing takes the one with the most pitch movement is kept. Output: <out>/<key>_<n>.wav + report.
import sys, os, re, json, difflib, time, torch, numpy as np, soundfile as sf, librosa, parselmouth
from qwen_tts import Qwen3TTSModel
from faster_whisper import WhisperModel
REF, OUT = sys.argv[1], sys.argv[2]
REF_TEXT = "And they're upside down on the ceiling! Nobody's ever done that in my snow globe! Wait. Wait. You fall off! You fall off my globe! Mom! They fall off!"
src = open('/home/claude/globe-shakers/game/race_config.js').read(); i = src.index('export const RACE_CALLS'); block = src[i:src.index('};', i)]
calls = {k: re.findall(r"'((?:[^'\\]|\\.)*)'", v) for k, v in re.findall(r"^\s*(\w+):\s*(\[.*\]),?\s*$", block, re.M)}
torch.set_num_threads(2)
m = Qwen3TTSModel.from_pretrained('/tmp/qwen_base', dtype=torch.bfloat16, device_map='cpu')
prompt = m.create_voice_clone_prompt(ref_audio=REF, ref_text=REF_TEXT)
asr = WhisperModel('base.en', device='cpu', compute_type='int8')
norm = lambda t: re.sub(r'(.)\1{2,}', r'\1', re.sub(r'[^a-z ]', '', t.lower().replace('-', ' '))).split()
report = []
for key, lines in calls.items():
    for n, line in enumerate(lines):
        spoken = re.sub(r'\b([A-Z]{2,})\b', lambda mm: mm.group(1).capitalize(), line.replace("\\'", "'"))
        if os.path.exists(f'{OUT}/{key}_{n + 1}.json'): report.append(json.load(open(f'{OUT}/{key}_{n + 1}.json'))); continue
        best = None
        for seed in (21, 22, 23, 24):
            torch.manual_seed(seed); wavs, sr = m.generate_voice_clone(text=spoken, language='English', voice_clone_prompt=prompt, do_sample=True, temperature=0.9, max_new_tokens=110)
            w = wavs[0]; segs, _ = asr.transcribe(librosa.resample(w.astype(np.float32), orig_sr=sr, target_sr=16000), language='en')
            heard = ' '.join(x.text.strip() for x in segs); sim = difflib.SequenceMatcher(None, norm(spoken), norm(heard)).ratio()
            p = parselmouth.Sound(w.astype(np.float64), sampling_frequency=sr).to_pitch(0.01, 120, 800).selected_array['frequency']; p = p[p > 0]
            mv = float((12 * np.log2(p / np.median(p))).std()) if len(p) > 5 else 0
            take = dict(key=key, n=n + 1, text=line, heard=heard, sim=round(sim, 2), seed=seed, movement=round(mv, 1), secs=round(len(w) / sr, 2), w=w, sr=sr)
            if best is None or (sim >= 0.85) > (best['sim'] >= 0.85) or ((sim >= 0.85) == (best['sim'] >= 0.85) and (sim >= 0.85 and mv > best['movement'] or sim < 0.85 and sim > best['sim'])): best = take
            if sim >= 0.85 and seed >= 22: break
        sf.write(f"{OUT}/{key}_{n + 1}.wav", best.pop('w'), best.pop('sr')); report.append(best); json.dump(best, open(f'{OUT}/{key}_{n + 1}.json', 'w'))
        print(f"{key}_{n+1} {'PASS' if best['sim'] >= 0.85 else 'FAIL'} sim {best['sim']} mv {best['movement']} st | {line} -> {best['heard']}", flush=True)
json.dump(report, open(f'{OUT}/report.json', 'w'), indent=1)
print('passed', sum(r['sim'] >= 0.85 for r in report), 'of', len(report))
