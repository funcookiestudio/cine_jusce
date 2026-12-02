"""Contratos da sala (Fase 5): confere, no navegador, os 115 nomes globais (tipo, se é propriedade de window,
texto das funções, valor das constantes), os contratos com o catálogo e a ordem das tags <script>.
Uso: room_contracts.py <base> --write <arq.json>   |   room_contracts.py <base> --compare <arq.json>
Real (sem PeerJS: o CDN fica bloqueado de propósito). Não prova nada sobre WebRTC."""
import sys,json,os,hashlib
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__))
BASE=sys.argv[1]; MODE=sys.argv[2]; FILE=sys.argv[3]
names=[n['name'] for n in json.load(open(HERE+'/room_globals.json'))['names']]
JS="""(names)=>{const h=s=>{let x=0;for(let i=0;i<s.length;i++)x=(x*31+s.charCodeAt(i))|0;return x};
const out={};for(const n of names){let t;try{t=(0,eval)('typeof '+n)}catch(e){t='ERRO:'+e.name}
 const r={t,w:Object.prototype.hasOwnProperty.call(window,n)};
 try{ if(t==='function')r.src=h((0,eval)(n).toString()); else if(t==='object'||t==='string'||t==='number'||t==='boolean'){const v=(0,eval)(n);
   if(v===null)r.v='null'; else if(v instanceof Map||v instanceof Set)r.v=v.constructor.name+':'+v.size; else if(v instanceof Node)r.v='Node:'+(v.id||v.tagName); else if(v instanceof Float32Array)r.v='F32:'+v.length;
   else{try{r.v=h(JSON.stringify(v))}catch(e){r.v='x'}}}}catch(e){r.e=e.name}
 out[n]=r}
const cc=window.CineCatalog;
return {hr:(0,eval)('hostRejoin&&hostRejoin.code'),names:out,
 scripts:[...document.scripts].map(s=>s.getAttribute('src')||('inline:'+(s.textContent.length>5000?'sala':s.textContent.length<400?'curto':'?'))),
 catalog:{chaves:cc?Object.keys(cc).sort():null,fn:cc?Object.values(cc).every(f=>typeof f==='function'):null},
 contratoCatalogo:{enter:typeof enter,setCurtain:typeof setCurtain,toast:typeof toast,
   role:(0,eval)('typeof role'),conns:(0,eval)('Array.isArray(conns)'),hostRejoin:(0,eval)('typeof hostRejoin'),
   enterNaWindow:'enter' in window,setCurtainNaWindow:'setCurtain' in window,toastNaWindow:'toast' in window},
 ids:['codeIn','empty','btnCopy','room','home','curtain'].map(i=>!!document.getElementById(i)),
 topRoom:!!document.querySelector('#room .top')}}"""
def run(hash_=''):
    with sync_playwright() as p:
        b=p.chromium.launch(); c=b.new_context(); pg=c.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append('pageerror: '+str(e)[:160]))
        pg.on('console',lambda m: errs.append('console.error: '+m.text[:160]) if m.type=='error' and 'ERR_FAILED' not in m.text and 'Failed to load resource' not in m.text else None)
        pg.route('**/*',lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
        if hash_: c.add_init_script("localStorage.setItem('cine-sala-host',JSON.stringify({code:'ABCDEF',ts:Date.now()}))")
        pg.goto(BASE+'/'+hash_); pg.wait_for_timeout(900)
        d=pg.evaluate(JS,names); d['erros']=errs; b.close(); return d
d=run()
d2=run('#ABCDEF')  # abre com #CODIGO: hostRejoin/convite
d['comHash']={'hostRejoin_code':d2['hr'],'role':d2['names']['role']['t']}
if MODE=='--write':
    json.dump(d,open(FILE,'w'),indent=1,sort_keys=True); print('gravado',FILE,len(d['names']),'nomes'); sys.exit(0)
ref=json.load(open(FILE)); bad=[]
for n in names:
    if d['names'][n]!=ref['names'][n]: bad.append(f'{n}: {ref["names"][n]} -> {d["names"][n]}')
for k in ('catalog','contratoCatalogo','ids','topRoom','comHash'):
    if d[k]!=ref[k]: bad.append(f'{k}: {ref[k]} -> {d[k]}')
if d['erros']: bad.append('console: '+'; '.join(d['erros']))
ok=sum(1 for n in names if d['names'][n]==ref['names'][n])
print(f'contratos: {ok}/{len(names)} nomes iguais; scripts: {d["scripts"]}')
print('catálogo:',d['catalog'],d['contratoCatalogo'])
if bad: print('FALHOU:'); [print('  ',b) for b in bad]; sys.exit(1)
print('room_contracts OK')
