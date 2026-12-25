import cv2,numpy as np,sys,json,subprocess,os
from scipy.spatial import Delaunay
from linha import ju,WIN
cv2.setNumThreads(1)
W,H,FPS=1920,1080,24;BH=804;Y0=(H-BH)//2;END=60.5;TL=51.4;TS=50.35
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# plano: entra, sai, primeiro quadro
C=[("01",1.0,5.03,0),("02",5.03,8.1,0),("03",8.1,11.1,0),("04",11.1,13.9,0),("05",13.9,17.95,0),("06",16.65,20.1,0),("07",19.4,21.7,0),("map",21.1,26.12,0),("08",26.12,29.12,0),("09",29.12,31.37,0),("10",31.37,33.62,0),("11",33.62,35.12,0),("12",35.12,35.87,0),("13",35.87,36.58,7),("14",36.58,38.7,3),("15",38.7,40.95,0),("16",40.95,44.6,0),("17",44.6,47.95,0)]
yy,xx=np.mgrid[0:H,0:W].astype(np.float32);RR=np.hypot((xx-W/2)/(W/2),(yy-H/2)/(H/2)/1.15)
VIG=(1-.5*np.clip(RR-.35,0,1)**1.8)[...,None]
rs=np.random.RandomState(5);GR=[cv2.GaussianBlur(rs.normal(0,1,(H+64,W+64)).astype(np.float32),(0,0),.85)*1.9 for _ in range(6)]
def grain(n):
    r=np.random.RandomState(n);a,b=r.randint(0,64,2);g=GR[n%6][a:a+H,b:b+W];return g if r.rand()<.5 else g[:,::-1]
