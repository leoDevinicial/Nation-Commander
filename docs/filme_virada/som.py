import numpy as np,subprocess,sys
from scipy.signal import butter,sosfiltfilt,fftconvolve
SR=48000;DUR=61.0;N=int(SR*DUR);P="/home/user/Nation-Commander/public/";rng=np.random.default_rng(3)
def load(f,ss=0,t=None):
    a=["ffmpeg","-v","error","-ss",str(ss)]+(["-t",str(t)] if t else [])+["-i",P+f,"-f","f32le","-ac","2","-ar",str(SR),"-"]
    return np.frombuffer(subprocess.run(a,capture_output=True,check=True).stdout,np.float32).reshape(-1,2).copy()
S=lambda f,**k:load("sfx/"+f+".mp3",**k)
def lp(x,f,o=2):return sosfiltfilt(butter(o,f/(SR/2),output="sos"),x,axis=0)
def hp(x,f,o=2):return sosfiltfilt(butter(o,f/(SR/2),"high",output="sos"),x,axis=0)
def db(g):return 10**(g/20)
def rms(x):return np.sqrt((x**2).mean()+1e-12)
def norm(x,d=-20):return x*db(d)/rms(x)
def env(n,pts):
    t=np.arange(n)/SR;return np.interp(t,[p[0] for p in pts],[p[1] for p in pts])[:,None]
def loop(x,secs):
    n=int(secs*SR);c=int(min(.8,len(x)/SR/3)*SR);o=x.copy();w=np.sin(np.linspace(0,np.pi/2,c))[:,None]
    while len(o)<n:o=np.concatenate([o[:-c],o[-c:]*w[::-1]+x[:c]*w,x[c:]])
    return o[:n]
ir=np.stack([rng.normal(0,1,int(3.6*SR))*np.exp(-np.arange(int(3.6*SR))/SR*2.1) for _ in(0,1)],1);ir=lp(ir,3800);ir[:int(.02*SR)]*=.2;ir/=np.sqrt((ir**2).sum(0))
def rev(x,w=.5):
    y=np.stack([fftconvolve(x[:,c],ir[:,c]) for c in(0,1)],1);d=np.zeros_like(y);d[:len(x)]=x;return d*(1-w)+y*w
sfx=np.zeros((N,2));mus=np.zeros((N,2))
def put(b,x,t,g=0):
    i=int(t*SR);j=0
    if i<0:j=-i;i=0
    n=min(len(x)-j,N-i)
    if n>0:b[i:i+n]+=x[j:j+n]*db(g)
def seg(x,a,b,fi=.4,fo=.6):
    y=loop(x,b-a);n=len(y);y=y*env(n,[(0,0),(fi,1),(b-a-fo,1),(b-a,0)]);return y
# --- música
A=load("music/highland-regiments.wav",0,45);c0=int(1.5*SR);k1=int(15.0*SR);k2=int(18.0*SR);xf=int(1.4*SR);w=np.sin(np.linspace(0,np.pi/2,xf))[:,None]
A=np.concatenate([A[c0:k1],A[k1:k1+xf]*w[::-1]+A[k2:k2+xf]*w,A[k2+xf:]])
n=int(39.1*SR);a=A[:n].copy();e=env(n,[(0,1),(38.45,1),(38.95,.0),(39.1,0)]);dry=a*e;tail=np.zeros((int(5.5*SR),2));q=a[int(36.6*SR):]*env(n-int(36.6*SR),[(0,0),(1.4,1),(2.5,0)])
put(mus,dry,0);put(mus,lp(rev(q,1),1500),36.6,-5)
# eco da abertura nas ruínas: as primeiras notas, longe e abafadas
o=load("music/highland-regiments.wav",6.45,3.6);o*=env(len(o),[(0,0),(.15,1),(2.8,1),(3.6,0)]);put(mus,lp(rev(o,.93),1300),45.15,-3)
B=load("music/iron-march.wav",105.2,13);t0=51.4-(107.94-105.2);B*=env(len(B),[(0,0),(.55,.9),(2.6,1),(7.6,1),(10.2,.85),(12.4,0)]);put(mus,B,t0,0)
# --- efeitos
wind=norm(lp(S("vento-1"),1800),-24);wind2=norm(lp(S("vento-3"),1400),-24)
put(sfx,seg(wind,0,18.5,1.2,2.5),0,-6)
for t,f,g in((-.9,"artilharia-distante-1",0),(.0,"artilharia-distante-3",-4)):
    x=lp(rev(norm(S(f)[:int(2.4*SR)],-18),.45),900);put(sfx,x*env(len(x),[(0,1),(1.3,1),(3,0)]),t,g)
put(sfx,seg(lp(norm(S("epoca-ft17-esteira"),-22),1500),4.9,8.3,.5,.7),4.9,-13)
put(sfx,seg(lp(norm(S("vento-neve-1"),-24),900),8,17.5,1,2),8,-8)
def boom(f0=62,f1=30,d=2.6,s=1):
    n=int(d*SR);t=np.arange(n)/SR;f=f1+(f0-f1)*np.exp(-t*5);x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*2.1);x+=lp(rng.normal(0,1,(n,1)),160)[:,0]*np.exp(-t*4)*2.5;x*=np.minimum(1,t/.004);return np.repeat(x[:,None],2,1)*.5*s
