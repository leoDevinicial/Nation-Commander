import numpy as np
from scipy.optimize import least_squares
K=31.6/5.056 # modelo -> metros
M=dict(nose=(1.176,-.12,0),wL=(-.262,.065,-2.528),wR=(-.262,.065,2.528),fin=(-2.05,.739,0),whL=(.36,-.496,-.52),whR=(.36,-.496,.52),tail=(-2.576,.03,0))
M={k:np.array(v)*K for k,v in M.items()}
# pontos na imagem (1428x1068). O nariz aponta para a esquerda: a asa esquerda (+z do modelo?) decide-se no ajuste
I={ 1:dict(wR=(575,700),wL=(1143,701),fin=(911,660),whR=(775,760),whL=(895,765)),
25:dict(wR=(405,710),wL=(1105,706),fin=(833,652),whR=(645,790),whL=(790,790)),
49:dict(wR=(230,718),wL=(1115,724),fin=(812,652),whR=(520,830),whL=(700,830),nose=(530,712)),
61:dict(wR=(252,697),wL=(1245,697),fin=(935,615),whR=(558,820),whL=(760,824),nose=(535,690),tail=(975,785)),
69:dict(wR=(265,655),wL=(1315,648),fin=(1015,560),whR=(570,794),whL=(780,798),nose=(520,640),tail=(1065,756)),
75:dict(wR=(280,628),wL=(1375,594),fin=(1105,512),whR=(582,772),whL=(800,774),nose=(500,600),tail=(1165,722)),
81:dict(wR=(312,620),wL=(1428,564),fin=(1200,484),whR=(594,770),whL=(808,772),nose=(470,595),tail=(1275,712)),
87:dict(wR=(312,618),wL=(1392,536),fin=(1262,462),whR=(556,776),whL=(756,776),nose=(370,580),tail=(1350,708)),
93:dict(wL=(1295,500),fin=(1295,432),whR=(484,778),whL=(656,774),nose=(250,560),tail=(1398,710))}
fr=sorted(I);t=np.array([(f-1)/24 for f in fr]);W,H=1428,1068
def Ry(a):c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a):c,s=np.cos(a),np.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
# mundo: pista ao longo de -x; avião voa para -x; câmera em (0,hc,0); pista em z=-d
def plane(p,ti,flip):
    d,hc,x0,v,a,pit,hd,h2=p; x=x0-v*ti-.5*a*ti*ti; h=max(0,ti-2.2)**2*h2
    R=Ry(np.pi+hd)@Rz(pit) ; T=np.array([x,.496*K+h,-d]);return R,T
def project(P,pan,tilt,roll,f,hc):
    q=P-np.array([0,hc,0]);q=q@Ry(pan)  # inverso da rotação da câmera (yaw)
    c,s=np.cos(tilt),np.sin(tilt);y=c*q[:,1]+s*q[:,2]; z=-s*q[:,1]+c*q[:,2];x=q[:,0]
    X=f*x/-z;Y=f*y/-z;c,s=np.cos(roll),np.sin(roll);return np.stack([W/2+c*X-s*Y,H/2-(s*X+c*Y)],1)
def res(u,full=False):
    f=np.exp(u[0]);p=u[1:9];r=[];O=[]
    for i,fn in enumerate(fr):
        pan,tilt,roll=u[9+3*i:12+3*i];R,T=plane(p,t[i],0);ks=list(I[fn]);P=np.stack([M[k]*np.array([1,1,-1]) if 0 else M[k] for k in ks])@R.T+T
        e=project(P,pan,tilt,roll,f,p[1])-np.array([I[fn][k] for k in ks]);r.append(e.ravel()/6);O.append((fn,ks,e.round(0)));r.append([roll*60])
    r.append([(p[1]-1.7)*3,(p[5]-.01)*30,p[6]*60,(p[4]-1.5)*.5,(p[3]-45)/12]);return (np.concatenate(r),O) if full else np.concatenate(r)
best=None
for f0 in(1800,2600,3600,5000):
  for d0 in(25,45,80):
    x0=d0*3.2;u=[np.log(f0),d0,1.7,x0,45,1.5,0.01,0,1]
    for ti in t:
        x=x0-45*ti;u+=[-np.arctan2(x,d0),0.02,0]
    try:s=least_squares(res,u,loss='soft_l1',max_nfev=300)
    except Exception as e:continue
    if best is None or s.cost<best.cost:best=s;print(f0,d0,round(s.cost,2))
u=best.x;print("f",np.exp(u[0]),"fovV",2*np.degrees(np.arctan(H/2/np.exp(u[0]))),"d,hc,x0,v,a,pit,hd,h2",u[1:9].round(3))
_,O=res(u,True)
for o in O:print(o[0],{k:tuple(e) for k,e in zip(o[1],o[2])})
np.save("cam.npy",u);print("pan/tilt/roll",u[9:].reshape(-1,3).round(3).tolist())
