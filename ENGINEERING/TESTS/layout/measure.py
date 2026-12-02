import sys,json
from playwright.sync_api import sync_playwright
VPS=[("mob-retrato 390x844",390,844),("mob-pequeno 360x640",360,640),("mob-baixo 360x560",360,560),("mob-paisagem 844x390",844,390),("mob-paisagem 667x375",667,375),("tablet 768x1024",768,1024),("tablet-paisagem 1024x768",1024,768),("pc 1440x900",1440,900),("pc 1280x720",1280,720)]
JS="""()=>{
const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {t:Math.round(b.top),b:Math.round(b.bottom),l:Math.round(b.left),r:Math.round(b.right),h:Math.round(b.height)}};
const h=document.getElementById('home');
return {vh:innerHeight,vw:innerWidth,homeScroll:[h.scrollHeight,h.clientHeight],docScroll:document.documentElement.scrollHeight,
brand:r('.brand'),deck:r('#deck'),mid:r('#panelBox'),left:r('#panelLive'),right:r('#panelLists'),dots:r('#deckDots'),hint:r('.home-card>.hint'),card:r('.home-card'),
dotsVis:getComputedStyle(document.getElementById('deckDots')).display}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for th in ["cortina","marquise","locadora"]:
        for n,w,h in VPS:
            pg=b.new_page(viewport={"width":w,"height":h})
            pg.route("**/fonts.g*/**",lambda r:r.abort()); pg.route("**/cdn.jsdelivr.net/**",lambda r:r.abort())
            pg.add_init_script(f"try{{localStorage.setItem('theme','{th}');localStorage.setItem('cine-tema','{th}')}}catch(e){{}}")
            pg.goto("file:///home/claude/preview/index.html"); pg.wait_for_timeout(700)
            pg.evaluate(f"document.documentElement.dataset.theme='{th}'")
            pg.wait_for_timeout(300)
            d=pg.evaluate(JS)
            issues=[]
            def ov(a,b_,nm):
                if a and b_ and a['b']>b_['t']+0 and a['t']<b_['b']: issues.append(nm)
            if d['dotsVis']!='none':
                ov(d['deck'],d['dots'],'deck×dots'); 
            ov(d['dots'],d['hint'],'dots×hint') if d['dotsVis']!='none' else None
            ov(d['deck'],d['hint'],'deck×hint')
            for k in ('hint','dots','deck'):
                if d[k] and d[k]['b']>d['vh']: issues.append(k+' passa da tela')
            if d['homeScroll'][0]>d['homeScroll'][1]+1: issues.append('home rola %s>%s'%tuple(d['homeScroll']))
            print(th,n,'OK' if not issues else issues, {k:d[k] for k in('deck','dots','hint')})
            pg.close()
    b.close()
