from medir import *
w,sr=le('../amostras/roda-10min.wav'); antes=w.mean(1); seco=np.fromfile('../medidas/seco7.f32','<f4').astype(float); A=np.load('../medidas/bem-longe.npy').mean(0); B=np.load('../medidas/longe.npy').mean(0); S=np.load('../medidas/so-longe.npy').mean(0)
for n,x in (('de perto',seco),('muro (ouvida)',antes),('longe+bar',B),('bem longe+bar',A),('só o bar',S)):
    b=bandas(x[:60*sr],sr); e=np.sqrt(np.convolve(x[:120*sr]**2,np.ones(240)/240,'same'))[::120]; e=e[e>e.max()*.02]; d=np.diff(20*np.log10(e+1e-9)); at=np.percentile(d,99)
    print('%-14s centro %4.0f Hz | >2k %4.1f%% | celular %.1f dB | ataque p99 %.1f dB/5ms | crista %.1f dB'%(n,b['centro'],b['a2_4k']+b['ac4k'],rms(celular(x[:120*sr],sr))-rms(x[:120*sr]),at,20*np.log10(abs(x).max())-rms(x)))
j=[rms(B[i*sr:(i+1)*sr]) for i in range(600)]; ja=[rms(antes[i*sr:(i+1)*sr]) for i in range(600)]; q=[i for i in range(600) if ja[i]<-70]; print('segundos em que a roda para:',len(q),'nível do bar nessas horas %.0f dB; tocando %.0f dB'%(np.mean([j[i] for i in q[1:]]),np.mean([j[i] for i in range(600) if ja[i]>-40]))); print('primeira pausa em',q[0],'s; pausas:',[i for k,i in enumerate(q) if k==0 or i-q[k-1]>1])
def pulso(x): # quanto o volume sobe e desce no passo do ritmo (3 a 12 vezes por segundo), relativo à média
    e=np.sqrt((x[:len(x)//240*240].reshape(-1,240)**2).mean(1))[500:5500]; F=np.abs(np.fft.rfft((e-e.mean())*np.hanning(len(e))))*2/len(e)/e.mean(); f=np.fft.rfftfreq(len(e),.01); return np.sqrt((F[(f>3)&(f<12)]**2).sum())
print('marcação do ritmo:',{n:round(float(pulso(x)/pulso(antes)),2) for n,x in (('muro',antes),('longe',B),('bem longe',A))})
espec(B[:60*sr],sr,'../medidas/bar60.png','longe + bar',8000,1300,330); espec(antes[:60*sr],sr,'../medidas/antes60.png','a que ele ouviu',8000,1300,330)
from PIL import Image; a,b=Image.open('../medidas/antes60.png'),Image.open('../medidas/bar60.png'); o=Image.new('RGB',(a.width,a.height*2)); o.paste(a,(0,0)); o.paste(b,(0,a.height)); o.save('../medidas/bar-compara.png')
