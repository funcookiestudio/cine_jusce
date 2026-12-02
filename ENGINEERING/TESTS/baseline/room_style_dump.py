"""Estilo calculado da SALA (PeerJS falso => SIMULADO) em 3 temas x 3 larguras: sala vazia, chat, aba pessoas,
perfil aberto, anfitrião com pedido de entrada, convidado aguardando, tema em pré-visualização. Uso: room_style_dump.py <base> <saida.json>
Rode no app antes e depois e compare os dois arquivos (room_style_cmp.py)."""
import sys,json,os,re
from playwright.sync_api import sync_playwright
BASE=sys.argv[1].rstrip('/'); OUTP=sys.argv[2]
HERE=os.path.dirname(os.path.abspath(__file__)); FAKE=open(HERE+'/fake_peer.js').read()
JS="""()=>{const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT);let n;
while(n=w.nextNode()){if(n.tagName==='SCRIPT')continue;const cs=getComputedStyle(n);let s='';for(const p of [...cs].sort())s+=p+':'+cs.getPropertyValue(p)+';';
let h=0;for(let k=0;k<s.length;k++)h=(h*31+s.charCodeAt(k))|0;out.push((n.id?'#'+n.id:n.tagName)+'.'+(typeof n.className==='string'?n.className:'')+'|'+h)}return out}"""
res={}
def page(ctx):
    pg=ctx.new_page(); pg.on('dialog',lambda d:d.accept())
    pg.route('**/*',lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort()); return pg
def snap(pg,key):
    pg.mouse.move(1,1); pg.wait_for_timeout(700)
    pg.evaluate("document.getAnimations().forEach(a=>{try{a.pause();a.currentTime=0}catch(e){}})"); pg.wait_for_timeout(500)
    res[key]=pg.evaluate(JS)
with sync_playwright() as p:
    b=p.chromium.launch()
    for theme in ('cortina','marquise','locadora'):
        for vw in ((390,844),(768,1024),(1280,800)):
            c=b.new_context(viewport={'width':vw[0],'height':vw[1]})
            c.add_init_script(FAKE)
            c.add_init_script(f"localStorage.setItem('sessao-nome','Dona');localStorage.setItem('sessao-tema','{theme}');localStorage.setItem('cine-device','{'a'*32}');localStorage.setItem('cine-sala-host',JSON.stringify({{code:'ABCDEF',ts:Date.now()}}))")
            hp=page(c); hp.goto(BASE+'/#ABCDEF'); hp.wait_for_selector('#btnJoin'); hp.wait_for_timeout(3800)
            if hp.locator('#flip .front').is_visible(): hp.locator('#flip .front').dispatch_event('click'); hp.wait_for_timeout(600)
            hp.click('#btnJoin'); hp.wait_for_selector('#room:not(.hidden)',timeout=10000); hp.wait_for_timeout(2500)
            k=f'{theme}/{vw[0]}/'
            snap(hp,k+'sala')
            hp.fill('#chatIn','mensagem de teste'); hp.press('#chatIn','Enter'); snap(hp,k+'chat')
            hp.click('#tabPeople'); snap(hp,k+'pessoas')
            hp.click('#btnProfileRoom'); hp.wait_for_selector('#profile[open]'); snap(hp,k+'perfil'); hp.keyboard.press('Escape'); hp.wait_for_timeout(300)
            code=hp.inner_text('#roomCode').strip()
            gp=page(c); gp.goto(BASE); gp.wait_for_selector('#btnJoin'); gp.wait_for_timeout(3800)
            if gp.locator('#flip .front').is_visible(): gp.locator('#flip .front').dispatch_event('click'); gp.wait_for_timeout(600)
            gp.fill('#codeIn',code); gp.click('#btnJoin'); hp.wait_for_selector('#pending .entry',timeout=10000)
            gp.wait_for_function("document.getElementById('emptyTitle').textContent.includes('Aguardando')",timeout=8000)
            snap(hp,k+'pedido'); snap(gp,k+'convidado-aguardando')
            hp.locator('#pending .entry').get_by_role('button',name='Aceitar').click()
            gp.wait_for_function("document.getElementById('emptyTitle').textContent.includes('na sala')",timeout=8000)
            snap(gp,k+'convidado-na-sala'); snap(hp,k+'anfitriao-com-pessoa')
            c.close()
    b.close()
json.dump(res,open(OUTP,'w'))
print('estados gravados:',len(res),'elementos:',sum(len(v) for v in res.values()))
