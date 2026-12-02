"""Teste de fumaça da API (dono, convites, bloqueio, limites). Requer: wrangler dev --local --port 8787.
Uso: python3 ENGINEERING/TESTS/api_smoke.py   (CINE_API=url para outro endereço)"""
import json,urllib.request,sys
import os,random
B=os.environ.get('CINE_API','http://127.0.0.1:8787')
IP='10.%d.%d.%d'%tuple(random.randint(1,254) for _ in range(3))
def call(method,path,body=None,token=None,dev=None):
    h={'Origin':'http://localhost:8787','Content-Type':'application/json','CF-Connecting-IP':IP}
    if token:h['Authorization']='Bearer '+token
    if dev:h['X-Device']=dev
    r=urllib.request.Request(B+path,method=method,headers=h,data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(r) as x: return x.status,json.loads(x.read() or b'null')
    except urllib.error.HTTPError as e:
        try:return e.code,json.loads(e.read())
        except:return e.code,None
ok=True
def chk(name,cond,info=''):
    global ok; ok&=bool(cond); print(('OK  ' if cond else 'FALHOU '),name,info if not cond else '')
DA='a'*32; DB='b'*32; DC='c'*32
s,l=call('POST','/api/lists',{'name':'Turma','member_name':'Dono'},dev=DA); chk('criar lista',s==201 and l['owner'],(s,l))
code=l['code']; tok=l['member']['token']
s,g=call('GET','/api/lists/'+code,token=tok); chk('dono vê owner_id e só-convite',s==200 and g['owner_id']==l['member']['id'] and g['require_invite']==1,g)
# entrar sem convite deve falhar
s,j=call('POST',f'/api/lists/{code}/join',{'name':'Intruso'},dev=DB); chk('sem convite: bloqueado',s==403,(s,j))
s,p=call('GET',f'/api/lists/{code}/preview'); chk('preview mostra invite_required',s==200 and p['invite_required'] and not p['invite_ok'],p)
# convite: só dono
s,i=call('POST',f'/api/lists/{code}/invites',{},token=tok); chk('dono cria convite',s==201 and len(i['invite'])==20,(s,i)); inv=i['invite']
s,p=call('GET',f'/api/lists/{code}/preview?invite={inv}'); chk('preview aceita convite válido',p and p['invite_ok'],p)
s,j1=call('POST',f'/api/lists/{code}/join',{'name':'Ana','invite':inv},dev=DB); chk('entra com convite',s==201,(s,j1))
s,j2=call('POST',f'/api/lists/{code}/join',{'name':'Bia','invite':inv},dev=DC); chk('convite não reutiliza',s==403,(s,j2))
s,x=call('POST',f'/api/lists/{code}/invites',{},token=j1['member']['token']); chk('membro comum não convida',s==403,(s,x))
s,x=call('PATCH',f'/api/lists/{code}',{'require_invite':False},token=j1['member']['token']); chk('membro comum não muda só-convite',s==403,(s,x))
# remover + bloquear
ana=j1['member']['id']
s,x=call('DELETE',f'/api/lists/{code}/members/{ana}',{'block':True},token=j1['member']['token']); chk('membro comum não remove',s==403,(s,x))
s,x=call('DELETE',f'/api/lists/{code}/members/{l["member"]["id"]}',{},token=tok); chk('dono não se remove',s==400,(s,x))
s,x=call('DELETE',f'/api/lists/{code}/members/{ana}',{'block':True},token=tok); chk('dono remove e bloqueia',s==200 and x['blocked'],(s,x))
s,x=call('GET','/api/lists/'+code,token=j1['member']['token']); chk('removido perde acesso (401)',s==401,(s,x))
s,i2=call('POST',f'/api/lists/{code}/invites',{},token=tok)
s,x=call('POST',f'/api/lists/{code}/join',{'name':'Ana2','invite':i2['invite']},dev=DB); chk('bloqueado não volta mesmo com convite novo',s==403,(s,x))
s,x=call('POST',f'/api/lists/{code}/join',{'name':'Carla','invite':i2['invite']},dev=DC); chk('outro aparelho entra com o convite',s==201,(s,x))
# desligar só-convite
s,x=call('PATCH',f'/api/lists/{code}',{'require_invite':False},token=tok); chk('dono abre a lista',s==200,(s,x))
s,x=call('POST',f'/api/lists/{code}/join',{'name':'Livre'},dev='d'*32); chk('lista aberta entra só com código',s==201,(s,x))
# limite de criação: já criamos 1; mais 4 ok, 6ª falha
codes=[]
for n in range(5):
    s,_=call('POST','/api/lists',{'name':'L%d'%n,'member_name':'X'}); codes.append(s)
chk('limite de criação de listas (429 na 6ª)',codes==[201,201,201,201,429],codes)
# limite de salas por anfitrião
s,t=call('GET','/api/lists/'+code,token=tok)
print('TODOS OK' if ok else 'HOUVE FALHAS'); raise SystemExit(0 if ok else 1)
