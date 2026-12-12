"""Render trending Sky-City BGM tracks & punchy SFX. Requires Python 3 and FFmpeg."""

from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory
import wave

RATE = 32000
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/assets/mission-audio"


def synth_wave(voice: str, phase: float, t: float, length: float) -> tuple[float, float]:
    if voice == "bell":
        tone = (sin(phase) + 0.25 * sin(phase * 2.71) * exp(-8 * t)) * exp(-3.8 * t)
        env = min(1.0, t / 0.008, (length - t) / 0.06)
        return tone, env
    if voice == "cowbell":
        # Classic TR-808 / Brazil Phonk metallic cowbell
        tone = tanh(2.2 * (sin(phase) + 0.85 * sin(phase * 1.483))) * exp(-9.5 * t)
        env = min(1.0, t / 0.003, (length - t) / 0.03)
        return tone, env
    if voice == "rhodes":
        tone = (sin(phase) + 0.24 * sin(phase * 2) * exp(-4 * t) + 0.08 * sin(phase * 3) * exp(-7 * t)) * exp(
            -1.35 * t
        )
        env = min(1.0, t / 0.014, (length - t) / 0.09)
        return tone, env
    if voice == "pad":
        tone = 0.54 * sin(phase) + 0.28 * sin(phase * 1.0045) + 0.18 * sin(phase * 2.002)
        env = min(1.0, t / 0.16, (length - t) / 0.22)
        return tone, env
    if voice == "arp":
        tone = tanh(1.4 * (sin(phase) + 0.45 * sin(phase * 2) + 0.22 * sin(phase * 3))) * exp(-5.5 * t)
        env = min(1.0, t / 0.006, (length - t) / 0.04)
        return tone, env
    if voice == "sitar":
        tone = tanh(1.8 * (sin(phase) + 0.65 * sin(phase * 2) + 0.35 * sin(phase * 3.01))) * exp(-4.8 * t)
        env = min(1.0, t / 0.007, (length - t) / 0.05)
        return tone, env
    if voice == "phonk808":
        # Heavy saturated 808 sub bass
        sub = sin(phase) + 0.38 * sin(phase * 2)
        tone = tanh(2.5 * sub) * exp(-2.4 * t)
        env = min(1.0, t / 0.005, (length - t) / 0.04)
        return tone, env
    tone = tanh(1.6 * (sin(phase) + 0.28 * sin(phase * 2))) * exp(-2.0 * t)
    env = min(1.0, t / 0.014, (length - t) / 0.07)
    return tone, env


def render(name: str, duration: float, notes: list[tuple], effects: list[tuple] = ()) -> None:
    count = max(1, round(duration * RATE))
    mix = [0.0] * count
    rng = Random(4022026)

    for start, midi, length, gain, voice in notes:
        freq = 440.0 * 2.0 ** ((midi - 69.0) / 12.0)
        offset = round(start * RATE)
        if offset >= count:
            continue
        samples_n = min(round(length * RATE), count - offset)
        for i in range(samples_n):
            t = i / RATE
            tone, env = synth_wave(voice, 2.0 * pi * freq * t, t, length)
            mix[offset + i] += gain * max(0.0, env) * tone

    eff_lengths = {
        "kick": 0.24,
        "punchkick": 0.28,
        "snap": 0.1,
        "clap": 0.16,
        "hat": 0.052,
        "air": 0.55,
        "stamp": 0.17,
        "vinyl": duration,
        "tabla": 0.18,
    }
    for start, kind, gain in effects:
        offset = round(start * RATE)
        if offset >= count:
            continue
        length = eff_lengths[kind]
        samples_n = min(round(length * RATE), count - offset)
        for i in range(samples_n):
            t = i / RATE
            env = min(1.0, t / 0.003, (length - t) / 0.018)
            if kind == "kick":
                tone = sin(2.0 * pi * (44.0 * t + 0.95 * (1.0 - exp(-58.0 * t)))) * exp(-18.0 * t)
            elif kind == "punchkick":
                tone = tanh(2.1 * sin(2.0 * pi * (52.0 * t + 1.25 * (1.0 - exp(-64.0 * t))))) * exp(-13.0 * t)
            elif kind == "clap":
                burst = 1.0 if (t < 0.012 or 0.016 < t < 0.03) else 0.72
                tone = rng.uniform(-1.0, 1.0) * burst * exp(-t * 22.0)
            elif kind == "tabla":
                tone = sin(2.0 * pi * (195.0 * t + 0.35 * (1.0 - exp(-42.0 * t)))) * exp(-17.0 * t)
            elif kind == "stamp":
                tone = (0.6 * sin(2.0 * pi * 115.0 * t) + 0.3 * rng.uniform(-1.0, 1.0)) * exp(-29.0 * t)
            elif kind == "vinyl":
                tone = (rng.uniform(-1.0, 1.0) * 0.25) if rng.random() < 0.018 else rng.uniform(-0.08, 0.08)
                env = 1.0
            else:
                tone = rng.uniform(-1.0, 1.0) * exp(-t / length * 3.2)
                if kind == "air":
                    env *= sin(pi * t / length)
            mix[offset + i] += tone * max(0.0, env) * gain

    samples = array("h", (round(tanh(s * 0.92) * 30500) for s in mix))
    with TemporaryDirectory() as temp:
        wav = Path(temp) / "cue.wav"
        with wave.open(str(wav), "wb") as f:
            f.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            f.writeframes(samples.tobytes())
        run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-c:a", "libmp3lame", "-b:a", "128k", str(OUT / f"{name}.mp3")],
            check=True,
        )


