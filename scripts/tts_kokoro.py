#!/usr/bin/env python3
"""
Reads narration lines aloud with Kokoro, a free voice model that runs on this
computer (Apache-2.0 model, MIT kokoro-onnx library). Nothing is sent anywhere.

    python scripts/tts_kokoro.py job.json

job.json:
    {"outDir": "...", "voice": "am_michael*0.6+am_fenrir*0.4", "speed": 1.0,
     "modelDir": "~/.cache/kokoro-onnx",
     "items": [{"id": "b001", "text": "You wake up...", "speed": 1.1}, ...]}  (speed per line is optional)

Writes <outDir>/<id>.wav (24 kHz mono) for each item and prints one JSON line:
    {"durations": {"b001": 3.42, ...}}
Lines whose wav already exists with the same text are reused.

The voice is a mix of American male Kokoro voices (no real person's voice);
since 2026-12-01 fenrir-led for more expression (pitch range 12 vs 9 semitones).
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

# Letters spelled out, so "IQ" is read "I Q" and not as a word
SPELL = {"IQ": "I Q", "AI": "A I", "TV": "T V", "PE": "P E", "DNA": "D N A", "GPS": "G P S"}


def speakable(text: str) -> str:
    for k, v in SPELL.items():
        text = re.sub(rf"\b{k}\b", v, text)
    return text.replace("—", ", ").replace("–", ", ").replace("…", "...")


def blend(km, spec: str):
    style = None
    for part in spec.split("+"):
        name, _, wt = part.partition("*")
        v = km.get_voice_style(name.strip()) * float(wt or 1)
        style = v if style is None else style + v
    return style


def main():
    job = json.load(open(sys.argv[1]))
    model_dir = os.path.expanduser(job.get("modelDir") or "~/.cache/kokoro-onnx")
    out = job["outDir"]
    os.makedirs(out, exist_ok=True)
    km = Kokoro(os.path.join(model_dir, "kokoro-v1.0.onnx"), os.path.join(model_dir, "voices-v1.0.bin"))
    style = blend(km, job.get("voice") or "am_michael*0.6+am_fenrir*0.4")
    speed = float(job.get("speed") or 1.0)
    durations = {}
    for it in job["items"]:
        wav = os.path.join(out, f"{it['id']}.wav")
        txt = os.path.join(out, f"{it['id']}.txt")
        text = it["text"].strip()
        sp = float(it.get("speed") or speed)
        key = f"{text}\n#speed={sp:.3f}\n#voice={job.get('voice')}"
        if os.path.exists(wav) and os.path.exists(txt) and open(txt).read() == key:
            durations[it["id"]] = sf.info(wav).duration
            continue
        pcm, sr = km.create(speakable(text), voice=style, speed=sp, lang="en-us")
        pcm = np.asarray(pcm, dtype=np.float32)
        # trim the model's leading/trailing silence, keep 60 ms either side
        loud = np.where(np.abs(pcm) > 0.01)[0]
        if len(loud):
            pad = int(0.06 * sr)
            pcm = pcm[max(0, loud[0] - pad): min(len(pcm), loud[-1] + pad)]
        peak = float(np.max(np.abs(pcm))) or 1.0
        sf.write(wav, pcm * (0.89 / peak), sr, subtype="PCM_16")
        open(txt, "w").write(key)
        durations[it["id"]] = len(pcm) / sr
    print(json.dumps({"durations": durations}))


if __name__ == "__main__":
    main()
