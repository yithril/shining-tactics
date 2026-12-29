"""Makes the game's starter sounds: weighty, brassy and echoing, in the manner of 16-bit console tactics games.

Everything is synthesised here, or a free recording from sound-sources with weight added beneath it.
Run: python scripts/make_sounds.py [kind ...]   (needs numpy and ffmpeg)
"""
import subprocess, sys
from pathlib import Path
import numpy as np

SR = 44100
HERE = Path(__file__).parent
OUT = HERE.parent / 'public/assets/approved/audio/sfx'
rng = np.random.default_rng(7)
TAU = 2 * np.pi

t_ = lambda d: np.arange(int(SR * d)) / SR
fall = lambda t, half: 0.5 ** (t / half)
def swell(t, up, down): return np.minimum(1, t / up) * np.clip((t[-1] - t) / down, 0, 1)

def fm(freq, d, ratio=1.0, bite=2.0, half=0.12, bite_half=None, slide=None, up=0.002, warm=0.0):
    """One voice of the old console's sound chip: a wave bent by another wave."""
    t = t_(d)
    f = np.full_like(t, freq) if slide is None else freq * (slide / freq) ** (t / d)
    phase = np.cumsum(f) / SR * TAU
    index = bite * fall(t, bite_half or half) + warm
    return np.sin(phase + index * np.sin(phase * ratio)) * fall(t, half) * np.minimum(1, t / up)

def band(x, lo, hi):
    s = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(s / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4), len(x))

noise = lambda d: rng.uniform(-1, 1, int(SR * d))

def sweep(d, path, width=0.5):
    """Rushing air whose pitch follows `path`: a list of (time from 0 to 1, Hz)."""
    x = noise(d); out = np.zeros_like(x); size = 2048; hop = 512; win = np.hanning(size)
    f = np.fft.rfftfreq(size, 1 / SR)
    for i in range(0, len(x) - size, hop):
        c = np.interp(i / len(x), [p[0] for p in path], [p[1] for p in path])
        shape = np.exp(-0.5 * (np.log2(np.maximum(f, 1) / c) / width) ** 2)
        out[i:i + size] += np.fft.irfft(np.fft.rfft(x[i:i + size] * win) * shape, size) * win
    return out / (np.abs(out).max() + 1e-9)

def mix(*parts):
    """Parts are (sound, start in seconds, loudness)."""
    n = max(int(at * SR) + len(s) for s, at, _ in parts); out = np.zeros(n)
    for s, at, k in parts: i = int(at * SR); out[i:i + len(s)] += s * k
    return out

def hall(x, wet=0.3, half=0.16, tail=0.9, bright=4200):
    """The room around it."""
    t = t_(tail); room = band(noise(tail), 180, bright) * fall(t, half); room /= np.sqrt((room ** 2).sum())
    n = len(x) + len(room); size = 1 << (n - 1).bit_length()
    wetted = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(room, size), size)[:n]
    return np.pad(x, (0, len(room))) * (1 - wet * 0.4) + wetted * wet

grit = lambda x, k=2.0: np.tanh(x / (np.abs(x).max() + 1e-9) * k)
def thump(freq=120, low=42, d=0.5, half=0.1): return fm(freq, d, 1, 0.6, half, 0.02, slide=low)
def boom(d=0.9, half=0.16): return grit(band(noise(d), 30, 170) * fall(t_(d), half), 1.6)
def crunch(d=0.2, half=0.03, lo=300, hi=5000): return grit(band(noise(d), lo, hi) * fall(t_(d), half), 3)
def ring(freq, d=1.0, half=0.16): return sum(fm(freq * m, d, 1.41, 1.2, half / (1 + i * 0.35)) / (1 + i * 0.5) for i, m in enumerate([1, 1.52, 2.33, 3.17]))
def bell(freq, d=1.4, half=0.28): return fm(freq, d, 3.5, 1.1, half, half * 0.35, up=0.004) + 0.4 * fm(freq * 1.003, d, 1, 0.3, half)

def brass(freq, d, loud=1.0):
    t = t_(d); vib = 1 + 0.004 * np.sin(TAU * 5.2 * t) * np.clip((t - 0.25) / 0.3, 0, 1); out = 0
    for tune in (0.997, 1.0, 1.004):
        ph = np.cumsum(freq * tune * vib) / SR * TAU
        index = 0.8 + 2.1 * np.minimum(1, t / 0.05) * (0.55 + 0.45 * fall(t, 0.12))
        out = out + np.sin(ph + index * np.sin(ph))
    return out / 3 * swell(t, 0.025, 0.07) * loud

NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'])}
hz = lambda n: 440 * 2 ** ((NOTE[n[:-1]] + 12 * int(n[-1]) - 57) / 12)
def chord(names, d, k=0.3): return sum(brass(hz(n), d) for n in names.split()) * k
def drum(d=0.6): return mix((thump(105, 62, d, 0.13), 0, 1), (band(noise(0.12), 100, 900) * fall(t_(0.12), 0.02), 0, 0.5))
def cymbal(d=1.6, half=0.4): return band(noise(d), 4500, 13000) * fall(t_(d), half)

def rec(kind):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(HERE / f'sound-sources/{kind}.mp3'), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float); return x / np.abs(x).max()

def deeper(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)

def shards(n, spread, lo, hi, half=0.05):
    return mix(*[(fm(rng.uniform(lo, hi), 0.4, 2.76, 1.4, half * rng.uniform(0.6, 1.8)), rng.beta(1.1, 3) * spread, rng.uniform(0.15, 0.5)) for _ in range(n)])

def pad(names, d, up, down):
    t = t_(d); return sum(np.sin(TAU * hz(n) * k * t + 0.5 * np.sin(TAU * hz(n) * t)) for n in names.split() for k in (0.998, 1.003)) * swell(t, up, down) * 0.1

def crackle(d, rate):
    x = np.zeros(int(SR * d)); hits = rng.integers(0, len(x), int(rate * d)); x[hits] = rng.uniform(-1, 1, len(hits)); return band(x, 900, 7000) * 8

def wander(d, speed, low=0.0):
    """Drifts up and down between `low` and 1, the way flames do."""
    n = max(4, int(d * speed) + 3); return np.interp(t_(d), np.linspace(0, d, n), rng.uniform(low, 1, n))

def pops(d, rate, big=1.0):
    """Wood and embers snapping: many small ticks, a few loud cracks, never evenly spaced."""
    x = np.zeros(int(SR * (d + 0.1)))
    for at in rng.uniform(0, d, rng.poisson(rate * d)):
        size = min(1.0, 0.09 * rng.pareto(1.5) + 0.05) * big; long = 0.012 + 0.05 * size; low = rng.uniform(500, 2600)
        tick = band(noise(long * 2), low, low * rng.uniform(2, 4)) * fall(t_(long * 2), long * 0.22)
        i = int(at * SR); tick = tick[:len(x) - i]; x[i:i + len(tick)] += tick / (np.abs(tick).max() + 1e-9) * size
    return x[:int(SR * d)]

