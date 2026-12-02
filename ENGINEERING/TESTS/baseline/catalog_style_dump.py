"""Despeja o estilo calculado do catálogo COM LISTA ABERTA (grade, filtros, detalhe, gerenciar) em 3 temas x 3 larguras.
Roda no app antigo e no novo (um de cada vez, porta 8787) e compara os dois arquivos. Uso: catalog_style_dump.py <base> <saida.json>"""
import sys,json,os,random
OUTP=sys.argv[2] if len(sys.argv)>2 else '/tmp/style.json'
sys.argv=[sys.argv[0],sys.argv[1],'/tmp/_unused.json']
exec(open(os.path.dirname(os.path.abspath(__file__))+'/catalog_suite.py').read().split("with sync_playwright() as p:")[0].replace("HERE=os.path.dirname(os.path.abspath(__file__))","HERE='"+os.path.dirname(os.path.abspath(__file__))+"'"))
JS="""()=>{const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT);let n;
while(n=w.nextNode()){if(n.tagName==='SCRIPT')continue;const cs=getComputedStyle(n);let s='';for(const p of [...cs].sort())s+=p+':'+cs.getPropertyValue(p)+';';
let h=0;for(let k=0;k<s.length;k++)h=(h*31+s.charCodeAt(k))|0;out.push((n.id?'#'+n.id:n.tagName)+'.'+(typeof n.className==='string'?n.className:'')+'|'+h)}return out}"""
res={}
with sync_playwright() as p:
    b=p.chromium.launch()
    for theme in ('cortina','marquise','locadora'):
        for vw in ((390,844),(768,1024),(1280,800)):
            c=b.new_context(viewport={'width':vw[0],'height':vw[1]})
            c.add_init_script(f"localStorage.setItem('cine-listas',JSON.stringify([{{code:'{code}',name:'Lista Cat',token:'{OT}'}}]));localStorage.setItem('sessao-nome','Dona');localStorage.setItem('sessao-tema','{theme}');localStorage.setItem('cine-device','{dev()}')")
            pg=c.new_page(); pg.on('dialog',lambda d: d.accept())
            pg.route('**/*',lambda r: (r.continue_(headers={**r.request.headers,'cf-connecting-ip':IP}) if r.request.url.startswith(BASE) else r.abort()))
            pg.goto(BASE+'/?lista='+code); pg.wait_for_selector('.mcard',timeout=15000); pg.wait_for_timeout(5200)
            def snap(k):
                pg.mouse.move(1,1); pg.wait_for_timeout(700)
                pg.evaluate("document.getAnimations().forEach(a=>{try{a.pause();a.currentTime=0}catch(e){}})"); pg.wait_for_timeout(500)
                res[f'{theme}/{vw[0]}/{k}']=pg.evaluate(JS)
            snap('grade')
            pg.click('#btnFilter'); pg.wait_for_selector('#fpanel:not(.hidden)'); snap('filtros'); pg.keyboard.press('Escape')
            pg.locator('.mcard').first.click(); pg.wait_for_selector('.cmodal .det-head'); snap('detalhe'); pg.keyboard.press('Escape'); pg.wait_for_selector('.cmodal',state='detached')
            pg.click('[aria-label="Gerenciar a lista"]'); pg.wait_for_selector('.manage'); snap('gerenciar'); pg.keyboard.press('Escape')
            c.close()
    b.close()
json.dump(res,open(OUTP,'w'))
print('estados gravados:',len(res),'elementos:',sum(len(v) for v in res.values()))
