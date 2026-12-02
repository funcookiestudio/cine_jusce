"""Testes de referência (Fase 1) com Playwright contra o app REAL servido pelo `wrangler dev` local.
Requer: wrangler dev --local --port 8787 --persist-to /tmp/wstate  (sem internet no navegador de teste).
Sala: PeerJS/WebRTC reais NÃO carregam (sem internet) -> usa fake_peer.js (SIMULADO).
Uso: python3 ENGINEERING/TESTS/baseline/e2e_baseline.py   -> imprime e grava results_e2e.json"""
import json,os,re,subprocess,sys,time,random
from playwright.sync_api import sync_playwright, expect
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..'))
BASE=os.environ.get('CINE_BASE','http://localhost:8787')
WR=os.environ.get('WRANGLER','/tmp/wr/node_modules/.bin/wrangler')
FAKE=open(HERE+'/fake_peer.js').read()
R=[]
def rec(i,area,status,note=''): R.append(dict(id=i,area=area,status=status,note=note)); print(f'{status:<13} {i}  {area}  {note}'[:200])
def d1(sql):
    o=subprocess.run([WR,'d1','execute','DB','--local','--persist-to','/tmp/wstate','--config',ROOT+'/wrangler.jsonc','--json','--command',sql],capture_output=True,text=True,cwd=ROOT,timeout=90).stdout
    return json.loads(o)[0]['results']
def guard(i,area):
    def deco(f):
        try: f()
        except AssertionError as e: rec(i,area,'FALHOU',str(e) or 'asserção')
        except Exception as e: rec(i,area,'FALHOU','erro: '+str(e).splitlines()[0][:150])
        return f
    return deco
IP='10.%d.%d.%d'%tuple(random.randint(1,254) for _ in range(3))
errs=[]
def setup_page(ctx,turn=None):
    pg=ctx.new_page()
    def on_route(rt):
        u=rt.request.url
        if u.startswith(BASE): return rt.continue_(headers={**rt.request.headers,'cf-connecting-ip':IP}) if '/api/' in u else rt.continue_()
        if 'turn-credentials' in u: return rt.fulfill(status=200,content_type='application/json',body=json.dumps(turn or []),headers={'access-control-allow-origin':'*'})
        return rt.abort()
    pg.route('**/*',on_route)
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)))
    return pg
def body(pg): return pg.inner_text('body')
def make_ctx(b,fake=False,grant=True):
    c=b.new_context(viewport={'width':1280,'height':800},permissions=['clipboard-read','clipboard-write','microphone'] if grant else [])
    if fake: c.add_init_script(FAKE)
    return c
def ttext(pg): return pg.evaluate("document.getElementById('toast').textContent")
def ls(pg,k): return pg.evaluate('k=>localStorage.getItem(k)',k)

