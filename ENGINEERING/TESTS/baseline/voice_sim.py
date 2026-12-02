"""Simulação do VOIP (Fase 5.4) — SIMULADO: PeerJS falso (BroadcastChannel) + microfone falso do Chromium.
Roda os mesmos cenários contra o index.html ORIGINAL (checkpoint, env ORIG_INDEX) e contra o ATUAL (com room-voice.js) e compara.
NÃO prova áudio real entre duas pessoas: o 'stream' remoto é emitido à mão e nenhum áudio WebRTC trafega."""
import json,os,sys
from playwright.sync_api import sync_playwright
ROOT='/home/claude/cine_jusce'; B='http://localhost:8790'
FAKE=open(ROOT+'/ENGINEERING/TESTS/baseline/fake_peer.js').read()
ORIG=os.environ.get('ORIG_INDEX','/home/claude/checkpoints/orig_index_5_4.html')
import mimetypes
def mkroute(variant):
    H=open(ORIG if variant=='orig' else ROOT+'/index.html',encoding='utf8').read()
    def r(route):
        u=route.request.url
        if '/api/' in u: return route.fulfill(status=200,content_type='application/json',body='{}',headers={'access-control-allow-origin':'*'})
        if not u.startswith(B): return route.abort()
        p=u[len(B):].split('?')[0].split('#')[0]
        if p in ('','/'): return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=H)
        if p=='/sw.js': return route.fulfill(status=404,body='')
        f=ROOT+p
        if os.path.isfile(f): return route.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=open(f,'rb').read())
        return route.fulfill(status=404,body='')
    return r
ERR=[]
def newpage(c):
    pg=c.new_page(); pg.on('dialog',lambda d:d.accept()); pg.on('pageerror',lambda e: ERR.append(str(e)[:120]))
    pg.on('console',lambda m: ERR.append('console: '+m.text[:100]) if m.type=='error' and 'Failed to load' not in m.text and 'ERR_' not in m.text else None); return pg
def home(pg,url):
    pg.goto(url); pg.wait_for_selector('#btnJoin'); pg.wait_for_timeout(3800)
    if pg.locator('#flip .front').is_visible(): pg.locator('#flip .front').dispatch_event('click'); pg.wait_for_timeout(400)
DENY="navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('negado','NotAllowedError'))"
NOTF="navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('sem dispositivo','NotFoundError'))"
ST="""()=>{const g=n=>(0,eval)(n);const b=document.getElementById('btnMic');
return {micTrack:typeof micTrack!=='undefined'&&!!micTrack,enabled:micTrack?micTrack.enabled:null,hint:micTrack?micTrack.contentHint:null,analyser:!!selfAnalyser,
 btn:{pressed:b.getAttribute('aria-pressed'),label:b.getAttribute('aria-label'),disabled:b.disabled,txt:document.getElementById('micLabel').textContent},
 pessoas:[...people.values()].map(p=>({n:p.name,call:!!p.call,src:!!p.audio.srcObject,analyser:!!p.analyser,muted:p.audio.muted})).sort((a,b)=>a.n<b.n?-1:1),
 contagem:document.getElementById('peopleCount').textContent,linhas:document.querySelectorAll('#people .person').length,
 btnUnmute:!document.getElementById('btnUnmute').classList.contains('hidden')}}"""
def setup(b,variant,pre='',mic_pref=None,guest=True):
    c=b.new_context(viewport={'width':1280,'height':800}); c.grant_permissions(['microphone'],origin=B); c.add_init_script(FAKE)
    c.add_init_script("localStorage.setItem('sessao-nome','Dona');localStorage.setItem('cine-sala-host',JSON.stringify({code:'ABCDEF',ts:Date.now()}))"+(";localStorage.setItem('sessao-mic','%s')"%mic_pref if mic_pref else ''))
    if pre: c.add_init_script(pre)
    c.route('**/*',mkroute(variant))
    hp=newpage(c); home(hp,B+'/#ABCDEF'); hp.click('#btnJoin'); hp.wait_for_selector('#room:not(.hidden)'); hp.wait_for_timeout(1200)
    gp=None
    if guest:
        gp=newpage(c); home(gp,B+'/'); gp.fill('#codeIn','ABCDEF'); gp.click('#btnJoin'); hp.wait_for_selector('#pending .entry',timeout=10000)
        hp.locator('#pending .entry').get_by_role('button',name='Aceitar').click()
        gp.wait_for_function("document.getElementById('emptyTitle').textContent.includes('na sala')",timeout=8000); gp.wait_for_timeout(1500)
    return c,hp,gp
