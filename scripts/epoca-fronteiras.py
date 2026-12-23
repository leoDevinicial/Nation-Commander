# Fronteiras históricas aproximadas (1914 e 1939) a partir do Natural Earth (domínio público): une e recorta países e
# províncias atuais. Saída: JSON por era com anéis em décimos de milésimo de grau e as arestas entre donos.
import shapefile,zipfile,io,json,sys,collections,math
from shapely.geometry import shape,box,Polygon,MultiPolygon,LineString,MultiLineString
from shapely.ops import unary_union,linemerge
from shapely import make_valid,set_precision,coverage_simplify
D=sys.argv[1]; OUT=sys.argv[2]
def rd(n):
    Z=zipfile.ZipFile(f'{D}/{n}.zip'); f=lambda e:io.BytesIO(Z.read(n+e)); return shapefile.Reader(shp=f('.shp'),dbf=f('.dbf'),shx=f('.shx'),encoding='utf-8')
C={}
for s in rd('ne_50m_admin_0_countries').iterShapeRecords():
    if s.record['ADM0_A3']=='ATA': continue
    C[s.record['ADM0_A3']]=shape(s.shape.__geo_interface__)
_k=list(C); C=dict(zip(_k,[make_valid(g) for g in coverage_simplify([make_valid(C[k]) for k in _k],0.03)]))
P=collections.defaultdict(list)
NEED={'POL','ROU','UKR','ITA','FRA','DNK','SRB','TUR','GRC','LTU','RUS','SAU','FIN','BGR','CHN','MNE','YEM','JPN','GEO','HRV','BLR'}
for s in rd('ne_10m_admin_1_states_provinces').iterShapeRecords():
    a=s.record['adm0_a3']
    if a in NEED: P[a].append((s.record['name'] or '',s.record['region'] or '',make_valid(shape(s.shape.__geo_interface__).simplify(0.02))))
def prov(a,*names):
    got=[g for n,r,g in P[a] if n in names or r in names]
    miss=[x for x in names if not any(n==x or r==x for n,r,_ in P[a])]
    if miss: print('faltou',a,miss)
    # províncias (10m) recortam o país (50m): o litoral continua o do 50m
    return unary_union(got).buffer(0.03,quad_segs=1)
