"""
마일섬 BGM 「요정들의 눈 오는 밤」 (마일로 팀 원곡 · 직접 합성)

- 라이선스: 곡 · 편곡 · 소리 모두 이 스크립트가 만들어요. 기존 곡 · 녹음 · 샘플을 쓰지 않아서 저작권 걱정이 없어요
- 분위기: 천천히(80 BPM, 살짝 스윙) 흐르는 크리스마스 밤, 귀엽게 통통 튀는 반주
  · 반주 고리(훅): 실로폰이 마디마다 같은 모양으로 화음을 콩콩 밟아요(귀에 남는 부분)
  · 오르골 멜로디는 낮은 음역(바장조, C4~D5)에서 느긋하게, 피치카토 베이스가 다음 화음으로 한 걸음씩 걸어가요
  · 2 · 4박에 작은 첼레스타 「짝」, 마지막 B 부분에만 아주 작은 썰매 방울
- 32마디(약 96초) 끊김 없이 반복
- 실행: python3 scripts/make-bgm.py  →  public/seasons/christmas/bgm.mp3 (numpy, ffmpeg 필요)
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
BPM = 80
BEAT = 60 / BPM
TRANSPOSE = 5  # 다장조로 적고 바장조로 옮겨요(따뜻하고 너무 높지 않게)
SWING = 0.58  # 8분 뒷박을 살짝 늦춰 통통 튀게
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "seasons", "christmas", "bgm.mp3")

NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
LETTERS = "CDEFGAB"
rng = np.random.default_rng(1225)


def midi(name: str) -> int:
    p = NOTE[name[0]]
    rest = name[1:]
    if rest[0] in "#b":
        p += 1 if rest[0] == "#" else -1
        rest = rest[1:]
    return 12 * (int(rest) + 1) + p


def hz(m: float) -> float:
    return 440 * 2 ** ((m + TRANSPOSE - 69) / 12)


def third_below(name: str) -> str:
    i = LETTERS.index(name[0])
    octave = int(name[-1])
    j = i - 2
    if j < 0:
        j += 7
        octave -= 1
    return LETTERS[j] + str(octave)


def swing(beats: float) -> float:
    """박 위치 → 스윙을 넣은 박 위치 (8분 뒷박만 살짝 늦춰요)"""
    whole = np.floor(beats + 1e-9)
    frac = beats - whole
    return whole + (SWING if abs(frac - 0.5) < 1e-6 else frac)


# ---- 악기 (높은 배음을 줄여 귀에 덜 찌르게) ----
def music_box(f, dur=2.4):
    t = np.arange(int(dur * SR)) / SR
    parts = [(1, 1.0, 1.3), (2.0, 0.16, 0.5), (3.0, 0.05, 0.25), (4.2, 0.02, 0.12)]
    out = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in parts)
    return out * np.minimum(1, t / 0.005)


def xylophone(f, dur=0.6):
    """나무 건반처럼 짧고 통통 튀는 소리"""
    t = np.arange(int(dur * SR)) / SR
    out = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t / 0.04)
    return out * np.exp(-t / 0.17) * np.minimum(1, t / 0.002)


def celesta(f, dur=1.0):
    t = np.arange(int(dur * SR)) / SR
    out = np.sin(2 * np.pi * f * t) + 0.12 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.2)
    return out * np.exp(-t / 0.35) * np.minimum(1, t / 0.006)


def pizz_bass(f, dur=1.2):
    """피치카토 베이스: 퉁 하고 금방 사라져요"""
    t = np.arange(int(dur * SR)) / SR
    out = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.12)
    return out * np.exp(-t / 0.42) * np.minimum(1, t / 0.008)


def pad(freqs, dur):
    t = np.arange(int(dur * SR)) / SR
    out = sum(np.sin(2 * np.pi * (f + d) * t + rng.uniform(0, 6)) for f in freqs for d in (-0.15, 0.15))
    env = np.minimum(1, t / 0.6) * np.clip((dur - t) / 0.8, 0, 1)
    return out * env / len(freqs)


def sleigh(dur=0.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    high = noise - np.convolve(noise, np.ones(5) / 5, mode="same")
    tone = sum(np.sin(2 * np.pi * f * t) for f in (4300, 5600)) / 2
    return (0.5 * high + 0.5 * tone) * np.exp(-t / 0.04)


# ---- 곡 (원곡, 다장조로 적어요) ----
CH = {  # 근음, 구성음(낮은 음역)
    "C": ("C3", ["C4", "E4", "G4"]), "Am": ("A2", ["A3", "C4", "E4"]), "F": ("F2", ["F3", "A3", "C4"]),
    "G": ("G2", ["G3", "B3", "D4"]), "G7": ("G2", ["G3", "B3", "F4"]), "Em": ("E3", ["E3", "G3", "B3"]),
    "Dm": ("D3", ["D3", "F3", "A3"]),
}
A_CHORDS = [["C"], ["Am"], ["F"], ["G"], ["C"], ["Am"], ["F", "G"], ["C"]]
B_CHORDS = [["F"], ["G"], ["Em"], ["Am"], ["Dm"], ["G"], ["C"], ["G7"]]
# 멜로디: (음, 박) 4/4. "-" 는 쉼표. 느긋하게 쉬는 자리를 반주 고리가 채워요
A_MEL = [
    [("E4", 1.5), ("G4", .5), ("E4", 1), ("C4", 1)], [("D4", .5), ("E4", .5), ("C4", 1), ("A3", 2)],
    [("F4", 1.5), ("A4", .5), ("G4", 1), ("F4", 1)], [("E4", .5), ("F4", .5), ("D4", 1), ("G3", 2)],
    [("E4", 1.5), ("G4", .5), ("A4", 1), ("G4", 1)], [("E4", .5), ("G4", .5), ("A4", 1), ("E4", 2)],
    [("F4", 1), ("A4", 1), ("G4", 1.5), ("F4", .5)], [("C4", 2), ("-", 2)],
]
B_MEL = [
    [("A4", 2), ("G4", 1), ("F4", 1)], [("G4", 2), ("F4", 1), ("D4", 1)],
    [("G4", 1.5), ("E4", .5), ("B3", 1), ("E4", 1)], [("C4", .5), ("D4", .5), ("E4", 1), ("A3", 2)],
    [("F4", 1), ("A4", 1), ("F4", 1), ("D4", 1)], [("G4", 1.5), ("F4", .5), ("E4", 1), ("D4", 1)],
    [("E4", 1), ("G4", 1), ("E4", .5), ("D4", .5), ("C4", 1)], [("D4", 2), ("-", 1), ("G3", 1)],
]
FORM = [(A_CHORDS, A_MEL), (B_CHORDS, B_MEL), (A_CHORDS, A_MEL), (B_CHORDS, B_MEL)]
# 반주 고리: 8분음표 8칸에 화음 구성음 번호(0 근음 · 1 3음 · 2 5음 · 3 한 옥타브 위 근음), None 은 쉼
HOOK = [3, None, 2, 1, 2, None, 3, 2]
HOOK_TURN = [3, None, 2, 1, 0, 1, 2, None]  # 4마디째마다 살짝 바꿔 질리지 않게

for chords, melody in FORM:  # 마디마다 4박인지 확인
    assert all(abs(sum(b for _, b in m) - 4) < 1e-6 for m in melody)

BARS = sum(len(c) for c, _ in FORM)
LENGTH = BARS * 4 * BEAT
N = int((LENGTH + 4) * SR)
left = np.zeros(N)
right = np.zeros(N)


def add(sig, beats_at, gain, pan=0.0):
    i = int(swing(beats_at) * BEAT * SR)
    j = min(N, i + len(sig))
    s = sig[: j - i] * gain
    left[i:j] += s * np.sqrt((1 - pan) / 2)
    right[i:j] += s * np.sqrt((1 + pan) / 2)


bar = 0
roots = [CH[names[0]][0] for chords, _ in FORM for names in chords]
for section, (chords, melody) in enumerate(FORM):
    late = section >= 2
    for names, notes in zip(chords, melody):
        start = bar * 4.0
        spans = [(names[0], 0, 4)] if len(names) == 1 else [(names[0], 0, 2), (names[1], 2, 2)]
        hook = HOOK_TURN if bar % 4 == 3 else HOOK
        for name, off, length in spans:
            root, tones = CH[name]
            add(pad([hz(midi(t)) for t in tones], length * BEAT + 0.7), start + off, 0.032)
            # 피치카토 베이스: 1박 근음, 3박 5음
            add(pizz_bass(hz(midi(root))), start + off, 0.26)
            if length == 4:
                add(pizz_bass(hz(midi(root) + 7)), start + 2, 0.18)
            # 2 · 4박 첼레스타 「짝」
            for b in (1, 3):
                if off <= b < off + length:
                    for q, t in enumerate(tones):
                        add(celesta(hz(midi(t))), start + b + q * 0.004, 0.035, pan=-0.35 + 0.35 * q)
            # 반주 고리(실로폰): 마디마다 같은 모양
            ladder = [midi(t) for t in tones] + [midi(tones[0]) + 12]
            for k, deg in enumerate(hook):
                at = k * 0.5
                if deg is None or not (off <= at < off + length):
                    continue
                add(xylophone(hz(ladder[deg])), start + at, 0.085 if k % 2 == 0 else 0.065, pan=0.35)
        # 다음 화음으로 걸어가는 베이스 한 걸음 (4박 뒷박, 반음 아래에서)
        nxt = roots[(bar + 1) % len(roots)]
        add(pizz_bass(hz(midi(nxt) - 1), 0.6), start + 3.5, 0.12)
        # 썰매 방울: 마지막 B 에서만 아주 작게
        if section == 3:
            for b in (1, 3):
                add(sleigh(), start + b, 0.025, pan=0.5)
        # 멜로디: 오르골. 두 번째 돌 때는 3도 아래 화음을 살짝 더해요
        at = start
        for note, beats in notes:
            if note != "-":
                add(music_box(hz(midi(note))), at, 0.28, pan=0.1)
                if late:
                    add(music_box(hz(midi(third_below(note)))), at + 0.01, 0.1, pan=-0.2)
            at += beats
        bar += 1


def reverb(x, seed):
    r = np.random.default_rng(seed)
    m = int(2.4 * SR)
    t = np.arange(m) / SR
    ir = r.standard_normal(m) * np.exp(-t / 0.6)
    ir = np.convolve(ir, np.ones(12) / 12, mode="same")
    ir /= np.sqrt(np.sum(ir ** 2))
    size = 1 << int(np.ceil(np.log2(len(x) + m)))
    wet = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return x + 0.32 * wet


left, right = reverb(left, 1), reverb(right, 2)
cut = int(LENGTH * SR)
for ch in (left, right):  # 끊김 없는 반복: 끝 잔향을 처음에 겹쳐요
    ch[: N - cut] += ch[cut:]
stereo = np.stack([left[:cut], right[:cut]], axis=1)
stereo = np.stack([np.convolve(stereo[:, c], np.ones(3) / 3, mode="same") for c in range(2)], axis=1)
stereo /= np.max(np.abs(stereo)) / 0.7

with tempfile.TemporaryDirectory() as tmp:
    wav = os.path.join(tmp, "bgm.wav")
    with wave.open(wav, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((stereo * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-af", "loudnorm=I=-18:TP=-2", "-ar", "44100",
                    "-codec:a", "libmp3lame", "-b:a", "64k", OUT], check=True)
print(f"{os.path.relpath(OUT)} ({LENGTH:.1f}s, {os.path.getsize(OUT) // 1024}KB)", file=sys.stderr)
