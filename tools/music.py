#!/usr/bin/env python3
# 大观园程序化配乐：与画面一样零外部素材、确定性（固定种子）。
# 改写自 yuanmingyuan 的 tools/music.py（D 宫五声拨弦 + 持续音 + 磬，v2 去低频），换成大观园自己的曲子：
#   - 调式：F 宫系统的 D 羽调式（F G A C D，旋律落在羽音 D 上），清丽而带一点惆怅，合"千红一哭，万艳同悲"的底色；
#   - 乐器：琴（Karplus-Strong 拨弦，长音加"吟"的微颤）为主，第二遍洞箫以同度支声相随，句尾磬声，开头一记云板；
#   - 结构：引子（持续音 + 云板）→ 第一遍琴独奏四句 → 第二遍琴箫合奏 → 尾声放慢，收在羽音上，磬声余韵。
# 低频处理沿用圆明园 v2：持续音放在 F3 以上并压低，KS 噪声去直流，整体 40 Hz 高通。
# 用法：python3 tools/music.py out/music.wav [时长秒，默认 128 = 片头 3.6 + 画面 120 + 片尾 4]
import sys, wave
import numpy as np

SR = 44100
DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 128.0
rng = np.random.default_rng(1791)  # 程甲本刊行之年
N = int(SR * DUR)
L = np.zeros(N); R = np.zeros(N)

def hz(midi): return 440.0 * 2 ** ((midi - 69) / 12)

# F 宫五声：宫 商 角 徵 羽 = F G A C D；音级 0 = F4，-1 = D4（羽），4 = D5
SCALE = [0, 2, 4, 7, 9]
def deg(d, base=65):
    o, i = divmod(d, 5)
    return base + 12 * o + SCALE[i]

def pluck(freq, dur, amp=0.3, bright=0.5, decay=0.996):
    """Karplus-Strong 拨弦，按周期分块向量化。"""
    n = int(dur * SR); P = max(2, int(round(SR / freq)))
    buf = rng.uniform(-1, 1, P)
    for _ in range(int((1 - bright) * 4)): buf = 0.5 * (buf + np.roll(buf, 1))
    buf -= buf.mean()  # 去直流
    out = np.empty(n + P); out[:P] = buf
    i = P
    while i < n + P:
        seg = out[i - P:i]
        nxt = decay * 0.5 * (seg + np.concatenate(([out[i - P - 1] if i - P - 1 >= 0 else 0.0], seg[:-1])))
        k = min(P, n + P - i); out[i:i + k] = nxt[:k]; i += k
    y = out[P:]
    return amp * y * np.minimum(1, np.arange(n) / (0.004 * SR))

def yin(y, depth=0.004, rate=4.2, delay=0.35):
    """琴的"吟"：按指后音高微微往复，用时间轴重采样实现。"""
    n = len(y); t = np.arange(n) / SR
    ramp = np.clip((t - delay) / 0.6, 0, 1)
    phase = np.cumsum(1 + depth * ramp * np.sin(2 * np.pi * rate * t))
    return np.interp(phase, np.arange(n), y, right=0.0)

def xiao(freq, dur, amp=0.07):
    """洞箫：柔和的基音 + 少量谐波，缓起缓收，带颤音和气声。"""
    n = int(dur * SR); t = np.arange(n) / SR
    vib = 1 + 0.0035 * np.clip((t - 0.4) / 0.8, 0, 1) * np.sin(2 * np.pi * 5.0 * t)
    ph = 2 * np.pi * freq * np.cumsum(vib) / SR
    tone = np.sin(ph) + 0.22 * np.sin(2 * ph + 0.4) + 0.08 * np.sin(3 * ph + 1.1)
    breath = np.convolve(rng.standard_normal(n), np.ones(9) / 9, mode='same') * 0.10
    env = np.minimum(1, t / 0.18) * np.minimum(1, (dur - t) / 0.45) * (0.85 + 0.15 * np.sin(np.pi * t / dur))
    return amp * (tone + breath) * env

def bell(freq, dur, amp=0.12):
    """磬：非谐和泛音、指数衰减。"""
    t = np.arange(int(dur * SR)) / SR
    parts = [(1, 1), (2.76, 0.5), (5.4, 0.25), (8.93, 0.12)]
    y = sum(a * np.sin(2 * np.pi * freq * r * t) * np.exp(-t * (1.2 + r * 0.6)) for r, a in parts)
    return amp * y * np.minimum(1, t / 0.003)

def clapper(amp=0.18):
    """云板（拍板）：短促的木质敲击，两层带通噪声。"""
    n = int(0.25 * SR); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    y = np.zeros(n)
    for f0, a in ((1150, 1.0), (2300, 0.5)):
        y += a * np.sin(2 * np.pi * f0 * t) * np.convolve(x, np.ones(6) / 6, mode='same')
    return amp * y * np.exp(-t * 38)