def cut(a,*names): return C[a].intersection(prov(a,*names))
U=lambda *g: unary_union([C[x] if isinstance(x,str) else x for x in g])
# ---------- peças que mudaram de dono
polDE14=cut('POL','Lower Silesian','Opole','Lubusz','West Pomeranian','Pomeranian','Greater Poland','Kuyavian-Pomeranian','Warmian-Masurian','Silesian')
polAT=cut('POL','Lesser Poland','Subcarpathian').difference(polDE14)
polRU=C['POL'].difference(U(polDE14,polAT))
alsace=cut('FRA','Bas-Rhin','Haute-Rhin','Moselle')
slesvig=C['DNK'].intersection(box(8,54.7,10.1,55.4)).intersection(prov('DNK','Syddanmark'))
memel=cut('LTU','Klaipedos'); kalin=cut('RUS','Kaliningrad')
galicia=cut('UKR',"L'viv","Ivano-Frankivs'k","Ternopil'"); ruthen=cut('UKR','Transcarpathia'); bukN=cut('UKR','Chernivtsi'); volyn=cut('UKR','Volyn','Rivne')
trans=cut('ROU','Satu Mare','Arad','Bihor','Timis','Caras-Severin','Maramures','Cluj','Bistrita-Nasaud','Salaj','Hunedoara','Covasna','Brasov','Sibiu','Mures','Harghita','Alba')
bukS=cut('ROU','Suceava'); trentino=cut('ITA','Trentino-Alto Adige','Trieste','Gorizia'); vojv=cut('SRB','Severno-Backi','Zapadno-Backi','Severno-Banatski','Sremski','Južno-Backi','Srednje-Banatski','Južno-Banatski')
karsA=cut('TUR','Kars','Ardahan','Iğdir','Artvin'); hatay=cut('TUR','Hatay'); wThrace=cut('GRC','Anatoliki Makedonia kai Thraki').intersection(box(24.3,40,27,42)); dodec=C['GRC'].intersection(box(26.2,35.2,28.4,37.4)).intersection(prov('GRC','Notio Aigaio'))
istria=cut('HRV','Istarska'); karel=C['RUS'].intersection(Polygon([(27,60),(29.9,60.15),(30.3,60.55),(30.6,61.0),(31.4,61.3),(32.0,61.65),(31.9,62.2),(31.6,63.0),(27,62.9)])); petsamo=C['RUS'].intersection(Polygon([(28.3,67.9),(29.4,68.5),(30.4,68.95),(31.5,69.45),(32.1,69.95),(30.6,70.1),(30.9,69.5),(28.9,69.1)]))
hejaz=cut('SAU','Makkah','Al Madinah','Tabuk','`Asir','Jizan','Al Bahah'); sYem=cut('YEM','Hadramawt','Al Mahrah','Lahij','`Adan','Abyan','Shabwah','Al Dali\'',"Al Bayda'")
sakS=cut('RUS','Sakhalin').intersection(box(141,45,145,50)); kuril=cut('RUS','Sakhalin').intersection(box(145.2,43,157,51)); tuva=cut('RUS','Tuva')
manch=cut('CHN','Heilongjiang','Jilin','Liaoning')
sbess=cut('ROU','Constanta').intersection(box(27,43.6,29,44.0))
baltic=U('EST','LVA','LTU').difference(memel); westBel=cut('BLR','Grodno','Brest'); vilnius=cut('LTU','Vilniaus')
ussrAsia=U('KAZ','UZB','TKM','KGZ','TJK','GEO','ARM','AZE')
# ---------- 1914 (julho): polities jogáveis + impérios; as demais, por país atual com o nome da época
E1=collections.OrderedDict()
FI14=C['FIN']; 
E1['POL']=U(polRU)                                    # Reino do Congresso (sob a Rússia)
E1['FIN']=U(FI14,karel)                               # Grão-Ducado (sob a Rússia)
E1['AUH']=U('AUT','HUN','CZE','SVK','SVN','HRV','BIH',trans,bukS,bukN,galicia,ruthen,vojv,trentino,polAT)
E1['DEU']=U('DEU',polDE14,alsace,slesvig,memel,kalin)
E1['OTT']=U(C['TUR'].difference(karsA),'SYR','LBN','ISR','PSX','JOR','IRQ',hejaz,C['YEM'].difference(sYem))
E1['RUS']=U('RUS','UKR','BLR','MDA','EST','LVA','LTU',ussrAsia,karsA).difference(U(sakS,kuril))
E1['SRB']=U('SRB','KOS','MKD'); E1['BGR']=U('BGR',wThrace); E1['ROU']=U('ROU',sbess); E1['GRC']=C['GRC'].difference(dodec)
E1['ITA']=U('ITA',dodec); E1['FRA']=C['FRA']; E1['BEL']=C['BEL']; E1['PRT']=C['PRT']; E1['GBR']=U('GBR','IRL')
E1['USA']=C['USA']; E1['CAN']=C['CAN']; E1['BRA']=C['BRA']; E1['AUS']=C['AUS']; E1['JPN']=U('JPN','KOR','PRK','TWN',sakS,kuril)
E1['CHN']=C['CHN']; E1['THA']=C['THA']; E1['ALB']=C['ALB']; E1['MNE']=C['MNE']  # inteiros: pelo resto, a sobra do corte em volta de Montenegro ia para a Albânia
E2=collections.OrderedDict()                          # 1º de setembro de 1939
E2['POL']=U(polRU,polAT,cut('POL','Greater Poland','Kuyavian-Pomeranian'),C['POL'].intersection(Polygon([(17.0,53.2),(17.5,53.75),(17.75,54.2),(18.0,54.45),(18.1,55),(18.6,55),(18.62,54.35),(18.85,53.95),(19.2,53.6),(19.6,53.2)])),C['POL'].intersection(Polygon([(18.45,49.3),(18.6,49.95),(18.75,50.3),(18.95,50.55),(18.7,50.9),(18.3,51.3),(20.2,51.4),(20.2,49)])),galicia,volyn,westBel,vilnius)
E2['FIN']=U('FIN',karel,petsamo)
E2['DEU']=U('DEU','CZE',polDE14,kalin,memel).difference(E2['POL'])
E2['HUN']=U('HUN',ruthen); E2['YUG']=U('SRB','KOS','MKD','MNE','BIH','SVN',C['HRV'].difference(istria))
E2['ROU']=U('ROU','MDA',bukN); E2['BGR']=C['BGR']; E2['GRC']=C['GRC'].difference(dodec); E2['ITA']=U('ITA',dodec,istria)
E2['TUR']=C['TUR']; E2['SUN']=U('RUS',C['UKR'],'BLR',ussrAsia).difference(U(sakS,kuril,tuva))
E2['FRA']=C['FRA']; E2['BEL']=C['BEL']; E2['PRT']=C['PRT']; E2['GBR']=U('GBR',C['IRL'].intersection(box(-8.3,54.0,-5.3,55.4)).buffer(0)) if False else C['GBR']
for k in ('USA','CAN','BRA','AUS','THA'): E2[k]=C[k]
E2['JPN']=E1['JPN']; E2['CHN']=C['CHN'].difference(manch)
NAMES1={'ESP':'Espanha','MEX':'México','ARG':'Argentina','CHL':'Chile','PER':'Peru','BOL':'Bolívia','COL':'Colômbia','VEN':'Venezuela','PRY':'Paraguai','URY':'Uruguai','ECU':'Equador','CUB':'Cuba','SWE':'Suécia','NOR':'Noruega','NLD':'Países Baixos','CHE':'Suíça','DNK':'Dinamarca','IRN':'Pérsia','AFG':'Afeganistão','ETH':'Etiópia','MNG':'Mongólia'}
# colônias e domínios (dono) — agrupadas para o mapa mostrar o império
COL={'GBR':'IND PAK BGD LKA MMR MYS SGP BRN EGY SDN SDS KEN UGA ZMB ZWE BWA MWI NGA GHA SLE GMB ZAF LSO SWZ NZL PNG GUY BLZ JAM CYP CYN KWT ARE QAT BHR OMN SOL SGS FLK TTO BHS FJI SLB MUS MLT HKG'.split(),
 'FRA':'DZA TUN MAR MRT SEN MLI BFA NER TCD CAF COG GAB CIV BEN GIN MDG DJI KHM LAO VNM NCL COM PYF REU'.split(),
 'PRT':'AGO MOZ GNB TLS CPV STP'.split(),'BEL':['COD'],'NLD':'IDN SUR ABW CUW'.split(),'ITA':['LBY','ERI','SOM'],'USA':['PHL','PRI','VIR','GUM','ASM'],'DNK':['GRL','ISL','FRO'],'ESP':['GNQ','SAH']}
