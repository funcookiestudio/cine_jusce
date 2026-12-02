"""S10: inscrição de avisos de quem foi removido/bloqueado deve sair e não receber mais avisos.
Requer: wrangler dev --local --port 8787 --persist-to /tmp/wstate  (log em CINE_LOG)
Uso: CINE_LOG=/tmp/wr/dev5.log python3 ENGINEERING/TESTS/push_revocation.py
Como mede: o Worker registra uma linha 'push falhou' por destinatário que tenta avisar
(os endpoints são falsos), então contar essas linhas = contar quem seria avisado."""
import json,os,random,subprocess,time,urllib.request
B='http://127.0.0.1:8787'; LOG=os.environ.get('CINE_LOG','/tmp/wr/dev5.log')
WR=os.environ.get('WRANGLER','/tmp/wr/node_modules/.bin/wrangler')
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
IP='10.%d.%d.%d'%tuple(random.randint(1,254) for _ in range(3))
def call(m,p,body=None,tok=None,dev=None):
    h={'Origin':'http://localhost:8787','Content-Type':'application/json','CF-Connecting-IP':IP}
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
ok=True
def chk(n,c,i=''):
    global ok; ok&=bool(c); print(('OK  ' if c else 'FALHOU '),n,('' if c else i))
def sub_body(tag):
    return {'endpoint':'https://fcm.googleapis.com/fcm/send/'+tag,'keys':{'p256dh':'B'+'A'*85+'Q','auth':'A'*22}}
def avisados():
    n0=open(LOG).read().count('push falhou'); return n0
def abrir_sala(code,tok,movie,room):
    before=avisados(); s,_=call('PUT',f'/api/lists/{code}/rooms/{room}',{'tmdb_id':movie,'people':1},tok); time.sleep(2.5)
    return s,avisados()-before
SUF=''.join(random.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(3))  # códigos de sala únicos por execução
tag=lambda: ''.join(random.choice('abcdef0123456789') for _ in range(12))
# lista com dono + A (autorizado) + B (será removido) + C (será bloqueado)
s,l=call('POST','/api/lists',{'name':'S10','member_name':'Dono'},dev='a'*32); code=l['code']; tok=l['member']['token']
def entrar(nome,dev):
    s,i=call('POST',f'/api/lists/{code}/invites',{},tok); s,j=call('POST',f'/api/lists/{code}/join',{'name':nome,'invite':i['invite']},dev=dev); return j['member']
A=entrar('Autorizada','b'*32); Bm=entrar('Removido','c'*32); C=entrar('Bloqueado','d'*32)
eps={}
for n,m in (('A',A),('B',Bm),('C',C)):
    eps[n]=tag(); s,_=call('POST',f'/api/lists/{code}/push',sub_body(eps[n]),m['token']); chk('inscrição de '+n,s==200,s)
# filme na lista (TMDB indisponível: insere direto)
d1(f"INSERT OR IGNORE INTO movies (list_code,tmdb_id,title,added_by,added_at) VALUES ('{code}',9001,'Filme Teste','{l['member']['id']}',1)")
s,n=abrir_sala(code,tok,9001,'T'+SUF+'01'); chk('antes: sala avisa A, B e C (3)',n==3,(s,n))
call('DELETE',f'/api/lists/{code}/rooms/T{SUF}01',None,tok)
rows=lambda mid: d1(f"SELECT endpoint FROM push_subs WHERE list_code='{code}' AND member_id='{mid}'")
s,_=call('DELETE',f'/api/lists/{code}/members/{Bm["id"]}',{},tok);       chk('dono remove B',s==200,s)
s,_=call('DELETE',f'/api/lists/{code}/members/{C["id"]}',{'block':True},tok); chk('dono bloqueia C',s==200,s)
chk('inscrição de B revogada',len(rows(Bm['id']))==0,rows(Bm['id']))
chk('inscrição de C revogada',len(rows(C['id']))==0,rows(C['id']))
chk('inscrição de A preservada',len(rows(A['id']))==1)
s,n=abrir_sala(code,tok,9001,'T'+SUF+'02'); chk('depois: só A é avisada (1)',n==1,(s,n))
call('DELETE',f'/api/lists/{code}/rooms/T{SUF}02',None,tok)
# B tenta reutilizar o token antigo para se reinscrever
s,_=call('POST',f'/api/lists/{code}/push',sub_body(eps['B']),Bm['token']); chk('B removido não consegue reinscrever (401)',s==401,s)
# inscrição órfã antiga (de antes da correção): não pode receber aviso mesmo estando no banco
d1(f"INSERT INTO push_subs (endpoint,list_code,member_id,p256dh,auth,created_at) VALUES ('https://fcm.googleapis.com/fcm/send/orfa{tag()}','{code}','{Bm['id']}','x','y',1)")
s,n=abrir_sala(code,tok,9001,'T'+SUF+'03'); chk('inscrição órfã antiga não recebe aviso (só A = 1)',n==1,(s,n))
call('DELETE',f'/api/lists/{code}/rooms/T{SUF}03',None,tok)
# o anfitrião nunca avisa a si mesmo
s,_=call('POST',f'/api/lists/{code}/push',sub_body(tag()),tok)
s,n=abrir_sala(code,tok,9001,'T'+SUF+'04'); chk('anfitrião não se avisa (A = 1)',n==1,(s,n))
print('TODOS OK' if ok else 'HOUVE FALHAS'); raise SystemExit(0 if ok else 1)