def add(sig, t0, pan=0.0):
    s = int(t0 * SR); e = min(N, s + len(sig))
    if s >= N or e <= s: return
    gl = np.cos((pan + 1) * np.pi / 4); gr = np.sin((pan + 1) * np.pi / 4)
    L[s:e] += sig[:e - s] * gl; R[s:e] += sig[:e - s] * gr

# —— 持续音（宫 F3、徵 C4、羽 D4），缓慢起伏，只作衬底 ——
t = np.arange(N) / SR
swell = 0.5 - 0.5 * np.cos(2 * np.pi * t / 18.0)
drone = (np.sin(2 * np.pi * hz(53) * t) * 0.010 + np.sin(2 * np.pi * hz(60) * t + 1.3) * 0.006
         + np.sin(2 * np.pi * hz(62) * t * 1.0015) * 0.004) * (0.55 + 0.45 * swell)
fade = np.minimum(1, t / 3.0) * np.clip((DUR - t) / 6.0, 0, 1)
L += drone * fade; R += drone * fade

# —— 旋律：四句，♩=58；句尾落音 羽 / 徵 / 商 / 羽 ——
BEAT = 60 / 58
PHRASES = [
    [(-1, 1), (0, 1), (1, 2), (2, 1), (1, 1), (-1, 2)],             # D F G A G D
    [(2, 1), (3, 1), (4, 2), (3, 1.5), (2, 0.5), (1, 2)],           # A C D C A G
    [(4, 1), (6, 1), (5, 2), (4, 1), (3, 1), (2, 2)],               # D G F D C A
    [(2, 1), (1, 1), (0, 1), (-1, 1), (-2, 2), (-1, 4)],            # A G F D C D（收在羽）
]

def play(ph, t0, slow=1.0, with_xiao=False, pi=0, rep=0):
    tc = t0
    for j, (d, b) in enumerate(ph):
        f = hz(deg(d)); bt = b * BEAT * slow
        y = pluck(f, min(7.0, bt + 3.5), amp=0.26, bright=0.5, decay=0.9968)
        if b >= 2: y = yin(y)
        add(y, tc, pan=-0.22)
        if (d + pi + rep + j) % 4 == 0:  # 偶尔一声高八度泛音
            add(pluck(f * 2, 3.0, amp=0.07, bright=0.85, decay=0.995), tc + 0.02, pan=0.3)
        if with_xiao:  # 箫：同度支声（洞箫音域 D4 以上），略晚进、连贯持续
            add(xiao(f, bt + 0.35, amp=0.035), tc + 0.12, pan=0.28)
        tc += bt
    return tc

add(clapper(), 0.6, pan=0.1)
add(bell(hz(deg(-1, 74)), 7.0, amp=0.07), 1.8, pan=0.15)
tcur = 3.9
for rep in range(2):
    for pi, ph in enumerate(PHRASES):
        tcur = play(ph, tcur, with_xiao=(rep == 1), pi=pi, rep=rep)
        add(bell(hz(deg(-1 if pi in (0, 3) else 1, 74)), 6.0, amp=0.10 if pi == 3 else 0.07), tcur, pan=0.2)
        tcur += 2 * BEAT
# 尾声：首句与末句放慢，箫只在末句相随；最后一记磬
tcur = play(PHRASES[0], tcur, slow=1.15, pi=0, rep=2)
tcur += 1.5 * BEAT
tcur = play(PHRASES[3], tcur, slow=1.3, with_xiao=True, pi=3, rep=2)
add(bell(hz(deg(-1, 74)), 9.0, amp=0.11), tcur, pan=0.0)
print(f'[music] 旋律结束于 {tcur:.1f} s')

# —— 卷积混响（指数衰减噪声脉冲，FFT 卷积）——
def reverb(x, seed, t60=3.4, mix=0.34):
    r = np.random.default_rng(seed)
    n = int(t60 * SR); tt = np.arange(n) / SR
    ir = r.standard_normal(n) * np.exp(-6.9 * tt / t60)
    ir[: int(0.022 * SR)] = 0  # 预延迟
    ir /= np.sqrt(np.sum(ir ** 2))
    m = 1 << int(np.ceil(np.log2(len(x) + n)))
    wet = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
    return (1 - mix) * x + mix * wet

L = reverb(L, 1); R = reverb(R, 2)

# —— 高通（约 40 Hz）：去掉次声与残余直流 ——
def highpass(x, fc=40.0):
    m = 1 << int(np.ceil(np.log2(len(x))))
    X = np.fft.rfft(x, m); f = np.fft.rfftfreq(m, 1 / SR)
    g = 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** 8)
    return np.fft.irfft(X * g, m)[: len(x)]
L = highpass(L); R = highpass(R)

peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak * 0.89, R / peak * 0.89
pcm = (np.stack([L, R], 1) * 32767).astype('<i2')
out = sys.argv[1] if len(sys.argv) > 1 else 'out/music.wav'
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(f'[music] {out} {DUR:.1f}s')
