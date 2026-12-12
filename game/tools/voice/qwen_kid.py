# Kid voice trial (2026-12-12, claude/TONE.md "Voice"). Needs: pip qwen-tts faster-whisper praat-parselmouth; models from Hugging Face in /tmp/qwen_vd and /tmp/qwen_base.
# Qwen3-TTS VoiceDesign on CPU: the Kid's voice from a written description. Usage: python3 -I qwen_kid.py <name> <seed> <who>
import sys, time, torch, numpy as np, soundfile as sf
from qwen_tts import Qwen3TTSModel
name, seed, who = sys.argv[1], int(sys.argv[2]), sys.argv[3]
torch.set_num_threads(2); torch.manual_seed(seed)
t0 = time.time()
m = Qwen3TTSModel.from_pretrained('/tmp/qwen_vd', dtype=torch.bfloat16, device_map='cpu')
print('load s', round(time.time() - t0), flush=True)
desc = {'boy': 'A nine-year-old boy with a high, bright, squeaky child voice.', 'girl': 'An eight-year-old girl with a high, bright, bouncy child voice.'}[who]
instruct = desc + (' He' if who == 'boy' else ' She') + ' commentates a toy race like an over-the-top TV sports announcer: fast, breathless, SHOUTING at the top of his lungs with wild excitement, voice cracking with joy; then suddenly stops, flat and deadpan; then whines loudly and tattles to Mom.'
text = "And they're upside down on the ceiling!! Nobody's ever done that in my snow globe! ... Wait. ... Wait. You fall off! You fall off my globe! Mom! They fall off!"
t0 = time.time()
wavs, sr = m.generate_voice_design(text=text, instruct=instruct, language='English', do_sample=True, temperature=0.9, max_new_tokens=400)
w = wavs[0]; sf.write(f'/tmp/kidvoice/{name}.wav', w, sr)
print(name, 'gen s', round(time.time() - t0), 'audio s', round(len(w) / sr, 1), 'sr', sr, flush=True)