def riser(d,lo=300,hi=7000):
    n=int(d*SR);t=np.linspace(0,1,n);o=np.zeros((n,2));z=rng.normal(0,1,(n,2));K=10
    for i in range(K):
        f=lo*(hi/lo)**(i/(K-1));b=sosfiltfilt(butter(1,[f*.75/(SR/2),min(.95,f*1.3/(SR/2))],"band",output="sos"),z,axis=0);o+=b*np.exp(-((t-(i/(K-1)))*3.6)**2)[:,None]
    return norm(o,-20)*(t**2.2)[:,None]*np.minimum(1,(1-t)*60)[:,None]
def whoosh(d,c=900):
    x=riser(d/2,200,c*3);return np.concatenate([x,x[::-1]*.8])
put(sfx,rev(boom(),.3),21.25,-9);put(sfx,rev(whoosh(2.6),.4),21.6,-15)
put(sfx,riser(2.4),23.72,-9);put(sfx,rev(boom(70,34),.25),26.12,-7)
put(sfx,seg(norm(S("producao-fabrica-1"),-22),28.8,36.6,.3,.5),28.8,-6);put(sfx,seg(norm(S("producao-siderurgica-1") if 0 else S("producao-fabrica-2"),-22),33.3,36.6,.3,.4),33.3,-6)
put(sfx,seg(norm(S("epoca-snipe-voando"),-20),36.2,39.2,.5,.6),36.2,-6)
# Stukas: motores que crescem e o uivo do mergulho ao longe
m=norm(S("epoca-handley-voando"),-18);x=seg(m,38.5,41.9,.35,1.0);x*=env(len(x),[(0,.5),(1.6,1.2),(3.4,.4)]);put(sfx,x,38.5,-1)
n=int(3.3*SR);t=np.arange(n)/SR;f=310+330*np.clip(t/2.3,0,1)**1.5-160*np.clip((t-2.35)/.9,0,1);ph=2*np.pi*np.cumsum(f)/SR;u=np.sin(ph)+.5*np.sin(2*ph)+.33*np.sin(3*ph)+.18*np.sin(5.02*ph);u*=(1+.12*np.sin(2*np.pi*11*t))*np.interp(t,[0,.6,2.3,3.3],[0,.35,1,0]);put(sfx,rev(lp(np.repeat(u[:,None],2,1),1500)*.05,.72),39.1,-3)
for t,f,g in((40.95,"explosao-grande-2",-11),(42.1,"artilharia-distante-2",-11),(43.2,"artilharia-distante-4",-12)):
    x=lp(rev(norm(S(f)[:int(3.5*SR)],-17),.6),700);put(sfx,x*env(len(x),[(0,1),(2.2,.8),(4.5,0)]),t,g)
put(sfx,boom(55,26,3),40.95,-9)
put(sfx,seg(wind2,41.6,48.8,1.4,1.2),41.6,-6);put(sfx,seg(wind,44.2,48.4,1,.8),44.2,-9)
# B-17: a gravação do responsável
b=S("epoca-b17-decolando");b=norm(b,-17);b*=env(len(b),[(0,0),(.5,.7),(3.2,1.15),(5,.8),(9.2,0)]);put(sfx,b,47.75,0)
put(sfx,riser(1.5,250,9000),49.9,-6);put(sfx,rev(boom(80,32,3.2),.25),51.4,-2)
# estalo de vidro facetado enquanto os triângulos viram
for i in range(46):
    d=int(.06*SR);t=np.arange(d)/SR;f=rng.uniform(1800,5200);x=np.sin(2*np.pi*f*t)*np.exp(-t*rng.uniform(60,130));pn=rng.uniform(.2,.8);put(sfx,rev(np.stack([x*(1-pn),x*pn],1)*.05,.35)[:SR],50.4+1.0*rng.beta(2.2,1.6),-3)
p=norm(S("epoca-b17-passagem"),-18);p*=env(len(p),[(0,0),(.8,1),(4.5,.8),(7,0),(12,0)]);put(sfx,p,52.0,-4)
put(sfx,rev(whoosh(1.9,1200),.3),56.0,-7);put(sfx,seg(wind,56.4,60.6,.6,1.4),56.4,-6)
# --- soma
def stat(x,a,b):return 20*np.log10(rms(x[int(a*SR):int(b*SR)]))
mus[:int(38.6*SR)]*=db(-2.5);mus[int(48.5*SR):]*=db(-.5);sfx=hp(sfx,28)
# a música abre espaço nos golpes do avião
x=mus+sfx
for a,b in((0,5),(5,17),(17,26),(26,38.5),(38.7,41.5),(41.6,44.8),(44.9,48),(48,51.3),(51.4,57),(57,60.5)):print(f"{a:>5}-{b:<5} mus {stat(mus,a,b):6.1f} sfx {stat(sfx,a,b):6.1f} soma {stat(x,a,b):6.1f}")
from scipy.ndimage import maximum_filter1d,uniform_filter1d
x*=env(N,[(0,1),(58.8,1),(60.4,0),(61,0)])
G=float(sys.argv[1]) if len(sys.argv)>1 else 0
x=x*db(G);pk=maximum_filter1d(np.abs(x).max(1),int(.006*SR));g=np.minimum(1,.84/np.maximum(pk,1e-6));g=uniform_filter1d(np.minimum.reduce([g,maximum_filter1d(-g,int(.006*SR))*-1]),int(.006*SR));x*=g[:,None]
print("limitador",20*np.log10(g.min()));x=np.clip(x,-.9,.9)
import wave;w=wave.open("som.wav","wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype("<i2").tobytes());w.close()
