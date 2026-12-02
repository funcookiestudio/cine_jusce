"""Teste diferencial do backend: roda a MESMA sequência de requisições no Worker antigo (pasta de referência)
e no novo e compara status e corpo (valores aleatórios normalizados). TMDB é um servidor falso local.
Uso: python3 diff_backend.py <pasta_antiga> <pasta_nova>   (cada uma com wrangler.jsonc, worker.js, push.js)"""
import json,os,re,subprocess,sys,threading,time,urllib.request,random
from http.server import BaseHTTPRequestHandler,HTTPServer
OLD,NEW=sys.argv[1],sys.argv[2]; WR=os.environ.get('WRANGLER','/tmp/wr/node_modules/.bin/wrangler')
class T(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        p=self.path.split('?')[0]
        if p=='/search/movie': d={'results':[{'id':i,'title':'Filme %d'%i,'release_date':'2001-01-01','poster_path':'/p%d.jpg'%i,'overview':'x'} for i in (11,12)]}
        elif p.startswith('/movie/'):
            i=int(p.split('/')[-1]); d={'id':i,'title':'Filme %d'%i,'original_title':'Movie %d'%i,'release_date':'1999-05-05','poster_path':'/p.jpg','backdrop_path':'/b.jpg','overview':'sinopse','runtime':100,'genres':[{'name':'Drama'}],'credits':{'crew':[{'job':'Director','name':'Dir','id':1}],'cast':[{'name':'Ator','id':2}]},'videos':{'results':[{'site':'YouTube','type':'Trailer','key':'abc','iso_639_1':'pt'}]}}
        else: self.send_response(404); self.end_headers(); return
        b=json.dumps(d).encode(); self.send_response(200); self.send_header('content-type','application/json'); self.end_headers(); self.wfile.write(b)
threading.Thread(target=HTTPServer(('127.0.0.1',9911),T).serve_forever,daemon=True).start()
def start(folder,port,state):
    subprocess.run(['rm','-rf',state]); subprocess.run(['pkill','-f','--',f'--port {port}'])
    p=subprocess.Popen([WR,'dev','--local','--port',str(port),'--persist-to',state,'--config',folder+'/wrangler.jsonc','--var','TMDB_BASE:http://127.0.0.1:9911'],cwd=folder,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
    for _ in range(90):
        try: urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/api/config',headers={'Origin':'http://localhost:8787'}),timeout=3); return p
        except Exception: time.sleep(1)
    raise SystemExit('servidor não subiu '+folder)
def run(port):
    out=[]; IP='10.%d.%d.%d'%tuple(random.randint(1,254) for _ in range(3)); ids={}
    def norm(o):
        s=json.dumps(o,sort_keys=True,ensure_ascii=False)
        for k,v in ids.items(): s=s.replace(v,'<'+k+'>')
        s=re.sub(r'"(token|invite|key)": "[^"]+"',r'"\1": "<x>"',s)
        s=re.sub(r'\b1[67]\d{11}\b','<ts>',s)
        return s
    def call(label,m,p,body=None,tok=None,dev=None,origin='http://localhost:8787',raw=False):
        h={'Origin':origin,'Content-Type':'application/json','CF-Connecting-IP':IP} if origin else {'CF-Connecting-IP':IP}
        if tok: h['Authorization']='Bearer '+tok
        if dev: h['X-Device']=dev
        r=urllib.request.Request(f'http://127.0.0.1:{port}'+p,method=m,headers=h,data=(json.dumps(body).encode() if body is not None else None))
        try:
            with urllib.request.urlopen(r,timeout=30) as x: st,b=x.status,x.read(); hd=dict(x.headers)
        except urllib.error.HTTPError as e: st,b=e.code,e.read(); hd=dict(e.headers)
        try: j=json.loads(b) if b else None
        except Exception: j=b.decode('utf8','replace')[:60]
        out.append((label,st,j,hd.get('access-control-allow-origin'),hd.get('cache-control'),hd.get('content-type')))
        return st,j
    D=lambda c:c*32
    call('cfg','GET','/api/config'); call('pushkey','GET','/api/push-key'); call('cfg sem origin','GET','/api/config',origin=None)
    call('origem estranha','GET','/api/config',origin='https://x.com'); call('options','OPTIONS','/api/lists')
    call('turn sem origem ok','GET','/turn-credentials'); call('turn','GET','/turn-credentials',origin='https://funcookiestudio.github.io')
    call('search curto','GET','/api/search?q=a'); call('search','GET','/api/search?q=filme'); call('movie','GET','/api/movie/11'); call('movie 404 fmt','GET','/api/movie/abc')
    call('room desconhecida','GET','/api/rooms/ABCDEF'); call('lista sem nome','POST','/api/lists',{'name':''}); call('metodo','DELETE','/api/lists')
    s,l=call('criar','POST','/api/lists',{'name':'Dif','member_name':'Dona'},dev=D('a')); code=l['code']; tok=l['member']['token']; ids['code']=code; ids['dona']=l['member']['id']
    call('codigo ruim','GET','/api/lists/ZZZZZZZZ/preview'); call('codigo O','GET','/api/lists/ABCDEFGO'); call('sub ruim','GET',f'/api/lists/{code}/xyz'); call('seg ruim','GET',f'/api/lists/{code}/movies/zz!')
    call('preview','GET',f'/api/lists/{code}/preview'); call('sem auth','GET',f'/api/lists/{code}'); call('token errado','GET',f'/api/lists/{code}',tok='abcdefghijkl.'+'0'*32)
    call('join sem convite','POST',f'/api/lists/{code}/join',{'name':'X'},dev=D('b')); call('join nome vazio','POST',f'/api/lists/{code}/join',{'name':''})
    s,i=call('convite','POST',f'/api/lists/{code}/invites',{},tok=tok); inv=i['invite']; ids['inv']=inv
    call('preview convite','GET',f'/api/lists/{code}/preview?invite={inv}'); call('preview convite ruim','GET',f'/api/lists/{code}/preview?invite=xx')
    s,j=call('join','POST',f'/api/lists/{code}/join',{'name':'Ana','invite':inv},dev=D('b')); ana=j['member']; ids['ana']=ana['id']
    call('join reuso','POST',f'/api/lists/{code}/join',{'name':'Beto','invite':inv},dev=D('c'))
    call('convite por membro','POST',f'/api/lists/{code}/invites',{},tok=ana['token']); call('get','GET',f'/api/lists/{code}',tok=tok); call('get membro','GET',f'/api/lists/{code}',tok=ana['token'])
    call('patch renomear','PATCH',f'/api/lists/{code}',{'name':'Novo'},tok=ana['token']); call('patch vazio','PATCH',f'/api/lists/{code}',{'name':' '},tok=tok)
    call('patch convite nao dono','PATCH',f'/api/lists/{code}',{'require_invite':False},tok=ana['token']); call('patch convite dono','PATCH',f'/api/lists/{code}',{'require_invite':False},tok=tok)
    s,j=call('join aberta','POST',f'/api/lists/{code}/join',{'name':'Caio'},dev=D('d')); caio=j['member']; ids['caio']=caio['id']
    call('add filme','POST',f'/api/lists/{code}/movies',{'tmdb_id':11},tok=ana['token']); call('add dup','POST',f'/api/lists/{code}/movies',{'tmdb_id':11},tok=ana['token'])
    call('add invalido','POST',f'/api/lists/{code}/movies',{'tmdb_id':0},tok=tok); call('add 2','POST',f'/api/lists/{code}/movies',{'tmdb_id':12},tok=tok)
    call('assistido','PATCH',f'/api/lists/{code}/movies/11',{'watched':True},tok=tok); call('assistido 404','PATCH',f'/api/lists/{code}/movies/99',{'watched':True},tok=tok)
    call('voto on','POST',f'/api/lists/{code}/movies/11/vote',{'on':True},tok=tok); call('voto on2','POST',f'/api/lists/{code}/movies/11/vote',{'on':True},tok=ana['token']); call('voto off','POST',f'/api/lists/{code}/movies/11/vote',{'on':False},tok=tok); call('voto 404','POST',f'/api/lists/{code}/movies/99/vote',{'on':True},tok=tok)
    call('remover filme alheio','DELETE',f'/api/lists/{code}/movies/11',tok=tok); call('remover filme 404','DELETE',f'/api/lists/{code}/movies/99',tok=tok)
    ep={'endpoint':'https://fcm.googleapis.com/fcm/send/d1','keys':{'p256dh':'B'+'A'*85+'Q','auth':'A'*22}}
    call('push on','POST',f'/api/lists/{code}/push',ep,tok=caio['token']); call('push invalido','POST',f'/api/lists/{code}/push',{'endpoint':'http://x'},tok=caio['token']); call('push seg','POST',f'/api/lists/{code}/push/abc',ep,tok=tok)
    call('sala put','PUT',f'/api/lists/{code}/rooms/ROOM01',{'tmdb_id':11,'people':2,'name':'Sala X'},tok=tok); call('sala outro anfitriao','PUT',f'/api/lists/{code}/rooms/ROOM01',{'tmdb_id':11},tok=ana['token'])
    call('sala filme 404','PUT',f'/api/lists/{code}/rooms/ROOM02',{'tmdb_id':99},tok=tok)
    for k in range(3): call(f'sala extra {k}','PUT',f'/api/lists/{code}/rooms/ROOMA{k}',{'tmdb_id':12},tok=tok)
    call('sala limite','PUT',f'/api/lists/{code}/rooms/ROOMZZ',{'tmdb_id':12},tok=tok); call('sala info','GET','/api/rooms/ROOM01'); call('sala info minuscula','GET','/api/rooms/room01'); call('sala info 404','GET','/api/rooms/NOPE99')
    call('get com sala','GET',f'/api/lists/{code}',tok=ana['token']); call('sala delete alheia','DELETE',f'/api/lists/{code}/rooms/ROOM01',tok=ana['token']); call('sala delete','DELETE',f'/api/lists/{code}/rooms/ROOM01',tok=tok)
    call('push off','DELETE',f'/api/lists/{code}/push',{'endpoint':ep['endpoint']},tok=caio['token']); call('push off invalido','DELETE',f'/api/lists/{code}/push',{},tok=caio['token'])
    call('remover por membro','DELETE',f'/api/lists/{code}/members/{caio["id"]}',{},tok=ana['token']); call('remover dono','DELETE',f'/api/lists/{code}/members/{l["member"]["id"]}',{},tok=tok)
    call('remover 404','DELETE',f'/api/lists/{code}/members/zzzzzzzzzzzz',{},tok=tok); call('remover','DELETE',f'/api/lists/{code}/members/{caio["id"]}',{},tok=tok)
    call('bloquear','DELETE',f'/api/lists/{code}/members/{ana["id"]}',{'block':True},tok=tok); call('ana sem acesso','GET',f'/api/lists/{code}',tok=ana['token'])
    call('ligar convite','PATCH',f'/api/lists/{code}',{'require_invite':True},tok=tok); s,i2=call('convite2','POST',f'/api/lists/{code}/invites',{},tok=tok); ids['inv2']=i2['invite']
    call('bloqueado volta','POST',f'/api/lists/{code}/join',{'name':'Ana','invite':i2['invite']},dev=D('b')); call('metodo invalido','PUT',f'/api/lists/{code}',{},tok=tok); call('lista cheia?','GET',f'/api/lists/{code}/preview')
    return [(a_,b_,norm(c_),d_,e_,f_) for a_,b_,c_,d_,e_,f_ in out]
pn=start(NEW,8792,'/tmp/diff/new'); a=run(8792)
po=start(OLD,8791,'/tmp/diff/old'); b=run(8791)
for p in (pn,po):
    try: os.killpg(p.pid,15)
    except Exception: pass
bad=[(x,y) for x,y in zip(a,b) if x!=y]
print('requisições comparadas:',len(a),'| diferenças:',len(bad))
for x,y in bad[:10]: print('NOVO',x,'\nANTIGO',y)
json.dump([list(r) for r in a],open(os.path.dirname(os.path.abspath(__file__))+'/results_diff.json','w'),ensure_ascii=False,indent=0)
sys.exit(1 if bad or len(a)!=len(b) else 0)
