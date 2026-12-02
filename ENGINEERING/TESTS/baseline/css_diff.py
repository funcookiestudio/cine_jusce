"""Compara o estilo calculado de TODOS os elementos (inclusive os ocultos) entre duas cópias do app servidas em portas diferentes,
em 3 temas x 3 tamanhos de tela. Prova que mover o CSS de lugar não mudou a aparência. Uso: css_diff.py <urlA> <urlB>"""
import sys,json,hashlib
from playwright.sync_api import sync_playwright
A,B=sys.argv[1],sys.argv[2]
JS="""()=>{const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT);let n,i=0;
while(n=w.nextNode()){if(n.tagName==="SCRIPT")continue;const cs=getComputedStyle(n);let s='';for(const p of [...cs].sort())s+=p+':'+cs.getPropertyValue(p)+';';
let h=0;for(let k=0;k<s.length;k++)h=(h*31+s.charCodeAt(k))|0;
out.push((n.id?'#'+n.id:n.tagName)+'.'+(n.className&&n.className.baseVal===undefined?n.className:'')+'|'+h);i++}return out}"""
def grab(p,url,theme,vw):
    b=p.chromium.launch(); c=b.new_context(viewport={'width':vw[0],'height':vw[1]}); pg=c.new_page()
    pg.route('**/*',lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') or r.request.url.startswith('http://localhost') else r.abort())
    pg.add_init_script(f"try{{localStorage.setItem('sessao-tema','{theme}');localStorage.setItem('cine-avisos','0')}}catch(e){{}}")
    pg.goto(url); pg.wait_for_selector('#listsTicket'); pg.wait_for_timeout(4200)
    pg.evaluate("document.getAnimations().forEach(a=>{try{a.pause();a.currentTime=0}catch(e){}})"); pg.wait_for_timeout(300)
    r=pg.evaluate(JS); sheets=pg.evaluate("document.styleSheets.length"); b.close(); return r,sheets
bad=0; tot=0
with sync_playwright() as p:
    for theme in ('cortina','marquise','locadora'):
        for vw in ((390,844),(768,1024),(1280,800)):
            a,sa=grab(p,A,theme,vw); b,sb=grab(p,B,theme,vw); d=[(x,y) for x,y in zip(a,b) if x!=y]
            tot+=len(a); bad+=len(d)+abs(len(a)-len(b))
            print(f'{theme:9}{vw[0]:5}px  elementos {len(a)}/{len(b)}  folhas {sa}/{sb}  diferenças {len(d)}')
            for x,y in d[:3]: print('   ',x,'<>',y)
print('TOTAL elementos comparados',tot,'| diferenças',bad); sys.exit(1 if bad else 0)
