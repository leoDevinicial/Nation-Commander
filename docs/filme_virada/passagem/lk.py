# pontos do avião filmado marcados em 5 quadros; entre eles, a diferença para o modelo varia de leve
import cv2,numpy as np,json
W='/tmp/claude-0/s/018594160219/scratchpad/b17/'
L=json.load(open(W+'lm.json'));K=list(L);M={int(k):np.float32(v) for k,v in json.load(open(W+'t3/marks0.json')).items() if k.isdigit()}
q=1800/1288
Q={44:[(64,157),(250,172),(347,180),(380,155),(459,121),(524,180),(642,172),(990,167),(663,90),(640,143),(826,216),(694,239),(373,253),(565,260),(625,262)],
50:[(1335,174),(1524,192),(1619,200),(1650,170),(1744,131),(1812,198),(1938,188),(2315,182),(1981,101),(1955,160),(2156,238),(2017,262),(1655,277),(1857,285),(1937,286)],
58:[(60,476),(250,491),(347,499),(373,462),(494,428),(553,498),(694,486),(1124,478),(783,392),(752,445),(974,542),(826,572),(396,587),(612,588),(728,599)],
63:[(1357,454),(1546,468),(1644,481),(1663,440),(1802,396),(1858,478),(2004,465),(2468,450),(2134,364),(2098,425),(2333,521),(2185,553),(1698,570),(1924,574),(2069,577)]}
A={66:np.float32([L[k][0] for k in K])}
for j,p in Q.items():p=np.float32(p);A[j]=np.stack([60+q*(p[:,0]%1288),460+q*(p[:,1]-315*(j>50))],1)
# acerto fino: correlação de um retalho em volta de cada ponto entre quadros marcados é dispensável; a marca já erra ~2 px
J=sorted(A)
fr=lambda j:cv2.imread(W+f'q/{j-4:04d}.png')
g=lambda j:cv2.GaussianBlur(cv2.cvtColor(fr(j),6),(0,0),1.6)
ap=lambda T,p:p@T[:,:2].T+T[:,2]
E={}
for k0 in J:
    a=g(k0);m=np.zeros(a.shape,np.uint8);h=cv2.convexHull(np.float32(A[k0])).astype(int);cv2.fillConvexPoly(m,h,255)
    p0=cv2.goodFeaturesToTrack(a,250,.02,8,mask=cv2.dilate(m,np.ones((15,15))))[:,0]
    for d in(-1,1):
        T=np.float32([[1,0,0],[0,1,0]]);dT=T*0
        for j in range(k0+d,k0+d*9,d):
            if j<42 or j>66:break
            G=np.float32(ap(T+dT,p0));q0,st,e=cv2.calcOpticalFlowPyrLK(a,g(j),p0[:,None],G[:,None].copy(),winSize=(31,31),maxLevel=3,flags=cv2.OPTFLOW_USE_INITIAL_FLOW)
            N,inl=cv2.estimateAffinePartial2D(p0,q0[:,0],ransacReprojThreshold=5);N=np.float32(N);dT=(N-T)*.5;T=N
            E.setdefault(j,[]).append((abs(j-k0),np.float32(ap(T,A[k0])),int(inl.sum())))
            if j in J:break
S=[]
for j in range(42,67):
    if j in A:S.append(A[j]-M[j]);continue
    c=E[j];w=np.float32([n/d**2 for d,_,n in c]);S.append(sum(v*p for v,(_,p,_) in zip(w,c))/w.sum()-M[j])
    if len(c)>1:print(j,[(d,n) for d,_,n in c],np.abs(c[0][1]-c[1][1]).mean().round(1))
S=np.float32(S)
np.savez(W+'lk.npz',S=S,Z=np.stack([M[j] for j in range(42,67)]))
if __name__=="__main__":
    o=[]
    for j in(47,54,61,64):
        f=cv2.imread(W+f'q/{j-4:04d}.png')
        for i in range(len(K)):cv2.circle(f,tuple(int(v) for v in M[j][i]+S[j-42,i]),7,(0,0,255),2)
        o.append(f[460:900,60:1860])
    cv2.imwrite(W+'lk.png',np.vstack([np.hstack(o[:2]),np.hstack(o[2:])]))
