# restauração: mediana compensada por movimento (sujeira), estabilização, luz constante, câmera lenta por fluxo óptico
import cv2,numpy as np,sys,os,shutil
from multiprocessing import Pool
cv2.setNumThreads(1)
FPS=24;OW,OH=1920,804
# nome: filme, início, quadros de saída, velocidade, janela inicial (cx,cy,largura 0..1), final, preto%, branco%, gama
S={
"01":("wilson",304.6,112,.72,(.5,.52,1),(.5,.46,.94),.5,99.6,.95),
"02":("ypres",115.45,84,.75,(.5,.53,.98),(.46,.56,.86),.5,99.5,.95),
"03":("ypres",296.7,80,.8,(.5,.46,.96),(.53,.42,.92),.5,99.6,.88),
"04":("ypres",66.9,84,.8,(.5,.52,1),(.47,.47,.88),.4,99.0,.85),
"05":("aereo",331.6,100,.8,(.5,.56,1),(.47,.5,.8),.5,99.4,.95),
"06":("versalhes",272.7,96,.8,(.5,.42,.86),(.5,.5,1),.5,99.5,.92),
"07":("cidades",362.1,60,.8,(.45,.6,.95),(.45,.52,.88),.5,99.7,.85),
"08":("ny",17.4,84,.9,(.47,.62,.96),(.47,.45,.96),.5,99.6,.85),
"09":("rapsodia",150.8,66,.85,(.45,.5,.98),(.48,.52,.88),.5,99.7,.95),
"10":("rouge",111.05,66,.85,(.5,.6,.96),(.5,.42,.96),.5,99.8,.8),
"11":("rapsodia",506.1,48,.9,(.5,.45,.96),(.5,.5,.88),.5,99.6,.95),
"12":("rapsodia",111.95,26,.8,(.5,.5,.96),(.5,.5,.92),.5,99.7,1.),
"13":("rapsodia",156.4,28,.9,(.5,.45,.9),(.5,.45,.84),.5,99.7,.95),
"14":("aviacao",222.1,66,.85,(.5,.42,.94),(.5,.42,.84),.3,99.5,1.1),
"15":("nazis4",277.35,54,1,(.5,.6,1),(.52,.52,.96),.3,99.6,1.),
"16":("nazis5",177.6,90,.85,(.5,.62,1),(.5,.52,.94),.5,99.7,.95),
"17":("nazis5",478.0,90,.75,(.5,.5,.9),(.5,.5,1),.5,99.7,.95),
}
def load(v,s,n):
    c=cv2.VideoCapture(f"v/{v}.mp4");f=c.get(5);c.set(0,s*1000);r=[];st=f/24 if f>40 else 1;k=0;nx=0
    while len(r)<n:
        ok,x=c.read()
        if not ok:break
        if k>=nx-.001:
            h,w=x.shape[:2]
            if h==1080:x=x[6:1074,246:1674]
            else:x=cv2.resize(x[8:472,14:706],(1428,1068),interpolation=cv2.INTER_LANCZOS4)
            r.append(cv2.cvtColor(x,6).astype(np.float32)/255);nx+=st
        k+=1
    return r
D=lambda:cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
G=np.stack(np.meshgrid(np.arange(1428),np.arange(1068)),-1).astype(np.float32)
def flow(d,a,b):
    q=lambda x:(np.clip(cv2.GaussianBlur(cv2.resize(x,(714,534),interpolation=cv2.INTER_AREA),(0,0),1.2),0,1)*255).astype(np.uint8)
    f=d.calc(q(a),q(b),None);return cv2.resize(cv2.GaussianBlur(f,(0,0),2),(1428,1068))*2