def curve(x,c):return x+(x*x*(3-2*x)-x)*c
def halo(x,th,amt,s,tint):
    q=cv2.resize(x,(W//4,x.shape[0]//4),interpolation=cv2.INTER_AREA);b=np.clip(q-th,0,1);b=cv2.GaussianBlur(b,(0,0),s/4)+.6*cv2.GaussianBlur(b,(0,0),s/1.4);return x+cv2.resize(b,(W,x.shape[0]))*amt*np.float32(tint)
SH={"1":(np.float32([1.02,.99,.95]),.42),"2":(np.float32([.955,1.0,1.02]),.38),"3":(np.float32([.90,.99,1.045]),.45),"4":(np.float32([1.05,.99,.94]),.62)} # BGR
ACT={**{k:"1" for k in("01","02","03","04","05")},"06":"2","07":"2",**{k:"3" for k in("08","09","10","11","12","13","14")},**{k:"4" for k in("15","16","17")}}
def arq(k,i):
    g=cv2.imread(f"sh/{k}/{min(i,len(os.listdir('sh/'+k))-1):04d}.png",0).astype(np.float32)/255
    t,c=SH[ACT[k]];g=curve(g,c)*.9+.012;g=g**(1.12 if ACT[k]!="4" else 1.22);x=g[...,None]*t
    # sombras frias, luzes quentes (viragem de laboratório)
    x=x+(1-g[...,None])**3*np.float32([.02,.008,0]);return halo(x,.62,.32,60,[.75,.92,1.08])
M={k:cv2.imread(f"mapa-{k}.png").astype(np.float32)/255 for k in"ab"};MP=json.load(open("mapa.json"))
mh,mw=M["a"].shape[:2];my,mx=np.mgrid[0:mh,0:mw].astype(np.float32)
nz=cv2.resize(cv2.GaussianBlur(rs.normal(0,1,(150,360)).astype(np.float32),(0,0),2.2)*4,(mw,mh),interpolation=cv2.INTER_CUBIC)+cv2.resize(cv2.GaussianBlur(rs.normal(0,1,(600,1440)).astype(np.float32),(0,0),1.6)*2.2,(mw,mh))
def mapa(t):
    u=(t-21.2)/4.92;d=np.full((mh,mw),9e3,np.float32)
    for n,s in(("viena",.75),("varsovia",1.35),("riga",1.7),("moscou",1.9),("ancara",2.5)):
        r=max(0,t-21.2-s);r=170*r+95*r*r;x,y=MP[n];d=np.minimum(d,np.hypot(mx-x,my-y)-r+nz*26+(0 if r>0 else 9e3))
    a=np.clip(-d/7,0,1)[...,None];x=M["a"]*(1-a)+M["b"]*a
    e=np.exp(-(d/11)**2)+.5*np.exp(-(d/46)**2)*(d>-60);l=x.mean(2,keepdims=True);x=(l+(x-l)*.5)*np.float32([.9,.98,1.06])*1.55;x=curve(np.clip(x,0,1),.45)
    x=x*(1-np.clip(np.exp(-((d-18)/20)**2),0,1)[...,None]*.55)+e[...,None]*np.float32([.08,.36,.95])*.85
    # mesa: a carta inclinada, a câmera avança e o foco cai nas bordas
    z=1+.17*sm(0,1,u)*.6+.1*u;cx,cy=1210+90*u,560+15*u;w=1560/z;h=w*BH/W;tl=.10
    src=np.float32([[cx-w/2*(1+tl),cy-h/2*1.16],[cx+w/2*(1+tl),cy-h/2*1.16],[cx+w/2*(1-tl*.6),cy+h/2],[cx-w/2*(1-tl*.6),cy+h/2]])
    P=cv2.getPerspectiveTransform(np.float32([[0,0],[W,0],[W,BH],[0,BH]]),src);y=cv2.warpPerspective(x,P,(W,BH),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REFLECT)
    f=np.clip((np.abs(yy[:BH]-BH*.52)/(BH*.5)-.45)/.55,0,1)[...,None];y=y*(1-f)+cv2.GaussianBlur(y,(0,0),7)*f
    lx=W*(.25+.4*u);L=.36+.78*np.exp(-(((xx[:BH]-lx)/820)**2+((yy[:BH]-300)/430)**2));y=y*L[...,None]*np.float32([.86,.97,1.08]);return halo(y,.6,.5,70,[.55,.85,1.1])
D=[None]
G=np.stack(np.meshgrid(np.arange(1428),np.arange(1068)),-1).astype(np.float32)
def real(t):
    j,_=ju(t);a=int(j);u=j-a;x=cv2.imread(f"cor2/{a:03d}.png").astype(np.float32)/255
    if u>.03:
        if D[0] is None:D[0]=cv2.DISOpticalFlow_create(1)
        y=cv2.imread(f"cor2/{a+1:03d}.png").astype(np.float32)/255;q=[cv2.resize(cv2.cvtColor((z*255).astype(np.uint8),6),(714,534)) for z in(x,y)]
        f=lambda p,r:cv2.resize(cv2.GaussianBlur(D[0].calc(p,r,None),(0,0),3),(1428,1068))*2
        x=cv2.remap(x,G-u*f(q[0],q[1]),None,1,borderMode=1)*(1-u)+cv2.remap(y,G-(1-u)*f(q[1],q[0]),None,1,borderMode=1)*u
    x0,y0,w=WIN;h=w*H/W;z=w/W;A=np.float32([[z,0,x0],[0,z,y0]]);y=cv2.warpAffine(x,A,(W,H),flags=cv2.INTER_LANCZOS4|cv2.WARP_INVERSE_MAP)
    y=cv2.bilateralFilter(np.clip(y,0,1),5,.06,2.2);y=y+.35*(y-cv2.GaussianBlur(y,(0,0),2.2));l=y.mean(2,keepdims=True);y=l+(y-l)*1.12
    # revelado: preto firme, céu dourado
    y=np.clip((y-.045)/.93,0,1);y=curve(y,.55)*np.float32([.93,.985,1.03]);y=y+(1-l)**4*np.float32([.018,.006,-.004]);s=np.clip((y.min(2,keepdims=True)-.6)/.3,0,1);y=y*(1-s*np.float32([.075,.045,.025]))
    return halo(y,.72,.35,70,[.7,.9,1.1])
def poly(n):
    x=cv2.imread(f"lp/{n:04d}.png").astype(np.float32)/255;l=x.mean(2,keepdims=True);x=l+(x-l)*1.06;x=np.clip((x-.05)/.93,0,1);x=curve(x,.5);l=x.mean(2,keepdims=True)
    x=x*np.float32([.955,.985,1.012])+(1-l)**3*np.float32([.025,.010,0]);g=np.exp(-(((xx-W*.1)/(W*.5))**2+((yy-H*.08)/(H*.5))**2))[...,None];x=x+g*np.float32([.0,.022,.05])*np.clip(l*1.6-.3,0,1);return halo(x,.78,.3,70,[.75,.92,1.08])
def malha():
    ref=cv2.imread("lp/%04d.png"%int(TL*24));e=cv2.Canny(cv2.GaussianBlur(ref,(0,0),1.2),40,110);r=np.random.RandomState(2)
    p=cv2.goodFeaturesToTrack(cv2.cvtColor(ref,6),900,.004,20)[:,0];ys,xs=np.nonzero(e);k=r.permutation(len(xs))[:3500];c=np.concatenate([p,np.stack([xs[k],ys[k]],1).astype(np.float32)]);out=[]
    grid=np.zeros((H//22+2,W//22+2),bool)
    for q in c:
        a,b=int(q[1]//22),int(q[0]//22)
        if not grid[a,b]:grid[a,b]=1;out.append(q)
    out=np.array(out);far=[]
    for _ in range(4000):
        q=r.rand(2)*[W,H];m=np.min(np.hypot(*(out-q).T));m2=min([np.hypot(*(q-f)) for f in far],default=1e9)
        if m>52 and m2>78:far.append(q)
    B=[[x,y] for x in np.linspace(0,W,17) for y in(0,H)]+[[x,y] for y in np.linspace(0,H,10) for x in(0,W)];P=np.concatenate([out,far,B]).astype(np.float32);T=Delaunay(P).simplices
    lb=np.zeros((H,W),np.int32)
    for i,q in enumerate(T):cv2.fillConvexPoly(lb,np.round(P[q]).astype(np.int32),i+1)
    return P,T,np.maximum(lb-1,0)
def malha2():
    r=np.random.RandomState(9);gx,gy=20,12;P=[]
    for a in range(gy+1):
        for b in range(gx+1):
            j=np.array([0 if b in(0,gx) else (r.rand()-.5)*70+(a%2)*30,0 if a in(0,gy) else (r.rand()-.5)*60]);P.append(np.array([b*W/gx,a*H/gy])+j)
    P=np.array(P,np.float32);T=Delaunay(P).simplices;lb=np.zeros((H,W),np.int32)
    for i,q in enumerate(T):cv2.fillConvexPoly(lb,np.round(P[q]).astype(np.int32),i+1)
    return P,T,np.maximum(lb-1,0)
MS={}
def flat(x,lb,nT):
    c=np.bincount(lb.ravel(),minlength=nT)+1e-3;return np.stack([np.bincount(lb.ravel(),x[...,k].ravel(),nT)/c for k in range(3)],1).astype(np.float32)
def passagem(t,n):
    if 1 not in MS:MS[1]=malha()
    P,T,lb=MS[1];V,L=real(t),poly(n);cen=P[T].mean(1);r=np.random.RandomState(4)
    d=np.hypot((cen[:,0]-560)/1500,(cen[:,1]-560)/950);s=TS+.03+.55*np.clip(d,0,1)+r.rand(len(T))*.12;p=np.clip((t-s)/.34,0,1);k=len(T);fv,fl=flat(V,lb,k),flat(L,lb,k)
    a=sm(0,.38,p)[:,None];b=sm(.3,.68,p)[:,None];c=sm(.66,1,p);tone=1+(r.rand(len(T))[:,None]-.5)*.10*np.sin(np.pi*p)[:,None];f=(fv*(1-b)+fl*b)*tone+(np.exp(-((p-.34)/.12)**2)*.10*(p>0)*(p<1))[:,None]
    F=f[lb];A=a[lb,0][...,None];K=c[lb][...,None];x=V*(1-A)+F*A;return x*(1-K)+L*K
def jogo(t):
    i=max(0,min(int(round((t-56.35)*24)),len(os.listdir("jg"))-1));x=cv2.imread(f"jg/{i:04d}.jpg").astype(np.float32)/255
    a=sm(59.0,59.7,t)
    if a>0:
        if 3 not in MS:MS[3]=cv2.imread("hud.png",-1).astype(np.float32)/255
        h=MS[3];x=x*(1-h[...,3:]*a)+h[...,:3]*h[...,3:]*a
    return x
def nuvem(t):
    if 2 not in MS:MS[2]=malha2()
    P,T,lb=MS[2];cen=P[T].mean(1);r=np.random.RandomState(12);k=len(T)
    nn=np.sin(cen[:,0]*.0041+1)*np.cos(cen[:,1]*.006+.4)*.5+.5;j=r.rand(k);s0=56.05+.42*(.55*(1-cen[:,1]/H*.6)+.45*nn)+j*.09-.12;s1=56.62+.62*(np.hypot(cen[:,0]/W-.5,(cen[:,1]/H-.5)*.7)*1.25)+j*.12
    a=sm(0,1,(t-s0)/.2)*(1-sm(0,1,(t-s1)/.3));v=.93+.075*r.rand(k)-.05*cen[:,1]/H;col=v[:,None]*np.float32([1,1,1.0])+np.float32([-.05,-.01,.02])*.8
    return cv2.GaussianBlur(a.astype(np.float32)[lb],(0,0),1.1)[...,None],cv2.GaussianBlur(col.astype(np.float32)[lb],(0,0),1)
TX=[("a",.35,4.1,H//2+0,1),("b",17.75,19.75,800,0),("c",22.5,25.75,800,0),("d",26.5,28.8,800,0),("e",41.35,44.2,775,0),("f",52.75,56.0,262,1)]
TI={k:cv2.imread(f"tx-{k}.png",-1).astype(np.float32)/255 for k in"abcdef"}
def letra(x,t):
    for k,a,b,cy,_ in TX:
        if a<=t<=b:
            fi,fo=(.9,.8) if k!="f" else(.22,.6)
            o=sm(a,a+fi,t)*(1-sm(b-fo,b,t));q=TI[k];z=1+.022*(t-a)/(b-a)*(2 if k=="f" else 1)
            if k=="f":z+=.10*(1-sm(a,a+.5,t))**2
            A=np.float32([[z,0,960-960*z],[0,z,cy-210*z]]);c=cv2.warpAffine(q[...,:3]*q[...,3:],A,(W,H),flags=1);m=cv2.warpAffine(q[...,3],A,(W,H),flags=1)
            br=1-sm(a,a+fi*.9,t)
            if br>.05 and k!="f":c=cv2.GaussianBlur(c,(0,0),br*4+.01);m=cv2.GaussianBlur(m,(0,0),br*4+.01)
            g=sm(560,900,yy)*(1-sm(930,942,yy)) if k in 'bcde' else 0;sh=g*.5+np.clip(cv2.GaussianBlur(m,(0,0),5)*.75+cv2.GaussianBlur(m,(0,0),34)*1.5,0,.72);sh=np.minimum(sh,.8);x=x*(1-sh[...,None]*o);x=x*(1-m[...,None]*o)+c*o
    return x
def quadro(n):
    t=n/FPS;x=np.zeros((H,W,3),np.float32);gr=.030
    if t<48:
        y=np.zeros((BH,W,3),np.float32);on=[c for c in C if c[1]<=t+1e-6<c[2]]
        for q,(k,a,b,o) in enumerate(on):
            z=mapa(t) if k=="map" else arq(k,int(round((t-a)*24))+o)
            if q==0:y=z
            elif k=="06": # a luz do arco abre na janela do palácio
                l=cv2.GaussianBlur(y.mean(2),(0,0),14);p=sm(16.75,17.9,t);m=np.clip((l-(1.15-1.4*p))/.28,0,1)[...,None];y=y*(1-m)+z*m
            else:p=sm(a,on[q-1][2],t);y=y*(1-p)+z*p
        y=y*(sm(1.0,2.9,t) if t<5 else 1)*(1-sm(47.25,47.9,t))
        r=np.random.RandomState(n);y=y*(1+r.normal(0,.007));wv=np.float32([[1,0,.7*np.sin(n*.37)+.4*np.sin(n*.91)],[0,1,.6*np.sin(n*.53+1)]]);x[Y0:Y0+BH]=cv2.warpAffine(y,wv,(W,BH),borderMode=cv2.BORDER_REPLICATE)
    else:
        if t<TS:x=real(t)
        elif t<TL+.25:x=passagem(t,n)
        elif t<57:x=poly(n)
        if t>=56.4 and not JG:x=jogo(t) if t>=56.62 else x
        if 56<=t<57.8 and not JG:a,c=nuvem(t);x=x*(1-a)+c*a
        x=x*sm(47.95,48.45,t);gr=.026*(1-sm(50.6,51.7,t))+.004
    x=np.clip(x,0,1.1)*(VIG if t<56.6 or JG else 1-(1-VIG)*.5)
    if t<TL+.4 and not JG:x=x+(grain(n)*gr)[...,None]*(np.sqrt(np.clip(x.mean(2,keepdims=True),0,1)*(1.15-np.clip(x.mean(2,keepdims=True),0,1)))*1.9+.12)
    br=Y0*(1-sm(48.0,49.5,t));b=int(round(br))
    if b>0:x[:b]=0;x[H-b:]=0
    if not JG:x=letra(x,t)
    if t>=END-.9:x=x*(1-sm(END-.8,END-.05,t))
    return (np.clip(x,0,1)*255+np.random.RandomState(n).rand(H,W,1)-.5).clip(0,255).astype(np.uint8)
JG=os.environ.get("JOGO")=="1"
if __name__=="__main__":
    if sys.argv[1]=="ver":
        ts=[float(q) for q in sys.argv[3:]];c=int(sys.argv[2].split("x")[0]);w=int(sys.argv[2].split("x")[1]);R=[cv2.resize(quadro(int(round(q*24))),(w,w*9//16),interpolation=cv2.INTER_AREA) for q in ts]
        while len(R)%c:R.append(np.zeros_like(R[0]))
        cv2.imwrite(f"ver.jpg",np.vstack([np.hstack(R[i:i+c]) for i in range(0,len(R),c)]),[1,92])
    else:
        i,k=int(sys.argv[1]),int(sys.argv[2]);A,N=[int(v) for v in sys.argv[3:5]] if len(sys.argv)>4 else (0,int(END*FPS));E=np.linspace(A,N,k+1).astype(int);PX=sys.argv[5] if len(sys.argv)>5 else 'pt'
        p=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","bgr24","-s",f"{W}x{H}","-r","24","-i","-","-c:v","libx264","-preset","veryfast","-crf","9","-pix_fmt","yuv420p","-threads","1",f"{PX}{i:02d}.mp4"],stdin=subprocess.PIPE)
        for n in range(E[i],E[i+1]):p.stdin.write(quadro(n).tobytes())
        p.stdin.close();p.wait();print("parte",i,"ok")
