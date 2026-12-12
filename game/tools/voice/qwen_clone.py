# Qwen3-TTS Base 0.6B: new Kid lines in the voice of a chosen VoiceDesign take (keeps one voice for every line)
import sys, time, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel
ref, tag = sys.argv[1], sys.argv[2]
torch.set_num_threads(2); seed = int(sys.argv[3]) if len(sys.argv) > 3 else 11; torch.manual_seed(seed)
only = [int(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 else [1, 2, 3]
m = Qwen3TTSModel.from_pretrained('/tmp/qwen_base', dtype=torch.bfloat16, device_map='cpu')
REF_TEXT = "And they're upside down on the ceiling! Nobody's ever done that in my snow globe! Wait. Wait. You fall off! You fall off my globe! Mom! They fall off!"
prompt = m.create_voice_clone_prompt(ref_audio=ref, ref_text=REF_TEXT)
# lines from the tone brief (claude/TONE.md), 8 words or fewer
lines = ["Ice palace! Slippy socks on!", "Cupid in an egg? Wild move, champ.", "And they're in!! Crowd goes wild!"]
for i, t in enumerate(lines):
    if i + 1 not in only: continue
    t0 = time.time(); wavs, sr = m.generate_voice_clone(text=t, language='English', voice_clone_prompt=prompt, do_sample=True, temperature=0.9)
    sf.write(f'/tmp/kidvoice/clone_{tag}_{i+1}_s{seed}.wav', wavs[0], sr); print(tag, i + 1, 'gen s', round(time.time() - t0), flush=True)
