# linha do tempo da passagem: quadro do filme -> instante da filmagem (j) e do jogo (u)
import json
FPS=24;T0,TS,TL=48.0,50.35,51.4 # começa a filmagem, começa a câmera lenta, tudo low poly
def ju(t):
    if t<=TS:return 9+(t-T0)*24,0
    n=(t-TS)/(TL-TS);n1=min(n,1);j0=9+(TS-T0)*24
    r0,r1=24,9.5;D=TL-TS # desaceleração suave
    j=j0+D*(r0*n1+(r1-r0)*n1*n1/2)
    if t<=TL:return j,0
    x=t-TL;v0=r1/24;k=1.0;u=v0*x+(1.12-v0)*(x*x/(2*k) if x<k else x-k/2)
    return j,u
WIN=[150,262,1250]
if __name__=="__main__":
    print(ju(TL),ju(56.9));L=[]
    for n in range(int(50.45*24),int(57.1*24)):
        t=n/24;S=[ju(t+q/15*.36/24) for q in range(15)];L.append(dict(n=n,sub=[dict(j=a,u=b) for a,b in S],win=WIN,spin=.13))
    json.dump(L,open("lp.json","w"));print(len(L))
