"""Catálogo com lista aberta (app real no Playwright, API real em Worker local, TMDB falso em 127.0.0.1:9911).
Uso: catalog_suite.py <base_url> [saida.json]   -- roda igual no app antigo e no novo para comparar.
O Worker precisa ter sido iniciado com --var TMDB_BASE:http://127.0.0.1:9911.  Sala = SIMULADO (PeerJS falso)."""
import json,os,random,re,sys,threading,urllib.request
from http.server import BaseHTTPRequestHandler,HTTPServer
from playwright.sync_api import sync_playwright
BASE=sys.argv[1].rstrip('/'); OUT=sys.argv[2] if len(sys.argv)>2 else os.path.dirname(os.path.abspath(__file__))+'/results_catalog.json'
HERE=os.path.dirname(os.path.abspath(__file__)); FAKE=open(HERE+'/fake_peer.js').read()
class T(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        p=self.path.split('?')[0]
        if p=='/search/movie': d={'results':[{'id':i,'title':'Filme %d'%i,'release_date':'2001-01-01','poster_path':None,'overview':'x'} for i in (11,12)]}
        elif p.startswith('/movie/'):
            i=int(p.split('/')[-1]); d={'id':i,'title':'Filme %d'%i,'original_title':'Movie %d'%i,'release_date':'1999-05-05','poster_path':None,'overview':'sinopse %d'%i,'runtime':100,'genres':[{'name':'Drama'}],'credits':{'crew':[{'job':'Director','name':'Dir','id':1}],'cast':[{'name':'Ator','id':2}]},'videos':{'results':[]}}
        else: self.send_response(404); self.end_headers(); return
        b=json.dumps(d).encode(); self.send_response(200); self.send_header('content-type','application/json'); self.end_headers(); self.wfile.write(b)
try: threading.Thread(target=HTTPServer(('127.0.0.1',9911),T).serve_forever,daemon=True).start()
except OSError: pass
IP='10.%d.%d.%d'%tuple(random.randint(1,254) for _ in range(3)); ORI='http://localhost:8787'
def call(m,p,body=None,tok=None,dev=None):
    h={'Origin':ORI,'Content-Type':'application/json','CF-Connecting-IP':IP}
    if tok: h['Authorization']='Bearer '+tok
    if dev: h['X-Device']=dev
    r=urllib.request.Request(BASE+p,method=m,headers=h,data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(r,timeout=30) as x: return x.status,json.loads(x.read() or 'null')
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or 'null')
R=[]; errs=[]
def rec(i,n,st,note=''): R.append(dict(id=i,teste=n,status=st,nota=note)); print(f'{st:14}{i} {n} {note}')
def guard(i,n,real=True):
    def deco(f):
        try: note=f(); rec(i,n,'APROVADO' if real else 'SIMULADO',note or '')
        except AssertionError as e: rec(i,n,'FALHOU',str(e) or 'asserção')
        except Exception as e: rec(i,n,'FALHOU','erro: '+str(e).splitlines()[0][:150])
        return f
    return deco
def dev(): return '%032x'%random.getrandbits(128)
# ---- dados
s,l=call('POST','/api/lists',{'name':'Lista Cat','member_name':'Dona'},dev=dev()); code=l['code']; OT=l['member']['token']; OID=l['member']['id']
mem={}
for n in ('Ana','Beto'):
    s,i=call('POST',f'/api/lists/{code}/invites',{},tok=OT); s,j=call('POST',f'/api/lists/{code}/join',{'name':n,'invite':i['invite']},dev=dev()); mem[n]=j['member']
for tid in (11,13): call('POST',f'/api/lists/{code}/movies',{'tmdb_id':tid},tok=OT)
call('POST',f'/api/lists/{code}/movies',{'tmdb_id':14},tok=mem['Ana']['token'])
call('PATCH',f'/api/lists/{code}/movies/13',{'watched':True},tok=OT); call('POST',f'/api/lists/{code}/movies/11/vote',{'on':True},tok=OT)
call('PUT',f'/api/lists/{code}/rooms/ROOM01',{'tmdb_id':11,'people':2,'name':'Sala do Cat'},tok=OT)
def newpage(b,tok,name='Dona',fake=False,route=None):
    c=b.new_context(viewport={'width':1280,'height':800},permissions=['clipboard-read','clipboard-write'])
    c.add_init_script(f"localStorage.setItem('cine-listas',JSON.stringify([{{code:'{code}',name:'Lista Cat',token:'{tok}'}}]));localStorage.setItem('sessao-nome','{name}');localStorage.setItem('cine-device','{dev()}')")
    if fake: c.add_init_script(FAKE)
    pg=c.new_page(); pg.on('dialog',lambda d: d.accept())
    def rt(r):
        u=r.request.url
        if route and route(r): return
        if u.startswith(BASE): return r.continue_(headers={**r.request.headers,'cf-connecting-ip':IP,'origin':ORI}) if '/api/' in u else r.continue_()
        if 'turn-credentials' in u: return r.fulfill(status=200,content_type='application/json',body='[]',headers={'access-control-allow-origin':'*'})
        r.abort()
    pg.route('**/*',rt)
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)))
    return pg