def flames(d, low=70, high=520):
    """The steady roar under a fire, fluttering, with a little hiss on top."""
    return grit(band(noise(d), low, high) * (0.45 + 0.55 * wander(d, 9)) * (0.6 + 0.4 * wander(d, 2.5)), 1.3) + 0.09 * band(noise(d), 2500, 9000) * wander(d, 12, 0.2)

def cry(d, path, k=1.0):
    """A great bird calling, its voice following `path`: a list of (time from 0 to 1, Hz)."""
    t = t_(d); f = np.interp(t / d, [p[0] for p in path], [p[1] for p in path]) * (1 + 0.022 * np.sin(TAU * 11 * t) * np.clip(t / d * 2 - 0.5, 0, 1))
    ph = np.cumsum(f) / SR * TAU
    voice = np.sin(ph + 1.3 * np.sin(ph) + 0.5 * np.sin(ph * 2)) + 0.35 * np.sin(ph * 1.5 + 0.8 * np.sin(ph))
    return (voice * 0.7 + band(noise(d), 1500, 6000) * 0.5) * swell(t, 0.05, d * 0.55) * k

AH, UH, EE, OO = ((700, 1), (1150, 0.6), (2600, 0.28), (3500, 0.12)), ((560, 1), (950, 0.6), (2300, 0.2), (3300, 0.08)), ((330, 1), (2100, 0.6), (2900, 0.4), (3700, 0.2)), ((340, 1), (780, 0.45), (2300, 0.08))
def throat(x, shape, tract=1.0):
    """The sound of a voice box after it has gone through a mouth. A bigger `tract` is a smaller creature."""
    f = np.fft.rfftfreq(len(x), 1 / SR); s = np.fft.rfft(x)
    return np.fft.irfft(s * (sum(k * np.exp(-0.5 * ((f - c * tract) / (70 * tract + c * tract * 0.075)) ** 2) for c, k in shape) + 0.015), len(x))

