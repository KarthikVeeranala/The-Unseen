"""Voice generator for THE UNSEEN: FIRST CONTACT.

Uses Gemini Native TTS (`gemini-2.5-flash-preview-tts` via `GEMINI_API_KEY`) as
primary actor-directed synthesizer with automatic fallback to local `edge-tts`
(`en-IN-PrabhatNeural` / `en-IN-NeerjaExpressiveNeural`), then applies per-role
schoolroom or AM-radio horror DSP via `imageio-ffmpeg` + `numpy`.

Usage:
  C:/Users/bhupa/AppData/Local/Python/bin/python.exe generate_voices.py --audition
  C:/Users/bhupa/AppData/Local/Python/bin/python.exe generate_voices.py --all
  C:/Users/bhupa/AppData/Local/Python/bin/python.exe generate_voices.py --validate
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import wave
from pathlib import Path

import edge_tts
import imageio_ffmpeg
import numpy as np
from google import genai
from google.genai import types

ROOT_DIR = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT_DIR / "docs" / "dialogue_manifest.json"
AUDIO_DIR = ROOT_DIR / "public" / "assets" / "audio"
VOICES_DIR = AUDIO_DIR / "voices"
AUDITION_DIR = AUDIO_DIR / "auditions"
STATIC_BED_PATH = AUDIO_DIR / "oga_static_ScatterNoise1.mp3"
OUTPUT_MANIFEST_PATH = VOICES_DIR / "voice_manifest.json"
SAMPLE_RATE = 24000

TARGET_RMS = {
    "hallway_guy": 0.135,
    "hallway_girl": 0.135,
    "radio_antagonist": 0.085,
    "memory_echo": 0.038,
}


def get_ffmpeg() -> str:
    return imageio_ffmpeg.get_ffmpeg_exe()


def write_pcm16_wav(path: Path, samples: np.ndarray, sample_rate: int = SAMPLE_RATE) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(samples, -0.98, 0.98)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm.tobytes())


def read_wav_mono(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        nch = wf.getnchannels()
        raw = wf.readframes(wf.getnframes())
    data = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if nch > 1:
        data = data.reshape(-1, nch).mean(axis=1)
    return data, sr


def run_ffmpeg(args: list[str]) -> None:
    cmd = [get_ffmpeg(), "-y", "-hide_banner", "-loglevel", "error", *args]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {res.stderr.strip()}")


def synthesize_elevenlabs(api_key: str, cue: dict, raw_wav: Path) -> bool:
    voice_id = cue["elevenlabs_voice_id"]
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128"
    raw_settings = dict(
        cue.get(
            "elevenlabs_settings",
            {"stability": 0.0, "similarity_boost": 0.78, "speed": 0.88},
        )
    )
    # eleven_v3 strictly accepts discrete stability values: 0.0 (Creative), 0.5 (Natural), 1.0 (Robust)
    stab = float(raw_settings.get("stability", 0.0))
    raw_settings["stability"] = min((0.0, 0.5, 1.0), key=lambda x: abs(x - stab))
    payload = {
        "text": cue.get("v3_text", cue["spoken_text"]),
        "model_id": "eleven_v3",
        "voice_settings": raw_settings,
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            mp3_bytes = resp.read()
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", "ignore")
        raise RuntimeError(f"HTTP {err.code}: {detail[:260]}") from err

    mp3_path = raw_wav.with_suffix(".mp3")
    mp3_path.write_bytes(mp3_bytes)
    run_ffmpeg(["-i", str(mp3_path), "-ar", str(SAMPLE_RATE), "-ac", "1", str(raw_wav)])
    mp3_path.unlink(missing_ok=True)
    return True


def synthesize_gemini(client: genai.Client, cue: dict, raw_wav: Path) -> bool:
    style = cue["director_prompt"].rstrip(". ")
    attempts = [
        f"Acting direction — {style}. Speak naturally as a real person, not a narrator: \"{cue['spoken_text']}\"",
        f"Speak naturally in a grounded conversational voice: \"{cue['spoken_text']}\"",
    ]
    parts = None
    last_reason = None
    for prompt in attempts:
        response = client.models.generate_content(
            model="gemini-2.5-flash-preview-tts",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_modalities=["AUDIO"],
                speech_config=types.SpeechConfig(
                    voice_config=types.VoiceConfig(
                        prebuilt_voice_config=types.PrebuiltVoiceConfig(
                            voice_name=cue["voice_name"]
                        )
                    )
                ),
            ),
        )
        cand = response.candidates[0]
        last_reason = cand.finish_reason
        if cand.content and getattr(cand.content, "parts", None):
            parts = cand.content.parts
            break
    if not parts:
        raise RuntimeError(f"Gemini TTS returned empty content (finish_reason={last_reason})")
    audio_chunks = [p.inline_data for p in parts if getattr(p, "inline_data", None)]
    if not audio_chunks:
        raise RuntimeError("Gemini TTS returned no inline_data")

    blob = audio_chunks[0]
    mime = (blob.mime_type or "").lower()
    if "l16" in mime or "pcm" in mime:
        pcm = np.frombuffer(blob.data, dtype=np.int16).astype(np.float32) / 32768.0
        write_pcm16_wav(raw_wav, pcm, SAMPLE_RATE)
    else:
        tmp_in = raw_wav.with_suffix(".bin")
        tmp_in.write_bytes(blob.data)
        run_ffmpeg(["-i", str(tmp_in), "-ar", str(SAMPLE_RATE), "-ac", "1", str(raw_wav)])
        tmp_in.unlink(missing_ok=True)
    return True


async def _edge_save(cue: dict, mp3_path: Path) -> None:
    comm = edge_tts.Communicate(
        cue["spoken_text"],
        voice=cue["fallback_voice"],
        rate=cue.get("fallback_rate", "+0%"),
        pitch=cue.get("fallback_pitch", "+0Hz"),
    )
    await comm.save(str(mp3_path))


def synthesize_edge_fallback(cue: dict, raw_wav: Path) -> None:
    mp3_path = raw_wav.with_suffix(".mp3")
    asyncio.run(_edge_save(cue, mp3_path))
    run_ffmpeg(["-i", str(mp3_path), "-ar", str(SAMPLE_RATE), "-ac", "1", str(raw_wav)])
    mp3_path.unlink(missing_ok=True)


def apply_dsp(raw_wav: Path, out_wav: Path, profile: str, tmp_dir: Path) -> dict:
    trimmed = tmp_dir / f"{out_wav.stem}_trim.wav"
    trim_filter = (
        "silenceremove=start_periods=1:start_threshold=-46dB:"
        "stop_periods=-1:stop_threshold=-46dB:stop_duration=0.22"
    )
    run_ffmpeg(["-i", str(raw_wav), "-af", trim_filter, "-ar", str(SAMPLE_RATE), "-ac", "1", str(trimmed)])

    processed = tmp_dir / f"{out_wav.stem}_fx.wav"
    if profile == "hallway_guy":
        af = "highpass=f=80,equalizer=f=240:width_type=q:width=1.0:g=1.2"
        run_ffmpeg(["-i", str(trimmed), "-af", af, str(processed)])
        audio, _ = read_wav_mono(processed)
    elif profile == "hallway_girl":
        af = "highpass=f=95,equalizer=f=2400:width_type=q:width=1.2:g=0.8"
        run_ffmpeg(["-i", str(trimmed), "-af", af, str(processed)])
        audio, _ = read_wav_mono(processed)
    elif profile == "memory_echo":
        af = "highpass=f=480,lowpass=f=3200,aecho=0.8:0.7:65|145|235:0.42|0.25|0.12"
        run_ffmpeg(["-i", str(trimmed), "-af", af, str(processed)])
        audio, _ = read_wav_mono(processed)
    elif profile == "radio_antagonist":
        main_shift = tmp_dir / f"{out_wav.stem}_mainshift.wav"
        sub_wav = tmp_dir / f"{out_wav.stem}_sub.wav"
        band_wav = tmp_dir / f"{out_wav.stem}_band.wav"
        # Deepen primary voice slightly (-2 semitones) + eerie close delay
        run_ffmpeg(
            [
                "-i",
                str(trimmed),
                "-af",
                "asetrate=24000*0.89,aresample=24000,atempo=1.123,aecho=0.8:0.75:45|95:0.25|0.12",
                str(main_shift),
            ]
        )
        # Demonic sub-harmonic layer (-7 semitones) with creepy spirit-box 18Hz tremolo
        run_ffmpeg(
            [
                "-i",
                str(trimmed),
                "-af",
                "asetrate=24000*0.667,aresample=24000,atempo=1.499,lowpass=f=1200,tremolo=f=18:d=0.45",
                str(sub_wav),
            ]
        )
        run_ffmpeg(
            [
                "-i",
                str(main_shift),
                "-af",
                "highpass=f=240,lowpass=f=3200,equalizer=f=2100:width_type=q:width=1.2:g=2.5",
                str(band_wav),
            ]
        )
        main_sig, _ = read_wav_mono(band_wav)
        sub_sig, _ = read_wav_mono(sub_wav)
        n = min(len(main_sig), len(sub_sig))
        blended = main_sig[:n] + 0.44 * sub_sig[:n]
        # Sinister transistor overdrive for razor edge
        blended = np.tanh(blended * 2.15) / 1.35

        # Pad 0.28s lead/tail squelch and overlay real OGA static if available
        pad = int(0.28 * SAMPLE_RATE)
        padded = np.zeros(len(blended) + pad * 2, dtype=np.float32)
        padded[pad : pad + len(blended)] = blended

        # Two tiny ~38ms dropout stutters inside transmission
        if len(padded) > SAMPLE_RATE * 2:
            for frac in (0.37, 0.72):
                idx = int(len(padded) * frac)
                cut = int(0.038 * SAMPLE_RATE)
                padded[idx : idx + cut] *= 0.08

        if STATIC_BED_PATH.exists():
            static_wav = tmp_dir / "static_24k.wav"
            if not static_wav.exists():
                run_ffmpeg(["-i", str(STATIC_BED_PATH), "-ar", str(SAMPLE_RATE), "-ac", "1", str(static_wav)])
            st, _ = read_wav_mono(static_wav)
            if len(st) > 0:
                reps = int(np.ceil(len(padded) / len(st)))
                bed = np.tile(st, reps)[: len(padded)]
                env = np.full(len(padded), 0.06, dtype=np.float32)
                env[:pad] = 0.20
                env[-pad:] = 0.18
                padded = padded + bed * env
        audio = padded
    else:
        audio, _ = read_wav_mono(trimmed)

    rms = float(np.sqrt(np.mean(audio**2))) if len(audio) else 0.0
    target = TARGET_RMS.get(profile, 0.13)
    if rms > 1e-5:
        audio = audio * (target / rms)

    peak = float(np.max(np.abs(audio))) if len(audio) else 0.0
    if peak > 0.96:
        audio = audio * (0.96 / peak)

    write_pcm16_wav(out_wav, audio, SAMPLE_RATE)
    final_rms = float(np.sqrt(np.mean(audio**2))) if len(audio) else 0.0
    final_peak = float(np.max(np.abs(audio))) if len(audio) else 0.0
    return {
        "durationSec": round(len(audio) / SAMPLE_RATE, 2),
        "rms": round(final_rms, 4),
        "peak": round(final_peak, 4),
    }


def generate_cues(audition_only: bool) -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    cues = [c for c in manifest if c.get("audition")] if audition_only else manifest

    el_key = os.environ.get("ELEVENLABS_API_KEY")
    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    client = genai.Client(api_key=api_key) if (api_key and not el_key) else None
    if not el_key and not client:
        print("[WARN] No ELEVENLABS_API_KEY or GEMINI_API_KEY set — falling back to local edge-tts (US/UK neural).", file=sys.stderr)

    results = []
    with tempfile.TemporaryDirectory(prefix="unseen_tts_") as tmp:
        tmp_dir = Path(tmp)
        for idx, cue in enumerate(cues, 1):
            cue_id = cue["cue_id"]
            if audition_only:
                out_wav = AUDITION_DIR / f"audition_{cue['speaker'].lower()}.wav"
            else:
                out_wav = (AUDIO_DIR / cue["output_rel"]).resolve()

            raw_wav = tmp_dir / f"{cue_id}_raw.wav"
            engine = "edge-tts"
            if el_key:
                try:
                    synthesize_elevenlabs(el_key, cue, raw_wav)
                    engine = "elevenlabs-v3"
                except Exception as exc:
                    print(f"[FALLBACK] {cue_id} ElevenLabs error ({exc}); using {cue['fallback_voice']}")
                    synthesize_edge_fallback(cue, raw_wav)
            elif client is not None:
                try:
                    synthesize_gemini(client, cue, raw_wav)
                    engine = "gemini-2.5-flash-preview-tts"
                except Exception as exc:
                    print(f"[FALLBACK] {cue_id} Gemini error ({exc}); using {cue['fallback_voice']}")
                    synthesize_edge_fallback(cue, raw_wav)
            else:
                synthesize_edge_fallback(cue, raw_wav)

            stats = apply_dsp(raw_wav, out_wav, cue["dsp_profile"], tmp_dir)
            entry = {
                "cue_id": cue_id,
                "speaker": cue["speaker"],
                "file": str(out_wav.relative_to(AUDIO_DIR)).replace("\\", "/"),
                "engine": engine,
                **stats,
            }
            results.append(entry)
            print(f"[{idx}/{len(cues)}] {cue_id} -> {entry['file']} ({entry['durationSec']}s, rms={entry['rms']}, {engine})")

    if not audition_only:
        OUTPUT_MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT_MANIFEST_PATH.write_text(json.dumps(results, indent=2), encoding="utf-8")
        print(f"Wrote {len(results)} cues to {OUTPUT_MANIFEST_PATH}")


def validate_manifest() -> int:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    if not OUTPUT_MANIFEST_PATH.exists():
        print(f"[ERROR] Missing {OUTPUT_MANIFEST_PATH}", file=sys.stderr)
        return 1
    generated = {item["cue_id"]: item for item in json.loads(OUTPUT_MANIFEST_PATH.read_text(encoding="utf-8"))}
    failures = 0
    for cue in manifest:
        cid = cue["cue_id"]
        out_wav = (AUDIO_DIR / cue["output_rel"]).resolve()
        if cid not in generated or not out_wav.exists():
            print(f"[FAIL] Missing {cid} -> {out_wav}")
            failures += 1
            continue
        sig, sr = read_wav_mono(out_wav)
        dur = len(sig) / sr
        rms = float(np.sqrt(np.mean(sig**2))) if len(sig) else 0.0
        peak = float(np.max(np.abs(sig))) if len(sig) else 0.0
        if sr != SAMPLE_RATE or dur < 0.6 or peak > 0.985 or rms < 0.015:
            print(f"[FAIL] {cid}: sr={sr}, dur={dur:.2f}s, rms={rms:.4f}, peak={peak:.4f}")
            failures += 1
    print(f"Validated {len(manifest)} cues: {failures} failure(s).")
    return 1 if failures else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate voices for THE UNSEEN: FIRST CONTACT")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--audition", action="store_true", help="Generate 3 audition WAVs only")
    group.add_argument("--all", action="store_true", help="Generate all dialogue WAVs and manifest")
    group.add_argument("--validate", action="store_true", help="Validate generated WAVs and manifest")
    args = parser.parse_args()

    if args.validate:
        return validate_manifest()
    generate_cues(audition_only=args.audition)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
