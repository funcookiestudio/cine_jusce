/* Catálogo · "O que vamos curtir hoje?": tela para escolher o que passar ao criar a sala.
   Etapa 1: aba Filme (da lista escolhida ou da busca no TMDB). YouTube e Jogo chegam nas próximas etapas. */
(function () {
'use strict';
const CC = window.CineCat = window.CineCat || {};
const { h, say, icon, posterUrl, api, savedLists } = CC;

const MGENRES = [['28', 'Ação'], ['12', 'Aventura'], ['16', 'Animação'], ['35', 'Comédia'], ['80', 'Crime'], ['99', 'Documentário'], ['18', 'Drama'], ['10751', 'Família'], ['14', 'Fantasia'], ['27', 'Terror'], ['10749', 'Romance'], ['878', 'Ficção científica'], ['53', 'Suspense'], ['10752', 'Guerra']];
const GGENRES = [['action', 'Ação'], ['adventure', 'Aventura'], ['role-playing-games-rpg', 'RPG'], ['shooter', 'Tiro'], ['strategy', 'Estratégia'], ['puzzle', 'Quebra-cabeça'], ['racing', 'Corrida'], ['sports', 'Esportes'], ['simulation', 'Simulação'], ['indie', 'Indie'], ['platformer', 'Plataforma'], ['fighting', 'Luta'], ['family', 'Família'], ['arcade', 'Arcade']];
const YEARS = [['2026', '2026'], ['2025', '2025'], ['2024', '2024'], ['2020-2023', '2020–2023'], ['2010-2019', '2010–2019'], ['2000-2009', '2000–2009'], ['1980-1999', '1980–1999']];
const qs = o => Object.entries(o).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

/* Cache semanal das sugestões e vitrines (em alta, filtros, jogos): a consulta só se repete depois de 7 dias.
   Buscas por nome não entram. Se a rede falhar, usa a cópia antiga, mesmo vencida. */
const CACHE_KEY = 'cj-pick-cache', WEEK = 7 * 864e5, CACHE_MAX = 40;
function cacheRead() { try { const o = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } }
function cacheGet(k, stale) { const e = cacheRead()[k]; return e && (stale || Date.now() - e.t < WEEK) ? e.v : null; }
function cacheSet(k, v) {
  try {
    const o = cacheRead(); o[k] = { t: Date.now(), v };
    const ks = Object.keys(o); if (ks.length > CACHE_MAX) ks.sort((a, b) => o[a].t - o[b].t).slice(0, ks.length - CACHE_MAX).forEach(x => delete o[x]);
    localStorage.setItem(CACHE_KEY, JSON.stringify(o));
  } catch (_) { /* sem espaço ou bloqueado: segue sem cache */ }
}
async function cached(k, fetcher, filled) {
  const hit = cacheGet(k); if (hit) return hit;
  try { const v = await fetcher(); if (filled(v)) cacheSet(k, v); return v; }
  catch (e) { const old = cacheGet(k, true); if (old) return old; throw e; }
}
const nonEmpty = v => Array.isArray(v) ? v.length > 0 : !!(v && v.items && v.items.length);

function createPick({ startIn, fallback }) {
  let el = null, st = null, timer = 0, seq = 0;

  const close = () => { clearTimeout(timer); if (el) { el.remove(); el = null; } document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') { const p = el && el.querySelector('#pkPanel'); if (p && !p.classList.contains('hidden')) togglePanel(false); else close(); } };

  function togglePanel(open) {
    const p = el.querySelector('#pkPanel'), b = el.querySelector('#pkFilter');
    const on = open === undefined ? p.classList.contains('hidden') : open;
    p.classList.toggle('hidden', !on); b.setAttribute('aria-expanded', String(on));
  }

  async function open() {
    const lists = savedLists();
    if (!lists.length) { fallback(); return; }              // sem listas: abre a sala direto, como antes
    close();
    st = { lists, i: 0, data: null, tab: 'filme', q: '', results: null, sel: null, show: 'todo', sort: 'recent', busy: false, yt: null, gq: '', games: null, gsel: null, trend: null, sug: null, mg: '', my: '', disc: null, gg: '', gy: '', gs: 'pop' };
    el = h('div', { id: 'picker', class: 'pickov', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escolher o que assistir' });
    document.body.append(el);
    document.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', e => { const p = el.querySelector('#pkPanel'); if (p && !p.classList.contains('hidden') && !e.target.closest('#pkPanel,#pkFilter')) togglePanel(false); });
    draw();
    loadTrend();
    await loadList();
  }

  async function loadTrend() {
    try { st.trend = await cached('trend', () => api('/api/discover'), nonEmpty); } catch (_) { st.trend = []; }
    drawBody();
  }
  async function loadDisc() {
    const my = ++seq;
    st.disc = { loading: true }; drawBody();
    try { const f = qs({ genre: st.mg, year: st.my }); const r = await cached('disc:' + f, () => api('/api/discover?' + f), nonEmpty); if (my !== seq) return; st.disc = { list: r }; }
    catch (e) { if (my !== seq) return; st.disc = { list: [] }; say(e.message); }
    drawBody();
  }

  async function loadList() {
    const entry = st.lists[st.i];
    st.data = null; st.sel = null; drawBody(); drawFoot();
    try { st.data = await api('/api/lists/' + entry.code, { token: entry.token }); }
    catch (e) { st.data = { movies: [], me: { name: '' }, error: e.message }; say(e.message); }
    drawBody(); drawFoot();
    loadSuggest();
  }

  async function loadSuggest() {
    const entry = st.lists[st.i]; st.sug = null;
    // a cópia vale por 7 dias enquanto os últimos assistidos (a base das sugestões) forem os mesmos
    const sig = ((st.data && st.data.movies) || []).filter(m => m.watched).sort((a, b) => (b.watched_at || 0) - (a.watched_at || 0)).slice(0, 6).map(m => m.tmdb_id).join(',');
    try { const d = await cached('sug:' + entry.code + ':' + sig, () => api('/api/lists/' + entry.code + '/suggest', { token: entry.token }), nonEmpty); if (st.lists[st.i] === entry) st.sug = d; }
    catch (_) { st.sug = { basis: 0, items: [] }; }
    drawBody();
  }

  function draw() {
    const tab = (k, label, ic, on) => h('button', { class: 'pk-tab', type: 'button', role: 'tab', 'aria-selected': String(st.tab === k), disabled: !on,
      onclick: () => { if (on) { st.tab = k; st.q = ''; draw(); drawBody(); drawFoot(); if (k === 'jogo' && !st.games) runGames(''); } } }, icon(ic), h('span', {}, label), on ? null : h('em', {}, 'em breve'));
    const search = h('input', { type: 'search', placeholder: st.tab === 'yt' ? 'Cole o link do vídeo do YouTube…' : st.tab === 'jogo' ? 'Buscar um jogo…' : 'Buscar um filme…', 'aria-label': st.tab === 'yt' ? 'Link do vídeo' : st.tab === 'jogo' ? 'Buscar jogo' : 'Buscar filme', autocomplete: 'off', enterkeyhint: 'search', value: st.q });
    search.oninput = () => {
      if (st.tab === 'jogo') { const q = search.value.trim(); clearTimeout(timer); if (q.length === 1) return; timer = setTimeout(() => runGames(q), 350); return; }
      if (st.tab === 'yt') { if (/^https?:\/\//i.test(search.value.trim())) { clearTimeout(timer); timer = setTimeout(() => runYt(search.value.trim()), 300); } return; }
      st.q = search.value.trim(); clearTimeout(timer);
      if (st.q.length < 2) { st.results = null; moviesAgain(); return; }
      timer = setTimeout(runSearch, 350);
    };
    const fbtn = h('button', { class: 'ibtn', type: 'button', id: 'pkFilter', 'aria-label': 'Filtros', 'aria-expanded': 'false', 'aria-controls': 'pkPanel' }, icon('filter'), h('i', { class: 'pip' }));
    fbtn.onclick = () => togglePanel();
    const form = h('form', { class: 'cat-search', role: 'search' }, search, fbtn);
    form.onsubmit = e => { e.preventDefault(); if (st.tab === 'jogo') { const q = search.value.trim(); if (q.length < 2) { say('Digite pelo menos 2 letras.'); return; } search.blur(); runGames(q); return; } if (st.tab === 'yt') { search.blur(); runYt(search.value.trim()); return; } st.q = search.value.trim(); if (st.q.length < 2) { say('Digite pelo menos 2 letras.'); return; } search.blur(); runSearch(); };
    el.replaceChildren(h('div', { class: 'cat-wrap pick-wrap' },
      h('div', { class: 'cat-top' },
        h('button', { class: 'ibtn', type: 'button', onclick: close, 'aria-label': 'Voltar para o início', title: 'Voltar' }, icon('back')),
        h('div', { class: 'cat-title' }, h('h2', {}, 'O que vamos curtir hoje?'), h('div', { class: 'cat-meta' }, h('span', {}, 'Escolha e abra a sala'))),
        h('span')),
      h('div', { class: 'pk-tabs', role: 'tablist' }, tab('filme', 'Filme', 'film', true), tab('yt', 'YouTube', 'film', true), tab('jogo', 'Jogo', 'film', true)),
      h('div', { class: 'cat-tools' }, form, h('div', { class: 'fpanel hidden', id: 'pkPanel' })),
      h('div', { id: 'pkBody' }),
      h('p', { class: 'cat-foot' }, 'Dados e imagens de filmes: ',
        h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener' }, 'TMDB'), '. Dados dos jogos: ',
        h('a', { href: 'https://rawg.io', target: '_blank', rel: 'noopener' }, 'RAWG.io'), '.'),
      h('div', { class: 'pk-foot', id: 'pkFoot' })));
    drawPanel();
  }

  function drawPanel() {
    const group = (title, opts, get, set) => h('div', { class: 'fgroup' }, h('h4', {}, title),
      h('div', { class: 'fopts' }, opts.map(([k, label]) =>
        h('button', { class: 'chipf', type: 'button', 'aria-pressed': String(get() === k), onclick: () => { set(k); drawPanel(); } }, label))));
    const groups = [];
    if (st.tab === 'jogo') {
      groups.push(group('Gênero', [['', 'Todos'], ...GGENRES], () => st.gg, k => { st.gg = k; gamesAgain(); }));
      groups.push(group('Ano', [['', 'Todos'], ...YEARS], () => st.gy, k => { st.gy = k; gamesAgain(); }));
      groups.push(group('Ordenar', [['pop', 'Populares'], ['new', 'Lançamentos'], ['rate', 'Melhor nota']], () => st.gs, k => { st.gs = k; gamesAgain(); }));
    } else if (st.tab === 'filme') {
      if (st.lists.length > 1) groups.push(group('Lista', st.lists.map((l, i) => [String(i), l.name || l.code]), () => String(st.i), k => { st.i = +k; st.results = null; loadList(); }));
      groups.push(group('Mostrar', [['todo', 'Para ver'], ['all', 'Todos'], ['seen', 'Assistidos']], () => st.show, k => { st.show = k; drawBody(); }));
      groups.push(group('Ordenar', [['recent', 'Recentes'], ['votes', 'Mais votados']], () => st.sort, k => { st.sort = k; drawBody(); }));
      groups.push(group('Gênero', [['', 'Todos'], ...MGENRES], () => st.mg, k => { st.mg = k; moviesAgain(); }));
      groups.push(group('Ano', [['', 'Todos'], ...YEARS], () => st.my, k => { st.my = k; moviesAgain(); }));
    }
    el.querySelector('#pkPanel').replaceChildren(...groups);
    const on = st.tab === 'jogo' ? (st.gg || st.gy || st.gs !== 'pop') : (st.show !== 'todo' || st.sort !== 'recent' || st.i !== 0 || st.mg || st.my);
    el.querySelector('#pkFilter').classList.toggle('on', !!on);
  }
  const gamesAgain = () => runGames(el.querySelector('.cat-search input').value.trim());
  function moviesAgain() {
    if (st.q.length >= 2) runSearch(); else if (st.mg || st.my) loadDisc(); else { st.disc = null; drawBody(); }
  }

  async function runSearch() {
    const my = ++seq;
    el.querySelector('#pkBody').replaceChildren(h('div', { class: 'cat-empty' }, 'Buscando…'));
    try { const r = await api('/api/search?' + qs({ q: st.q, genre: st.mg, year: st.my })); if (my !== seq) return; st.results = r; }
    catch (e) { if (my !== seq) return; st.results = []; say(e.status === 503 ? 'A busca ainda não está configurada.' : e.message); }
    drawBody();
  }

  async function runGames(q) {
    const my = ++seq;
    st.games = { loading: true }; drawBody();
    try {
      const f = qs({ q, genre: st.gg, year: st.gy, sort: st.gs });
      const r = q ? await api('/api/games?' + f) : await cached('games:' + f, () => api('/api/games?' + f), nonEmpty);   // vitrine sem nome: cache semanal
      if (my !== seq) return; st.games = { list: r }; }
    catch (e) { if (my !== seq) return; st.games = { list: [] }; say(e.status === 503 ? 'A busca de jogos ainda não está configurada.' : e.message); }
    drawBody();
  }

  async function runYt(link) {
    if (!link) return;
    const my = ++seq;
    st.yt = { loading: true }; drawBody(); drawFoot();
    try { const d = await api('/api/yt?url=' + encodeURIComponent(link)); if (my !== seq) return; st.yt = { data: d }; }
    catch (e) { if (my !== seq) return; st.yt = { error: e.message }; }
    drawBody(); drawFoot();
  }

  const pickCard = (m, fromList) => {
    const on = st.sel && st.sel.tmdb_id === m.tmdb_id;
    return h('button', { class: 'mcard pk-card' + (on ? ' sel' : ''), type: 'button', 'aria-pressed': String(!!on),
      onclick: () => { st.sel = on ? null : { tmdb_id: m.tmdb_id, title: m.title, poster: m.poster, listed: fromList }; drawBody(); drawFoot(); } },
      h('div', { class: 'poster' },
        m.poster ? h('img', { src: posterUrl(m.poster), alt: '', loading: 'lazy' }) : h('div', { class: 'noimg' }, m.title),
        h('span', { class: 'pk-check', 'aria-hidden': 'true' }, '✓'),
        m.votes ? h('span', { class: 'badge vote' }, '★ ' + m.votes) : null),
      h('b', {}, m.title), h('small', {}, [m.year, m.note].filter(Boolean).join(' · ')));
  };

  function drawBody() {
    const body = el && el.querySelector('#pkBody'); if (!body) return;
    if (st.tab === 'jogo') {
      const g = st.games;
      const gq = el.querySelector('.cat-search input') ? el.querySelector('.cat-search input').value.trim() : '';
      const gtitle = gq ? 'Resultados' : (st.gg || st.gy ? 'Jogos' : 'Em alta nos últimos 12 meses');
      body.replaceChildren(!g ? h('div', { class: 'cat-empty' }, 'Carregando…')
        : g.loading ? h('div', { class: 'cat-empty' }, 'Buscando…')
        : !g.list.length ? h('div', { class: 'cat-empty' }, h('strong', {}, 'Nenhum jogo encontrado'), 'Tente outro nome ou outro filtro.')
        : h('div', {}, h('h3', { class: 'pk-h' }, gtitle), h('div', { class: 'cat-grid pk-games' }, g.list.map(j => {
            const on = st.gsel && st.gsel.id === j.id;
            return h('button', { class: 'mcard pk-card pk-game' + (on ? ' sel' : ''), type: 'button', 'aria-pressed': String(!!on),
              onclick: () => { st.gsel = on ? null : j; drawBody(); drawFoot(); } },
              h('div', { class: 'poster' }, j.cover ? h('img', { src: j.cover, alt: '', loading: 'lazy' }) : h('div', { class: 'noimg' }, j.title),
                h('span', { class: 'pk-check', 'aria-hidden': 'true' }, '✓')),
              h('b', {}, j.title), h('small', {}, [j.year, j.platforms].filter(Boolean).join(' · ')));
          }))));
      return;
    }
    if (st.tab === 'yt') {
      const y = st.yt;
      body.replaceChildren(!y ? h('div', { class: 'cat-empty' }, h('strong', {}, 'Cole um link do YouTube'), 'Abra o vídeo no YouTube, copie o link e cole no campo acima.')
        : y.loading ? h('div', { class: 'cat-empty' }, 'Buscando o vídeo…')
        : y.error ? h('div', { class: 'cat-empty' }, h('strong', {}, 'Não deu certo'), y.error)
        : h('div', { class: 'pk-yt' }, h('div', { class: 'pk-yt-thumb' }, h('img', { src: y.data.thumb, alt: '' }), h('span', { class: 'pk-check', 'aria-hidden': 'true' }, '✓')),
            h('b', {}, y.data.title), h('small', {}, y.data.author)));
      return;
    }
    if (st.results !== null) {
      body.replaceChildren(st.results.length
        ? h('div', { class: 'cat-grid' }, st.results.map(r => pickCard(r, !!(st.data && st.data.movies.some(m => m.tmdb_id === r.tmdb_id)))))
        : h('div', { class: 'cat-empty' }, h('strong', {}, 'Nenhum filme encontrado'), 'Tente outro nome.'));
      return;
    }
    const inListId = id => !!(st.data && st.data.movies.some(m => m.tmdb_id === id));
    if (st.mg || st.my) {
      const d = st.disc;
      const label = [(MGENRES.find(g => g[0] === st.mg) || [])[1], (YEARS.find(y => y[0] === st.my) || [])[1]].filter(Boolean).join(' · ');
      body.replaceChildren(!d || d.loading ? h('div', { class: 'cat-empty' }, 'Buscando…')
        : !d.list.length ? h('div', { class: 'cat-empty' }, h('strong', {}, 'Nenhum filme encontrado'), 'Tente outro filtro.')
        : h('div', {}, h('h3', { class: 'pk-h' }, 'Populares · ' + label), h('div', { class: 'cat-grid' }, d.list.map(r => pickCard(r, inListId(r.tmdb_id))))));
      if (!d) loadDisc();
      return;
    }
    if (!st.data) { body.replaceChildren(h('div', { class: 'cat-empty' }, 'Carregando a lista…')); return; }
    const list = st.data.movies.filter(m => st.show === 'all' || (st.show === 'seen') === !!m.watched);
    if (st.sort === 'votes') list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || b.added_at - a.added_at);
    const trend = (st.trend || []).slice(0, 12);
    const sug = st.sug ? st.sug.items.slice(0, 12) : [];
    const sugTitle = st.sug && st.sug.basis ? 'Sugestões para vocês' : 'Mais vistos';
    body.replaceChildren(...[
      sug.length ? h('div', {}, h('h3', { class: 'pk-h' }, sugTitle), st.sug.basis ? h('p', { class: 'pk-sub' }, 'Parecidos com o que vocês já assistiram; o que falta é completado com os mais vistos.') : null,
        h('div', { class: 'cat-grid' }, sug.map(r => pickCard({ ...r, note: r.because ? 'Parecido com ' + r.because : 'Mais visto' }, inListId(r.tmdb_id))))) : null,
      trend.length ? h('div', {}, h('h3', { class: 'pk-h' }, 'Em alta esta semana'), h('div', { class: 'cat-grid' }, trend.map(r => pickCard(r, inListId(r.tmdb_id))))) : null,
      h('h3', { class: 'pk-h' }, 'Da lista'),
      list.length ? h('div', { class: 'cat-grid' }, list.map(m => pickCard(m, true)))
        : h('div', { class: 'cat-empty' }, h('strong', {}, st.data.movies.length ? 'Nada por aqui' : 'A lista está vazia'),
            st.data.movies.length ? 'Nenhum filme nesse filtro.' : 'Escolha um filme em alta ou busque pelo nome.')].filter(Boolean));
  }

  function drawFoot() {
    const f = el && el.querySelector('#pkFoot'); if (!f) return;
    if (st.tab === 'jogo') {
      const j = st.gsel;
      f.replaceChildren(h('div', { class: 'pk-chosen' }, j ? h('span', {}, 'Escolhido: ', h('b', {}, j.title)) : h('span', {}, 'Nada escolhido ainda')),
        h('button', { class: 'cbtn lamp', type: 'button', disabled: !j || !st.data, onclick: () => launchExtra('game', j.title, j.cover) }, j ? 'Abrir sala com este jogo' : 'Escolha um jogo'),
        h('button', { class: 'pk-skip', type: 'button', onclick: () => { close(); fallback(); } }, 'Abrir sala sem escolher'));
      return;
    }
    const s = st.tab === 'yt' ? (st.yt && st.yt.data ? { title: st.yt.data.title } : null) : st.sel;
    if (st.tab === 'yt') {
      f.replaceChildren(h('div', { class: 'pk-chosen' }, s ? h('span', {}, 'Escolhido: ', h('b', {}, s.title)) : h('span', {}, 'Nada escolhido ainda')),
        h('button', { class: 'cbtn lamp', type: 'button', disabled: !s || !st.data, onclick: () => launchExtra('yt', st.yt.data.title, st.yt.data.thumb) }, s ? 'Abrir sala com este vídeo' : 'Cole um link'),
        h('button', { class: 'pk-skip', type: 'button', onclick: () => { close(); fallback(); } }, 'Abrir sala sem escolher'));
      return;
    }
    const go = h('button', { class: 'cbtn lamp', type: 'button', disabled: !s || st.busy || !st.data, onclick: () => launch(s) }, s ? 'Abrir sala com este filme' : 'Escolha um filme');
    const skip = h('button', { class: 'pk-skip', type: 'button', onclick: () => { close(); fallback(); } }, 'Abrir sala sem escolher');
    f.replaceChildren(h('div', { class: 'pk-chosen' }, s ? h('span', {}, 'Escolhido: ', h('b', {}, s.title)) : h('span', {}, 'Nada escolhido ainda')), go, skip);
  }

  function launchExtra(kind, title, cover) {
    const entry = st.lists[st.i], me = st.data && st.data.me;
    close();
    startIn(entry, me && me.name, 0, { kind, title, cover });
  }

  async function launch(s) {
    if (!s || st.busy) return;
    const entry = st.lists[st.i];
    st.busy = true; drawFoot();
    if (!s.listed) {                                         // filme da busca: entra na lista antes, porque a sala nasce de um filme da lista
      try { await api('/api/lists/' + entry.code + '/movies', { method: 'POST', body: { tmdb_id: s.tmdb_id }, token: entry.token }); }
      catch (e) { st.busy = false; drawFoot(); say(e.message); return; }
    }
    const me = st.data && st.data.me;
    close();
    startIn(entry, me && me.name, s.tmdb_id);
  }

  return { open, close };
}

Object.assign(CC, { createPick });
})();
