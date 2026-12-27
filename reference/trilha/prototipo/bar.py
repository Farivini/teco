"""A mesma roda, tocando num bar mais adiante na rua. Só contas: nada gravado."""
import numpy as np, wave, sys
sr=24000; rng=np.random.default_rng(77)
def fconv(x,h):
    n=1<<int(np.ceil(np.log2(len(x)+len(h)))); return np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(h,n),n)[:len(x)]
def forma(x,resp):
    f=np.fft.rfftfreq(len(x),1/sr); return np.fft.irfft(np.fft.rfft(x)*10**(resp(np.maximum(f,20))/20),len(x))
def cauda(dur,rt,quebra,atraso=0):
    """Ruído que morre; os agudos morrem antes."""
    n=int(dur*sr); t=np.arange(n)/sr; out=np.zeros(n)
    for lo,hi in ((80,400),(400,1000),(1000,2200),(2200,5000)):
        b=forma(rng.standard_normal(n),lambda f:-12*np.log2(np.maximum(1,np.maximum(lo/f,f/hi)))*2); r=rt/(1+((lo*hi)**.5/quebra)**1.2); out+=b*10**(-3*t/r)
    k=int(.004*sr); out[:k]*=np.linspace(0,1,k); o=np.zeros(n+int(atraso*sr)); o[int(atraso*sr):]=out; return o/np.sqrt((o**2).sum())
def soma(*p):
    o=np.zeros(max(len(x) for x,_ in p))
    for x,g in p: o[:len(x)]+=x*g
    return o
def pulso(ms,g): x=np.zeros(int(ms/1000*sr)+1); x[-1]=g; return x
# 1) o salão do bar: paredes duras, porta aberta. Quem está fora ouve mais a sala do que o instrumento.
DIST={'longe':(.92,.3,.9,.2,1.,.5),'bem-longe':(.8,.5,.8,.36,.75,.85)} # som direto e cauda do salão; idem da rua; brilho
C1,C2=cauda(.9,.55,1800,.006),cauda(1.8,1.1,1500,.024)
sala=lambda D:soma((pulso(0,1),D[0]),(C1,D[1]))
# 2) a rua: fachadas dos dois lados devolvem o som muitas vezes, e o ouvido recebe pouco som direto
def rua(lado,D):
    ecos=[(0,D[2])]+[(d+lado*rng.uniform(-3,3),g*rng.choice([-1,1])) for d,g in ((19,.26),(43,.3),(71,.22),(112,.2),(168,.13),(239,.09))]
    return soma(*[(pulso(max(0,d),1),g if i==0 else g*D[5]) for i,(d,g) in enumerate(ecos)],(C2,D[3]))
# 3) porta, esquina, ar: tira brilho, mas deixa a faixa que o celular toca (450 a 2500 Hz)
longe=lambda f,b=1.:-10*np.log10(1+(150/f)**4)-10*np.log10(1+(f/1700/b)**2)-10*np.log10(1+(f/3600/b)**4)+1.5*np.exp(-(np.log2(f/650)/.8)**2)
def leva(x,vento=1.,dist='longe'):
    D=DIST[dist]; y=forma(fconv(x,sala(D)),lambda f:longe(f,D[4])); n=len(x); t=np.arange(n)/sr; o=[]
    # o vento leva e traz: sobe e desce devagar, sem ciclo reconhecível
    g=sum(a*np.sin(2*np.pi*t/p+q) for a,p,q in ((1.1,17.3,.4),(.8,7.9,2.),(.6,31.7,4.1),(.35,4.3,1.1)))*vento
    for lado in (-1,1): o.append(fconv(y,rua(lado,D))*10**(g/20))
    m=(o[0]+o[1])/2; return [m+.5*(o[0]-m),m*.86+.5*(o[1]-m)] # vem de um lado só, um pouco
