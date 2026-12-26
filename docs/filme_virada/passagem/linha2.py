# lista de quadros a renderizar: instante da filmagem (j), do jogo (u), luz (k: 1 = filmagem, 0 = jogo) e giro das hélices
import json,sys
sys.path.insert(0,"/home/user/Nation-Commander/docs/filme_virada")
from linha import ju,WIN
W="/tmp/claude-0/s/018594160219/scratchpad/b17/"
sm5=lambda a,b,x:(lambda t:t*t*t*(t*(6*t-15)+10))(min(1,max(0,(x-a)/(b-a))))
luz=lambda t:1-sm5(50.55,52.05,t)
N=15;OB=.5
if __name__=="__main__":
    MK=json.load(open(W+"pontos.json"));L=[]
    for n in range(1188,1370):
        t=n/24;S=[ju(t+((q+.5)/N-.5)*OB/24) for q in range(N)];d=dict(n=n,sub=[dict(j=a,u=b) for a,b in S],win=WIN,spin=2.0944/N,ph=n*.105,k=luz(t))
        if n<1250:d["id"]=1;d["marks"]=MK
        L.append(d)
    json.dump(L,open(W+"lp2.json","w"));json.dump([d for d in L if d["n"]<1252 and d["n"]%5==0],open(W+"lp2p.json","w"));print(len(L))
