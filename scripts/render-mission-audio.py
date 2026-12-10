"""Render original Sky-City cues. Requires Python 3 and FFmpeg."""
from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory
import wave

RATE = 24000
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/mission-audio'

def render(name, duration, notes, effects=()):
    count = round(duration * RATE)
    mix = [0.] * count
    rng = Random(402)
    for start, midi, length, gain, voice in notes:
        frequency = 440 * 2 ** ((midi - 69) / 12)
        offset = round(start * RATE)
        for i in range(min(round(length * RATE), count - offset)):
            t = i / RATE
            env = min(1., t / .018, (length - t) / .075)
            phase = 2 * pi * frequency * t
            if voice == 'bell':
                tone = (sin(phase) + .23*sin(phase*2.71)*exp(-9*t)) * exp(-4*t)
            elif voice == 'pad':
                tone = .58*sin(phase) + .27*sin(phase*1.004) + .15*sin(phase*2)
                env *= min(1., t/.14, (length-t)/.18)
            else:
                tone = tanh(1.6*(sin(phase)+.28*sin(phase*2))) * exp(-2*t)
            mix[offset+i] += gain * env * tone
    for start, kind, gain in effects:
        offset = round(start*RATE)
        length = {'kick':.23,'snap':.095,'hat':.051,'air':.55,'stamp':.17}[kind]
        for i in range(min(round(length*RATE), count-offset)):
            t = i/RATE
            env = min(1., t/.004, (length-t)/.018)
            if kind == 'kick':
                tone = sin(2*pi*(42*t + .9*(1-exp(-58*t))))*exp(-19*t)
            elif kind == 'stamp':
                tone = (.6*sin(2*pi*115*t)+.3*rng.uniform(-1,1))*exp(-29*t)
            else:
                tone = rng.uniform(-1,1)*exp(-t/length*3)
                if kind == 'air': env *= sin(pi*t/length)
            mix[offset+i] += tone * env * gain
    samples = array('h',(round(tanh(sample)*30000) for sample in mix))
    with TemporaryDirectory() as temp:
        wav = Path(temp)/'cue.wav'
        with wave.open(str(wav),'wb') as f:
            f.setparams((1,2,RATE,0,'NONE','not compressed'))
            f.writeframes(samples.tobytes())
        run(['ffmpeg','-v','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','64k',str(OUT/f'{name}.mp3')],check=True)

def score(name,bpm,style):
    beat=60/bpm
    length=32*beat
    notes=[]
    effects=[]
    harmony={'reunion':[45,41,48,43], 'red-alert':[36,36,39,35], 'after-hours':[48,43,45,41], 'sky-radio':[36,39,41,43]}[name]
    for bar in range(8):
        root=harmony[(bar//2)%4]
        t=bar*4*beat
        for interval in (12,19,24):
            notes.append((t,root+interval,beat*3.98,.078,'pad'))
        motif=(0,7,10,7) if style!='calm' else (0,4,7,12)
        for i,j in enumerate(motif):
            notes.append((t+i*beat,root+24+j,beat*.68,.12,'bell'))
        if style!='calm':
            for i in (0,1.5,2.5,3.25):
                effects.append((t+i*beat,'kick',.32))
                notes.append((t+i*beat,root,beat*.48,.23,'bass'))
            for i in (1,3): effects.append((t+i*beat,'snap',.21))
            for i in range(8): effects.append((t+i*beat/2,'hat',.11))
            if style=='urgent':
                for i in (0,.5,2,2.5): notes.append((t+i*beat,root+31,beat*.31,.14,'bass'))
    render(name,length,notes,effects)

if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    score('reunion',106,'drive')
    score('red-alert',144,'urgent')
    score('after-hours',82,'calm')
    score('sky-radio',132,'drive')
    render('mission-start',1.12,[(0,62,.49,.24,'bell'),(.18,69,.74,.23,'bell')],[(0,'stamp',.5)])
    render('mission-done',1.28,[(i*.13,n,.8,.22,'bell') for i,n in enumerate((62,69,74))],[(0,'stamp',.35)])
    render('alarm',1.25,[(i*.22,61+(i%2)*6,.19,.34,'bass') for i in range(5)],[(0,'kick',.42)])
    render('bypass',1.03,[(i*.11,n,.56,.24,'bell') for i,n in enumerate((57,60,64,69))],[(0,'stamp',.45)])
    render('projector',.74,[(0,47,.55,.13,'pad')],[(i*.072,'stamp',.2-i*.013) for i in range(7)])
