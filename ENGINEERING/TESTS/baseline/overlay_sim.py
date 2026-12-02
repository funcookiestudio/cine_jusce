import json,os,sys,mimetypes,time
from playwright.sync_api import sync_playwright
ROOT='/home/claude/cine_jusce'; B='http://localhost:8790'
FAKE=open(ROOT+'/ENGINEERING/TESTS/baseline/fake_peer.js').read()
PLAY="($('video').srcObject && $('video').videoWidth > 0)"
ORIG=os.environ.get('ORIG_INDEX','/home/claude/checkpoints/orig_index_overlay.html')
def html(variant):
    return open(ORIG if variant=='orig' else ROOT+'/index.html',encoding='utf8').read()
MOVIE={'title':'Filme de Teste','year':2001,'runtime':100,'genres':'Drama','director':'Dir','cast':'Ator A, Ator B','trailer':None,'overview':'Sinopse do TMDB para teste.','poster':None}
def mkroute(variant):
    H=html(variant)
    def r(route):
        u=route.request.url
        if '/api/' in u:
            path=u.split('/api/',1)[1].split('?')[0]
            body={'tmdb_id':1} if path.startswith('rooms/') else (MOVIE if path.startswith('movie/') else {})
            return route.fulfill(status=200,content_type='application/json',body=json.dumps(body),headers={'access-control-allow-origin':'*'})
        if not u.startswith(B): return route.abort()
        p=u[len(B):].split('?')[0].split('#')[0]
        if p in ('','/'): return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=H)
        if p=='/sw.js': return route.fulfill(status=404,body='')
        f=ROOT+p
        if os.path.isfile(f): return route.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=open(f,'rb').read())
        return route.fulfill(status=404,body='')
    return r
INFO="""()=>{const e=document.getElementById('empty'),v=document.getElementById('video');const vr=v.getBoundingClientRect(),cs=getComputedStyle(e);
const t=document.elementFromPoint(vr.left+vr.width/2,vr.top+vr.height/2);const mi=document.getElementById('movieInfo');
return {hidden:e.classList.contains('hidden'),ready:e.classList.contains('ready'),guest:e.classList.contains('guest'),title:document.getElementById('emptyTitle').textContent,
 prevTMDBvisivel:!!mi&&mi.offsetParent!==null&&!e.classList.contains('hidden'),bgPainel:cs.backgroundColor,
 elementoNoCentroDoVideo:t?(t.id||t.className||t.tagName):null,videoTocando:!!v.srcObject&&v.videoWidth>0&&!v.paused}}"""
STREAM="""async()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const x=c.getContext('2d');let n=0;window.__t=setInterval(()=>{x.fillStyle='hsl('+((n++*5)%360)+',60%,40%)';x.fillRect(0,0,640,360)},50);
const s=c.captureStream(20);const v=document.getElementById('video');v.srcObject=s;v.muted=true;try{await v.play()}catch(e){}return 1}"""
WATCH="""()=>{window.__rem=0;window.__log=[];const e=document.getElementById('empty');new MutationObserver(()=>{const h=e.classList.contains('hidden');if(!h)window.__rem++;window.__log.push((h?'hidden':'VISIVEL')+':'+document.getElementById('emptyTitle').textContent)}).observe(e,{attributes:true,attributeFilter:['class']});}"""
def newpage(c):
    pg=c.new_page(); pg.on('dialog',lambda d:d.accept()); pg.on('pageerror',lambda e: ERR.append(str(e)[:120])); return pg
def home(pg,url):
    pg.goto(url); pg.wait_for_selector('#btnJoin'); pg.wait_for_timeout(3800)
    if pg.locator('#flip .front').is_visible(): pg.locator('#flip .front').dispatch_event('click'); pg.wait_for_timeout(400)
def setup(b,variant,with_guest=True):
    c=b.new_context(viewport={'width':1280,'height':800}); c.add_init_script(FAKE)
    c.add_init_script("localStorage.setItem('sessao-nome','Dona');localStorage.setItem('cine-sala-host',JSON.stringify({code:'ABCDEF',ts:Date.now()}))")
    c.route('**/*',mkroute(variant))
    hp=newpage(c); home(hp,B+'/#ABCDEF'); hp.click('#btnJoin'); hp.wait_for_selector('#room:not(.hidden)'); hp.wait_for_selector('#movieInfo',state='attached',timeout=8000)
    gp=None
    if with_guest:
        gp=newpage(c); home(gp,B+'/'); gp.fill('#codeIn','ABCDEF'); gp.click('#btnJoin'); hp.wait_for_selector('#pending .entry',timeout=10000)
        hp.locator('#pending .entry').get_by_role('button',name='Aceitar').click()
        gp.wait_for_function("document.getElementById('emptyTitle').textContent.includes('na sala')",timeout=8000); gp.wait_for_selector('#movieInfo',state='attached',timeout=8000)
    return c,hp,gp
def film(*pages):
    for p in pages:
        p.evaluate(STREAM); p.wait_for_function("document.getElementById('empty').classList.contains('hidden')",timeout=6000)