def murmurio(dur,gente=9):
    """Conversa sem palavra: cordas vocais por pulsos, vogais que mudam a cada sílaba, frases e pausas."""
    n=int(dur*sr); tot=np.zeros(n); vog=[(730,1150,2500),(530,1750,2500),(320,2200,2900),(480,900,2450),(330,800,2300),(620,1300,2500)]
    for g in range(gente):
        f0=rng.uniform(95,150) if g%2 else rng.uniform(170,235); esc=1. if g%2 else 1.14; t=rng.uniform(0,3); perto=rng.uniform(.5,1); 
        while t<dur-2:
            for s in range(int(rng.integers(4,16))):
                d=rng.uniform(.11,.24); k=int(d*sr); i=int(t*sr); t+=d*rng.uniform(.92,1.12)
                if i+k+600>=n or rng.random()<.06: continue
                u=np.arange(k)/sr; f=f0*(1+.14*np.sin(s*.8+g)-.012*s)*(1+rng.uniform(-.06,.06)*u/d); ph=np.cumsum(f)/sr; h=np.zeros(k); F=vog[int(rng.integers(6))]
                for q in range(1,int(3300/f0)):
                    fq=q*f0; a=sum(w/(1+((fq-c*esc)/b)**2) for c,b,w in zip(F,(90,120,170),(1,.6,.3)))/q**.35; h+=a*np.sin(2*np.pi*q*ph+q*q)
                h+=rng.standard_normal(k)*.05; tot[i:i+k]+=h*np.sin(np.pi*(np.arange(k)+.5)/k)**.7*perto*rng.uniform(.5,1)
            t+=rng.uniform(.5,4.5)
    return tot/np.sqrt((tot**2).mean())
def copos(dur):
    n=int(dur*sr); o=np.zeros(n); t=rng.uniform(3,7)
    while t<dur-2:
        for b in range(int(rng.choice([1,1,2,3]))):
            i=int((t+b*rng.uniform(.07,.16))*sr); k=int(.35*sr); u=np.arange(k)/sr; f=rng.uniform(1500,2300); a=rng.uniform(.35,1)
            o[i:i+k]+=a*sum(w*np.sin(2*np.pi*f*r*u)*np.exp(-u/d) for r,w,d in ((1,1,.09),(2.32,.5,.05),(4.1,.2,.025)))[:len(o[i:i+k])]
        t+=rng.uniform(5,17)
    return o
rms=lambda x:np.sqrt((np.asarray(x)**2).mean())
def grava(nome,o,fade=1.):
    a=np.array(o).T.copy(); k=int(fade*sr); r=np.linspace(0,1,k)[:,None]; a[:k]*=r; a[-k:]*=r[::-1]; assert abs(a).max()<1,abs(a).max()
    w=wave.open(nome,'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((a*32767+rng.uniform(-.5,.5,a.shape)).round().astype('<i2').tobytes()); w.close(); print(nome,round(len(a)/sr),'s pico %.2f rms %.1f dB'%(abs(a).max(),20*np.log10(rms(a))))
if __name__=='__main__':
    seco=np.fromfile('../medidas/seco7.f32','<f4').astype(float); w=wave.open('../amostras/roda-10min.wav'); antes=(np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2)/32768).T
    toca=np.abs(antes).max(0)>.01; ref=rms(antes[:,toca]); D=len(seco)/sr; gente=murmurio(D)+copos(D)*1.6; V={}
    for d,sobe in (('longe',15),('bem-longe',13)):
        a=np.array(leva(seco,1.,d)); a*=ref/rms(a[:,toca]); b=np.array(leva(gente,.5,d)); b*=ref*10**(-sobe/20)/rms(b); V[d]=a+b; np.save('../medidas/'+d+'.npy',V[d].astype('f4')); np.save('../medidas/so-'+d+'.npy',b.astype('f4'))
    # mesmo volume nas três, para comparar o lugar e não a altura; no jogo entra bem mais baixo
    grava('../amostras/bar-longe-10min.wav',V['longe']*.9)
    k=int(25*sr); i0=int(44*sr); f=np.minimum(1,np.minimum(np.arange(k),np.arange(k)[::-1])/(.6*sr)); z=np.zeros((2,sr)); T=[]
    for x in (antes,V['longe'],V['bem-longe']): T+=[x[:,i0:i0+k]*f*.9,z]
    grava('../amostras/compara-distancia.wav',np.concatenate(T,1),.05)