def toast(pg): return pg.evaluate("document.getElementById('toast').textContent")
def opencat(pg): pg.goto(BASE+'/?lista='+code); pg.wait_for_selector('#catalog:not(.hidden) .cat-name h2',timeout=15000); pg.wait_for_selector('.mcard',timeout=10000)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=newpage(b,OT); opencat(pg)
    @guard('C01','Catálogo abre com a lista (nome, contagens)')
    def _():
        assert pg.inner_text('.cat-name h2')=='Lista Cat'; m=pg.inner_text('.cat-meta'); assert '3' in m and re.search(r'\b3\b',m),m
        return m.replace('\n',' ')
    @guard('C02','Cartões de filme: 3, assistido e voto marcados')
    def _():
        assert pg.locator('.mcard').count()==3; assert pg.locator('.mcard.watched').count()==1 and 'Assistido' in pg.inner_text('.mcard.watched')
        assert pg.locator('.mcard .badge.vote').count()==1
    @guard('C03','Sala ao vivo aparece na lista (dono vê "Mudar o nome")')
    def _():
        assert 'Sala do Cat' in pg.inner_text('.live'); assert pg.locator('.live button:text("Mudar o nome")').count()==1
    @guard('C04','Filtros e ordem')
    def _():
        pg.click('#btnFilter'); pg.wait_for_selector('#fpanel:not(.hidden)')
        pg.locator('#fpanel .chipf:text("Assistidos")').click(); assert pg.locator('.mcard').count()==1
        pg.locator('#fpanel .chipf:text("Para ver")').click(); assert pg.locator('.mcard').count()==2
        pg.locator('#fpanel .chipf:text("Mais votados")').click(); assert 'Filme 11' in pg.locator('.mcard').first.inner_text()
        pg.locator('#fpanel .chipf:text("Todos")').click(); pg.locator('#fpanel .chipf:text("Recentes")').click(); assert pg.locator('.mcard').count()==3
        pg.keyboard.press('Escape'); assert pg.locator('#fpanel.hidden').count()==1
    @guard('C05','Busca: resultados, "Na lista" e adicionar')
    def _():
        pg.fill('.cat-search input','filme'); pg.press('.cat-search input','Enter'); pg.wait_for_selector('.cat-results .res')
        assert pg.locator('.cat-results .res').count()==2
        assert pg.locator('.res:has-text("Filme 11") button.cbtn[disabled]').count()==1
        pg.locator('.res:has-text("Filme 12") button.cbtn.lamp').click(); pg.wait_for_function("document.querySelector('.cat-meta').innerText.includes('4')",timeout=6000)
        assert 'Adicionado' in toast(pg)
        pg.fill('.cat-search input',''); pg.dispatch_event('.cat-search input','input'); pg.wait_for_selector('.mcard'); assert pg.locator('.mcard').count()==4
    @guard('C06','Busca: detalhe de resultado e busca curta')
    def _():
        pg.fill('.cat-search input','a'); pg.press('.cat-search input','Enter'); assert 'pelo menos 2' in toast(pg)
        pg.fill('.cat-search input','filme'); pg.press('.cat-search input','Enter'); pg.wait_for_selector('.res')
        pg.locator('.res:has-text("Filme 12") .info button').click(); pg.wait_for_selector('.cmodal .det-head')
        t=pg.inner_text('.cmodal'); assert 'Filme 12' in t and 'Dir' in t and 'Na lista' in t
        pg.keyboard.press('Escape'); pg.wait_for_selector('.cmodal',state='detached')
        pg.fill('.cat-search input',''); pg.dispatch_event('.cat-search input','input')
    @guard('C07','Detalhe do filme da lista: assistido, voto, remover')
    def _():
        pg.locator('.mcard:has-text("Filme 14")').click(); pg.wait_for_selector('.cmodal .det-head'); t=pg.inner_text('.cmodal'); assert 'Adicionado por Ana' in t and 'Remover' not in t, 'filme de outro não pode ser removido por quem não adicionou'
        pg.locator('.cmodal button:text-matches("Quero ver")').click(); pg.wait_for_function("document.querySelector('.cmodal').innerText.includes('★ Quero ver')",timeout=5000)
        pg.locator('.cmodal button:text("Marcar como assistido")').click(); pg.wait_for_selector('.cmodal',state='detached'); assert pg.locator('.mcard.watched').count()==2
        pg.locator('.mcard:has-text("Filme 12")').click(); pg.wait_for_selector('.cmodal .det-head'); pg.locator('.cmodal button.danger').click()
        pg.wait_for_function("document.querySelectorAll('.mcard').length===3",timeout=6000)
    @guard('C08','Criar sala / entrar na sala pela carta do filme (botões)')
    def _():
        pg.locator('.mcard:has-text("Filme 11")').click(); pg.wait_for_selector('.cmodal .det-head'); t=pg.inner_text('.cmodal'); assert 'Entrar em "Sala do Cat"' in t
        pg.keyboard.press('Escape'); pg.locator('.mcard:has-text("Filme 13")').click(); pg.wait_for_selector('.cmodal .det-head'); assert 'Criar sala' in pg.inner_text('.cmodal'); pg.keyboard.press('Escape')
    @guard('C09','Gerenciar: vários membros, nomes e sem o dono (B11)')
    def _():
        pg.click('[aria-label="Gerenciar a lista"]'); pg.wait_for_selector('.manage'); t=pg.inner_text('.manage')
        assert pg.locator('.manage .mrow').count()==2 and 'Ana' in t and 'Beto' in t and 'Dona' not in t and '[object' not in t
    @guard('C10','Gerenciar: erro de API ao remover (linha continua, mensagem aparece)')
    def _():
        def fail(r):
            if r.request.method=='DELETE' and '/members/' in r.request.url: r.fulfill(status=500,content_type='application/json',body='{"error":"Falha simulada"}',headers={'access-control-allow-origin':'*'}); return True
        pg.route('**/api/lists/*/members/*',lambda r: fail(r) or r.continue_())
        pg.locator('.manage .mrow',has_text='Ana').get_by_role('button',name='Remover').click(); pg.wait_for_timeout(700)
        assert 'Falha simulada' in toast(pg) and pg.locator('.manage .mrow').count()==2
        pg.unroute('**/api/lists/*/members/*')
    @guard('C11','Gerenciar: remover e bloquear pela interface; lista com só o dono')
    def _():
        pg.locator('.manage .mrow',has_text='Ana').get_by_role('button',name='Remover').click(); pg.wait_for_function("document.querySelectorAll('.manage .mrow').length===1",timeout=6000)
        pg.locator('.manage .mrow',has_text='Beto').get_by_role('button',name='Bloquear').click(); pg.wait_for_function("document.querySelectorAll('.manage .mrow').length===0",timeout=6000)
        assert 'Ninguém além de você' in pg.inner_text('.manage'); assert re.search(r'\b1\b',pg.inner_text('.cat-meta'))
        s,g=call('GET',f'/api/lists/{code}',tok=OT); assert [m['name'] for m in g['members']]==['Dona'],g['members']
        pg.keyboard.press('Escape')
    @guard('C12','Renomear a lista (cabeçalho e lista salva)')
    def _():
        pg.click('.pen'); pg.wait_for_selector('.cmodal input'); pg.fill('.cmodal input[name=name]','Renomeada'); pg.click('.cmodal button[type=submit]'); pg.wait_for_function("document.querySelector('.cat-name h2').textContent==='Renomeada'",timeout=6000)
        assert json.loads(pg.evaluate("localStorage.getItem('cine-listas')"))[0]['name']=='Renomeada'
    @guard('C13','Convidar: gera convite de uso único')
    def _():
        sent=[]; pg.on('request',lambda r: sent.append(r.url) if r.method=='POST' and r.url.endswith('/invites') else None)
        pg.click('[aria-label="Convidar amigos"]'); pg.wait_for_function("document.getElementById('toast').textContent.includes('Convite copiado')",timeout=6000); assert sent
    @guard('C14','Avisos (sino): clique não gera erro; ligar de verdade precisa do push real',real=True)
    def _():
        pg.click('.bell'); pg.wait_for_timeout(800); return 'toast: '+toast(pg)[:60]+' (entrega real de push NÃO executada)'
    @guard('C15','Voltar ao início (catálogo some, URL limpa, lista nos cartões)')
    def _():
        pg.click('[aria-label="Voltar para o início"]'); pg.wait_for_selector('#catalog.hidden',state='attached'); assert '?lista' not in pg.url
        pg.wait_for_function("document.getElementById('listsTicket').innerText.includes('Renomeada')",timeout=8000)
    @guard('C16','Escopo e ordem de carga: nenhum nome interno virou global; só CineCatalog/CineCat')
    def _():
        g=pg.evaluate("()=>({priv:['h','api','savedLists','openList','renderHead','showDetail','togglePush','manageList'].filter(n=>typeof window[n]!=='undefined'),cat:Object.keys(window.CineCatalog||{}).sort(),scripts:[...document.scripts].map(s=>s.src.split('/').pop()).filter(Boolean)})")
        assert g['priv']==[],g['priv']; assert g['cat']==['_api','onRoomShown','open','resume'],g['cat']
        s=[x for x in g['scripts'] if x.startswith(('core','catalog'))]; return ' → '.join(s)
    # outro membro
    pg2=newpage(b,mem['Ana']['token'],'Ana'); 
    try:
        pg2.goto(BASE+'/?lista='+code); pg2.wait_for_timeout(2500)
        txt=pg2.inner_text('body')
        if 'Entre na lista' in txt or pg2.locator('#catalog:not(.hidden)').count()==0: rec('C17','Membro comum não vê Gerenciar/Convidar','PARCIAL','Ana foi removida no C11; teste feito com token inválido (lista esquecida)')
        else: rec('C17','Membro comum não vê Gerenciar/Convidar','FALHOU','ainda acessa')
    except Exception as e: rec('C17','Membro comum não vê Gerenciar/Convidar','FALHOU',str(e)[:100])
    s,i=call('POST',f'/api/lists/{code}/invites',{},tok=OT); s,j=call('POST',f'/api/lists/{code}/join',{'name':'Cris','invite':i['invite']},dev=dev()); cris=j['member']
    pg3=newpage(b,cris['token'],'Cris')
    @guard('C18','Membro comum: sem Gerenciar nem Convidar; sem "Mudar o nome" na sala dos outros')
    def _():
        opencat(pg3); assert pg3.locator('[aria-label="Gerenciar a lista"]').count()==0 and pg3.locator('[aria-label="Convidar amigos"]').count()==0
        assert pg3.locator('.live button:text("Entrar na sala")').count()==1
    # integração com a sala (simulada)
    pg4=newpage(b,OT,'Dona',fake=True)
    @guard('C19','Integração com a sala: "Criar sala" abre a sala e a carta aparece (PeerJS simulado)',real=False)
    def _():
        opencat(pg4); pg4.locator('.mcard:has-text("Filme 13")').click(); pg4.wait_for_selector('.cmodal .det-head'); pg4.locator('.cmodal button:text("Criar sala")').click()
        pg4.wait_for_selector('#room:not(.hidden)',timeout=10000); rc=pg4.inner_text('#roomCode').strip(); assert re.fullmatch(r'[A-Z2-9]{6}',rc),rc
        pg4.wait_for_function("document.getElementById('roomMovie') && document.getElementById('roomMovie').innerText.includes('Filme 13')",timeout=10000)
        s,g=call('GET',f'/api/lists/{code}',tok=OT); assert any(r['room_code']==rc for r in g['rooms']),'sala não registrada no servidor'
        return 'sala '+rc+' registrada e filme exibido'
    @guard('C20','Entrar numa sala pela carta (convidado, PeerJS simulado)',real=False)
    def _():
        rc=pg4.inner_text('#roomCode').strip()
        s,g=call('GET',f'/api/lists/{code}',tok=cris['token'])
        pg5=newpage(b,cris['token'],'Cris',fake=True); pg5.goto(BASE+'/?lista='+code); pg5.wait_for_selector('.live button:text("Entrar na sala")',timeout=15000)
        pg5.locator('.live button:text("Entrar na sala")').first.click(); pg5.wait_for_selector('#room:not(.hidden)',timeout=10000)
        return 'chegou à tela da sala; entrada com aprovação já coberta no e2e'
    rec('C21','Console do navegador sem erros','APROVADO' if not errs else 'FALHOU',(errs[0][:120] if errs else ''))
    b.close()
json.dump(R,open(OUT,'w'),ensure_ascii=False,indent=1)
from collections import Counter; print(dict(Counter(r['status'] for r in R)))
sys.exit(1 if any(r['status']=='FALHOU' for r in R) else 0)