RES={}; ERR=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    for variant in ('orig','fix'):
        R={}; ERR.clear()
        c,hp,gp=setup(b,variant); film(hp,gp)
        R['1_filme_rodando']={'anfitriao':hp.evaluate(INFO),'convidado':gp.evaluate(INFO)}
        hp.evaluate(WATCH); gp.evaluate(WATCH)
        if variant=='orig':
            hp.wait_for_timeout(20000)
            R['2_sem_evento_20s']={'reapareceu_anfitriao':hp.evaluate('window.__rem'),'reapareceu_convidado':gp.evaluate('window.__rem')}
        # controles: tela cheia
        try:
            hp.evaluate("document.getElementById('screen').requestFullscreen()"); hp.wait_for_timeout(500)
            R['3_tela_cheia']=hp.evaluate(INFO); hp.evaluate("document.fullscreenElement&&document.exitFullscreen()"); hp.wait_for_timeout(300)
        except Exception as e: R['3_tela_cheia']='nao suportado: '+str(e)[:60]
        # 4 anfitriao: open reemitido
        hp.evaluate("(0,eval)('peer').emit('open',(0,eval)('peer').id)"); hp.wait_for_timeout(800)
        R['4_anfitriao_open_reemitido']={'estado':hp.evaluate(INFO),'log':hp.evaluate('window.__log')}
        # 5 convidado: open reemitido
        gp.evaluate("(0,eval)('peer').emit('open',(0,eval)('peer').id)"); gp.wait_for_timeout(1200)
        R['5_convidado_open_reemitido']={'estado':gp.evaluate(INFO),'log':gp.evaluate('window.__log'),'pedidos_na_porta_do_anfitriao':hp.locator('#pending .entry').count()}
        if hp.locator('#pending .entry').count():
            hp.locator('#pending .entry').first.get_by_role('button',name='Aceitar').click(); gp.wait_for_timeout(1500)
            R['6_convidado_apos_nova_aprovacao']={'estado':gp.evaluate(INFO),'log':gp.evaluate('window.__log')}
        R['erros_js']=list(ERR); c.close()
        # mensagens importantes (devem continuar aparecendo)
        c,hp,gp=setup(b,variant); film(gp); gp.evaluate(WATCH)
        hp.locator('#people .kick, .kick').filter(has_text='Remover').first.click(); gp.wait_for_timeout(1500)
        R['7_convidado_removido']=gp.evaluate(INFO); c.close()
        c,hp,gp=setup(b,variant); film(gp)
        hp.evaluate("document.getElementById('btnLeave').click()"); gp.wait_for_timeout(2500)
        R['8_sala_encerrada_no_convidado']=gp.evaluate(INFO); c.close()
        c,hp,gp=setup(b,variant,False); hp.evaluate("(0,eval)('stream=document.createElement(\"canvas\").captureStream(10)')"); film(hp)
        hp.evaluate("stopShare()"); hp.wait_for_timeout(600)
        R['9_anfitriao_parou_compartilhamento']=hp.evaluate(INFO); c.close()

        # 10 sala trancada
        c,hp,gp=setup(b,variant,False); hp.evaluate("document.getElementById('lockIn').click()")
        gp=newpage(c); home(gp,B+'/'); gp.fill('#codeIn','ABCDEF'); gp.click('#btnJoin'); gp.wait_for_timeout(2500)
        R['10_sala_trancada']=gp.evaluate(INFO); c.close()
        # 11 entrada recusada
        c,hp,gp=setup(b,variant,False)
        gp=newpage(c); home(gp,B+'/'); gp.fill('#codeIn','ABCDEF'); gp.click('#btnJoin'); hp.wait_for_selector('#pending .entry',timeout=10000)
        hp.locator('#pending .entry').get_by_role('button',name='Recusar').click(); gp.wait_for_timeout(2000)
        R['11_entrada_recusada']=gp.evaluate(INFO); c.close()
        # 12 bloqueado (convidado com filme rodando)
        c,hp,gp=setup(b,variant); film(gp)
        hp.locator('.kick').filter(has_text='Bloquear').first.click(); gp.wait_for_timeout(1500)
        R['12_bloqueado']=gp.evaluate(INFO); c.close()
        # 13 transmissao pausada (chamada de tela real do fake fecha) e 14 reproducao normal apos reconexao
        c,hp,gp=setup(b,variant); hp.evaluate("(0,eval)('stream=document.createElement(\"canvas\").captureStream(10)')"); film(hp,gp); gp.evaluate(WATCH)
        gid=gp.evaluate("(0,eval)('peer').id")
        gp.evaluate("(0,eval)('peer').emit('open',(0,eval)('peer').id)"); gp.wait_for_timeout(1200)
        hp.locator('#pending .entry').first.get_by_role('button',name='Aceitar').click(); gp.wait_for_timeout(1500)
        R['14a_apos_reconexao_e_nova_chamada_de_tela(antes_do_stream)']=gp.evaluate(INFO)
        gp.evaluate(STREAM); gp.wait_for_timeout(1000)   # o que call.on('stream') faria com a nova transmissao
        R['14b_reproducao_normal_apos_reconexao']=gp.evaluate(INFO)
        hp.evaluate("screenCalls.forEach(c=>c.close())"); gp.wait_for_timeout(1000)
        R['13_transmissao_pausada']=gp.evaluate(INFO); R['erros_js_13_14']=list(ERR); c.close()
        RES[variant]=R
    b.close()
json.dump(RES,open('/tmp/sim2_result.json','w'),ensure_ascii=False,indent=1)
print('FIM')
