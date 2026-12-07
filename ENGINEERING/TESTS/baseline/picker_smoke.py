"""Tela 'O que vamos curtir hoje?': abas, em alta, filtros (genero/ano), selecao e abertura da sala.
API simulada por interceptacao (nao precisa de servidor); sem capturas de tela."""
import json, os, mimetypes, sys
from playwright.sync_api import sync_playwright

ROOT = '/home/claude/cine_jusce'
B = 'http://localhost:8790'
FAKE = open(ROOT + '/ENGINEERING/TESTS/baseline/fake_peer.js').read()
CORS = {'access-control-allow-origin': '*'}
GIF = b'GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;'
calls, puts, errs, res = [], [], [], []


def M(i, t, y='2024'):
    return {'tmdb_id': i, 'title': t, 'year': y, 'poster': None, 'overview': ''}


def api(route):
    r = route.request
    p = r.url.split('/api/')[1]
    calls.append(r.method + ' ' + p)

    def ok(b):
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(b), headers=CORS)
    if p.startswith('discover'):
        return ok([M(100, 'Em Alta A'), M(101, 'Em Alta B')] if '?' not in p else [M(200, 'Filtrado')])
    if p.startswith('search'):
        return ok([M(300, 'Busca X')])
    if p.startswith('games'):
        return ok([{'id': 7, 'title': 'Jogo Teste', 'year': '2024', 'cover': 'https://media.rawg.io/a.jpg', 'platforms': 'PC'}])
    if p.startswith('yt'):
        return ok({'id': 'dQw4w9WgXcQ', 'title': 'Video T', 'author': 'Canal', 'thumb': 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'})
    if p.startswith('lists/ABCDEFGH/suggest'):
        return ok({'basis': 2, 'items': [dict(M(400, 'Sug A'), because='Da Lista'), dict(M(401, 'Sug B'), because=None)]})
    if p.startswith('lists/ABCDEFGH') and r.method == 'GET':
        return ok({'code': 'ABCDEFGH', 'name': 'L', 'me': {'id': 'm1', 'name': 'Ana'}, 'members': [], 'rooms': [],
                   'movies': [{'tmdb_id': 1, 'title': 'Da Lista', 'year': '2020', 'poster': None, 'added_at': 1, 'votes': 0, 'watched': 0}]})
    if '/rooms/' in p:
        puts.append(json.loads(r.post_data or '{}'))
        return ok({'ok': True})
    return ok({})


def handler(route):
    u = route.request.url
    if '/api/' in u:
        return api(route)
    if u.startswith('https://media.rawg.io') or u.startswith('https://i.ytimg.com'):
        return route.fulfill(status=200, content_type='image/gif', body=GIF)
    if not u.startswith(B):
        return route.abort()
    p = u[len(B):].split('?')[0]
    if p in ('', '/'):
        p = '/index.html'
    if p == '/sw.js':
        return route.fulfill(status=404, body='')
    f = ROOT + p
    if os.path.isfile(f):
        return route.fulfill(status=200, content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream', body=open(f, 'rb').read())
    return route.fulfill(status=404, body='')


def chk(n, c, d=''):
    res.append((n, bool(c)))
    print(('OK   ' if c else 'FALHOU ') + n, d if not c else '')


with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={'width': 390, 'height': 844})
    c.add_init_script(FAKE)
    c.route('**/*', handler)
    pg = c.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)[:120]))
    pg.goto(B + '/')
    pg.wait_for_selector('#btnHost', state='attached')
    pg.evaluate("""()=>{localStorage.setItem('sessao-nome','Ana');
      const k=['cine-listas','cj-listas','cine-lists'];
      for(const x of Object.keys(localStorage)) if(/list/i.test(x)) k.unshift(x);
      localStorage.setItem(k[0],JSON.stringify([{code:'ABCDEFGH',name:'L',token:'t'.repeat(20)}]));}""")
    pg.reload()
    pg.wait_for_selector('#btnHost', state='attached')
    pg.wait_for_timeout(3800)
    pg.evaluate("document.querySelector('#btnHost').click()")
    pg.wait_for_selector('#picker .pk-tabs')
    pg.wait_for_selector('#picker .pk-card')
    pg.wait_for_timeout(300)
    txt = lambda: pg.inner_text('#pkBody')
    chk('P1 abre a tela com 3 abas', pg.locator('#picker .pk-tab').count() == 3 and 'O que vamos curtir' in pg.inner_text('#picker'))
    chk('P2 filme: Em alta e Da lista', all(x in txt() for x in ('Em alta esta semana', 'Em Alta A', 'Da lista', 'Da Lista')))
    chk('P2b sugestões: parecido com o assistido e completado com mais vistos', all(x in txt() for x in ('Sugestões para vocês', 'Sug A', 'Parecido com Da Lista', 'Sug B', 'Mais visto')), txt()[:200])
    chk('P3 funil escondido', pg.locator('#pkPanel.hidden').count() == 1)
    pg.click('#pkFilter')
    chk('P4 grupos Genero e Ano no funil', all(x in pg.inner_text('#pkPanel').lower() for x in ('gênero', 'ano', 'comédia', '2024')))
    pg.click('#pkPanel .chipf:text-is("Comédia")')
    pg.wait_for_timeout(300)
    pg.click('#pkPanel .chipf:text-is("2024")')
    pg.wait_for_timeout(500)
    chk('P5 genero+ano chama /api/discover', any('discover?genre=35&year=2024' in x for x in calls), [x for x in calls if 'discover' in x])
    chk('P6 lista filtrada aparece', pg.locator('#pkBody .pk-h:has-text("Populares")').count() == 1 and 'Filtrado' in txt())
    pg.fill('.cat-search input', 'vingadores')
    pg.wait_for_timeout(700)
    chk('P7 busca por nome leva os filtros', any(x.startswith('GET search?') and 'q=vingadores' in x and 'genre=35' in x for x in calls), [x for x in calls if 'search' in x])
    pg.click('#picker h2')
    pg.click('#pkBody .pk-card')
    pg.wait_for_timeout(100)
    chk('P8 selecionar libera o botao', pg.locator('#pkFoot .cbtn:not([disabled])').count() == 1 and 'Busca X' in pg.inner_text('#pkFoot'), pg.inner_text('#pkFoot'))
    pg.click('#picker .pk-tab:has-text("Jogo")')
    pg.wait_for_selector('#pkBody .pk-game')
    chk('P9 jogo: vitrine em alta sem digitar', pg.locator('#pkBody .pk-h:has-text("Em alta")').count() == 1 and any(x.startswith('GET games') for x in calls))
    pg.click('#pkFilter')
    chk('P10 funil de jogos', all(x in pg.inner_text('#pkPanel').lower() for x in ('gênero', 'ano', 'ordenar', 'rpg', 'lançamentos')))
    pg.click('#pkPanel .chipf:text-is("RPG")')
    pg.wait_for_timeout(500)
    chk('P11 filtro de jogo vai para a API', any('games?genre=role-playing-games-rpg' in x for x in calls), [x for x in calls if 'games' in x][-2:])
    pg.click('#picker h2')
    pg.click('#pkBody .pk-game')
    pg.wait_for_timeout(100)
    chk('P12 jogo escolhido e credito RAWG', pg.locator('#pkFoot .cbtn:not([disabled])').count() == 1 and 'RAWG.io' in pg.inner_text('#picker'))
    pg.click('#pkFoot .cbtn')
    pg.wait_for_timeout(2500)
    chk('P13 abre a sala (a tela some)', pg.locator('#picker').count() == 0)
    chk('P14 sala com kind=game, titulo e capa', any(x.get('kind') == 'game' and x.get('title') == 'Jogo Teste' and (x.get('cover') or '').startswith('https://media.rawg.io') for x in puts), puts[:2])
    # cache semanal: reabrir a tela não repete as consultas de sugestões, em alta e vitrine de jogos
    pg.wait_for_timeout(600)
    pg.evaluate("document.querySelector('#btnHost')&&1")
    cnt = lambda: (sum(1 for x in calls if x == 'GET discover'), sum(1 for x in calls if 'suggest' in x), sum(1 for x in calls if x.startswith('GET games') and 'q=' not in x))
    pg.goto(B + '/')
    pg.wait_for_selector('#btnHost', state='attached')
    pg.wait_for_timeout(3800)
    a = cnt()
    pg.evaluate("document.querySelector('#btnHost').click()")
    pg.wait_for_selector('#picker .pk-card')
    pg.wait_for_timeout(600)
    pg.click('#picker .pk-tab:has-text("Jogo")')
    pg.wait_for_selector('#pkBody .pk-game')
    chk('P16 reabrir usa o cache (sem novas consultas)', cnt() == a, (a, cnt()))
    pg.evaluate("()=>{const o=JSON.parse(localStorage.getItem('cj-pick-cache')); for(const k in o) o[k].t-=8*864e5; localStorage.setItem('cj-pick-cache',JSON.stringify(o));}")
    pg.goto(B + '/')
    pg.wait_for_selector('#btnHost', state='attached')
    pg.wait_for_timeout(3800)
    pg.evaluate("document.querySelector('#btnHost').click()")
    pg.wait_for_selector('#picker .pk-card')
    pg.wait_for_timeout(600)
    pg.click('#picker .pk-tab:has-text("Jogo")')
    pg.wait_for_selector('#pkBody .pk-game')
    b2 = cnt()
    chk('P17 com 8 dias de idade o cache vence e refaz', all(y > x for x, y in zip(a, b2)), (a, b2))
    chk('P15 sem erros de JS', not errs, errs)
    b.close()

bad = [n for n, o in res if not o]
print({'APROVADO': len(res) - len(bad), 'FALHOU': len(bad)})
sys.exit(1 if bad else 0)
