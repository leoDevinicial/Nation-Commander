# apaga letra e estrela da fuselagem, seguindo o avião: cada linha da mancha liga a cor de um lado à do outro
import cv2,numpy as np,os
J=[60,66,74,82,90];LX=np.polyfit([66,74,82],[905,980,1065],2);LY=np.polyfit([66,74,82],[742,698,677],2)
rng=np.random.default_rng(1)
def tira(x,cx,cy,hw,hh):
    a,b,c,d=int(cx-hw),int(cx+hw),int(cy-hh),int(cy+hh);f=x.astype(np.float32);p=cv2.GaussianBlur(f,(0,0),1)
    L=cv2.blur(f[c:d,a-7:a],(5,3)).mean(1,keepdims=True);R=cv2.blur(f[c:d,b:b+7],(5,3)).mean(1,keepdims=True)
    t=np.linspace(0,1,b-a)[None,:,None];n=cv2.GaussianBlur(rng.normal(0,1,(d-c,b-a,1)).astype(np.float32),(0,0),1.2)[...,None]*5
    fill=L*(1-t)+R*t+n;Y,X=np.mgrid[c:d,a:b];m=np.clip((1-np.maximum(abs(X-cx)/hw,abs(Y-cy)/hh))*7,0,1)[...,None]
    f[c:d,a:b]=f[c:d,a:b]*(1-m)+fill*m;return np.clip(f,0,255).astype(np.uint8)
if __name__=="__main__":
    os.makedirs("cor2",exist_ok=True)
    for j in range(2,96):
        x=cv2.imread(f"cor/{j:03d}.png")
        if j>=58:
            s=1+.02*(j-74);cx,cy=np.polyval(LX,j),np.polyval(LY,max(j,60) if j<84 else 84)
            x=tira(x,cx,cy,19*s,24*s)
            if j>=66:x=tira(x,cx-74*s,cy+2,34*s,15*s)
        cv2.imwrite(f"cor2/{j:03d}.png",x)
    cv2.imwrite("lim.jpg",np.vstack([np.hstack([cv2.imread(f"{p}/{j:03d}.png")[600:800,780:1260] for j in(60,66,74,82)]) for p in("cor","cor2")]))
