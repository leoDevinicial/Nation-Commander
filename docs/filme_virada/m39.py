# 1º de setembro de 1939 no mapa do jogo (26/12): entra no lugar dos três planos de "The Nazis Strike", de direitos incertos.
import cv2,numpy as np,sys,subprocess,os
os.environ["JOGO"]="1"
import comp as K
from comp import W,H,BH,Y0,sm,xx,yy,halo,curve
A0,A1=38.7,47.95
x=cv2.imread("mapa-n.png");mh,mw=x.shape[:2]
# a Áustria estava anexada desde 1938: mesma cor da Alemanha, sem a fronteira entre elas (no jogo ela é jogável, no filme a data manda)
f=x.astype(np.float32);g=cv2.GaussianBlur(f,(0,0),2.0);cd=f[500:560,1120:1220].reshape(-1,3).mean(0)
m=((g[...,1]>g[...,2]+5)&(g[...,0]>g[...,2]-14)&(g[...,1]>58)).astype(np.uint8);bx=np.zeros_like(m);bx[575:672,1105:1295]=1
nc,lb,st,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(m&bx,cv2.MORPH_OPEN,np.ones((3,3),np.uint8)));au=(lb==1+st[1:,4].argmax()).astype(np.uint8);print("Áustria",au.sum())
am=cv2.dilate(au,np.ones((5,5),np.uint8))>0;ca=f[au>0].mean(0)
f[am]=(f[am]@np.float32([.114,.587,.299]))[:,None]/(ca@np.float32([.114,.587,.299]))*cd
# some com a linha entre as duas (só o trecho ao norte e a oeste, onde uma encosta na outra)
gg=((np.abs(g-cd).max(2)<24)).astype(np.uint8);gg[660:]=0;gg[:,1292:]=0;gg=cv2.morphologyEx(gg,cv2.MORPH_OPEN,np.ones((9,9),np.uint8));k=np.ones((15,15),np.uint8);ln=((cv2.dilate(gg,k)>0)&(cv2.dilate(au,k)>0)&(au==0)).astype(np.uint8);ln=cv2.dilate(ln,np.ones((5,5),np.uint8))
f=cv2.inpaint(f.clip(0,255).astype(np.uint8),ln,5,cv2.INPAINT_TELEA).astype(np.float32)/255
if sys.argv[1]=="mapa":cv2.imwrite("n39.png",(f[380:800,1000:1500]*255*1.6).clip(0,255).astype(np.uint8));sys.exit()
mx,my=K.mx,K.my;nz=K.nz
# a brasa nasce na fronteira oeste da Polônia, do Báltico à Silésia
B=np.float32([[1296,432],[1262,480],[1300,520],[1322,580]]);d0=np.full((mh,mw),9e3,np.float32)
for a,b in zip(B[:-1],B[1:]):
    v=b-a;u=np.clip(((mx-a[0])*v[0]+(my-a[1])*v[1])/(v@v),0,1);d0=np.minimum(d0,np.hypot(mx-a[0]-u*v[0],my-a[1]-u*v[1]))
bxx=np.interp(my[:,0],B[:,1],B[:,0])[:,None];d0=d0+np.clip(bxx-mx,0,None)*2.2
def m39(t):
    u=(t-A0)/(A1-A0);s=max(0,t-41.2);r=15*s+7.5*s*s;on=sm(41.2,42.0,t)
    d=d0-r+nz*(8+5*s);a=np.clip(-d/9,0,1)[...,None]
    y=f;l=y.mean(2,keepdims=True);y=(l+(y-l)*.42)*np.float32([.96,.99,1.02])*1.5;y=curve(np.clip(y,0,1),.5)
    y=y*(1-a*on*.74)
    e=np.exp(-(d/6)**2)+.5*np.exp(-(d/34)**2)*(d>-60);y=y+(e*on*(.9+.1*np.sin(t*9)))[...,None]*np.float32([.07,.32,.9])*.95
    z=1.45+.62*sm(0,1,u)*.75+.3*u;cx,cy=1330+20*u,560-22*u;w=1560/z;h=w*BH/W;tl=.08
    src=np.float32([[cx-w/2*(1+tl),cy-h/2*1.12],[cx+w/2*(1+tl),cy-h/2*1.12],[cx+w/2*(1-tl*.6),cy+h/2],[cx-w/2*(1-tl*.6),cy+h/2]])
    P=cv2.getPerspectiveTransform(np.float32([[0,0],[W,0],[W,BH],[0,BH]]),src);y=cv2.warpPerspective(np.float32(y),P,(W,BH),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REFLECT)
    g=np.clip((np.abs(yy[:BH]-BH*.5)/(BH*.5)-.5)/.5,0,1)[...,None];y=y*(1-g)+cv2.GaussianBlur(y,(0,0),6)*g
    L=(.30+.75*np.exp(-(((xx[:BH]-W*.52)/760)**2+((yy[:BH]-360)/400)**2)))*(1-.25*sm(41.2,44,t));y=y*L[...,None]*np.float32([1.0,.99,.98])
    return np.float32(halo(np.float32(y),.55,.5,70,[.55,.85,1.1]))
for i,q in enumerate(K.C):
    if q[0]=="15":j=i
K.C[j:]=[("map",A0,A1,0)];velho=K.mapa;K.mapa=lambda t:m39(t) if t>30 else velho(t)
K_q=K.quadro
def quadro(n):
    t=n/24;return K_q(n)
if sys.argv[1]=="ver":
    R=[cv2.resize(quadro(int(float(q)*24)),(960,540),interpolation=cv2.INTER_AREA) for q in sys.argv[2:]]
    cv2.imwrite("v39.jpg",np.vstack([np.hstack(R[i:i+2]) for i in range(0,len(R),2)]),[1,92])
else:
    i,k=int(sys.argv[1]),int(sys.argv[2]);E=np.linspace(int(np.ceil(A0*24)),48*24,k+1).astype(int)
    p=subprocess.Popen(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","bgr24","-s",f"{W}x{H}","-r","24","-i","-","-c:v","libx264","-preset","veryfast","-crf","9","-pix_fmt","yuv420p","-threads","1",f"m39-{i}.mp4"],stdin=subprocess.PIPE)
    for n in range(E[i],E[i+1]):p.stdin.write(quadro(n).tobytes())
    p.stdin.close();p.wait();print("parte",i,E[i],E[i+1])
