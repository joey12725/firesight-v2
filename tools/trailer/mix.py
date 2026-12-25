"""Lay the voiceover over the song, ducking the music under speech. Expects song.wav and the takes from tts.py (v4/) here."""
import numpy as np, soundfile as sf, subprocess
from fit import P
SR=48000; N=int(90*SR)
m,_=sf.read('song.wav'); m=np.pad(m,((0,max(0,N-len(m))),(0,0)))[:N]
v=np.zeros(N)
for k,_,a,*_ in P:
  x,sr=sf.read(f'fit/{k}.wav'); x=x if x.ndim==1 else x.mean(1); x=x/ (np.sqrt(np.mean(x[np.abs(x)>.02]**2)))*.13; i=int(a*SR); v[i:i+len(x)]+=x[:N-i]
# gentle room
rng=np.random.default_rng(1); ir=rng.standard_normal((int(1.6*SR),2))*np.exp(-np.arange(int(1.6*SR))/SR*4.2)[:,None]
from scipy.signal import fftconvolve,butter,sosfilt
ir=sosfilt(butter(2,[300,5000],'band',fs=SR,output='sos'),ir,axis=0); ir/=np.sqrt((ir**2).sum(0))
v=sosfilt(butter(2,80,'high',fs=SR,output='sos'),v)
wet=np.stack([fftconvolve(v,ir[:,c])[:N] for c in(0,1)],1); vo=v[:,None]*1.0+wet*.13
# duck the music under speech, deeper where the music is loud
env=np.convolve(np.abs(v),np.ones(4800)/4800,'same'); g=np.clip(env/.03,0,1)
a_up=np.exp(-1/(SR*.10)); a_dn=np.exp(-1/(SR*.45)); y=0; o=np.empty(N)
for i in range(0,N,48):
  t=g[i]; c=(a_up if t>y else a_dn)**48; y=t+(y-t)*c; o[i:i+48]=y
mid=sosfilt(butter(2,[250,5000],'band',fs=SR,output='sos'),m,axis=0)
mus=m*(1-.55*o)[:,None]-mid*(.22*o)[:,None]
print('rms music under vo',np.sqrt(np.mean(mus[o>.8]**2)),'vo',np.sqrt(np.mean(v[env>.03]**2)))
out=mus*.8+vo*1.15; f=np.ones(N); f[int(89*SR):]=np.linspace(1,0,N-int(89*SR)); sf.write('mix.wav',out*f[:,None]*.8,SR,subtype='FLOAT')
subprocess.run('ffmpeg -y -loglevel error -i mix.wav -af loudnorm=I=-14:TP=-1.2:LRA=11 -ar 48000 -c:a pcm_s24le mixn.wav',shell=True)