def warp(x,f):return cv2.remap(x,G+f,None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def ease(t):return t*t*(3-2*t)*.5+t*.5
def run(k):
    v,s,n,sp,w0,w1,pb,pw,gm=S[k];need=int(n*sp)+3
    F=load(v,s,need+1);d=D()
    # luz constante
    m=np.array([f.mean() for f in F]);sd=np.array([f.std() for f in F]);ker=np.hanning(15)[1:-1];ker/=ker.sum()
    sm=lambda a:np.convolve(np.pad(a,6,'edge'),ker,'valid')
    M,SD=sm(m),sm(sd);F=[(f-m[i])/sd[i]*SD[i]+M[i] for i,f in enumerate(F)]
    # estabiliza (translação), respeitando a panorâmica
    P=[np.zeros(2)]
    for a,b in zip(F,F[1:]):
        qa,qb=[(np.clip(x[::2,::2],0,1)*255).astype(np.uint8) for x in(a,b)]
        p=cv2.goodFeaturesToTrack(qa,300,.01,12);dx=np.zeros(2)
        if p is not None:
            q,st,_=cv2.calcOpticalFlowPyrLK(qa,qb,p,None,winSize=(25,25));o=st[:,0]==1
            if o.sum()>12:dx=np.median((q-p)[o,0],0)*2
        P.append(P[-1]+dx)
    P=np.array(P);R=11;kg=np.exp(-np.arange(-R,R+1)**2/(2*4.5**2));kg/=kg.sum()
    Q=np.stack([np.convolve(np.pad(P[:,i],R,'reflect',reflect_type='odd'),kg,'valid') for i in(0,1)],1);C=np.clip(Q-P,-26,26)
    F=[cv2.warpAffine(f,np.float32([[1,0,c[0]],[0,1,c[1]]]),(1428,1068),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE) for f,c in zip(F,C)]
    # sujeira e grão: mediana de 3 quadros alinhados
    N=len(F);out=[]
    for i in range(N):
        L=[F[i]]
        for j in(i-1,i+1):
            if 0<=j<N:L.append(warp(F[j],flow(d,F[i],F[j])))
        if len(L)==3 and k!='15':
            md=np.median(np.stack(L),0);e=np.abs(L[1]-L[2]);t=np.clip((e-.05)/.10,0,1) # vizinhos discordam: movimento, fica o original
            x=md*(1-t)+F[i]*t
        else:x=F[i]
        out.append(x)
    F=out;st=np.concatenate([f[60:-60:7,60:-60:7].ravel() for f in F[::6]]);b,w=np.percentile(st,[pb,pw])
    os.makedirs(f"sh/{k}",exist_ok=True)
    for f in os.listdir(f"sh/{k}"):os.remove(f"sh/{k}/{f}")
    last=None
    for i in range(n):
        t=min(i*sp,N-1.001);a=int(t);u=t-a
        if u<.02:x=F[a]
        else:
            if last is None or last[0]!=a:last=(a,flow(d,F[a],F[a+1]),flow(d,F[a+1],F[a]))
            _,f1,f2=last;x=warp(F[a],-u*f1)*(1-u)+warp(F[a+1],-(1-u)*f2)*u
        z=ease(i/(n-1));cx,cy,ww=[p+(q-p)*z for p,q in zip(w0,w1)]
        W=1428*.95*ww;H=W*OH/OW;cx=np.clip(cx*1428,W/2+30,1398-W/2);cy=np.clip(cy*1068,H/2+30,1038-H/2)
        A=np.float32([[W/OW,0,cx-W/2],[0,H/OH,cy-H/2]])
        y=cv2.warpAffine(x,A,(OW,OH),flags=cv2.INTER_LANCZOS4|cv2.WARP_INVERSE_MAP)
        y+=.55*(y-cv2.GaussianBlur(y,(0,0),1.6))+.18*(y-cv2.GaussianBlur(y,(0,0),12))
        y=np.clip((y-b)/(w-b),0,1)**gm
        if k=='14':
            y=np.clip(y,.02,1);hp=y-cv2.blur(y,(31,1));hp=cv2.blur(hp,(1,241));sc=cv2.dilate((np.abs(hp)>.018).astype(np.uint8),np.ones((1,5)))
            y=cv2.inpaint((y*255).astype(np.uint8),sc,4,cv2.INPAINT_TELEA).astype(np.float32)/255
            s0=cv2.morphologyEx(cv2.resize(y,(480,201),interpolation=cv2.INTER_AREA),cv2.MORPH_CLOSE,np.ones((5,5)))
            s0=cv2.medianBlur((s0*255).astype(np.uint8),71).astype(np.float32)/255;sk=cv2.GaussianBlur(cv2.resize(s0,(OW,OH)),(0,0),30)
            r=1-cv2.GaussianBlur(y,(0,0),.8)/sk;mk=(cv2.GaussianBlur(r,(0,0),2)>.13).astype(np.uint8);num,lb,stt,_=cv2.connectedComponentsWithStats(cv2.dilate(mk,np.ones((9,9))));kp=np.zeros_like(mk)
            for q in range(1,num):
                if stt[q,4]>5000 and stt[q,2]>120:kp[lb==q]=1
            near=cv2.GaussianBlur(cv2.dilate(kp,np.ones((31,31))).astype(np.float32),(0,0),6)
            dk=np.clip(r*2.1,0,.9);bm=cv2.morphologyEx((dk>.42).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3)));nh,lh,sh_,_=cv2.connectedComponentsWithStats(1-bm,connectivity=4);fl=np.zeros_like(bm)
            for q in range(1,nh):
                if sh_[q,4]<2600 and sh_[q,3]<70:fl[lh==q]=1
            fl=cv2.GaussianBlur(cv2.dilate(fl,np.ones((3,3))).astype(np.float32),(0,0),1.5);dk=dk*(1-fl)+np.maximum(dk,.8)*fl
            y=np.clip(sk*(1-dk*near-np.clip(r,-.03,.03)*(1-near)*.5),0,1)
        if k=='15':
            cl=cv2.morphologyEx(y,cv2.MORPH_CLOSE,np.ones((9,9)));near=cv2.GaussianBlur(cv2.dilate(cv2.morphologyEx((y<.3).astype(np.uint8),cv2.MORPH_OPEN,np.ones((13,13))),np.ones((91,61))).astype(np.float32),(0,0),8)
            y=cv2.GaussianBlur(cl,(0,0),1)*(1-near)+y*near
        cv2.imwrite(f"sh/{k}/{i:04d}.png",(y*255+.5).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,1])
    return k,N,round(float(np.abs(C).max()),1)
if __name__=="__main__":
    ks=sys.argv[1:] or list(S)
    with Pool(4) as p:
        for r in p.imap_unordered(run,ks):print(*r,flush=True)
