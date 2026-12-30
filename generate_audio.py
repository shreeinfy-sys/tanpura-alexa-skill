"""Synthesises looping 4-string tanpura drones (Pa and Ma tuning) as MP3. Needs numpy and ffmpeg."""
import os, subprocess
import numpy as np

SR = 22050
NAMES = ["c","cs","d","ds","e","f","fs","g","gs","a","as","b"]
GAPS = [1.15, 1.05, 1.05, 1.75]          # seconds after each pluck
CYCLES = 36                              # 36 x 5 s = 3 minutes
os.makedirs("audio", exist_ok=True)

def pluck(freq, seed, dur=7.0):
    rng = np.random.default_rng(seed)
    t = np.arange(int(SR*dur))/SR
    out = np.zeros_like(t)
    for k in range(1, 41):
        f = freq*k*(1 + 0.00001*k*k)
        if f > 7000: break
        # jivari: the bright region sweeps from high partials down to low ones
        centre = 3 + 16*np.exp(-t/1.6)
        bloom = 0.35 + 1.6*np.exp(-((k-centre)/3.5)**2)
        env = np.exp(-t/(4.5/(1+0.05*k)))
        shimmer = 1 + 0.15*np.sin(2*np.pi*(0.3+0.07*k)*t + rng.uniform(0, 6.28))
        out += np.sin(2*np.pi*f*t + rng.uniform(0, 6.28))*env*bloom*shimmer/k**0.75
    out *= np.minimum(t/0.03, 1) * np.minimum((dur-t)/1.0, 1)
    return out/np.abs(out).max()

def cycle(sa, first):
    n = int(SR*sum(GAPS))
    buf = np.zeros(n)
    strings = [(sa*first/2, .75), (sa, .7), (sa*1.0015, .7), (sa/2, .9)]
    start = 0.0
    for i, ((f, gain), gap) in enumerate(zip(strings, GAPS)):
        note = pluck(f, i)*gain
        idx = (np.arange(len(note)) + int(start*SR)) % n   # wrap tails so the loop is seamless
        np.add.at(buf, idx, note)
        start += gap
    return buf/np.abs(buf).max()*0.8

for i, name in enumerate(NAMES):
    sa = 130.8128*2**(i/12)
    for tuning, ratio in (("pa", 3/2), ("ma", 4/3)):
        pcm = (np.tile(cycle(sa, ratio), CYCLES)*32767).astype("<i2").tobytes()
        subprocess.run(["ffmpeg","-y","-loglevel","error","-f","s16le","-ar",str(SR),"-ac","1",
            "-i","-","-b:a","64k",f"audio/{tuning}-{name}.mp3"], input=pcm, check=True)
