"""B11: painel Gerenciar (dono). Membros criados por API; remoção/bloqueio feitos pela INTERFACE. Requer wrangler dev local."""
import json,os,random,sys
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787'; IP='10.%d.%d.%d'%tuple(random.randint(1,254) for _ in range(3))
R=[]
def rec(i,n,ok,note=''): R.append((i,n,'APROVADO' if ok else 'FALHOU',note)); print(('APROVADO ' if ok else 'FALHOU   '),i,n,note)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':800})
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    def rt(r):
        u=r.request.url
        if u.startswith(BASE): return r.continue_(headers={**r.request.headers,'cf-connecting-ip':IP}) if '/api/' in u else r.continue_()
        r.abort()
    pg.route('**/*',rt); pg.on('dialog',lambda d: d.accept())
    pg.goto(BASE); pg.wait_for_selector('#listsTicket')
    pg.evaluate("document.getElementById('flip')&&0"); pg.wait_for_timeout(3800)
    pg.get_by_role('button',name='Criar lista').click()
    pg.fill('input[name=name]','Lista B11'); pg.fill('input[name=member_name]','Dona')
    pg.locator('.cbox').get_by_role('button',name='Criar',exact=True).click(); pg.wait_for_selector('#catalog:not(.hidden) .cat-name h2')
    code=pg.url.split('lista=')[1][:8]; L=json.loads(pg.evaluate("localStorage.getItem('cine-listas')"))[0]
    H={'Authorization':'Bearer '+L['token'],'Origin':BASE,'cf-connecting-ip':IP,'content-type':'application/json'}
    def owner(m,path,bd=None):
        r=pg.request.fetch(BASE+path,method=m,headers=H,data=json.dumps(bd) if bd is not None else None); return r.status,(r.json() if r.body() else None)
    def open_panel():
        pg.reload(); pg.wait_for_selector('#catalog:not(.hidden)'); pg.wait_for_timeout(500)
        pg.click('[aria-label="Gerenciar a lista"]'); pg.wait_for_selector('.manage')
    # lista vazia
    open_panel(); t=pg.inner_text('.manage')
    rec('M1','Lista vazia: mensagem e nenhum botão',('Ninguém além de você' in t) and pg.locator('.manage .mrow').count()==0 and '[object' not in t)
    rec('M2','Painel traz título, "só por convite" e Fechar','Gerenciar lista' in t and 'Só entra quem tiver convite' in t and pg.locator('.manage .actions button').count()==1)
    pg.keyboard.press('Escape')
    # 3 membros via API
    names=['Ana','Beto','Caio']
    for i,n in enumerate(names):
        s,inv=owner('POST',f'/api/lists/{code}/invites',{}); assert s in(200,201),s
        r=pg.request.fetch(BASE+f'/api/lists/{code}/join',method='POST',headers={'Origin':BASE,'cf-connecting-ip':IP,'content-type':'application/json','X-Device':('%032x'%random.getrandbits(128))},data=json.dumps({'name':n,'invite':inv['invite']}))
        assert r.status==201,r.status
    open_panel(); t=pg.inner_text('.manage'); rows=pg.locator('.manage .mrow')
    rec('M3','Vários participantes: 3 linhas com nomes',rows.count()==3 and all(n in t for n in names) and '[object' not in t,t.replace('\n',' | ')[:90])
    rec('M4','Dono (Dona) não aparece como removível','Dona' not in t)
    rec('M5','Cada linha tem Remover e Bloquear',all(rows.nth(i).locator('button').count()==2 for i in range(3)) and pg.locator('.manage .mrow button:text("Remover")').count()==3 and pg.locator('.manage .mrow button:text("Bloquear")').count()==3)
    # remover Ana pela UI
    pg.locator('.manage .mrow',has_text='Ana').get_by_role('button',name='Remover').click(); pg.wait_for_timeout(800)
    t=pg.inner_text('.manage'); s,g=owner('GET',f'/api/lists/{code}'); sv=[m['name'] for m in g['members']]
    rec('M6','Remover (UI): linha some e servidor concorda','Ana' not in t and pg.locator('.manage .mrow').count()==2 and 'Ana' not in sv,str(sv))
    # bloquear Beto pela UI
    pg.locator('.manage .mrow',has_text='Beto').get_by_role('button',name='Bloquear').click(); pg.wait_for_timeout(800)
    t=pg.inner_text('.manage'); s,g=owner('GET',f'/api/lists/{code}'); sv=[m['name'] for m in g['members']]
    rec('M7','Bloquear (UI): linha some e servidor concorda','Beto' not in t and pg.locator('.manage .mrow').count()==1 and 'Beto' not in sv,str(sv))
    # contador/cabeçalho atualizado
    rec('M8','Cabeçalho atualizado após operações (sem Ana/Beto)','Ana' not in pg.inner_text('#catalog') and 'Beto' not in pg.inner_text('#catalog'))
    # último membro: volta à mensagem de vazio
    pg.locator('.manage .mrow',has_text='Caio').get_by_role('button',name='Remover').click(); pg.wait_for_timeout(800)
    rec('M9','Removendo o último: volta a "Ninguém além de você"','Ninguém além de você' in pg.inner_text('.manage') and pg.locator('.manage .mrow').count()==0)
    # só por convite continua funcionando
    cb=pg.locator('.manage input[type=checkbox]'); cb.check(); pg.wait_for_timeout(600)
    s,g=owner('GET',f'/api/lists/{code}'); rec('M10','Caixa "só por convite" grava no servidor',bool(g.get('require_invite')))
    rec('M11','Nenhum erro de JavaScript',not errs,str(errs[:1]))
    b.close()
json.dump([dict(id=a,teste=n,status=s,nota=o) for a,n,s,o in R],open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'results_b11.json'),'w'),ensure_ascii=False,indent=1)
print('TOTAL',sum(1 for r in R if r[2]=='APROVADO'),'/',len(R)); sys.exit(0 if all(r[2]=='APROVADO' for r in R) else 1)
