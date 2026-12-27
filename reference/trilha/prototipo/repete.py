from medir import *
from collections import Counter
x,sr=le('../amostras/roda-10min.wav'); m=x.mean(1); J=json.load(open('../medidas/roda10.json')); ev=J['ev']; marc=J['marcas']
def feat(m,sr):
    hop=1200; N=4096; w=np.hanning(N); f=np.fft.rfftfreq(N,1/sr); ed=np.geomspace(150,6000,37); B=[(f>=a)&(f<b) for a,b in zip(ed,ed[1:])]; n=(len(m)-N)//hop; F=np.zeros((n,36),np.float32)
    for i in range(n): P=np.abs(np.fft.rfft(m[i*hop:i*hop+N]*w)); F[i]=[P[b].mean() if b.any() else 0 for b in B]
    F=np.log(F+1e-4); return F,sr/hop
def auto(F,fps):
    Z=F-F.mean(0); n=len(Z); nf=2*n; S=np.fft.rfft(Z,nf,axis=0); ac=np.fft.irfft((np.abs(S)**2).sum(1),nf)[:n]; e=(Z**2).sum(1); ce=np.concatenate([[0],np.cumsum(e)]); L=np.arange(n); den=np.sqrt(ce[n-L]*(ce[n]-ce[L])+1e-9); r=ac/den; a,b=int(6*fps),int(420*fps); k=a+np.argmax(r[a:b]); return r[k],k/fps
F,fps=feat(m,sr); print('autocorrelacao global (6 a 420 s): pico %.3f em %.1f s'%auto(F,fps))
L=np.tile(m[int(20*sr):int(80*sr)],10); print('controle, laço de 60 s: pico %.3f em %.1f s'%auto(feat(L,sr)[0],fps))
# trechos de 8 s: o par mais parecido em toda a partida
def pares(F,fps,D=8):
    w=int(D*fps); st=int(.1*fps) or 1; Z=F-F.mean(0); T=[]; on=[]
    idx=range(0,len(Z)-w,int(fps)); A=np.array([Z[i:i+w].ravel() for i in idx]); A-=A.mean(1,keepdims=True); A/=np.linalg.norm(A,axis=1,keepdims=True)+1e-9; Bx=range(0,len(Z)-w,2); best=np.zeros(len(A)); at=np.zeros(len(A))
    for j in Bx:
        b=Z[j:j+w].ravel(); b=b-b.mean(); b/=np.linalg.norm(b)+1e-9; c=A@b; for_=np.abs(np.array(idx)-j)>w; c=np.where(for_,c,-1); u=c>best; best[u]=c[u]; at[u]=j/fps
    return best,at
sil=[(q['t'],q['t']+q['dur']) for q in marc if 'dur' in q]
b,a=pares(F,fps); ok=np.array([not any(s-8<i<e for s,e in sil) for i in range(len(b))]); print('trechos de 8 s (sem silencio): parecenca maxima %.3f, mediana %.3f'%(b[ok].max(),np.median(b[ok])))
bl,_=pares(feat(L[:240*sr],sr)[0],fps); print('controle laço: mediana %.3f'%np.median(bl))
# simbolico: melodia
for q,lo in (('cavaco',0),('violao',0)):
    pass
tot=Counter(); 
for q in ('cavaco','violao'):
    s=[]; ts=sorted([e for e in ev if e['q']==q and e['tipo']=='corda' and e.get('art')!='morta'],key=lambda e:e['t'])
    iso=[e for i,e in enumerate(ts) if (i==0 or e['t']-ts[i-1]['t']>.03) and (i==len(ts)-1 or ts[i+1]['t']-e['t']>.03)]
    if q=='violao': iso=[e for e in iso if e['midi']>=58]
    for i in range(len(iso)-7):
        g=iso[i:i+8]
        if all(g[k+1]['t']-g[k]['t']<1.2 for k in range(7)): tot[(q,tuple(g[k+1]['midi']-g[k]['midi'] for k in range(7)))]+=1
print('sequencias de 8 notas (so intervalos):',sum(tot.values()),'repetidas:',sum(v-1 for v in tot.values() if v>1),'pior',tot.most_common(2))
print('silencio total %.0f s (%.0f%%), paradas %d, musicas %d'%(sum(e-s for s,e in sil),sum(e-s for s,e in sil)/6,sum(q['nome']=='parada' for q in marc),sum(q['nome']=='musica' for q in marc)))
print(' '.join(f"{q['t']:.0f}:{q['nome']}" for q in marc if q['t']<600))
r=np.array([rms(m[i*sr:(i+1)*sr]) for i in range(600)]); print('nivel por segundo p5/p50/p95',np.percentile(r,[5,50,95]).round(1))
espec(m,sr,'../medidas/roda-10min.png','10 minutos',8000,1500,360,[(q['t'],'') for q in marc if q['nome'] in('parada','intervalo')])
