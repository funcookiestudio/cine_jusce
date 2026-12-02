"""Simulação da RECEPÇÃO do filme (Fase 5.5) — SIMULADO: PeerJS falso + canvas.captureStream no lugar do vídeo de WebRTC.
Mesmos cenários contra o index.html ORIGINAL (checkpoint) e o ATUAL (room-video.js); compara. Não prova nada sobre WebRTC real.
Obs.: o app não tem câmera; o 'vídeo' é o filme compartilhado pela tela do anfitrião."""
import json,os,sys,importlib.util
spec=importlib.util.spec_from_file_location('v','/home/claude/cine_jusce/ENGINEERING/TESTS/baseline/voice_sim.py')
src=open(spec.origin).read().split("def run(b,variant):")[0]   # reaproveita infraestrutura (rotas, fake peer, setup)
os.environ.setdefault('ORIG_INDEX','/home/claude/checkpoints/orig_index_5_5.html')
exec(src)
from playwright.sync_api import sync_playwright
STREAM="""async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const x=c.getContext('2d');let n=0;setInterval(()=>{x.fillStyle='hsl('+((n++*7)%360)+',60%,45%)';x.fillRect(0,0,320,180)},50);return c.captureStream(20)}"""
INFO="""()=>{const e=document.getElementById('empty'),v=document.getElementById('video');return {hidden:e.classList.contains('hidden'),title:document.getElementById('emptyTitle').textContent,
 sub:document.getElementById('emptyText')?document.getElementById('emptyText').textContent:null,retry:!document.getElementById('btnRetry').classList.contains('hidden'),
 tocando:!!v.srcObject&&v.videoWidth>0,temSrc:!!v.srcObject,screenCall:screenCall===null?'null':typeof screenCall,wd:videoWatchdog!==null}}"""
def call_from_host(hp,gp):
    gid=gp.evaluate("peer.id"); hp.evaluate("(g)=>{window.__k=peer.call(g,null,{metadata:{kind:'screen'}})}",gid); gp.wait_for_function("screenCall!==null",timeout=5000)
def run(b,variant,espera):
    R={}; ERR.clear()
    c,hp,gp=setup(b,variant)
    R['0_antes']=gp.evaluate(INFO)
    call_from_host(hp,gp); R['1_chamada_chegou_carregando']=gp.evaluate(INFO)
    gp.evaluate("async()=>{const s=await ("+STREAM+")();screenCall.emit('stream',s);window.__s=s}"); gp.wait_for_timeout(1500)
    R['2_stream_recebido']=gp.evaluate(INFO)
    R['3_voz_junto']=gp.evaluate("({pessoas:people.size,mic:!!micTrack&&micTrack.enabled})")
    gp.evaluate("document.getElementById('video').dispatchEvent(new Event('resize'))"); R['4_evento_resize']=gp.evaluate(INFO)
    hp.evaluate("window.__k.close()"); gp.wait_for_timeout(500); R['5_chamada_encerrada']=gp.evaluate(INFO)
    R['5b_wd_limpo']=gp.evaluate("videoWatchdog!==null")
    # nova chamada sem stream: após 12 s, diagnóstico
    call_from_host(hp,gp)
    if espera:
        gp.wait_for_timeout(12800); R['6_sem_stream_12s_diagnostico']=gp.evaluate(INFO)
        R['6b_texto']=gp.evaluate("document.getElementById('emptyTitle').textContent+'|'+document.getElementById('emptyText').textContent")
        gp.evaluate("document.getElementById('btnRetry').click()"); gp.wait_for_timeout(600); R['7_tentar_de_novo']=gp.evaluate(INFO)
    R['8_checkVideo_sem_chamada']=gp.evaluate("(()=>{checkVideo(null);return document.getElementById('emptyTitle').textContent})()")
    R['erros']=[e for e in ERR if '404' not in e]; c.close(); return R
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    O=run(b,'orig',True); N=run(b,'fix',True); b.close()
json.dump({'orig':O,'fix':N},open('/tmp/video_sim.json','w'),indent=1,ensure_ascii=False)
bad=[k for k in O if O[k]!=N[k]]
for k in O: print(('IGUAL ' if O[k]==N[k] else 'DIFERE'),k)
print('RESULTADO:','IDÊNTICO nos dois' if not bad else 'DIVERGÊNCIA em '+str(bad)); sys.exit(1 if bad else 0)