DE_COL='TZA RWA BDI NAM CMR TGO'.split()
def finish(E,era):
    col={k:list(v) for k,v in COL.items()}
    if era==1:
        col['DEU']=DE_COL
        col['GBR']+= []
    else:
        col['GBR']+=['TZA','NAM','CMR' ][:2]+['PSX','ISR','JOR']; col['FRA']+=['CMR','TGO','SYR','LBN']; col['BEL']+=['RWA','BDI']; col['ITA']+=['ETH','ALB']; col['GBR'].remove('EGY')
        col['JPN']=[]; col['DEU']=['AUT']             # anexada, mas peça própria: quem jogou com a Áustria-Hungria pode escolhê-la
    used=unary_union(list(E.values())); ub=used.buffer(0.02,quad_segs=1)
    from shapely import prepare; prepare(ub)
    out=[]
    for k,g in E.items(): out.append((k,None,g))
    done=set()
    for own,l in col.items():
        for c in l:
            if c in C and c not in done:
                done.add(c); g=C[c]
                out.append((c,own,g))
    rest=[]
    for c,g in C.items():
        if c in done: continue
        r=g if not ub.intersects(g) else g.difference(ub)
        if r.is_empty or r.area<0.02 or r.area<0.12*g.area: continue
        rest.append((c,None,r))
    if era==1: rest.append(('_AD','GBR',sYem.difference(used.buffer(0.01))))
    else:
        rest=[x for x in rest if x[0] not in('CZE','AUT','ALB','CMR')]
        rest.append(('_MCK','JPN',manch)); rest.append(('_AD','GBR',sYem)); rest.append(('_TUV',None,tuva)); rest.append(('_LIT',None,C['LTU'].difference(U(vilnius,memel).buffer(0.01))))
        rest=[x for x in rest if x[0]!='LTU']
    # aglutina colônias do mesmo dono que se tocam? não: mantém as divisas internas mais finas
    return out+rest
