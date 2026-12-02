"""Referência da API (Fase 1): rotas que o api_smoke não cobre. Requer wrangler dev local.
Uso: python3 ENGINEERING/TESTS/baseline/api_baseline.py  (grava results_api.json)"""
import json,os,random,subprocess,time,urllib.request
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..'))
B=os.environ.get('CINE_API','http://127.0.0.1:8787'); WR=os.environ.get('WRANGLER','/tmp/wr/node_modules/.bin/wrangler')
IP='10.%d.%d.%d'%tuple(random.randint(1,254) for _ in range(3))
def call(m,p,body=None,tok=None,dev=None,origin='http://localhost:8787'):
    h={'Content-Type':'application/json','CF-Connecting-IP':IP}
    if origin: h['Origin']=origin
    if tok:h['Authorization']='Bearer '+tok
    if dev:h['X-Device']=dev
    r=urllib.request.Request(B+p,method=m,headers=h,data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(r) as x:return x.status,json.loads(x.read() or b'null')
    except urllib.error.HTTPError as e:
        try:return e.code,json.loads(e.read())
        except:return e.code,None
def d1(sql):
    o=subprocess.run([WR,'d1','execute','DB','--local','--persist-to','/tmp/wstate','--config',ROOT+'/wrangler.jsonc','--json','--command',sql],capture_output=True,text=True,cwd=ROOT,timeout=90).stdout
    return json.loads(o)[0]['results']
R=[]
def chk(i,area,c,info=''):
    R.append(dict(id=i,area=area,status='APROVADO' if c else 'FALHOU',note='' if c else str(info)[:160])); print(('APROVADO ' if c else 'FALHOU  '),i,area,'' if c else info)
s,l=call('POST','/api/lists',{'name':'Base','member_name':'Dono'},dev='a'*32); code=l['code']; tok=l['member']['token']; me=l['member']['id']
d1(f"INSERT INTO movies (list_code,tmdb_id,title,added_by,added_at) VALUES ('{code}',9201,'Filme API','{me}',1)")
s,_=call('POST',f'/api/lists/{code}/join',{'name':'X'},dev='b'*32); chk('A01','Entrar sem convite em lista nova',s==403,s)
s,_=call('GET','/api/lists/'+code); chk('A02','Lista exige login',s==401,s)
s,_=call('GET','/api/lists/'+code,tok=tok,origin=None); chk('A03','Origem ausente é barrada',s==403,s)
s,_=call('GET','/api/lists/'+code,tok=tok,origin='https://evil.example'); chk('A04','Origem estranha é barrada',s==403,s)
s,_=call('GET','/api/lists/'+code,tok='abc.def'); chk('A05','Token inválido é recusado',s==401,s)
s,g=call('GET','/api/lists/'+code,tok=tok); chk('A06','Dados da lista (membros, filmes, salas, owner)',s==200 and g['movies'][0]['title']=='Filme API' and g['owner_id']==me and 'rooms' in g,g)
s,_=call('PATCH','/api/lists/'+code,{'name':'Novo Nome'},tok=tok); s2,g=call('GET','/api/lists/'+code,tok=tok); chk('A07','Renomear lista',s==200 and g['name']=='Novo Nome',(s,g and g.get('name')))
s,v=call('POST',f'/api/lists/{code}/movies/9201/vote',{'on':True},tok=tok); chk('A08','Votar "quero ver"',s==200 and v['votes']==1 and v['my_vote']==1,v)
s,v=call('POST',f'/api/lists/{code}/movies/9201/vote',{'on':False},tok=tok); chk('A09','Retirar voto',s==200 and v['votes']==0,v)
s,_=call('PATCH',f'/api/lists/{code}/movies/9201',{'watched':True},tok=tok); s2,g=call('GET','/api/lists/'+code,tok=tok); chk('A10','Marcar como assistido',s==200 and g['movies'][0]['watched']==1,s)
s,_=call('DELETE',f'/api/lists/{code}/movies/9201',tok=tok); s2,g=call('GET','/api/lists/'+code,tok=tok); chk('A11','Remover filme (quem adicionou)',s==200 and not g['movies'],s)
d1(f"INSERT INTO movies (list_code,tmdb_id,title,added_by,added_at) VALUES ('{code}',9201,'Filme API','{me}',1)")
sfx=''.join(random.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(3))
s,_=call('PUT',f'/api/lists/{code}/rooms/B{sfx}01',{'tmdb_id':9201,'people':2,'name':'Sala Base'},tok=tok); chk('A12','Abrir sala',s==200,s)
s,r=call('GET',f'/api/rooms/B{sfx}01'); chk('A13','Consultar sala por código (público hoje: risco S2)',s==200 and r['tmdb_id']==9201 and r['name']=='Sala Base',r)
s,g=call('GET','/api/lists/'+code,tok=tok); chk('A14','Sala aparece na lista',any(x['room_code']==f'B{sfx}01' for x in g['rooms']),g['rooms'])
for k in (2,3): call('PUT',f'/api/lists/{code}/rooms/B{sfx}0{k}',{'tmdb_id':9201,'people':1},tok=tok)
s,_=call('PUT',f'/api/lists/{code}/rooms/B{sfx}04',{'tmdb_id':9201,'people':1},tok=tok); chk('A15','Limite de 3 salas por anfitrião',s==429,s)
s,_=call('PUT',f'/api/lists/{code}/rooms/B{sfx}01',{'tmdb_id':9201,'people':3},tok=tok); chk('A16','Renovar a própria sala continua valendo',s==200,s)
s,_=call('DELETE',f'/api/lists/{code}/rooms/B{sfx}01',tok=tok); s2,r=call('GET',f'/api/rooms/B{sfx}01'); chk('A17','Fechar sala',s==200 and s2==404,(s,s2))
# convite vencido
s,i=call('POST',f'/api/lists/{code}/invites',{},tok=tok); d1(f"UPDATE invites SET expires_at=1 WHERE list_code='{code}'")
s2,_=call('POST',f'/api/lists/{code}/join',{'name':'Tarde','invite':i['invite']},dev='c'*32); chk('A18','Convite vencido é recusado',s2==403,s2)
# abrir a lista (sem convite) e entrar só com o código; lista cheia
call('PATCH','/api/lists/'+code,{'require_invite':False},tok=tok)
s,j=call('POST',f'/api/lists/{code}/join',{'name':'Livre'},dev='d'*32); chk('A19','Lista aberta: entra só com o código',s==201,s)
s,p=call('GET',f'/api/lists/{code}/preview'); chk('A20','Prévia pública não vaza membros',s==200 and set(p)=={'code','name','members','invite_required','invite_ok'},p)
d1(f"UPDATE lists SET require_invite=0 WHERE code='{code}'")
tokm=j['member']['token']
s,_=call('POST',f'/api/lists/{code}/join',{'name':''},dev='f'*32); chk('A21','Nome vazio é recusado',s==400,s)
s,c=call('GET','/api/config'); chk('A22','Config pública (sem Turnstile aqui)',s==200 and c=={'turnstile_site_key':None},c)
s,_=call('POST',f'/api/lists/{code}/push',{'endpoint':'https://evil.example/x','keys':{'p256dh':'x','auth':'y'}},tok=tok); chk('A23','Push: endpoint fora dos serviços conhecidos é recusado',s==400,s)
s,_=call('POST','/api/lists',{'name':'','member_name':''}); chk('A24','Criar lista sem nome é recusado',s==400,s)
json.dump(R,open(HERE+'/results_api.json','w'),ensure_ascii=False,indent=1)
from collections import Counter; print(dict(Counter(r['status'] for r in R)))
raise SystemExit(1 if any(r['status']=='FALHOU' for r in R) else 0)
