# b66: voices a new Kid line in the Kid voice by cloning the original Kid clips (assets/voice, designed with the Qwen3-TTS
# voice-design model from a written description; owner 2026-12-15: not Google AI Studio) with Qwen3-TTS-12Hz-0.6B-Base (Apache 2.0). Runs on a CI runner (.github/workflows/voice.yml), not the session.
# Each take is kept only if Whisper (faster-whisper base.en) hears the words; loudness matched to his clips.
# Usage: python3 clone_line.py <out_dir> [lines.json] [shard] [shards]   (b66: select_lines.json = key -> caption,
# from config.js CAPTIONS; a shard takes every shards-th line so CI jobs run side by side)
import json, os, subprocess, sys, re
import numpy as np, soundfile as sf, torch
from qwen_tts import Qwen3TTSModel
from faster_whisper import WhisperModel

CONFIG = {
    # his clips used as the voice reference, with the words he gave each (race_config.js RACE_CALLS)
    'refs': [('tools/voice/ref/start_2.mp3', 'Three, two, one... go go go!'), ('tools/voice/ref/win_1.mp3', 'Winner! Top of the tree!'),
             ('tools/voice/ref/lastLap_1.mp3', 'Last lap! Go go go!')],
    # key -> (spoken text, words Whisper must hear)
    'lines': {'play_1': ('Can I play now? Pleeease? Race time!', ['can', 'i', 'play', 'now', 'race', 'time'])},
    'seeds': list(range(1, 1 + int(os.environ.get('VOICE_SEEDS', '4')))),
    # share of the caption's words Whisper must hear (stretched words like 'ooooh' are not counted)
    'heard': float(os.environ.get('VOICE_HEARD', '0.8')),
    # longest take kept (seconds)
    'maxSecs': 4.5,
    # 12 codes a second: 120 = 10 s cap (a take with no cap once ran 9 minutes)
    'maxTokens': 120,
}
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def words(t): return [w for w in re.findall(r"[a-z']+", t.lower().replace('’', "'")) if len(w) > 1 and not re.search(r'(.)\1\1', w)] + (['i'] if re.search(r'\bI\b', t) else [])
if len(sys.argv) > 2:
    L = json.load(open(sys.argv[2])); sh, n = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
    # spoken text: capitals only for 'I' (Whisper misreads, and the TTS spells, words in capitals)
    # a line given as [caption, spoken] is said with a respelling (names Whisper and the voice trip on) but checked by its caption words
    sp = lambda v: v[1] if isinstance(v, list) else re.sub(r"\b([A-Z]{2,})\b", lambda m: m.group(1).lower(), v)
    CONFIG['lines'] = {k: (sp(v), words(v[0] if isinstance(v, list) else v)) for i, (k, v) in enumerate(L.items()) if i % n == sh}
def run(*a): return subprocess.run(a, capture_output=True, text=True)
def load(p):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', '24000', '-f', 'f32le', '-'], capture_output=True).stdout, dtype=np.float32)
gap = np.zeros(int(0.35 * 24000), np.float32)
ref = np.concatenate(sum([[load(p), gap] for p, _ in CONFIG['refs']], [])); ref_text = ' '.join(t for _, t in CONFIG['refs'])
sf.write(out + '/ref.wav', ref, 24000)
def lufs(p):
    m = re.search(r'I:\s+(-?[\d.]+) LUFS', run('ffmpeg', '-hide_banner', '-i', p, '-af', 'ebur128', '-f', 'null', '-').stderr.split('Summary:')[-1])
    return float(m.group(1)) if m else None
target = float(np.mean([lufs(p) for p, _ in CONFIG['refs']]))
tts = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-0.6B-Base', device_map='cpu', dtype=torch.float32)
prompt = tts.create_voice_clone_prompt(ref_audio=(ref, 24000), ref_text=ref_text)
asr = WhisperModel('base.en', device='cpu', compute_type='int8')
report = {'target_lufs': target, 'ref_text': ref_text, 'takes': []}
for key, (text, must) in CONFIG['lines'].items():
    for s in CONFIG['seeds']:
        torch.manual_seed(s)
        wavs, sr = tts.generate_voice_clone(text=text, language='English', voice_clone_prompt=prompt, max_new_tokens=CONFIG['maxTokens'], do_sample=True)
        w = wavs[0]; raw = f'{out}/{key}_s{s}.wav'; sf.write(raw, w, sr)
        a16 = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', raw, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True).stdout, dtype=np.float32)
        heard = ' '.join(x.text for x in asr.transcribe(a16, language='en')[0]).lower()
        hw = re.findall(r"[a-z']+", heard); ok = sum(m in hw for m in must) >= CONFIG['heard'] * len(must)
        # pitch movement in semitones (yin over voiced frames), the more the livelier
        f0 = []
        for i in range(0, len(w) - 1200, 480):
            fr = w[i:i + 1200]; fr = fr - fr.mean(); c = np.correlate(fr, fr, 'full')[1199:]
            lo, hi = sr // 900, sr // 180; k = lo + int(np.argmax(c[lo:hi]))
            if c[0] > 1e-4 and c[k] > 0.5 * c[0]: f0.append(sr / k)
        mov = float(np.std(12 * np.log2(np.array(f0) / np.median(f0)))) if len(f0) > 5 else 0.0
        mp3 = f'{out}/{key}_s{s}.mp3'
        run('ffmpeg', '-y', '-v', 'error', '-i', raw, '-af', f'loudnorm=I={target:.1f}:TP=-2:LRA=11', '-ac', '1', '-ar', '44100', '-b:a', '128k', mp3)
        report['takes'].append({'key': key, 'seed': s, 'ok': ok, 'heard': heard, 'secs': round(len(w) / sr, 2), 'median_hz': round(float(np.median(f0)), 1) if f0 else 0, 'movement_st': round(mov, 2), 'lufs': lufs(mp3)})
        print(json.dumps(report['takes'][-1]), flush=True)
for key in CONFIG['lines']:
    good = [t for t in report['takes'] if t['key'] == key and t['ok'] and t['secs'] < CONFIG['maxSecs']]
    report.setdefault('best', {})[key] = max(good, key=lambda t: t['movement_st'])['seed'] if good else None
json.dump(report, open(out + '/report.json', 'w'), indent=1)
print('best', report['best'])