def render_mission_scores() -> None:
    def score(name: str, bpm: int, style: str) -> None:
        beat = 60.0 / bpm
        length = 32.0 * beat
        notes = []
        effects = []
        harmony = {
            "reunion": [45, 41, 48, 43],
            "red-alert": [36, 36, 39, 35],
            "after-hours": [48, 43, 45, 41],
            "sky-radio": [36, 39, 41, 43],
        }[name]
        for bar in range(8):
            root = harmony[(bar // 2) % 4]
            t = bar * 4 * beat
            for interval in (12, 19, 24):
                notes.append((t, root + interval, beat * 3.98, 0.078, "pad"))
            motif = (0, 7, 10, 7) if style != "calm" else (0, 4, 7, 12)
            for i, j in enumerate(motif):
                notes.append((t + i * beat, root + 24 + j, beat * 0.68, 0.12, "bell"))
            if style != "calm":
                for i in (0, 1.5, 2.5, 3.25):
                    effects.append((t + i * beat, "kick", 0.34))
                    notes.append((t + i * beat, root, beat * 0.48, 0.24, "bass"))
                for i in (1, 3):
                    effects.append((t + i * beat, "snap", 0.21))
                for i in range(8):
                    effects.append((t + i * beat / 2, "hat", 0.11))
                if style == "urgent":
                    for i in (0, 0.5, 2, 2.5):
                        notes.append((t + i * beat, root + 31, beat * 0.31, 0.14, "cowbell"))
        render(name, length, notes, effects)

    score("reunion", 106, "drive")
    score("red-alert", 144, "urgent")
    score("after-hours", 82, "calm")
    score("sky-radio", 132, "drive")


def render_trending_bgm() -> None:
    # 1. BRAZIL PHONK DRIFT (138 BPM - viral shorts cowbell hook + heavy 808 + triplet hats)
    beat = 60.0 / 138.0
    notes, effects = [], []
    prog = [36, 36, 39, 43]  # C2, C2, Eb2, G2
    cowbell_hook = [0, 7, 10, 12, 10, 7, 3, 7, 0, 7, 10, 12, 15, 12, 10, 7]
    for bar in range(8):
        root = prog[(bar // 2) % 4]
        t = bar * 4 * beat
        for i in (0, 0.75, 1.5, 2.5, 3.25):
            effects.append((t + i * beat, "punchkick", 0.46))
            notes.append((t + i * beat, root, beat * 0.65, 0.34, "phonk808"))
        for i in (1, 3):
            effects.append((t + i * beat, "clap", 0.32))
        for step in range(8):
            effects.append((t + step * beat * 0.5, "hat", 0.12))
            if bar % 2 == 1 and step == 7:
                for sub in (0.12, 0.24, 0.36):
                    effects.append((t + step * beat * 0.5 + sub * beat, "hat", 0.14))
        for step in range(8):
            note_off = cowbell_hook[(bar * 8 + step) % len(cowbell_hook)]
            notes.append((t + step * beat * 0.5, root + 36 + note_off, beat * 0.42, 0.22, "cowbell"))
        notes.append((t, root + 24, beat * 3.9, 0.05, "pad"))
    render("phonk-drift", 32.0 * beat, notes, effects)

    # 2. VICE NIGHT DRIVE / GTA SYNTHWAVE 84 (116 BPM)
    beat = 60.0 / 116.0
    notes, effects = [], []
    prog = [45, 41, 48, 43]  # A2, F2, C3, G2
    for bar in range(8):
        root = prog[(bar // 2) % 4]
        t = bar * 4 * beat
        for iv in (12, 15, 19):
            notes.append((t, root + iv, beat * 3.95, 0.07, "pad"))
        for i in range(4):
            effects.append((t + i * beat, "kick", 0.36))
        for i in (1, 3):
            effects.append((t + i * beat, "clap", 0.28))
            effects.append((t + i * beat, "air", 0.14))
        for step in range(16):
            effects.append((t + step * beat * 0.25, "hat", 0.07 if step % 2 else 0.11))
            notes.append((t + step * beat * 0.25, root, beat * 0.22, 0.19, "bass"))
            arp_iv = (0, 7, 12, 15)[step % 4]
            notes.append((t + step * beat * 0.25, root + 24 + arp_iv, beat * 0.21, 0.13, "arp"))
    render("gta-night-drive", 32.0 * beat, notes, effects)

    # 3. DESI STREET BASS / RUSH (128 BPM - tabla bounce + sitar pluck + 808)
    beat = 60.0 / 128.0
    notes, effects = [], []
    prog = [38, 38, 41, 40]  # D2 Phrygian flavor
    motif = [0, 1, 4, 7, 8, 7, 4, 1]
    for bar in range(8):
        root = prog[(bar // 2) % 4]
        t = bar * 4 * beat
        for i in (0, 1.5, 2.0, 3.0):
            effects.append((t + i * beat, "punchkick", 0.38))
            notes.append((t + i * beat, root, beat * 0.55, 0.26, "phonk808"))
        for i in (0.75, 1.25, 2.75, 3.5):
            effects.append((t + i * beat, "tabla", 0.28))
        for i in (1, 3):
            effects.append((t + i * beat, "clap", 0.26))
        for step in range(8):
            effects.append((t + step * beat * 0.5, "hat", 0.1))
            notes.append((t + step * beat * 0.5, root + 24 + motif[step], beat * 0.44, 0.17, "sitar"))
    render("desi-bass-rush", 32.0 * beat, notes, effects)

    # 4. CHAI & CLOUDS LOFI (86 BPM - Rhodes 7ths + vinyl texture)
    beat = 60.0 / 86.0
    notes, effects = [], [(0.0, "vinyl", 0.08)]
    chords = [
        [60, 64, 67, 71],  # Cmaj7
        [57, 60, 64, 67],  # Am7
        [53, 57, 60, 64],  # Fmaj7
        [55, 59, 62, 65],  # G7
    ]
    for bar in range(8):
        chord = chords[(bar // 2) % 4]
        t = bar * 4 * beat
        for idx, n in enumerate(chord):
            notes.append((t + idx * 0.025, n, beat * 3.85, 0.12, "rhodes"))
        notes.append((t, chord[0] - 24, beat * 1.8, 0.2, "bass"))
        notes.append((t + 2.5 * beat, chord[0] - 24, beat * 1.2, 0.17, "bass"))
        for i in (0, 2.25):
            effects.append((t + i * beat, "kick", 0.28))
        for i in (1, 3):
            effects.append((t + i * beat, "snap", 0.18))
        for step in range(8):
            effects.append((t + step * beat * 0.5, "hat", 0.06))
    render("lofi-skyline", 32.0 * beat, notes, effects)


def render_trending_sfx() -> None:
    # Existing crisp UI/story cues
    render("mission-start", 1.12, [(0, 62, 0.49, 0.24, "bell"), (0.18, 69, 0.74, 0.23, "bell")], [(0, "stamp", 0.5)])
    render("mission-done", 1.28, [(i * 0.13, n, 0.8, 0.22, "bell") for i, n in enumerate((62, 69, 74))], [(0, "stamp", 0.35)])
    render("alarm", 1.25, [(i * 0.22, 61 + (i % 2) * 6, 0.19, 0.34, "bass") for i in range(5)], [(0, "kick", 0.42)])
    render("bypass", 1.03, [(i * 0.11, n, 0.56, 0.24, "bell") for i, n in enumerate((57, 60, 64, 69))], [(0, "stamp", 0.45)])
    render("projector", 0.74, [(0, 47, 0.55, 0.13, "pad")], [(i * 0.072, "stamp", 0.2 - i * 0.013) for i in range(7)])

    # 1. VINE BOOM (heavy meme sub drop + punch transient)
    boom_len = 1.45
    notes = [(0.0, 28, 1.35, 0.65, "phonk808"), (0.0, 40, 0.75, 0.35, "bass")]
    render("vine-boom", boom_len, notes, [(0.0, "punchkick", 0.7), (0.02, "air", 0.35)])

    # 2. CAR CRASH (impact thump + crunch scatter + metallic shard bell)
    crash_notes = [(0.0, 31, 0.45, 0.42, "phonk808"), (0.01, 43, 0.32, 0.25, "cowbell"), (0.04, 71, 0.28, 0.12, "cowbell")]
    crash_eff = [(0.0, "punchkick", 0.78), (0.01, "clap", 0.65), (0.04, "air", 0.7), (0.09, "snap", 0.45)]
    render("car-crash", 0.85, crash_notes, crash_eff)

    # 3. TURBO WHOOSH (upward synth sweep + rush)
    whoosh_notes = [(i * 0.045, 48 + i * 3, 0.16, 0.18, "arp") for i in range(9)]
    render("turbo-whoosh", 0.7, whoosh_notes, [(0.0, "air", 0.68), (0.08, "air", 0.48)])

    # 4. AIR STUNT FANFARE
    stunt_notes = [(i * 0.075, n, 0.55, 0.22, "bell") for i, n in enumerate((64, 68, 71, 76, 83))]
    render("air-stunt", 1.15, stunt_notes, [(0.0, "punchkick", 0.32), (0.15, "clap", 0.22)])

    # 5. RUPIYA COIN DING
    coin_notes = [(0.0, 83, 0.22, 0.24, "bell"), (0.07, 88, 0.42, 0.26, "bell")]
    render("coin-rupiya", 0.55, coin_notes, [(0.0, "hat", 0.12)])

    # 6. DUAL-TONE CYBER HORN
    horn_notes = [
        (0.0, 62, 0.24, 0.26, "arp"),
        (0.0, 66, 0.24, 0.26, "arp"),
        (0.28, 62, 0.32, 0.24, "arp"),
        (0.28, 66, 0.32, 0.24, "arp"),
    ]
    render("horn-cyber", 0.65, horn_notes, [])

    # 7. MATRIX GLITCH TWIST (staggered FM glitch zap for reality tear reveal)
    glitch_notes = [
        (0.0, 38, 0.9, 0.35, "phonk808"),
        (0.05, 79, 0.12, 0.24, "cowbell"),
        (0.14, 52, 0.15, 0.24, "arp"),
        (0.24, 86, 0.18, 0.2, "cowbell"),
        (0.36, 44, 0.45, 0.28, "pad"),
    ]
    render("glitch-twist", 1.1, glitch_notes, [(0.0, "clap", 0.5), (0.15, "air", 0.55)])


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    render_mission_scores()
    render_trending_bgm()
    render_trending_sfx()
    print(f"Rendered all MP3 tracks & SFX into {OUT}")