def voice(f, rough=0.0):
    """A voice box buzzing at the pitches in `f`. `rough` makes it growl, an octave under itself."""
    n = len(f); shaky = 1 + 0.012 * np.interp(np.arange(n), np.linspace(0, n, n // 300 + 2), rng.normal(0, 1, n // 300 + 2)) * (1 + 3 * rough)
    ph = np.cumsum(f * shaky) / SR; saw = 1 - 2 * (ph % 1)
    return saw * (1 - rough * 0.75 * (np.sin(np.pi * ph) ** 2)) + rough * 0.35 * rng.uniform(-1, 1, n) * (ph % 1 < 0.4)

def laugh(n, pitch, beat, tract, rough, shape=AH, drop=0.75):
    """Ha ha ha: each one starts with breath, and they sink and tire toward the end."""
    parts = []; at = 0.0
    for i in range(n):
        k = i / max(1, n - 1); d = beat * rng.uniform(0.72, 0.9) * (1.7 if i == n - 1 else 1); t = t_(d)
        f = pitch * (1 + 0.18 * np.sin(np.pi * min(1, k * 1.6))) * (drop ** k) * rng.uniform(0.95, 1.06) * (1.12 - 0.3 * t / d)
        x = voice(f, rough) * np.minimum(1, t / 0.02) * np.clip((d - t) / (d * 0.6), 0, 1) + 0.45 * noise(d) * fall(t, 0.028)
        parts.append((throat(x, shape, tract * rng.uniform(0.97, 1.04)), at, (0.65 + 0.5 * np.sin(np.pi * (0.25 + 0.6 * k))))); at += beat * rng.uniform(0.92, 1.12)
    x = mix(*parts); return x / np.abs(x).max()

def far(x, how):
    """Heard from further off: duller, and mostly echo."""
    y = hall(band(x, 160, 6500 * (1 - how) + 900), 0.25 + 0.7 * how, 0.35 + 0.4 * how, 1.8); return y / np.abs(y).max() * (1 - 0.6 * how)

def moan(d, path, shape, k=1.0):
    t = t_(d); f = np.interp(t / d, [p[0] for p in path], [p[1] for p in path]) * (1 + 0.02 * np.sin(TAU * rng.uniform(4, 5.5) * t))
    x = throat(voice(f) + 0.5 * noise(d), shape, rng.uniform(0.9, 1.1)) * swell(t, d * 0.35, d * 0.45); return x / np.abs(x).max() * k

def eerie(d=10.8):
    """Something is wrong here: a low throb, glassy notes sliding out of tune, whispers, a broken music box."""
    t = t_(d); parts = [(sum(np.sin(TAU * f * t + p) for f, p in ((55, 0), (56.1, 1), (77.8, 2), (110.7, 3))) * 0.16 * wander(d, 0.7, 0.4), 0, 1)]
    for f, to, at, long, k in ((1244, 1175, 0.6, 4.2, 0.05), (1318, 1397, 1.6, 4.4, 0.045), (932, 880, 4.4, 4.2, 0.06), (1480, 1568, 6.2, 3.8, 0.04), (1396, 1318, 7.0, 3.6, 0.045)):
        s = t_(long); g = np.interp(s / long, [0, 0.4, 1], [f, f, to]) * (1 + 0.004 * np.sin(TAU * 4.3 * s)); parts.append((np.sin(TAU * np.cumsum(g) / SR) * swell(s, long * 0.45, long * 0.45), at, k))
    for at, long, shape, k in ((1.2, 1.5, EE, 0.3), (3.1, 1.9, AH, 0.24), (5.6, 1.4, EE, 0.3), (7.4, 2.0, UH, 0.28), (9.0, 1.4, EE, 0.32)):
        s = t_(long); w = throat(noise(long) * (0.25 + np.clip(np.sin(TAU * 3.1 * s + 1.4 * np.sin(TAU * 1.3 * s)), 0, 1)), shape, 1.15); parts.append((w / np.abs(w).max() * swell(s, 0.4, 0.7), at, k))
    for at, f in ((0.9, 1047), (1.6, 1245), (2.35, 988), (4.9, 1047), (5.75, 1245), (6.8, 932), (9.3, 740)): parts.append((fm(f * rng.uniform(0.985, 1.012), 1.3, 3.5, 0.7, 0.3, 0.05), at, 0.075))
    return hall(mix(*parts), 0.55, 0.7, 2.2) * 1.0

def demon_laugh():
    """One slow laugh with a much deeper copy of itself on the same beats, so every "ha" stays clear."""
    x = laugh(7, 92, 0.36, 0.8, 0.85); t = t_(len(x) / SR); low = throat(x * np.sin(TAU * 46 * t), UH, 0.7); low /= np.abs(low).max()
    return hall(mix((x, 0, 1.0), (low, 0, 0.7)), 0.22, 0.3, 1.4)

SOUNDS = {
    # Fighting. Every blow has a crack, a body and an echo.
    'windup': lambda: hall(mix((deeper(rec('windup'), 0.85), 0, 0.8), (sweep(0.45, [(0, 160), (1, 420)], 0.7) * swell(t_(0.45), 0.3, 0.1), 0, 0.35)), 0.2),
    'swing': lambda: hall(mix((sweep(0.42, [(0, 260), (0.45, 1500), (1, 330)], 0.55) * swell(t_(0.42), 0.16, 0.2), 0, 1), (deeper(rec('swing'), 0.8), 0.06, 0.5)), 0.25),
    'gunshot': lambda: hall(mix((crunch(0.12, 0.012, 300, 9000), 0, 1.2), (crunch(0.45, 0.07, 90, 2600), 0.006, 0.9), (thump(190, 38, 0.6, 0.12), 0.004, 1.3), (boom(0.9, 0.17), 0.004, 1.0)), 0.3, 0.2, 0.9),
    'arrow': lambda: hall(mix((rec('arrow'), 0, 0.8), (fm(150, 0.3, 1, 1.5, 0.05), 0, 0.6), (sweep(0.4, [(0, 2400), (1, 900)], 0.4) * swell(t_(0.4), 0.03, 0.3), 0.04, 0.4)), 0.25),
    'claw': lambda: hall(mix((deeper(rec('claw'), 0.82), 0, 0.9), (sweep(0.3, [(0, 500), (1, 2200)], 0.5) * swell(t_(0.3), 0.08, 0.18), 0, 0.5)), 0.25),
    'bite': lambda: hall(mix((deeper(rec('bite'), 0.8), 0, 0.9), (thump(140, 50, 0.35, 0.07), 0.03, 0.6)), 0.25),
    'hit': lambda: hall(mix((crunch(0.22, 0.028), 0, 0.75), (deeper(rec('hit'), 0.85), 0, 0.75), (thump(165, 40, 0.55, 0.11), 0, 1.15), (boom(0.7, 0.1), 0.01, 0.55), (ring(520, 0.9, 0.1), 0.004, 0.14)), 0.4, 0.17),
    'crit': lambda: hall(mix((crunch(0.3, 0.045), 0, 0.9), (deeper(rec('crit'), 0.85), 0, 0.8), (thump(200, 34, 0.9, 0.17), 0, 1.3), (boom(1.3, 0.24), 0.01, 0.9), (ring(410, 1.5, 0.24), 0.004, 0.26), (crunch(0.3, 0.05, 150, 2500), 0.11, 0.55), (thump(120, 32, 0.8, 0.16), 0.11, 0.8)), 0.5, 0.28, 1.5),
    'miss': lambda: hall(sweep(0.5, [(0, 1700), (0.4, 900), (1, 300)], 0.5) * swell(t_(0.5), 0.07, 0.35), 0.25),
    'ko': lambda: hall(mix((deeper(rec('ko'), 0.82), 0, 0.9), (thump(110, 36, 0.7, 0.14), 0.3, 1), (boom(0.8, 0.12), 0.3, 0.6)), 0.35, 0.2),
    'burst': lambda: hall(mix((crunch(0.5, 0.09, 200, 4000), 0, 0.8), (boom(1.1, 0.2), 0, 1), (fm(420, 0.9, 1.5, 4, 0.2, 0.3, slide=55), 0, 0.5), (shards(14, 0.6, 700, 1900, 0.05), 0.1, 0.4)), 0.45, 0.25, 1.2),
    'steal': lambda: hall(rec('steal'), 0.2),
    # Spells
    'cast': lambda: hall(mix((pad('D3 A3 D4 F4 A4', 1.3, 0.8, 0.35), 0, 1.2), (sweep(1.2, [(0, 220), (1, 1700)], 0.5) * swell(t_(1.2), 0.95, 0.2), 0, 0.5), (fm(73.4, 1.2, 2, 3, 0.8, 0.6, slide=147) * swell(t_(1.2), 0.7, 0.3), 0, 0.35)), 0.4, 0.25, 1.2),
    'ice': lambda: hall(mix((sweep(0.35, [(0, 900), (1, 3800)], 0.4) * swell(t_(0.35), 0.28, 0.05), 0, 0.5), (crunch(0.25, 0.03, 1500, 9000), 0.3, 1), (thump(190, 55, 0.4, 0.08), 0.3, 0.8), (shards(34, 0.75, 1700, 5200, 0.05), 0.3, 0.75), (sweep(1.1, [(0, 2600), (1, 1100)], 0.6) * swell(t_(1.1), 0.05, 1.0), 0.32, 0.22)), 0.4, 0.22, 1.2),
    'fire': lambda: hall(mix((sweep(1.2, [(0, 180), (0.25, 620), (1, 190)], 0.9) * swell(t_(1.2), 0.14, 0.95), 0, 1), (boom(1.2, 0.3), 0.12, 1), (thump(130, 38, 0.7, 0.15), 0.12, 0.8), (crackle(1.1, 60) * fall(t_(1.1), 0.4), 0.15, 0.5)), 0.3, 0.2),
    'earth': lambda: hall(mix((boom(1.6, 0.5), 0, 1.1), *[(mix((thump(rng.uniform(85, 130), 34, 0.5, 0.1), 0, 1), (crunch(0.2, 0.04, 120, 1800), 0, 0.6)), at, k) for at, k in ((0.05, 0.7), (0.28, 0.9), (0.45, 0.6), (0.68, 1.2))]), 0.35, 0.2),
    'lightning': lambda: hall(mix((crunch(0.12, 0.02, 1200, 11000), 0, 1), (crackle(0.35, 500) * fall(t_(0.35), 0.1), 0, 0.8), (crunch(0.4, 0.06, 500, 9000), 0.09, 1.1), (boom(1.7, 0.42), 0.12, 1.2), (thump(150, 32, 0.9, 0.18), 0.09, 0.9)), 0.4, 0.35, 1.6),
    'holy': lambda: hall(mix((pad('D4 A4 D5 F#5', 1.7, 0.35, 1.1), 0, 1.4), (bell(hz('D6')), 0.02, 0.3), (bell(hz('A5')), 0.02, 0.34), (bell(hz('F#6')), 0.3, 0.16), (bell(hz('D5'), 1.6, 0.4), 0.02, 0.3)), 0.5, 0.4, 1.6),
    'fairy': lambda: hall(mix((sweep(1.25, [(0, 420), (0.55, 1900), (1, 500)], 0.45) * swell(t_(1.25), 0.65, 0.55), 0, 0.75), *[(bell(f, 0.8, 0.12), at, 0.09) for f, at in zip(rng.choice([hz(n) for n in ('A5', 'D6', 'E6', 'F#6', 'A6', 'B6')], 13), np.sort(rng.uniform(0.25, 1.2, 13)))]), 0.45, 0.35, 1.3),
    'snap': lambda: hall(mix((crunch(0.02, 0.003, 1500, 5000), 0, 0.4), (crunch(0.05, 0.007, 1300, 4200), 0.022, 1), (fm(1650, 0.08, 1.7, 2, 0.01), 0.022, 0.6), (thump(260, 120, 0.12, 0.02), 0.022, 0.3)), 0.5, 0.3, 1.2),
    'item': lambda: hall(rec('item'), 0.25),
    # Menus: short, low and metallic
    'ui_move': lambda: hall(mix((fm(310, 0.07, 2.4, 1.6, 0.013), 0, 1), (band(noise(0.02), 1200, 5000) * fall(t_(0.02), 0.003), 0, 0.5)), 0.1, 0.03, 0.12),
    'ui_confirm': lambda: hall(mix((ring(392, 0.45, 0.06), 0, 0.5), (fm(196, 0.35, 1.5, 2.2, 0.06), 0, 0.8), (band(noise(0.02), 1500, 6000) * fall(t_(0.02), 0.004), 0, 0.6)), 0.25, 0.08, 0.4),
    'ui_cancel': lambda: hall(fm(262, 0.22, 1.5, 2.2, 0.05, slide=139), 0.18, 0.06, 0.25),
    'ui_error': lambda: hall(mix((fm(92, 0.13, 1.03, 5, 0.09), 0, 1), (fm(87, 0.2, 1.03, 5, 0.09), 0.13, 1)), 0.12, 0.05, 0.2),
    'cursor_lock': lambda: hall(mix((crunch(0.04, 0.006, 1800, 8000), 0, 0.6), (crunch(0.06, 0.01, 700, 4000), 0.045, 0.9), (thump(210, 85, 0.18, 0.035), 0.045, 0.9), (ring(740, 0.4, 0.045), 0.045, 0.25)), 0.22, 0.07, 0.35),
    'victory': lambda: hall(mix((chord('D4 A4', 0.2), 0, 1), (chord('D4 A4', 0.12), 0.24, 1), (chord('D4 A4', 0.12), 0.38, 1), (chord('Bb3 F4 Bb4 D5', 0.52), 0.52, 1), (chord('C4 G4 C5 E5', 0.46), 1.08, 1), (chord('D3 D4 A4 D5 F#5', 1.7, 0.27), 1.58, 1.15), *[(drum(), at, k) for at, k in ((0, 0.8), (0.24, 0.5), (0.38, 0.5), (0.52, 0.9), (1.08, 0.9), (1.58, 1.2))], (cymbal(), 1.58, 0.35)), 0.35, 0.3, 1.2),
    'defeat': lambda: hall(mix((chord('D3 A3 F4', 0.85), 0, 1), (chord('C3 G3 Eb4', 0.8), 0.85, 0.95), (chord('Bb2 F3 D4', 0.8), 1.65, 0.9), (chord('A2 E3 C#4', 0.6), 2.45, 0.8), (chord('D2 A2 D3 F3', 1.6), 3.05, 1), (drum(0.9), 0, 0.8), (drum(0.9), 1.65, 0.7), (drum(0.9), 3.05, 1)), 0.45, 0.4, 1.6),
    'recruit_fanfare': lambda: hall(mix((chord('G3 D4 G4', 0.3), 0, 1), (chord('A3 E4 A4', 0.14), 0.32, 0.9), (chord('Bb3 F4 Bb4 D5', 0.5), 0.48, 1), (chord('C4 G4 C5 E5', 1.25, 0.28), 1.0, 1.1), (drum(), 0, 0.7), (drum(), 0.48, 0.8), (drum(), 1.0, 1.1), (cymbal(1.2, 0.3), 1.0, 0.25)), 0.35, 0.3, 1.1),
    'promote_fanfare': lambda: hall(mix((band(noise(0.7), 4000, 12000) * swell(t_(0.7), 0.68, 0.02) ** 2, 0, 0.35), (pad('F3 C4 F4 A4', 0.75, 0.6, 0.1), 0, 1.2), (chord('F3 C4 F4 A4', 0.55), 0.7, 1), (chord('G3 D4 G4 B4', 0.5), 1.28, 1), (chord('A3 E4 A4 C#5 E5', 1.7, 0.27), 1.82, 1.15), (drum(), 0.7, 1), (drum(), 1.28, 0.9), (drum(), 1.82, 1.2), (cymbal(), 1.82, 0.35), (bell(hz('A6')), 1.85, 0.12)), 0.4, 0.35, 1.3),
    # Feelings in scenes: small and soft, under the talking
    'feel_start': lambda: hall(mix((fm(hz('A3'), 0.3, 2.0, 2.4, 0.05), 0, 0.8), (fm(hz('E4'), 0.45, 2.0, 2.2, 0.08), 0.05, 1.0), (thump(150, 70, 0.2, 0.04), 0.05, 0.5)), 0.3, 0.1, 0.5),
    'feel_wonder': lambda: hall(mix((fm(hz('D4'), 0.4, 3.0, 1.0, 0.09), 0, 0.8), (fm(hz('G#4'), 0.6, 3.0, 0.9, 0.13), 0.19, 0.7)), 0.4, 0.16, 0.7),
    'feel_drop': lambda: hall(mix((fm(620, 0.12, 1, 0.3, 0.03, slide=1150), 0, 0.5), (fm(hz('A3'), 0.6, 1.0, 0.8, 0.14, slide=hz('E3')), 0.13, 0.9)), 0.4, 0.14, 0.7),
    'feel_shiver': lambda: hall(pad('D3 Eb3 A3', 1.0, 0.08, 0.6) * (0.35 + 0.65 * np.sin(np.pi * 11 * t_(1.0)) ** 2), 0.4, 0.2, 0.7),
    'feel_glad': lambda: hall(mix(*[(bell(hz(n), 0.8, 0.16), i * 0.075, 0.6) for i, n in enumerate(['D5', 'F#5', 'A5', 'D6'])]), 0.4, 0.2, 0.8),
    'feel_angry': lambda: hall(mix((chord('D2 A2 Eb3', 0.13), 0, 1), (chord('D2 A2 Eb3', 0.22), 0.17, 1), (thump(100, 50, 0.25, 0.05), 0, 0.6), (thump(100, 50, 0.3, 0.06), 0.17, 0.7)), 0.3, 0.12, 0.6),
    'feel_sigh': lambda: hall(mix((pad('F3 A3', 0.6, 0.06, 0.4), 0, 1), (pad('D3 F3', 0.9, 0.08, 0.7), 0.42, 1)), 0.45, 0.25, 0.9),
    # Walking and things
    'step': lambda: hall(mix((band(noise(0.09), 120, 900) * fall(t_(0.09), 0.018), 0, 1), (thump(95, 55, 0.1, 0.02), 0, 0.5)), 0.08, 0.03, 0.12),
    'switch_click': lambda: hall(mix((crunch(0.08, 0.012, 300, 3000), 0, 0.8), (thump(130, 60, 0.3, 0.06), 0.02, 1), (ring(330, 0.6, 0.08), 0.03, 0.2)), 0.35, 0.16, 0.7),
    # Magic while it gathers: each one grows until it is let go.
    'charge_fire': lambda: hall(mix((sweep(1.3, [(0, 110), (1, 760)], 0.8) * swell(t_(1.3), 1.15, 0.12), 0, 1), (crackle(1.3, 70) * swell(t_(1.3), 1.1, 0.15), 0, 0.5), (chord('D2 A2 D3', 1.3, 0.3) * swell(t_(1.3), 1.1, 0.15), 0, 0.8)), 0.35, 0.25, 1.0),
    'charge_ice': lambda: hall(mix((sweep(1.3, [(0, 700), (1, 3000)], 0.35) * swell(t_(1.3), 1.1, 0.15), 0, 0.55), (pad('D4 Eb4 A4 D5', 1.3, 1.0, 0.25), 0, 1.3), (shards(22, 1.2, 1500, 3600, 0.06)[:int(SR * 1.5)], 0, 0.4), (fm(73.4, 1.3, 1, 1, 0.9) * swell(t_(1.3), 0.9, 0.3), 0, 0.4)), 0.5, 0.35, 1.3),
    'charge_lightning': lambda: hall(mix((crackle(1.3, 260) * swell(t_(1.3), 1.15, 0.1), 0, 0.8), (grit(fm(55, 1.3, 2.02, 5, 3, 3, slide=130), 2) * swell(t_(1.3), 1.15, 0.1), 0, 0.6), (sweep(1.3, [(0, 500), (1, 4200)], 0.3) * swell(t_(1.3), 1.2, 0.08), 0, 0.4)), 0.3, 0.2, 0.9),
    'charge_shadow': lambda: hall(mix((pad('D2 Eb2 A2 Bb2', 1.4, 1.1, 0.25), 0, 1.6), (fm(98, 1.4, 1.41, 4, 2, 2, slide=52) * swell(t_(1.4), 1.0, 0.3), 0, 0.6), (sweep(1.4, [(0, 900), (0.6, 260), (1, 640)], 0.35) * swell(t_(1.4), 1.2, 0.15), 0, 0.5)), 0.55, 0.45, 1.5),
    'spell_fly': lambda: hall(mix((sweep(0.6, [(0, 240), (0.5, 1300), (1, 420)], 0.7) * swell(t_(0.6), 0.22, 0.34), 0, 1), (fm(196, 0.6, 1.5, 3, 0.4, slide=82) * swell(t_(0.6), 0.1, 0.4), 0, 0.4)), 0.35, 0.2, 0.9),
    # Magic landing: the strong versions come with drums and brass beneath them.
    'fire_big': lambda: hall(mix((crunch(0.5, 0.09, 120, 5000), 0, 0.9), (sweep(2.4, [(0, 160), (0.2, 720), (1, 130)], 1.0) * swell(t_(2.4), 0.1, 2.1), 0, 1), (boom(2.4, 0.6), 0.03, 1.3), (thump(170, 30, 1.0, 0.22), 0.02, 1.1), (crackle(2.2, 90) * fall(t_(2.2), 0.9), 0.15, 0.6), (chord('D2 A2 D3 F3', 1.5, 0.3), 0.05, 0.6), (drum(0.9), 0.0, 0.7), (drum(0.9), 0.42, 0.6)), 0.4, 0.3, 1.5),
    'ice_big': lambda: hall(mix((crunch(0.3, 0.04, 1200, 9000), 0, 1), (crunch(0.4, 0.05, 700, 8000), 0.17, 0.9), (crunch(0.4, 0.05, 700, 8000), 0.36, 0.8), (thump(170, 36, 0.9, 0.18), 0, 1.2), (thump(140, 34, 0.9, 0.18), 0.36, 1), (boom(1.6, 0.35), 0.02, 0.9), (shards(80, 1.7, 1100, 4600, 0.07), 0.02, 0.8), (sweep(2.0, [(0, 2400), (1, 600)], 0.7) * swell(t_(2.0), 0.08, 1.8), 0.05, 0.4), (pad('D3 A3 D4 F4', 1.9, 0.1, 1.6), 0.05, 0.9)), 0.45, 0.35, 1.7),
    'lightning_big': lambda: hall(mix(*[(mix((crunch(0.12, 0.02, 1200, 11000), 0, 1), (crackle(0.3, 600) * fall(t_(0.3), 0.09), 0, 0.8), (crunch(0.4, 0.07, 400, 9000), 0.03, 1.1), (thump(160, 30, 0.8, 0.17), 0.03, 0.9)), at, k) for at, k in ((0, 1), (0.34, 0.55), (0.6, 0.8), (1.0, 0.6))], (boom(3.0, 0.9), 0.05, 1.5), (drum(1.0), 0.03, 0.8)), 0.45, 0.5, 2.0),
    'shadow': lambda: hall(mix((thump(120, 28, 1.0, 0.22), 0, 1.2), (fm(233, 1.2, 1.41, 6, 0.4, 0.6, slide=49), 0, 0.7), (sweep(1.2, [(0, 1100), (0.3, 300), (1, 150)], 0.6) * swell(t_(1.2), 0.05, 1.0), 0, 0.8), (boom(1.2, 0.25), 0.02, 0.8)), 0.5, 0.4, 1.4),
    'shadow_big': lambda: hall(mix((thump(140, 24, 1.4, 0.32), 0, 1.4), (boom(2.4, 0.6), 0, 1.2), (fm(196, 2.0, 1.41, 7, 0.7, 1.0, slide=41), 0, 0.7), (chord('C#2 G2 C#3 E3', 1.8, 0.32), 0.03, 0.9), (sweep(2.0, [(0, 1400), (0.3, 240), (1, 110)], 0.7) * swell(t_(2.0), 0.05, 1.8), 0, 0.8), (drum(1.0), 0, 0.8), (drum(1.0), 0.5, 0.7)), 0.55, 0.5, 2.0),
    'poison': lambda: hall(mix((sweep(1.6, [(0, 300), (0.4, 780), (1, 260)], 0.45) * swell(t_(1.6), 0.3, 1.2), 0, 0.7), *[(fm(f, 0.16, 1, 0.5, 0.05, slide=f * 1.7), at, 0.4) for f, at in zip(rng.uniform(85, 210, 16), np.sort(rng.uniform(0.05, 1.4, 16)))], (pad('D2 G#2 D3', 1.6, 0.3, 1.1), 0, 1.2)), 0.4, 0.35, 1.2),
    # Helping and hindering magic
    'boon': lambda: hall(mix((chord('D3 A3 D4', 0.4, 0.3), 0, 0.9), (chord('F3 C4 F4 A4', 1.2, 0.26), 0.32, 1), (sweep(1.4, [(0, 300), (1, 1800)], 0.5) * swell(t_(1.4), 0.4, 0.9), 0, 0.4), (bell(hz('A5'), 1.4, 0.3), 0.34, 0.16), (drum(0.8), 0.32, 0.7)), 0.45, 0.35, 1.3),
    'boon_big': lambda: hall(mix((chord('D3 A3 D4', 0.34, 0.3), 0, 0.9), (chord('F3 C4 F4', 0.34, 0.3), 0.32, 0.95), (chord('G2 D3 G3 B3 D4 G4', 1.8, 0.24), 0.66, 1.2), (sweep(2.2, [(0, 260), (0.4, 1900), (1, 500)], 0.6) * swell(t_(2.2), 0.6, 1.4), 0, 0.5), *[(drum(0.9), at, k) for at, k in ((0, 0.7), (0.32, 0.8), (0.66, 1.2))], (boom(1.5, 0.35), 0.66, 0.8), (cymbal(1.8, 0.5), 0.66, 0.4)), 0.5, 0.45, 1.7),
    'ward': lambda: hall(mix(*[(mix((ring(f, 1.0, 0.16), 0, 0.6), (crunch(0.08, 0.012, 600, 5000), 0, 0.7), (thump(150, 55, 0.35, 0.07), 0, 0.9)), at, k) for f, at, k in ((294, 0, 0.6), (330, 0.13, 0.7), (440, 0.26, 1))], (pad('D3 A3 D4 A4', 1.7, 0.3, 1.0), 0.24, 1.5), (boom(1.0, 0.2), 0.26, 0.7)), 0.45, 0.35, 1.4),
    'hex': lambda: hall(mix((fm(415, 1.6, 1.41, 3, 0.8, 0.9, slide=139), 0, 0.5), (fm(440, 1.6, 1.01, 2, 0.8, 0.9, slide=147), 0.04, 0.4), (pad('D3 Eb3 G#3 A3', 1.7, 0.4, 1.0), 0, 1.4), (sweep(1.6, [(0, 1600), (1, 260)], 0.35) * swell(t_(1.6), 0.2, 1.2), 0, 0.5), (thump(95, 40, 0.8, 0.17), 0, 0.7)), 0.55, 0.45, 1.6),
    'hex_big': lambda: hall(mix(*[(fm(f, 2.1, 1.41, 3, 1.2, 1.2, slide=f * 0.42) * swell(t_(2.1), 0.25, 1.2), at, 0.32) for f, at in ((587, 0), (622, 0.05), (831, 0.1), (440, 0))], (chord('D2 G#2 D3 Eb3', 2.0, 0.32), 0.05, 1), (sweep(2.2, [(0, 2000), (0.4, 500), (1, 140)], 0.5) * swell(t_(2.2), 0.15, 1.9), 0, 0.7), (boom(2.0, 0.5), 0, 1), *[(drum(1.0), at, 0.9) for at in (0, 0.5, 0.75)]), 0.55, 0.5, 1.9),
    'lullaby': lambda: hall(mix(*[(bell(hz(n), 1.4, 0.3), at, 0.3) for n, at in (('A5', 0), ('F5', 0.3), ('D5', 0.62), ('E5', 0.98), ('A4', 1.4))], (pad('D3 A3 C4 F4', 2.4, 0.6, 1.4), 0, 1.5), (fm(110, 2.3, 1, 0.8, 1.2, slide=65) * swell(t_(2.3), 0.5, 1.2), 0, 0.5)), 0.55, 0.5, 1.8),
    'wings': lambda: hall(mix(*[(sweep(0.3, [(0, 190), (0.5, 520), (1, 160)], 0.8) * swell(t_(0.3), 0.1, 0.18), at, k) for at, k in ((0, 0.8), (0.26, 1))], (thump(85, 45, 0.3, 0.06), 0.05, 0.3), (thump(85, 45, 0.3, 0.06), 0.31, 0.35)), 0.2, 0.1, 0.5),
    # Cataclysm, from the light going out to the end of everything
    'doom_dark': lambda: hall(mix((ring(58, 3.2, 1.1), 0, 1), (boom(2.6, 0.8), 0, 1), (pad('D1 Eb2 A2', 3.0, 1.2, 1.4), 0, 1.6), (sweep(2.6, [(0, 1200), (1, 90)], 0.7) * swell(t_(2.6), 0.3, 2.0), 0, 0.5)), 0.6, 0.8, 2.6),
    'doom_crack': lambda: hall(mix((boom(2.2, 0.9), 0, 1.5), *[(mix((thump(rng.uniform(80, 140), 26, 0.7, 0.14), 0, 1), (crunch(0.35, 0.05, 90, 2600), 0, 0.9)), at, k) for at, k in ((0, 1), (0.24, 0.6), (0.42, 0.8), (0.7, 1), (0.84, 0.6), (1.1, 1.2))], (chord('D2 G#2', 1.8, 0.35), 0.05, 0.5)), 0.4, 0.3, 1.5),
    'doom_eye': lambda: hall(mix((grit(fm(46, 1.9, 0.5, 6, 1.2, 1.2, slide=31), 2.5), 0, 0.9), (crunch(0.5, 0.12, 150, 1500), 0, 0.5), (pad('C#2 D2 G#2', 1.9, 0.6, 1.1), 0, 1.0)), 0.55, 0.6, 2.2),
    'doom_heart': lambda: hall(mix((thump(78, 36, 0.4, 0.09), 0, 1), (thump(70, 32, 0.45, 0.11), 0.24, 0.8), (band(noise(0.12), 90, 420) * fall(t_(0.12), 0.025), 0, 0.9), (band(noise(0.12), 80, 340) * fall(t_(0.12), 0.03), 0.24, 0.7)), 0.4, 0.3, 0.9),
    # The parts of a great fire, each played at its own moment.
    'fire_sizzle': lambda: hall(mix((band(noise(1.5), 3200, 11000) * wander(1.5, 26, 0.15) * swell(t_(1.5), 1.25, 0.12) ** 1.5, 0, 0.55), (pops(1.5, 55) * swell(t_(1.5), 1.1, 0.1), 0, 1.0), (flames(1.5, 60, 300) * swell(t_(1.5), 1.35, 0.1), 0, 0.5), (sweep(1.5, [(0, 300), (1, 1500)], 0.5) * swell(t_(1.5), 1.4, 0.08) ** 2, 0, 0.45)), 0.25, 0.2),
    'fire_swirl': lambda: hall(mix((sweep(2.7, [(i / 24, (240 + i * 17) * (1.75 if i % 2 else 0.75)) for i in range(25)], 0.6) * (0.3 + 0.7 * np.sin(np.pi * (1.6 * t_(2.7) + 0.62 * t_(2.7) ** 2)) ** 2) * swell(t_(2.7), 1.7, 0.6), 0, 1.1), (flames(2.7) * swell(t_(2.7), 1.8, 0.7), 0, 0.75), (pops(2.7, 30) * swell(t_(2.7), 1.2, 0.7), 0, 0.8), (boom(2.7, 9) * swell(t_(2.7), 2.2, 0.4), 0, 0.35)), 0.28, 0.25, 1.1),
    'fire_whoosh': lambda: hall(mix((thump(95, 40, 0.35, 0.07), 0, 0.6), (sweep(1.0, [(0, 170), (0.3, 1050), (1, 210)], 0.85) * swell(t_(1.0), 0.2, 0.7), 0, 1.1), (flames(1.0, 80, 700) * swell(t_(1.0), 0.12, 0.8), 0, 0.6), (pops(0.9, 28) * fall(t_(0.9), 0.4), 0.1, 0.45)), 0.25, 0.18),
    'fire_dive': lambda: hall(mix((sweep(0.95, [(0, 2100), (0.42, 700), (1, 160)], 0.75) * np.minimum(1, t_(0.95) / 0.4) ** 1.6 * np.clip((0.95 - t_(0.95)) / 0.5, 0, 1), 0, 1.2), (flames(0.95, 90, 900) * swell(t_(0.95), 0.38, 0.5), 0, 0.7), (pops(0.9, 24), 0, 0.3)), 0.2, 0.18),
    'fire_boom': lambda: hall(mix((crunch(0.16, 0.02, 250, 9000), 0, 0.9), (crunch(0.8, 0.13, 70, 2600), 0.012, 1.0), (thump(150, 26, 1.3, 0.26), 0.01, 1.5), (boom(2.6, 0.55), 0.01, 1.5), (boom(1.6, 0.35), 0.24, 0.8), (sweep(2.2, [(0, 1300), (0.12, 620), (1, 110)], 1.0) * swell(t_(2.2), 0.03, 2.0) ** 1.5, 0.03, 0.9), (pops(2.0, 38) * fall(t_(2.0), 0.7), 0.25, 0.7)), 0.42, 0.42, 1.8),
    'burning': lambda: hall(mix((flames(2.8) * swell(t_(2.8), 0.2, 2.5) ** 1.3, 0, 0.55), (pops(2.8, 24) * swell(t_(2.8), 0.1, 1.9), 0, 1.0)), 0.16, 0.12, 0.6),
    'burning_long': lambda: hall(mix((flames(4.4) * swell(t_(4.4), 0.25, 3.9) ** 1.3, 0, 0.62), (pops(4.4, 34) * swell(t_(4.4), 0.1, 3.2), 0, 1.0), (pops(4.4, 3, 2.2) * swell(t_(4.4), 0.1, 2.2), 0, 0.5)), 0.2, 0.16, 0.8),
    'phoenix': lambda: hall(mix((cry(1.15, [(0, 780), (0.14, 1750), (0.4, 1980), (0.75, 1500), (1, 980)]), 0, 0.8), (cry(1.0, [(0, 590), (0.16, 1310), (0.45, 1480), (1, 740)]), 0.03, 0.4), (cry(0.7, [(0, 1250), (0.2, 2250), (1, 1300)]), 0.72, 0.45), (flames(1.6, 90, 800) * swell(t_(1.6), 0.5, 1.0), 0, 0.35)), 0.6, 0.55, 2.0),
    'doom_hands': lambda: hall(mix(*[(sum(np.sin(TAU * np.cumsum(f * 2 ** (np.sin(TAU * rng.uniform(3, 6) * t_(2.3) + rng.uniform(0, 6)) * 0.03 + (t_(2.3) / 2.3) * 0.12)) / SR * k + rng.uniform(0, 6)) / k for k in (1, 2, 3)) * swell(t_(2.3), 1.2, 0.8), 0, 0.16) for f in (110, 116.5, 146.8, 155.6, 174.6, 207.7, 220)], (sweep(2.3, [(0, 400), (0.7, 900), (1, 500)], 0.5) * swell(t_(2.3), 1.4, 0.7), 0, 0.5), (boom(2.2, 1.0) * swell(t_(2.2), 0.8, 1.2), 0, 0.5)), 0.75, 0.8, 2.2),
    'doom_shriek': lambda: hall(mix(*[(band(grit(np.sin(TAU * np.cumsum(f * (1 + 0.5 * np.sin(np.pi * np.minimum(1, t_(d) / d * 1.3))) * 2 ** (np.sin(TAU * v * t_(d)) * 0.07)) / SR + 2.2 * np.sin(TAU * np.cumsum(np.full(int(SR * d), f * 1.51)) / SR)), 2.5) + noise(d) * 0.5, 350, 3600) * swell(t_(d), 0.12, d * 0.7), at, k) for f, d, v, at, k in ((620, 1.1, 9, 0, 0.5), (840, 0.9, 12, 0.35, 0.38), (510, 1.3, 7, 0.7, 0.5), (930, 0.8, 11, 1.15, 0.36), (690, 1.2, 8, 1.4, 0.45))], *[(band(noise(0.06), 200, 1500) * fall(t_(0.06), 0.018), float(at), 0.55) for at in np.sort(rng.uniform(0, 2.4, 46))], (sweep(2.6, [(0, 300), (0.5, 1100), (1, 250)], 0.6) * swell(t_(2.6), 0.4, 1.4), 0, 0.6), (boom(2.2, 0.8), 0, 0.9)), 0.6, 0.5, 1.8),
    'doom_eerie': lambda: eerie(),
    'doom_wail': lambda: hall(mix(*[(moan(d, [(0, a), (0.45, b), (1, c)], s), at, k) for d, a, b, c, s, at, k in ((3.6, 150, 225, 140, OO, 0, 0.6), (3.2, 210, 330, 190, UH, 1.5, 0.5), (3.8, 125, 180, 104, OO, 2.8, 0.7), (3.0, 260, 390, 230, AH, 4.2, 0.4), (3.4, 170, 262, 150, UH, 5.1, 0.6), (2.6, 300, 440, 240, OO, 6.0, 0.38))], (far(laugh(7, 330, 0.13, 1.45, 0.25, EE), 0.95), 3.3, 0.35), (far(laugh(5, 78, 0.34, 0.8, 0.8), 0.9), 5.4, 0.45), (band(noise(8.6), 60, 260) * wander(8.6, 1.2, 0.2) * swell(t_(8.6), 2.0, 2.2), 0, 0.5)), 0.7, 0.7, 2.2),
    'doom_laugh': lambda: demon_laugh(),
    'doom_imps': lambda: mix((far(laugh(9, 420, 0.115, 1.5, 0.3, EE), 0.5), 0, 0.6), (far(laugh(7, 340, 0.135, 1.4, 0.45), 0.05), 0.95, 1.0), (far(laugh(10, 520, 0.1, 1.65, 0.2, EE), 0.35), 1.95, 0.7), (far(laugh(4, 300, 0.19, 1.3, 0.6, UH, 0.6), 0.0), 2.95, 0.85), (far(laugh(11, 460, 0.105, 1.55, 0.3, EE, 0.6), 0.55), 3.6, 0.65)),
    'doom_draw': lambda: mix((sweep(1.7, [(0, 90), (1, 3200)], 0.9) * swell(t_(1.7), 1.66, 0.02) ** 2, 0, 1.2), (grit(fm(41, 1.7, 1.5, 6, 5, 5, slide=330), 2) * swell(t_(1.7), 1.66, 0.02) ** 2, 0, 0.6), (hall(mix((boom(1.2, 0.3), 0, 1), (ring(82, 1.2, 0.4), 0, 0.8)), 0.6, 0.5, 1.6)[:int(SR * 1.66)][::-1], 0.03, 0.7)),
    'doom_blast': lambda: hall(mix((crunch(0.9, 0.16, 60, 9000), 0, 1.4), (thump(210, 20, 2.2, 0.5), 0, 1.6), (boom(4.0, 0.6), 0, 1.7), (sweep(3.6, [(0, 1800), (0.15, 700), (1, 70)], 1.1) * fall(t_(3.6), 0.55), 0, 1.1), (chord('D1 A1 D2 G#2 D3', 2.8, 0.34), 0.05, 1), (cymbal(3.2, 0.9), 0, 0.5), (drum(1.2), 0, 1.2), (crackle(3.2, 70) * fall(t_(3.2), 1.1), 0.2, 0.5)), 0.4, 0.55, 2.6),
}
# How loud each one is at its loudest; anything not named is LOUD.
LOUD = 0.86
# Only the blast itself is loud: everything that leads up to it stays low, so the one loud moment counts.
SOFT = {'feel_start': 0.42, 'feel_wonder': 0.34, 'feel_drop': 0.4, 'feel_shiver': 0.34, 'feel_glad': 0.36, 'feel_angry': 0.45, 'feel_sigh': 0.34,
        'doom_eerie': 0.34, 'doom_dark': 0.42, 'doom_crack': 0.34, 'doom_eye': 0.28, 'doom_heart': 0.45, 'doom_hands': 0.34, 'doom_shriek': 0.3, 'doom_wail': 0.26, 'doom_laugh': 0.36, 'doom_imps': 0.26, 'doom_draw': 0.4, 'doom_blast': 0.95,
        'fire_sizzle': 0.5, 'fire_swirl': 0.7, 'fire_whoosh': 0.68, 'fire_dive': 0.7, 'burning': 0.5, 'burning_long': 0.55, 'phoenix': 0.62,
        'ui_move': 0.3, 'ui_confirm': 0.45, 'ui_cancel': 0.4, 'ui_error': 0.4, 'step': 0.28, 'cursor_lock': 0.6, 'windup': 0.45, 'swing': 0.6, 'miss': 0.5, 'steal': 0.6, 'item': 0.65, 'holy': 0.7, 'fairy': 0.55, 'cast': 0.6, 'victory': 0.75, 'defeat': 0.7, 'recruit_fanfare': 0.75, 'promote_fanfare': 0.75, 'switch_click': 0.6,
        'charge_fire': 0.55, 'charge_ice': 0.5, 'charge_lightning': 0.5, 'charge_shadow': 0.6, 'spell_fly': 0.6, 'poison': 0.65, 'boon': 0.7, 'ward': 0.7, 'hex': 0.65, 'lullaby': 0.55, 'wings': 0.5}
GRIT = {'gunshot': 1.8, 'hit': 1.7, 'crit': 1.9, 'ko': 1.4, 'burst': 1.5, 'earth': 1.6, 'lightning': 1.7, 'fire': 1.4, 'ice': 1.2,
        'fire_big': 1.7, 'fire_boom': 2.0, 'burning': 3.2, 'burning_long': 3.2, 'fire_sizzle': 2.2, 'fire_swirl': 1.6, 'ice_big': 1.4, 'lightning_big': 1.8, 'shadow': 1.4, 'shadow_big': 1.7, 'doom_crack': 1.7, 'doom_eye': 1.6, 'doom_blast': 2.2, 'doom_laugh': 1.8, 'doom_imps': 1.3, 'doom_wail': 1.3}

def make(kind):
    x = SOUNDS[kind]()
    x = grit(x, GRIT[kind]) if kind in GRIT else x
    x = x / np.abs(x).max() * SOFT.get(kind, LOUD)
    loud = np.nonzero(np.abs(x) > 0.0025)[0]; x = x[:loud[-1] + 1]
    fade = min(len(x), int(SR * 0.03)); x[-fade:] *= np.linspace(1, 0, fade)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '4', str(OUT / f'{kind}.mp3')], input=x.astype(np.float32).tobytes(), check=True)
    f = np.fft.rfftfreq(len(x), 1 / SR); p = np.abs(np.fft.rfft(x)) ** 2
    print(f'{kind:16} {len(x) / SR:.2f}s  loudness {np.sqrt((x ** 2).mean()):.3f}  middle pitch {(f * p).sum() / p.sum():.0f} Hz')

if __name__ == '__main__':
    for kind in sys.argv[1:] or SOUNDS: make(kind)
