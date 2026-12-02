from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for th in ["cortina","marquise","locadora"]:
      for kind in ["host","guest"]:
        for n,w,h in [("mob",390,844),("mob-pais",844,390),("peq",360,640),("tablet",768,1024),("pc",1280,720)]:
            pg=b.new_page(viewport={"width":w,"height":h}); errs=[]
            pg.on("pageerror",lambda e:errs.append(str(e)))
            pg.route("**/fonts.g*/**",lambda r:r.abort()); pg.route("**/cdn.jsdelivr.net/**",lambda r:r.abort()); pg.route("**/*.tmdb.org/**",lambda r:r.abort())
            pg.goto("file:///home/claude/preview/index.html"); pg.wait_for_timeout(500)
            pg.evaluate(f"CineCatalog._api('/api/lists/DEMO2345/rooms/ABC123',{{method:'PUT',token:'m1.x',body:{{tmdb_id:100,people:1}}}});document.documentElement.dataset.theme='{th}';document.getElementById('codeIn').value='ABC123';__previewRoom('{kind}')")
            pg.wait_for_timeout(1200)
            d=pg.evaluate("""(()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]};
            const e=document.getElementById('empty');return {title:(document.querySelector('#roomMovie b')||{}).textContent,top:r('.top'),chip:r('#roomMovie'),screen:r('#screen'),info:r('#movieInfo'),poster:r('#movieInfo .poster'),emptyScroll:[e.scrollHeight,e.clientHeight],h2:getComputedStyle(document.getElementById('emptyTitle')).display,vw:innerWidth,docW:document.documentElement.scrollWidth}})()""")
            iss=[]
            if not d['title']: iss.append('sem título')
            if d['docW']>d['vw']: iss.append('overflow horizontal')
            if d['chip'] and d['chip'][2]>d['vw']: iss.append('chip fora')
            if d['info'] and d['screen'] and (d['info'][0]<d['screen'][0] or d['info'][2]>d['screen'][2]): iss.append('info fora X')
            if errs: iss.append(errs[0])
            print(th,kind,n,'OK' if not iss else iss, d['emptyScroll'], d['h2'], d['top'][3] if d['top'] else None, d['screen'])
            pg.close()
    b.close()
