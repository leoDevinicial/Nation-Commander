# passagem nova: o filme assenta sobre o modelo, cada plano do avião pega a cor filmada, e só então a luz vira a do jogo
import cv2,numpy as np,json,sys,os,glob
cv2.setNumThreads(1)
W='/tmp/claude-0/s/018594160219/scratchpad/b17/';sys.path.insert(0,W);sys.path.insert(0,'/home/user/Nation-Commander/docs/filme_virada')
from linha import ju
LP=os.environ.get('LP',W+'lp2/')
WW,H=1920,1080
yy,xx=np.mgrid[0:H,0:WW].astype(np.float32);RR=np.hypot((xx-WW/2)/(WW/2),(yy-H/2)/(H/2)/1.15)
VIG=(1-.5*np.clip(RR-.35,0,1)**1.8)[...,None]
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
s5=lambda a,b,x:(lambda t:t*t*t*(t*(6*t-15)+10))(np.clip((x-a)/(b-a),0,1))
curve=lambda x,c:x+(x*x*(3-2*x)-x)*c
def halo(x,th,amt,s,tint):
    q=cv2.resize(x,(WW//4,H//4),interpolation=cv2.INTER_AREA);b=np.clip(q-th,0,1);b=cv2.GaussianBlur(b,(0,0),s/4)+.6*cv2.GaussianBlur(b,(0,0),s/1.4);return x+cv2.resize(b,(WW,H))*amt*np.float32(tint)
def poly(n):
    x=cv2.imread(f"{LP}{n:04d}.png").astype(np.float32)/255;l=x.mean(2,keepdims=True);x=l+(x-l)*1.06;x=np.clip((x-.05)/.93,0,1);x=curve(x,.5);l=x.mean(2,keepdims=True)
    x=x*np.float32([.955,.985,1.012])+(1-l)**3*np.float32([.025,.010,0]);g=np.exp(-(((xx-WW*.1)/(WW*.5))**2+((yy-H*.08)/(H*.5))**2))[...,None];x=x+g*np.float32([.0,.022,.05])*np.clip(l*1.6-.3,0,1);return halo(x,.78,.3,70,[.75,.92,1.08])
Z=np.load(W+'lk.npz');RES=Z['S'];MJ=Z['Z'];MK={};NH=0
for f in glob.glob(LP+'marks*.json'):_=json.load(open(f));NH=_.get('n',0) or NH;MK.update({int(k):np.float32(v) for k,v in json.load(open(f)).items() if k.isdigit()})
gx,gy=np.meshgrid(np.arange(0,WW+1,16),np.arange(0,H+1,16));PQ=np.stack([gx.ravel(),gy.ravel()],1).astype(np.float32)
def campo(dst,src):
    # deslocamento suave que leva cada ponto do destino (modelo) ao ponto do filme; longe do avião vira um movimento só
    c=dst.mean(0);A=np.c_[dst-c,np.ones(len(dst))];lam=np.diag([3e3,3e3,0])
    X=np.linalg.solve(A.T@A+lam,A.T@(src-dst));e=(src-dst)-A@X
    K=lambda a,b:np.exp(-((a[:,None]-b[None])**2).sum(-1)/(2*95**2))
    w=np.linalg.solve(K(dst,dst)+.12*np.eye(len(dst)),e);d=np.c_[np.clip(PQ-c,-900,900),np.ones(len(PQ))]@X+(K(PQ,dst)@w)*(1-sm(dst[13,1]+30,dst[13,1]+95,PQ[:,1]))[:,None]
    d=d.reshape(gx.shape+(2,)).astype(np.float32);u=cv2.resize(d,(gx.shape[1]*16,gx.shape[0]*16),interpolation=cv2.INTER_CUBIC)
    M=np.float32([[1,0,-7.5],[0,1,-7.5]]);return cv2.warpAffine(u,M,(WW,H),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
T0=49.5
def filme(n,her):
    t=n/24;q=min(n,1208);j=q-1152+9;x=cv2.imread(W+f'q/{j-4:04d}.png').astype(np.float32)/255/VIG
    al=s5(49.5,50.2,t) if q==n else 1
    m=MK[n];src=MJ[j-42]+RES[j-42] # onde cada ponto está no filme
    dst=src+(m-src)*al if q==n else m
    # o fundo só acompanha o avião (não entorta a pista); o ajuste fino vale em volta do modelo
    d=campo(dst,src);k=cv2.resize(her,(480,270),interpolation=cv2.INTER_AREA);k=cv2.GaussianBlur(cv2.dilate(k,np.ones((25,25))),(0,0),9);k=np.clip(cv2.resize(k,(WW,H)),0,1)*(1-sm(dst[13,1]+30,dst[13,1]+110,yy));k=k[...,None]
    d=np.float32(d*k+(src-dst).mean(0)*(1-k));V=cv2.remap(x,xx+d[...,0],yy+d[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
    # o fundo filmado vai pegando o borrão do acompanhamento, como o da cena do jogo
    L=int(1+60*s5(1199,1213,n))|1
    if L>1:
        f=1-cv2.dilate(her,np.ones((41,41)));f=cv2.GaussianBlur(f,(0,0),5)[...,None];q=np.dstack([V*f,f])
        for _ in(0,1):q=cv2.blur(q,(L,1))
        B=q[...,:3]/(q[...,3:]+1e-3);B=B+(V-B)*(q[...,3:]<.02);V=V*(1-f)+B*f
    return V
fim=lambda x,n:(np.clip(x,0,1)*255+np.random.RandomState(n).rand(H,WW,1)-.5).clip(0,255).astype(np.uint8)
def quadro(n):
    t=n/24
    R=poly(n)
    if n>=1250:return fim(R*VIG,n)
    i=cv2.imread(f"{LP}{n:04d}-id.png").astype(np.int64);i=i[...,2]+(i[...,1]<<8)+(i[...,0]<<16)
    her=((i>0)&(i<NH)).astype(np.float32)
    V=filme(n,her)
    # luz e cor do filme passam para o modelo pelas baixas frequências e vão embora com a luz do jogo
    lf=lambda x,s:cv2.resize(cv2.GaussianBlur(cv2.resize(x,(480,270),interpolation=cv2.INTER_AREA),(0,0),s/4),(WW,H),interpolation=cv2.INTER_CUBIC)
    wl=1-s5(50.45,51.75,t)
    if wl>0:
        h=lf(her,40)+1e-3;b=lf(1-her,60)+1e-3;dif=V-R;dh=np.clip(lf(dif*her[...,None],40)/h[...,None],-.2,.2);db=lf(dif*(1-her[...,None]),60)/b[...,None]
        a=cv2.GaussianBlur(her,(0,0),1.6)[...,None];Rm=R+(dh*a+db*(1-a))*wl
    else:Rm=R
    # cor de cada plano
    nb=int(i.max())+1;I=i.ravel();c=np.bincount(I,minlength=nb)+1e-3;px=np.bincount(I,xx.ravel(),nb)/c;py=np.bincount(I,yy.ravel(),nb)/c
    Fc=np.stack([np.bincount(I,V[...,k].ravel(),nb)/c for k in range(3)],1).astype(np.float32);F=Fc[i];F[i==0]=V[i==0]
    F=cv2.GaussianBlur(F,(0,0),.7)
    d=np.hypot((xx-600)/1500,(yy-640)/900);rn=np.random.RandomState(4).rand(nb).astype(np.float32);rn=cv2.GaussianBlur(rn[i],(0,0),1.2)*her
    s=49.72+.50*np.clip(d,0,1.1)+.06*rn
    a=sm(0,.42,t-s)*her;b=s5(.26,.95,t-s-.06*(1-her))
    a=cv2.GaussianBlur(a,(0,0),1.1)[...,None];b=cv2.GaussianBlur(b.astype(np.float32),(0,0),1.1)[...,None]
    x=V*(1-a)+F*a;x=x*(1-b)+Rm*b
    return fim(np.clip(x,0,1.1)*VIG,n)
if __name__=="__main__":
    N=[int(v) for v in sys.argv[2:]]
    cv2.imwrite(W+sys.argv[1],np.vstack([np.hstack([cv2.resize(quadro(n),(960,540),interpolation=cv2.INTER_AREA) for n in N[k:k+2]]) for k in range(0,len(N),2)]))
