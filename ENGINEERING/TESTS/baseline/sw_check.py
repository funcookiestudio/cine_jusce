"""Service Worker (Fases 5.4/5.5): instalação, cache cj-v9 com room-voice.js e room-video.js, limpeza de cache antigo, abertura offline. Real (Worker local), sem PeerJS."""
import sys
from playwright.sync_api import sync_playwright
BASE=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8787'
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(); pg=c.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)[:120]))
    pg.route('**/*',lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
    pg.goto(BASE+'/'); pg.evaluate("caches.open('cj-v8').then(c=>c.put('/velho',new Response('x')))")
    pg.wait_for_function("navigator.serviceWorker.ready.then(()=>true)",timeout=15000); pg.wait_for_timeout(1500)
    pg.reload(); pg.wait_for_timeout(1500)
    info=pg.evaluate("""async()=>{const ks=await caches.keys();const out={chaves:ks};for(const k of ks){out[k]=(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)}return out}""")
    ok1='cj-v9' in info['chaves'] and 'cj-v8' not in info['chaves'] and '/room-video.js' in info.get('cj-v9',[]) and '/room-voice.js' in info.get('cj-v9',[])
    print('cache:',info['chaves'],'| room-voice.js e room-video.js no cj-v9:', '/room-video.js' in info.get('cj-v9',[]) and '/room-voice.js' in info.get('cj-v9',[]),'| cj-v8 antigo removido:','cj-v8' not in info['chaves'])
    c.set_offline(True); pg.reload(); pg.wait_for_timeout(1500)
    off=pg.evaluate("""()=>({btnMic:!!document.getElementById('btnMic'),voz:typeof getMic,pessoas:typeof people,video:typeof checkVideo,scripts:[...document.scripts].map(s=>s.getAttribute('src')).filter(s=>s&&s.startsWith('room-'))})""")
    print('offline:',off)
    ok2=off['btnMic'] and off['voz']=='function' and off['pessoas']=='object' and off['video']=='function' and 'room-voice.js' in off['scripts'] and 'room-video.js' in off['scripts']
    print('erros de página:',errs); print('SW OK' if ok1 and ok2 and not errs else 'SW FALHOU'); b.close(); sys.exit(0 if ok1 and ok2 and not errs else 1)
