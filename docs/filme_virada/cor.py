import cv2,numpy as np,os
cv2.setNumThreads(4)
c=cv2.VideoCapture("v/belle2.mp4");c.set(0,60.55*1000);F=[]
for i in range(100):
    ok,x=c.read();F.append(x[6:1074,246:1674].astype(np.float32)/255)
G=np.stack(np.meshgrid(np.arange(1428),np.arange(1068)),-1).astype(np.float32);d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
def scr(x):
    b=x[...,0]-(x[...,1]+x[...,2])/2;hp=b-cv2.blur(b,(61,1));hp=cv2.blur(hp,(3,31));m=np.zeros(b.shape,np.uint8)
    for a,z in((80,130),(340,390),(795,835)):m[:,a:z]=(hp[:,a:z]>.012)
    m=cv2.dilate(m,np.ones((3,7)));return np.float32(cv2.inpaint((np.clip(x,0,1)*255).astype(np.uint8),m,5,cv2.INPAINT_TELEA).astype(np.float32)/255*m[...,None]+x*(1-m[...,None]))
F=[scr(x) for x in F]
m=np.array([f[100:500].mean((0,1)) for f in F]);k=np.hanning(23)[1:-1];k/=k.sum();M=np.stack([np.convolve(np.pad(m[:,i],10,'edge'),k,'valid') for i in range(3)],1)
F=[(f*(M[i]/m[i])).astype(np.float32) for i,f in enumerate(F)]
q=lambda x:(np.clip(cv2.GaussianBlur(cv2.resize(cv2.cvtColor(x,6),(714,534),interpolation=3),(0,0),1.5),0,1)*255).astype(np.uint8)
Q=[q(x) for x in F]
def fl(i,j):f=d.calc(Q[i],Q[j],None);return cv2.resize(cv2.GaussianBlur(f,(0,0),3),(1428,1068))*2
wp=lambda x,f:cv2.remap(x,G+f,None,1,borderMode=1)
os.makedirs("cor",exist_ok=True);O=[]
for i in range(1,95):
    L=np.stack([F[i],wp(F[i-1],fl(i,i-1)),wp(F[i+1],fl(i,i+1))]);md=np.median(L,0);e=np.abs(L[1]-L[2]).max(-1,keepdims=True);t=np.clip((e-.06)/.08,0,1);y=md*(1-t)+F[i]*t
    y=y+.7*(y-cv2.GaussianBlur(y,(0,0),1.8))+.2*(y-cv2.GaussianBlur(y,(0,0),14));O.append((i+1,y))
a=np.concatenate([y[250:980:9,60:1360:9].reshape(-1,3) for _,y in O[::12]]);lo,hi=np.percentile(a,.3,0),np.percentile(a,99.6,0);lo=lo*.6+lo.mean()*.4;hi=hi*.7+hi.mean()*.3
for n,y in O:cv2.imwrite(f"cor/{n:03d}.png",(np.clip((y-lo)/(hi-lo),0,1)**1.02*250+.5).astype(np.uint8))
print(lo,hi)