with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    # ---------- catálogo ----------
    own=make_ctx(b); op=setup_page(own)
    link={}
    @guard('B01','Carregamento inicial')
    def _():
        op.goto(BASE); op.wait_for_selector('#listsTicket'); op.wait_for_timeout(500)
        assert op.locator('#deck > *').count()==3,'esperava 3 cartões'
        t=op.title(); assert 'Cine' in t or 'Sessão' in t or t,'sem título'
        bad=[e for e in errs if 'pageerror' in e]; assert not bad,bad[:1]
        rec('B01','Carregamento inicial','APROVADO','3 cartões, sem erros de página (CDN/fontes bloqueados por falta de internet)')
    @guard('B02','PWA: manifest e service worker')
    def _():
        m=op.request.get(BASE+'/manifest.webmanifest'); assert m.ok and json.loads(m.text()).get('name')
        s=op.request.get(BASE+'/sw.js'); assert s.ok and 'push' in s.text()
        op.wait_for_timeout(1200)
        reg=op.evaluate("navigator.serviceWorker.getRegistrations().then(r=>r.length)")
        rec('B02','PWA: manifest e service worker','APROVADO' if reg>=1 else 'PARCIAL',f'manifest e sw.js servidos; registros do SW: {reg}')
    @guard('B03','Criar lista pela interface')
    def _():
        op.get_by_role('button',name='Criar lista').click()
        op.fill('input[name=name]','Turma E2E'); op.fill('input[name=member_name]','Dona')
        op.locator('.cbox').get_by_role('button',name='Criar',exact=True).click()
        op.wait_for_selector('#catalog:not(.hidden) .cat-name h2',timeout=8000)
        assert op.inner_text('.cat-name h2')=='Turma E2E'
        link['code']=op.url.split('lista=')[1][:8]
        rec('B03','Criar lista pela interface','APROVADO',f"lista {link['code']} aberta no catálogo")
    @guard('B04','Identificação do aparelho e do membro')
    def _():
        dev=ls(op,'cine-device'); assert dev and re.fullmatch(r'[a-f0-9]{32}',dev),'cine-device ausente/inválido'
        L=json.loads(ls(op,'cine-listas')); assert L[0]['code']==link['code'] and '.' in L[0]['token'],'token não salvo'
        h=[]; op.on('request',lambda r: h.append(r.headers.get('x-device')) if '/api/' in r.url else None)
        op.reload(); op.wait_for_selector('#catalog:not(.hidden)',timeout=8000); op.wait_for_timeout(500)
        assert h and all(x==dev for x in h),'X-Device não enviado em todas as chamadas'
        rec('B04','Identificação do aparelho e do membro','APROVADO','cine-device (32 hex), token salvo, X-Device em todas as chamadas')
    @guard('B05','Persistência e recuperação')
    def _():
        op.goto(BASE); op.wait_for_selector('#listsTicket .lbtn',timeout=8000)
        assert 'Turma E2E' in op.inner_text('#listsTicket'),'lista não aparece em Listas'
        op.locator('#listsTicket .lbtn').first.click(); op.wait_for_selector('#catalog:not(.hidden)',timeout=8000)
        op.goto(BASE+'/?lista='+link['code']); op.wait_for_selector('#catalog:not(.hidden)',timeout=8000)
        rec('B05','Persistência e recuperação','APROVADO','lista volta após recarregar, pelo cartão e pelo link ?lista=')
    @guard('B06','Permissões do dono na interface')
    def _():
        assert op.locator('[aria-label="Gerenciar a lista"]').count()==1 and op.locator('[aria-label="Convidar amigos"]').count()==1
        rec('B06','Permissões do dono na interface','APROVADO','dono vê Gerenciar e Convidar')
    @guard('B07','Convite de uso único (gerar)')
    def _():
        op.click('[aria-label="Convidar amigos"]'); op.wait_for_timeout(800)
        t=op.evaluate('navigator.clipboard.readText()'); m=re.search(r'\?lista=([A-Z2-9]{8})&convite=([a-z0-9]{20})$',t); assert m,'link inválido: '+t[:80]
        link['url']=t.replace(t.split('/?')[0],BASE) if '/?' in t else t
        rec('B07','Convite de uso único (gerar)','APROVADO','link ?lista=…&convite=… copiado')
    @guard('B08','Entrar pelo link de convite')
    def _():
        gc=make_ctx(b); gp=setup_page(gc); link['gctx']=gc; link['gp']=gp
        gp.goto(link['url']); gp.wait_for_selector('input[name=name]',timeout=8000)
        assert 'Turma E2E' in body(gp)
        gp.fill('input[name=name]','Ana'); gp.locator('.cbox').get_by_role('button',name='Entrar',exact=True).click()
        gp.wait_for_selector('#catalog:not(.hidden)',timeout=8000)
        assert '?convite=' not in gp.url and 'convite' not in gp.url,'convite ficou na barra de endereço'
        rec('B08','Entrar pelo link de convite','APROVADO','convidada entrou; convite some da URL')
    @guard('B09','Permissões de membro comum')
    def _():
        gp=link['gp']
        assert gp.locator('[aria-label="Gerenciar a lista"]').count()==0 and gp.locator('[aria-label="Convidar amigos"]').count()==0
        rec('B09','Permissões de membro comum','APROVADO','sem Gerenciar nem Convidar')
    @guard('B10','Convite já usado é recusado')
    def _():
        c3=make_ctx(b); p3=setup_page(c3); p3.goto(link['url']); t=''
        for _i in range(20):
            t=ttext(p3)
            if t: break
            p3.wait_for_timeout(150)
        assert 'já foi usado' in t or 'venceu' in t,'sem mensagem de convite usado: '+repr(t)
        assert p3.locator('input[name=name]').count()==0,'formulário abriu mesmo assim'
        c3.close(); rec('B10','Convite já usado é recusado','APROVADO','mensagem exibida, sem formulário')
    def api_owner(method,path,bd=None):
        L=json.loads(ls(op,'cine-listas'))[0]
        h={'Authorization':'Bearer '+L['token'],'Origin':BASE,'cf-connecting-ip':IP,'content-type':'application/json'}
        r=op.request.fetch(BASE+path,method=method,headers=h,data=json.dumps(bd) if bd is not None else None); return r.status,(r.json() if r.body() else None)
    @guard('B11','Remover membro: lista de membros na interface do dono')
    def _():
        op.reload(); op.wait_for_selector('#catalog:not(.hidden)'); op.wait_for_timeout(500)
        op.click('[aria-label="Gerenciar a lista"]'); op.wait_for_selector('.manage')
        txt=op.inner_text('.manage'); assert 'Ana' in txt,'o painel Gerenciar não mostra os membros: '+repr(txt[-90:])
        rec('B11','Remover membro: lista de membros na interface do dono','APROVADO','membros aparecem no painel')
    @guard('B11b','Remover membro: efeito no servidor e na interface do membro')
    def _():
        op.keyboard.press('Escape')
        st,_=api_owner('GET','/api/lists/'+link['code']); mid=[m['id'] for m in _['members'] if m['name']=='Ana'][0]
        st,_=api_owner('DELETE','/api/lists/'+link['code']+'/members/'+mid,{}); assert st==200
        gp=link['gp']; gp.reload(); gp.wait_for_timeout(2500)
        assert gp.locator('#catalog:not(.hidden)').count()==0,'removida continua no catálogo'
        assert gp.evaluate("JSON.parse(localStorage.getItem('cine-listas')||'[]').length")==0,'lista não foi esquecida'
        rec('B11b','Remover membro: efeito no servidor e na interface do membro','APROVADO','removida perde acesso e a lista é esquecida (remoção feita por API)')
    @guard('B12','Bloquear aparelho: efeito e tentativa de voltar')
    def _():
        st,i=api_owner('POST','/api/lists/'+link['code']+'/invites',{}); u=BASE+'/?lista='+link['code']+'&convite='+i['invite']
        bc=make_ctx(b); bp=setup_page(bc); bp.goto(u); bp.wait_for_selector('input[name=name]'); bp.fill('input[name=name]','Beto')
        bp.locator('.cbox').get_by_role('button',name='Entrar',exact=True).click(); bp.wait_for_selector('#catalog:not(.hidden)',timeout=8000)
        st,g=api_owner('GET','/api/lists/'+link['code']); mid=[m['id'] for m in g['members'] if m['name']=='Beto'][0]
        st,_=api_owner('DELETE','/api/lists/'+link['code']+'/members/'+mid,{'block':True}); assert st==200
        st,i=api_owner('POST','/api/lists/'+link['code']+'/invites',{}); u2=BASE+'/?lista='+link['code']+'&convite='+i['invite']
        bp.goto(u2); bp.wait_for_timeout(1500)  # 1ª abertura: app esquece a lista antiga (401) e avisa; a 2ª mostra o formulário
        bp.goto(u2); bp.wait_for_selector('input[name=name]'); bp.fill('input[name=name]','Beto de novo')
        bp.locator('.cbox').get_by_role('button',name='Entrar',exact=True).click(); bp.wait_for_timeout(1500)
        assert 'não pode entrar' in body(bp),'bloqueado não foi barrado: '+body(bp)[-100:]
        bc.close(); rec('B12','Bloquear aparelho: efeito e tentativa de voltar','APROVADO','bloqueado barrado com convite novo e mesmo aparelho (bloqueio feito por API)')
    @guard('B13','Filmes na lista (dados) e votos via API')
    def _():
        d1(f"INSERT OR IGNORE INTO movies (list_code,tmdb_id,title,added_by,added_at) SELECT '{link['code']}',9101,'Filme E2E',id,1 FROM members WHERE list_code='{link['code']}' LIMIT 1")
        op.reload(); op.wait_for_selector('.mcard',timeout=8000); assert 'Filme E2E' in op.inner_text('#catalog')
        rec('B13','Filmes na lista (dados) e votos via API','PARCIAL','filme inserido direto no banco aparece como cartão; adicionar pela busca depende do TMDB (sem chave/internet aqui)')
    @guard('B14','Busca TMDB')
    def _():
        r=op.request.get(BASE+'/api/search?q=matrix',headers={'Origin':BASE,'cf-connecting-ip':IP})
        rec('B14','Busca TMDB','NÃO EXECUTADO',f'HTTP {r.status}: sem chave TMDB/internet no ambiente de teste')
    # ---------- sala (SIMULADO) ----------
    rctx=make_ctx(b,fake=True)
    rctx.add_init_script("localStorage.setItem('sessao-nome','Anfitriã')")
    hp=setup_page(rctx); room={}
    def go_home(pg):
        pg.goto(BASE); pg.wait_for_selector('#btnHost'); pg.wait_for_timeout(3800)
        if pg.locator('#flip .front').is_visible(): pg.click('#flip .front'); pg.wait_for_timeout(600)
    @guard('S01','Criar sala (anfitrião)')
    def _():
        go_home(hp); hp.click('#btnHost'); hp.wait_for_selector('#room:not(.hidden)',timeout=10000)
        room['code']=hp.inner_text('#roomCode').strip(); assert re.fullmatch(r'[A-Z2-9]{6}',room['code']),room['code']
        assert hp.locator('#approveRow:not(.hidden)').count()==1 and hp.locator('#lockRow:not(.hidden)').count()==1
        rec('S01','Criar sala (anfitrião)','SIMULADO',f"sala {room['code']} aberta; controles de porta visíveis (PeerJS simulado)")
    def guest(name):
        c=rctx  # mesmo contexto = mesmo aparelho; nome via localStorage
        pg=setup_page(rctx); go_home(pg); pg.evaluate("n=>localStorage.setItem('sessao-nome',n)",name)
        pg.fill('#codeIn',room['code']); pg.click('#btnJoin'); return pg
    @guard('S02','Entrada com aprovação')
    def _():
        g1=guest('Ana'); room['g1']=g1
        hp.wait_for_selector('#pending .entry',timeout=10000); assert 'Ana quer entrar' in hp.inner_text('#pending')
        g1.wait_for_selector('#emptyTitle',timeout=10000); g1.wait_for_function("document.getElementById('emptyTitle').textContent.includes('Aguardando')",timeout=8000)
        hp.locator('#pending .entry').get_by_role('button',name='Aceitar').click()
        g1.wait_for_function("document.getElementById('emptyTitle').textContent.includes('na sala')",timeout=8000)
        hp.wait_for_function("document.getElementById('peopleCount').textContent==='2'",timeout=8000)
        rec('S02','Entrada com aprovação','SIMULADO','espera -> aceita -> entra; contagem 2 no anfitrião')
    @guard('S03','Chat')
    def _():
        hp.click('#tabChat'); g1=room['g1']; g1.fill('#chatIn','oi do convidado'); g1.press('#chatIn','Enter')
        hp.wait_for_function("document.getElementById('log').textContent.includes('oi do convidado')",timeout=6000)
        hp.fill('#chatIn','oi do anfitrião'); hp.press('#chatIn','Enter')
        g1.wait_for_function("document.getElementById('log').textContent.includes('oi do anfitrião')",timeout=6000)
        rec('S03','Chat','SIMULADO','mensagens nos dois sentidos')
    @guard('S04','Recusar entrada')
    def _():
        g2=guest('Caio'); hp.wait_for_selector('#pending .entry',timeout=10000)
        hp.locator('#pending .entry').get_by_role('button',name='Recusar').click()
        g2.wait_for_function("document.getElementById('emptyTitle').textContent.includes('recusada')",timeout=8000)
        assert hp.evaluate("document.getElementById('peopleCount').textContent")=='2'
        rec('S04','Recusar entrada','SIMULADO','convidado vê "Entrada recusada"; sala continua com 2'); g2.close()
    @guard('S05','Remover participante')
    def _():
        g3=guest('Duda'); hp.wait_for_selector('#pending .entry',timeout=10000); hp.locator('#pending .entry').get_by_role('button',name='Aceitar').click()
        g3.wait_for_function("document.getElementById('emptyTitle').textContent.includes('na sala')",timeout=8000)
        hp.once('dialog',lambda d:d.accept()); hp.locator('#people .person').filter(has_text='Duda').get_by_role('button',name='Remover').click()
        g3.wait_for_function("document.getElementById('emptyTitle').textContent.includes('saiu da sala')",timeout=8000)
        rec('S05','Remover participante','SIMULADO','removida vê "Você saiu da sala"'); g3.close()
    @guard('S06','Bloquear participante e voltar')
    def _():
        g4=guest('Edu'); hp.wait_for_selector('#pending .entry',timeout=10000); hp.locator('#pending .entry').get_by_role('button',name='Aceitar').click()
        g4.wait_for_function("document.getElementById('emptyTitle').textContent.includes('na sala')",timeout=8000)
        hp.once('dialog',lambda d:d.accept()); hp.locator('#people .person').filter(has_text='Edu').get_by_role('button',name='Bloquear').click()
        g4.wait_for_function("document.getElementById('emptyTitle').textContent.includes('bloqueada')",timeout=8000); g4.close()
        g5=guest('Edu de novo')  # mesmo aparelho (mesmo localStorage)
        g5.wait_for_function("document.getElementById('emptyTitle').textContent.includes('bloqueada')",timeout=8000)
        assert hp.locator('#pending .entry').count()==0,'bloqueado chegou na fila'
        rec('S06','Bloquear participante e voltar','SIMULADO','bloqueado barrado ao voltar com o mesmo aparelho'); g5.close()
    @guard('S07','Sala trancada')
    def _():
        hp.check('#lockIn'); g6=guest('Fabi')
        g6.wait_for_function("document.getElementById('emptyTitle').textContent.includes('trancada')",timeout=8000)
        hp.uncheck('#lockIn'); rec('S07','Sala trancada','SIMULADO','nova pessoa vê "Sala trancada"'); g6.close()
    @guard('S08','Sincronização de pausa')
    def _():
        g1=room['g1']; g1.evaluate("document.getElementById('btnPause').click()")
        hp.wait_for_function("!document.getElementById('pauseBox').classList.contains('hidden')",timeout=6000)
        assert 'pausou' in hp.inner_text('#pauseWho')
        hp.evaluate("document.getElementById('btnPause').click()")
        g1.wait_for_function("document.getElementById('pauseBox').classList.contains('hidden')",timeout=6000)
        rec('S08','Sincronização de pausa','SIMULADO','pausa e retomada refletidas nos dois lados (mensagem, sem vídeo real)')
    @guard('S09','Só o anfitrião copia o link')
    def _():
        g1=room['g1']; g1.click('#btnCopy'); g1.wait_for_timeout(300)
        assert 'Só o anfitrião' in body(g1); rec('S09','Só o anfitrião copia o link','SIMULADO','convidado recebe aviso e não copia')
    @guard('S10','Ocultar IP (relay)')
    def _():
        pc=make_ctx(b,fake=True); pg=setup_page(pc,turn=[{'urls':['turn:turn.example:3478'],'username':'u','credential':'c'}]); go_home(pg)
        pg.evaluate("document.getElementById('privIn').click()"); assert pg.evaluate("pref('cine-privado')")=='1'
        cfg=pg.evaluate("getIceConfig()"); assert cfg.get('iceTransportPolicy')=='relay','sem relay: '+json.dumps(cfg)[:80]
        pg2=setup_page(pc,turn=[{'urls':['turn:turn.example:3478'],'username':'u','credential':'c'}]); pc.close()
        rec('S10','Ocultar IP (relay)','PARCIAL','configuração ICE vira relay com TURN simulado; tráfego por relay real NÃO verificado')
    @guard('S11','Player de vídeo e compartilhamento')
    def _():
        assert hp.locator('#video').count()==1
        rec('S11','Player de vídeo e compartilhamento','NÃO EXECUTADO','elemento <video> existe, mas getDisplayMedia/WebRTC de vídeo não rodam sem internet nem 2 pessoas reais')
    @guard('S12','Avisos push (entrega real)')
    def _():
        rec('S12','Avisos push (entrega real)','NÃO EXECUTADO','precisa de serviço de push do navegador (FCM etc.) e internet; API de inscrição/revogação coberta por push_revocation.py (PARCIAL)')
    errs_page=[e for e in errs if 'pageerror' in e]
    rec('X01','Erros de JavaScript durante todos os testes','APROVADO' if not errs_page else 'FALHOU',('nenhum erro de página' if not errs_page else str(errs_page[:2]))+(f"; {len(errs)-len(errs_page)} mensagens de console.error" if len(errs)>len(errs_page) else ''))
    b.close()
json.dump(R,open(HERE+'/results_e2e.json','w'),ensure_ascii=False,indent=1)
from collections import Counter; c=Counter(r['status'] for r in R); print(dict(c))
sys.exit(1 if c['FALHOU'] else 0)