def polys(g):
    g=make_valid(g)
    if g.geom_type=='Polygon': return [g]
    return [p for p in getattr(g,'geoms',[]) for p in (polys(p) if p.geom_type!='Polygon' else [p])] if hasattr(g,'geoms') else []
import shapely
def polyset(g):
    p=polys(g); return p[0] if len(p)==1 else MultiPolygon(p)
TOL=0.1
res={}
ERA=int(sys.argv[3])
for era,E in (((1,E1),(2,E2))[ERA-1],):
    items=finish(E,era)
    # cobertura sem sobreposição: cada peça perde o que as anteriores já ocupam
    acc=None; clean=[]
    for k,own,g in items:
        g=polyset(set_precision(make_valid(g),0.001))
        near=[c[2] for c in clean if c[2].intersects(box(*g.bounds)) and c[2].intersects(g)]
        if near: g=g.difference(unary_union(near))
        ps=[p for p in polys(g) if p.area>0.006 or (k in E and p.area>0.004)]
        if not ps: continue
        g=unary_union(ps); clean.append([k,own,polyset(set_precision(g,0.001))])
    # fecha frestas entre vizinhos (10m × 50m): a sobra de um buffer pequeno vai para quem encosta
    land=unary_union([c[2] for c in clean]); closed=land.buffer(0.05,quad_segs=1).buffer(-0.05,quad_segs=1); gaps=[p for p in polys(closed.difference(land)) if p.area>1e-6]
    from shapely.strtree import STRtree
    tree=STRtree([c[2] for c in clean]); add=collections.defaultdict(list)
    for p in gaps:
        q=polyset(make_valid(p.buffer(0.004,quad_segs=1))); best=None;ba=0
        for i in tree.query(q):
            a=shapely.intersection(q,clean[i][2],grid_size=0.001).area
            if a>ba: ba=a;best=i
        if best is not None: add[best].append(p)
    for i,l in add.items(): clean[i][2]=polyset(shapely.union_all([clean[i][2]]+l,grid_size=0.001))
    geoms=[unary_union(polys(set_precision(c[2],0.001))) for c in clean]
    try: simp=coverage_simplify(geoms,TOL)
    except Exception as e: print('simplify',e); simp=[g.simplify(TOL) for g in geoms]
    feats=[]
    for (k,own,_),g in zip(clean,simp):
        ps=[p for p in polys(g) if p.area>0.02 or k in E]
        if not ps: continue
        enc=[[[round(v*50) for xy in ring.coords[:-1] for v in xy] for ring in [p.exterior]+[r for r in p.interiors if Polygon(r).area>0.05]] for p in sorted(ps,key=lambda p:-p.area)]
        feats.append({'k':k,**({'o':own} if own else {}),'p':enc})
    res[era]=feats
    print('era',era,len(feats),'pts',sum(len(r)//2 for f in feats for p in f['p'] for r in p))
def delta(r):
    o=[];px=py=0
    for i in range(0,len(r),2): o+= [r[i]-px,r[i+1]-py]; px,py=r[i],r[i+1]
    return o
for era,f in res.items():
    for x in f: x['p']=[[delta(r) for r in p] for p in x['p']]
    s=json.dumps({'scale':50,'features':f},separators=(',',':'),ensure_ascii=False); open(f'{OUT}/world-{1914 if era==1 else 1939}.json','w').write(s); print(era,len(s)//1024,'KB')
