"""Modo cinema da sala: esconde a barra superior, mostra o botao para voltar e lembra a escolha. Sem capturas de tela."""
import json, os, mimetypes, sys
from playwright.sync_api import sync_playwright

ROOT = '/home/claude/cine_jusce'
B = 'http://localhost:8790'
FAKE = open(ROOT + '/ENGINEERING/TESTS/baseline/fake_peer.js').read()
res, errs = [], []


def handler(route):
    u = route.request.url
    if '/api/' in u:
        return route.fulfill(status=200, content_type='application/json', body='{}', headers={'access-control-allow-origin': '*'})
    if not u.startswith(B):
        return route.abort()
    p = u[len(B):].split('?')[0]
    p = '/index.html' if p in ('', '/') else p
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
    for name, vp in (('computador', {'width': 1280, 'height': 720}), ('celular', {'width': 390, 'height': 844})):
        c = b.new_context(viewport=vp)
        c.add_init_script(FAKE)
        c.route('**/*', handler)
        pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)[:120]))
        pg.goto(B + '/')
        pg.wait_for_selector('#btnCinema', state='attached')
        pg.wait_for_timeout(800)
        pg.evaluate("document.querySelector('#home')&&document.querySelector('#home').classList.add('hidden');document.querySelector('#room').classList.remove('hidden')")
        top = lambda: pg.evaluate("getComputedStyle(document.querySelector('#room .top')).display")
        back = lambda: pg.evaluate("getComputedStyle(document.querySelector('#cinemaBack')).display")
        chk(f'{name}: barra visível e botão de voltar escondido no início', top() != 'none' and back() == 'none')
        pg.click('#btnCinema')
        chk(f'{name}: cinema esconde a barra superior', top() == 'none' and back() != 'none' and pg.get_attribute('#btnCinema', 'aria-pressed') == 'true')
        h = pg.evaluate("document.querySelector('#screen').getBoundingClientRect().top")
        chk(f'{name}: a tela do filme sobe para o topo', h < 5, h)
        pg.reload()
        pg.wait_for_selector('#btnCinema', state='attached')
        pg.wait_for_timeout(800)
        pg.evaluate("document.querySelector('#home')&&document.querySelector('#home').classList.add('hidden');document.querySelector('#room').classList.remove('hidden')")
        chk(f'{name}: a escolha é lembrada ao recarregar', top() == 'none')
        pg.click('#cinemaBack')
        chk(f'{name}: botão do topo traz a barra de volta', top() != 'none' and back() == 'none')
        c.close()
    chk('sem erros de JS', not errs, errs)
    b.close()

bad = [n for n, o in res if not o]
print({'APROVADO': len(res) - len(bad), 'FALHOU': len(bad)})
sys.exit(1 if bad else 0)