def run(b,variant):
    R={}; ERR.clear()
    # 1-5 sessão normal com mic falso do Chromium
    c,hp,gp=setup(b,variant)
    R['1_2_mic_ligado']={'anfitriao':hp.evaluate(ST),'convidado':gp.evaluate(ST)}
    # 3-4: chamadas de voz criadas pelo roster; simulo a chegada do áudio remoto
    for pg in (hp,gp): pg.evaluate("[...people.values()].forEach(p=>{if(p.call)p.call.emit('stream',new MediaStream())})"); pg.wait_for_timeout(300)
    R['3_4_5_pessoas_e_audio_remoto']={'anfitriao':hp.evaluate(ST),'convidado':gp.evaluate(ST)}
    # 6 mutar/desmutar
    hp.click('#btnMic'); a=hp.evaluate(ST); hp.click('#btnMic'); d=hp.evaluate(ST)
    R['6_mutar_desmutar']={'mutado':{k:a[k] for k in('enabled','btn')},'desmutado':{k:d[k] for k in('enabled','btn')}}
    # 6b mute de uma pessoa e volume
    hp.evaluate("document.querySelector('#people .person:not(.self):not(.film) .mute').click()"); hp.evaluate("const s=document.querySelector('#people .person:not(.self):not(.film) input');s.value=40;s.oninput()")
    R['6b_mute_pessoa_volume']=hp.evaluate("[...people.values()].map(p=>({m:p.audio.muted,v:p.audio.volume}))")
    # 7 indicador de atividade (mic falso emite bipes): self 'talking' em algum momento
    seen=False
    for _ in range(40):
        if hp.evaluate("document.getElementById('selfRow').classList.contains('talking')"): seen=True; break
        hp.wait_for_timeout(150)
    R['7_indicador_voz_self_ativou']=seen
    # 7b indicador de pessoa remota: analisador com sinal forçado
    R['7b_indicador_remoto']=hp.evaluate("""()=>{const p=[...people.values()][0];const ctx=new AudioContext();const o=ctx.createOscillator();const d=ctx.createMediaStreamDestination();o.connect(d);o.start();p.audio.muted=false;p.analyser=makeAnalyser(d.stream);return new Promise(r=>setTimeout(()=>r(p.row.classList.contains('talking')),600))}""")
    # 10 encerramento da chamada: fecho a chamada da pessoa do anfitrião
    hp.evaluate("[...people.values()].forEach(p=>p.call&&p.call.close())"); hp.wait_for_timeout(400)
    R['10_encerrar_chamada']=hp.evaluate(ST)
    # 11 saída de participante: o convidado sai
    gp.close(); hp.wait_for_timeout(2500)
    R['11_saida_convidado']={'pessoas':hp.evaluate("people.size"),'contagem':hp.evaluate("document.getElementById('peopleCount').textContent")}
    R['erros_sessao_normal']=list(ERR); c.close(); ERR.clear()
    # 6c mic desligado por preferência
    c,hp,gp=setup(b,variant,mic_pref='off',guest=False); R['6c_pref_mic_off']=hp.evaluate(ST); c.close()
    # 8 permissão negada / 9 indisponível
    for k,pre in (('8_permissao_negada',DENY),('9_microfone_indisponivel',NOTF)):
        c,hp,gp=setup(b,variant,pre=pre,guest=True)
        R[k]={'anfitriao':hp.evaluate(ST),'convidado':gp.evaluate(ST),'log_aviso':hp.evaluate("[...document.querySelectorAll('#chat .sys, .msg.sys, #log *')].map(e=>e.textContent).filter(t=>t.includes('Microfone indisponível')).length>0"),
          'pessoas_ainda_conectam':hp.evaluate("people.size")}
        c.close()
    # 12 vídeo + voz simultâneos (vídeo simulado por canvas no convidado)
    c,hp,gp=setup(b,variant)
    gp.evaluate("""async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const x=c.getContext('2d');setInterval(()=>{x.fillStyle='#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0');x.fillRect(0,0,320,180)},50);const v=document.getElementById('video');v.srcObject=c.captureStream(20);v.muted=true;await v.play()}""")
    gp.wait_for_timeout(800)
    R['12_video_simultaneo']={'video':gp.evaluate("!!document.getElementById('video').srcObject&&document.getElementById('video').videoWidth>0"),'voz':gp.evaluate(ST)}
    R['erros_total']=list(ERR); c.close()
    return R
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    O=run(b,'orig'); N=run(b,'fix'); b.close()
json.dump({'orig':O,'fix':N},open('/tmp/voice_sim.json','w'),indent=1,ensure_ascii=False)
bad=[k for k in O if O[k]!=N[k]]
for k in O: print(('IGUAL ' if O[k]==N[k] else 'DIFERE'),k)
print('RESULTADO:','IDÊNTICO nos dois' if not bad else 'DIVERGÊNCIA em '+str(bad)); sys.exit(1 if bad else 0)
