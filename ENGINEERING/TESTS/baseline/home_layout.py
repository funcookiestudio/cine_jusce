"""Layout da home sem a cabine (ingressos direto no cartão): compara as medidas dos ingressos entre o ORIGINAL (cabine aberta) e o NOVO. Sem capturas de tela: só retângulos do DOM."""
import json,os,sys,mimetypes
from playwright.sync_api import sync_playwright
ROOT='/home/claude/cine_jusce'; B='http://localhost:8790'; CK='/home/claude/checkpoints'
FAKE=open(ROOT+'/ENGINEERING/TESTS/baseline/fake_peer.js').read()
def mk(v):
    H=open(CK+'/orig_index_tickets.html' if v=='orig' else ROOT+'/index.html',encoding='utf8').read()
    def r(route):
        u=route.request.url
        if '/api/' in u: return route.fulfill(status=200,content_type='application/json',body='{}',headers={'access-control-allow-origin':'*'})
        if not u.startswith(B): return route.abort()
        p=u[len(B):].split('?')[0]
        if p in ('','/'): return route.fulfill(status=200,content_type='text/html; charset=utf-8',body=H)
        if p=='/sw.js': return route.fulfill(status=404,body='')
        f=(CK+'/orig_catalog_tickets.css') if (v=='orig' and p=='/catalog.css') else ROOT+p
        if os.path.isfile(f): return route.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=open(f,'rb').read())
        return route.fulfill(status=404,body='')
    return r
JS="""()=>{const q=s=>document.querySelector(s);const r=e=>{if(!e)return null;const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(n=>Math.round(n))};
return {create:r(q('#createTicket')),join:r(q('#joinTicket')),tickets:r(q('#homeTicket')),panel:r(q('#panelBox')),
 sc:[q('#homeTicket').scrollHeight,q('#homeTicket').clientHeight],front:!!q('.booth'),flip:!!q('#flip'),inert:q('#homeTicket').inert,
 btnH:!!q('#btnHost').offsetParent,btnJ:!!q('#btnJoin').offsetParent,deck:r(q('#deck'))}}"""
VP=[(390,844),(360,640),(768,1024),(1280,800),(1600,900),(844,390),(667,375)]
def run(b,v):
    R={}; errs=[]
    for w,h in VP:
        for hashv in ('','#ABCDEF'):
            c=b.new_context(viewport={'width':w,'height':h}); c.add_init_script(FAKE); c.route('**/*',mk(v))
            pg=c.new_page(); pg.on('pageerror',lambda e: errs.append(str(e)[:100]))
            pg.goto(B+'/'+hashv); pg.wait_for_selector('#btnJoin',state='attached'); pg.wait_for_timeout(3800)
            if pg.locator('#flip .front').count() and pg.locator('#flip .front').is_visible(): pg.locator('#flip .front').dispatch_event('click'); pg.wait_for_timeout(1000)
            R[f'{w}x{h}{hashv}']=pg.evaluate(JS); c.close()
    return R,errs
with sync_playwright() as p:
    b=p.chromium.launch(); O,eo=run(b,'orig'); N,en=run(b,'fix'); b.close()
bad=[]
for k in O:
    for f in ('create','join','tickets','panel','deck','sc','btnH','btnJ'):
        a,c=O[k][f],N[k][f]
        same = a==c if not isinstance(a,list) else all(abs(x-y)<=1 for x,y in zip(a,c))
        if not same: bad.append((k,f,a,c))
print('cabine removida no novo:',all(not N[k]['front'] and not N[k]['flip'] for k in N),'| cabine no original:',all(O[k]['front'] for k in O))
print('botões visíveis (criar/entrar):',all(N[k]['btnH'] and N[k]['btnJ'] for k in N),'| erros JS:',en)
print('DIFERENÇAS de medida:',bad if bad else 'nenhuma'); sys.exit(1 if bad or en else 0)
