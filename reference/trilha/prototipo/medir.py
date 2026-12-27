"""Medidas: espectro por instrumento, sobra acima de 400 Hz, celular simulado, espectrograma em PNG."""
import numpy as np, wave, sys, json
from PIL import Image, ImageDraw
def le(p):
    w=wave.open(p); n=w.getnframes(); c=w.getnchannels(); x=np.frombuffer(w.readframes(n),'<i2').reshape(-1,c)/32768; return x,w.getframerate()
def espec(x,sr,nome,titulo='',fmax=8000,W=1500,H=420,marcas=[],db=80):
    N=2048; hop=max(1,len(x)//W); w=np.hanning(N); X=np.pad(x,(N//2,N)); S=[]
    for i in range(W): S.append(np.abs(np.fft.rfft(X[i*hop:i*hop+N]*w)))
    S=20*np.log10(np.array(S).T+1e-7); m=S.max(); f=np.fft.rfftfreq(N,1/sr); lo,hi=60,fmax; y=np.geomspace(hi,lo,H); idx=np.clip(np.searchsorted(f,y),0,len(f)-1); I=np.clip((S[idx]-m+db)/db,0,1)
    rgb=np.stack([np.clip(I*1.8,0,1),np.clip(I*1.8-.6,0,1),np.clip(.35*np.sin(I*np.pi)+np.clip(I*3-2,0,1),0,1)],-1); im=Image.fromarray((rgb*255).astype('uint8')); C=Image.new('RGB',(W+50,H+30),'white'); C.paste(im,(50,20)); d=ImageDraw.Draw(C)
    for q in (100,200,400,1000,2000,4000,8000):
        if lo<q<=hi: yy=20+int(np.log(hi/q)/np.log(hi/lo)*H); d.text((4,yy-5),str(q),fill='black'); d.line((46,yy,50,yy),fill='black')
    dur=len(x)/sr; passo=5 if dur>20 else 1
    for s in np.arange(0,dur,passo): d.text((50+int(s/dur*W),H+19),f'{s:.0f}',fill='black')
    for t,l in marcas: xx=50+int(t/dur*W); d.line((xx,20,xx,20+H),fill=(0,255,255)); d.text((xx+2,22),l,fill=(0,255,255))
    d.text((50,4),titulo,fill='black'); C.save(nome)
def bandas(x,sr):
    X=np.abs(np.fft.rfft(x))**2; f=np.fft.rfftfreq(len(x),1/sr); t=X.sum()+1e-20; e=lambda a,b:X[(f>=a)&(f<b)].sum()/t*100; cent=(X*f).sum()/t
    return dict(ab200=e(0,200),a200_400=e(200,400),a400_1k=e(400,1000),a1_2k=e(1000,2000),a2_4k=e(2000,4000),ac4k=e(4000,99999),centro=cent)
def celular(x,sr,fc=450): # passa-altas de 4a ordem (24 dB/oitava), estimativa de alto-falante pequeno
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/sr); return np.fft.irfft(X/np.sqrt(1+(fc/np.maximum(f,1))**8),len(x))
rms=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9)
