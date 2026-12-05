/* Catálogo · "O que vamos curtir hoje?": tela para escolher o que passar ao criar a sala.
   Etapa 1: aba Filme (da lista escolhida ou da busca no TMDB). YouTube e Jogo chegam nas próximas etapas. */
(function () {
'use strict';
const CC = window.CineCat = window.CineCat || {};
const { h, say, icon, posterUrl, api, savedLists } = CC;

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
    st = { lists, i: 0, data: null, tab: 'filme', q: '', results: null, sel: null, show: 'todo', sort: 'recent', busy: false, yt: null, gq: '', games: null, gsel: null };
    el = h('div', { id: 'picker', class: 'pickov', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escolher o que assistir' });
    document.body.append(el);
    document.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', e => { const p = el.querySelector('#pkPanel'); if (p && !p.classList.contains('hidden') && !e.target.closest('#pkPanel,#pkFilter')) togglePanel(false); });
    draw();
    await loadList();
  }

  async function loadList() {
    const entry = st.lists[st.i];
    st.data = null; st.sel = null; drawBody(); drawFoot();
    try { st.data = await api('/api/lists/' + entry.code, { token: entry.token }); }
    catch (e) { st.data = { movies: [], me: { name: '' }, error: e.message }; say(e.message); }
    drawBody(); drawFoot();
  }

  function draw() {
    const tab = (k, label, ic, on) => h('button', { class: 'pk-tab', type: 'button', role: 'tab', 'aria-selected': String(st.tab === k), disabled: !on,
      onclick: () => { if (on) { st.tab = k; draw(); drawBody(); drawFoot(); } } }, icon(ic), h('span', {}, label), on ? null : h('em', {}, 'em breve'));
    const search = h('input', { type: 'search', placeholder: st.tab === 'yt' ? 'Cole o link do vídeo do YouTube…' : st.tab === 'jogo' ? 'Buscar um jogo…' : 'Buscar um filme…', 'aria-label': st.tab === 'yt' ? 'Link do vídeo' : st.tab === 'jogo' ? 'Buscar jogo' : 'Buscar filme', autocomplete: 'off', enterkeyhint: 'search', value: st.q });
    search.oninput = () => {
      if (st.tab === 'jogo') { const q = search.value.trim(); clearTimeout(timer); if (q.length < 2) { st.games = null; drawBody(); return; } timer = setTimeout(() => runGames(q), 350); return; }
      if (st.tab === 'yt') { if (/^https?:\/\//i.test(search.value.trim())) { clearTimeout(timer); timer = setTimeout(() => runYt(search.value.trim()), 300); } return; }
      st.q = search.value.trim(); clearTimeout(timer);
      if (st.q.length < 2) { st.results = null; drawBody(); return; }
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
        h('button', { class: 'chipf', type: 'button', 'aria-pressed': String(get() === k), onclick: () => { set(k); drawPanel(); drawBody(); } }, label))));
    const groups = [];
    if (st.lists.length > 1) groups.push(group('Lista', st.lists.map((l, i) => [String(i), l.name || l.code]), () => String(st.i), k => { st.i = +k; st.results = null; loadList(); }));
    groups.push(group('Mostrar', [['todo', 'Para ver'], ['all', 'Todos'], ['seen', 'Assistidos']], () => st.show, k => { st.show = k; }));
    groups.push(group('Ordenar', [['recent', 'Recentes'], ['votes', 'Mais votados']], () => st.sort, k => { st.sort = k; }));
    el.querySelector('#pkPanel').replaceChildren(...groups);
    el.querySelector('#pkFilter').classList.toggle('on', st.show !== 'todo' || st.sort !== 'recent' || st.i !== 0);
  }

  async function runSearch() {
    const my = ++seq;
    el.querySelector('#pkBody').replaceChildren(h('div', { class: 'cat-empty' }, 'Buscando…'));
    try { const r = await api('/api/search?q=' + encodeURIComponent(st.q)); if (my !== seq) return; st.results = r; }
    catch (e) { if (my !== seq) return; st.results = []; say(e.status === 503 ? 'A busca ainda não está configurada.' : e.message); }
    drawBody();
  }

  async function runGames(q) {
    const my = ++seq;
    st.games = { loading: true }; drawBody();
    try { const r = await api('/api/games?q=' + encodeURIComponent(q)); if (my !== seq) return; st.games = { list: r }; }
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
      h('b', {}, m.title), h('small', {}, m.year || ''));
  };

  function drawBody() {
    const body = el && el.querySelector('#pkBody'); if (!body) return;
    if (st.tab === 'jogo') {
      const g = st.games;
      body.replaceChildren(!g ? h('div', { class: 'cat-empty' }, h('strong', {}, 'Busque um jogo'), 'Digite o nome no campo acima.')
        : g.loading ? h('div', { class: 'cat-empty' }, 'Buscando…')
        : !g.list.length ? h('div', { class: 'cat-empty' }, h('strong', {}, 'Nenhum jogo encontrado'), 'Tente outro nome.')
        : h('div', { class: 'cat-grid pk-games' }, g.list.map(j => {
            const on = st.gsel && st.gsel.id === j.id;
            return h('button', { class: 'mcard pk-card pk-game' + (on ? ' sel' : ''), type: 'button', 'aria-pressed': String(!!on),
              onclick: () => { st.gsel = on ? null : j; drawBody(); drawFoot(); } },
              h('div', { class: 'poster' }, j.cover ? h('img', { src: j.cover, alt: '', loading: 'lazy' }) : h('div', { class: 'noimg' }, j.title),
                h('span', { class: 'pk-check', 'aria-hidden': 'true' }, '✓')),
              h('b', {}, j.title), h('small', {}, [j.year, j.platforms].filter(Boolean).join(' · ')));
          })));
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
    if (!st.data) { body.replaceChildren(h('div', { class: 'cat-empty' }, 'Carregando a lista…')); return; }
    const list = st.data.movies.filter(m => st.show === 'all' || (st.show === 'seen') === !!m.watched);
    if (st.sort === 'votes') list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || b.added_at - a.added_at);
    body.replaceChildren(list.length ? h('div', { class: 'cat-grid' }, list.map(m => pickCard(m, true)))
      : h('div', { class: 'cat-empty' }, h('strong', {}, st.data.movies.length ? 'Nada por aqui' : 'A lista está vazia'),
          st.data.movies.length ? 'Nenhum filme nesse filtro.' : 'Busque um filme acima para escolher.'));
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
