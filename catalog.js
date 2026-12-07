/* Catálogo de filmes do grupo (Cine Jusce).
   Fala com o Worker em /api/* (veja worker.js). Tudo que vem de fora (TMDB, nomes
   digitados) entra na tela só como texto (textContent), nunca como HTML. */
(function () {
'use strict';

const { h, $id, say, icon, posterUrl, dateTxt, runtimeTxt, openModal, askForm, roomLabel, trailerPlayer, trailerRow } = CineCat;
const { API, ls, lsSet, savedName, savedLists, saveList, forgetList, api, setToken } = CineCat;
const { showBrand, setupFlip, setupDeck } = CineCat;



/* ---------- entrada: três cartões (Em cartaz · Bilheteria · Listas) ---------- */
let home = { loaded: false, lists: [], rooms: [] };   // lists: [{ entry, rooms, me }]
let homeTimer = 0, backList = '';

function renderPanels() {
  const saved = savedLists();
  const n = home.rooms.length;
  // Em cartaz: salas abertas de todas as suas listas
  let live;
  if (!saved.length) live = h('p', {}, 'Entre numa lista para ver aqui as salas abertas pelos amigos.');
  else if (!home.loaded) live = h('p', {}, 'Procurando sessões…');
  else if (!n) live = h('p', {}, 'Nenhuma sessão agora. Crie uma pela capa de um filme.');
  else live = h('div', { class: 'pgrid' }, home.rooms.map(({ r, entry, me }) => {
    const mine = r.host_id === me;
    const people = r.people + (r.people === 1 ? ' pessoa' : ' pessoas');
    return h('button', { class: 'pcard', disabled: mine, onclick: () => joinLive(r, entry),
        'aria-label': (mine ? 'Sua sala: ' : 'Entrar na sala ') + roomLabel(r) + ', ' + r.title + ', ' + people },
      h('span', { class: 'frame' },
        r.poster ? h('img', { src: posterUrl(r.poster, 'w342'), alt: '', loading: 'lazy' }) : h('span', { class: 'noposter' }, r.title),
        h('span', { class: 'tag' }, '● AO VIVO'),
        h('span', { class: 'ppl', title: people }, icon('people'), String(r.people)),
        h('span', { class: 'go' }, mine ? 'Sua sala' : 'Entrar')),
      h('b', {}, roomLabel(r)),
      h('small', {}, [r.title, r.host_name || 'alguém', home.lists.length > 1 ? entry.name : ''].filter(Boolean).join(' · ')));
  }));
  const booth = () => h('button', { class: 'boothbtn', type: 'button', 'aria-label': 'Ir para a Bilheteria', title: 'Ingressos' }, icon('booth'));
  $id('liveTicket').replaceChildren(
    booth(),
    h('span', { class: 'ad' }, 'AO VIVO AGORA'),
    h('h2', {}, 'Em cartaz', n ? h('span', { class: 'count', 'aria-label': n + (n === 1 ? ' sala aberta' : ' salas abertas') }, '● ' + n) : null),
    live);
  // Listas: as listas dos seus grupos
  $id('listsTicket').replaceChildren(
    booth(),
    h('span', { class: 'ad' }, 'CATÁLOGO · DO GRUPO'),
    h('h2', {}, 'Listas'),
    saved.length
      ? h('div', { class: 'lrows' }, saved.map(s => {
          const info = home.lists.find(x => x.entry.code === s.code);
          const k = info ? info.rooms.length : 0;
          return h('button', { class: 'btn lbtn', onclick: () => openSaved(s) },
            h('span', {}, s.name), h('small', { class: k ? 'live-now' : '' }, k ? '● ' + k : '›'));
        }))
      : h('p', {}, 'Você ainda não está em nenhuma lista. Crie uma ou entre com um código.'),
    // criar e entrar em lista ficam aqui, no painel das listas
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: createListFlow }, 'Criar lista'),
      h('button', { class: 'btn ghost', onclick: () => joinCodeFlow() }, 'Tenho um código')));
}

async function loadHome() {
  const saved = savedLists().slice(0, 8);
  const res = await Promise.all(saved.map(async s => {
    try { const d = await api('/api/lists/' + s.code, { token: s.token }); return { entry: s, me: d.me.id, rooms: d.rooms }; }
    catch (e) { if (e.status === 401 || e.status === 404) forgetList(s.code); return null; }
  }));
  home.lists = res.filter(Boolean);
  home.rooms = home.lists.flatMap(l => l.rooms.map(r => ({ r, entry: l.entry, me: l.me })));
  home.loaded = true;
  renderPanels();
}

function renderHome() {
  renderPanels();
  loadHome();
  clearInterval(homeTimer);
  homeTimer = setInterval(() => {
    const cat = $id('catalog'), room = $id('room');
    if (document.hidden || (cat && !cat.classList.contains('hidden')) || (room && !room.classList.contains('hidden'))) return;
    loadHome();
  }, 20000);
}

// Entrar numa sala aberta direto da tela inicial
function joinLive(r, entry) {
  if (typeof enter !== 'function' || (typeof role !== 'undefined' && role)) return;
  ctx = null; backList = entry.code;
  $id('codeIn').value = r.room_code;
  enter('guest');
}

// Verificação anti-robô (Cloudflare Turnstile): só aparece se o servidor tiver a chave configurada
let tsKey;
async function turnstileKey() {
  if (tsKey !== undefined) return tsKey;
  try { tsKey = (await api('/api/config', { auth: false })).turnstile_site_key || null; } catch (_) { tsKey = null; }
  return tsKey;
}
function loadTurnstile() {
  return new Promise(res => {
    if (window.turnstile) return res();
    const sc = h('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: '' });
    sc.onload = () => res(); sc.onerror = () => res();
    document.head.append(sc);
  });
}

async function createListFlow() {
  let created;
  const key = await turnstileKey();
  let tsToken = '', tsBox = null;
  if (key) { await loadTurnstile(); tsBox = h('div', { class: 'ts-box' }); }
  await askForm({
    title: 'Criar lista', text: 'Dê um nome para o grupo. Depois é só mandar o link para os amigos.',
    fields: [
      { name: 'name', label: 'Nome da lista', placeholder: 'Turma do Juscelino', max: 40 },
      { name: 'member_name', label: 'Seu nome', value: savedName(), max: 24 },
    ],
    submit: 'Criar',
    extra: tsBox,
    afterOpen: () => { if (tsBox && window.turnstile) window.turnstile.render(tsBox, { sitekey: key, callback: t => { tsToken = t; }, 'expired-callback': () => { tsToken = ''; } }); },
    onSubmit: async v => {
      if (key && !tsToken) throw new Error('Confirme que você não é um robô.');
      created = await api('/api/lists', { method: 'POST', auth: false, body: { ...v, turnstile: tsToken } });
    },
  });
  if (created) afterJoin(created);
}

async function joinCodeFlow(prefillCode, invite) {
  const code = typeof prefillCode === 'string' ? prefillCode : '';
  invite = typeof invite === 'string' ? invite : '';
  let joined;
  let preview = null;
  if (code) { try { preview = await api('/api/lists/' + code + '/preview' + (invite ? '?invite=' + encodeURIComponent(invite) : ''), { auth: false }); } catch (e) { say(e.message); return; } }
  if (preview && preview.invite_required && !preview.invite_ok) {
    say(invite ? 'Esse convite já foi usado ou venceu. Peça um novo ao dono da lista.' : 'Essa lista é só por convite. Peça o link ao dono da lista.');
    return;
  }
  await askForm({
    title: preview ? 'Entrar em "' + preview.name + '"' : 'Entrar em uma lista',
    text: preview ? preview.members + (preview.members === 1 ? ' pessoa está' : ' pessoas estão') + ' nessa lista. Escolha como quer aparecer.' : 'Digite o código da lista que seu amigo mandou.',
    fields: [
      ...(preview ? [] : [{ name: 'code', label: 'Código da lista', placeholder: 'ABCD2345', max: 8, code: true }]),
      { name: 'name', label: 'Seu nome', value: savedName(), max: 24 },
    ],
    submit: 'Entrar',
    onSubmit: async v => { joined = await api('/api/lists/' + (code || v.code.toUpperCase()) + '/join', { method: 'POST', auth: false, body: { name: v.name, invite } }); },
  });
  if (joined) afterJoin(joined);
}

function afterJoin(r) {
  if (!savedName()) lsSet('sessao-nome', r.member.name);
  saveList({ code: r.code, name: r.name, token: r.member.token });
  renderHome();
  openList({ code: r.code, name: r.name, token: r.member.token });
}

function openSaved(s) { openList(s); }

/* ---------- tela do catálogo ---------- */
let cur = null;          // { code, name, token, me, members, movies }
let filter = 'all', sort = 'recent';
let searchTimer = 0, searchSeq = 0, pollTimer = 0;
let query = '';
let results = null;
const { pushOn, togglePush, syncPush } = CineCat.createPush({ getCur: () => cur, renderHead: () => renderHead() });
const { isOwner, shareList, manageList } = CineCat.createManage({ getCur: () => cur, renderHead: () => renderHead() });

async function openList(entry) {
  setToken(entry.token);
  let data;
  try { data = await api('/api/lists/' + entry.code); }
  catch (e) {
    if (e.status === 401 || e.status === 404) { forgetList(entry.code); renderHome(); say(e.status === 404 ? 'Essa lista não existe mais.' : 'Entre na lista de novo.'); return; }
    say(e.message); return;
  }
  cur = { ...data, token: entry.token };
  filter = 'all'; sort = 'recent'; query = ''; results = null;
  saveList({ code: cur.code, name: cur.name, token: cur.token });
  history.replaceState(null, '', location.pathname + '?lista=' + cur.code);
  let el = $id('catalog');
  if (!el) { el = h('div', { id: 'catalog' }); document.body.append(el); }
  el.classList.remove('hidden');
  render();
  retractCurtains();
  clearInterval(pollTimer);
  pollTimer = setInterval(refresh, 15000);
}

// A cortina do tema "cortina" recolhe por completo enquanto o catálogo está aberto
function retractCurtains() {
  if (typeof setCurtain !== 'function') return;
  setCurtain('open');
  setTimeout(() => { const c = $id('catalog'); if (c && !c.classList.contains('hidden')) setCurtain('open'); }, 500);
}

function closeList() {
  if (typeof setCurtain === 'function') setCurtain('framed');
  clearInterval(pollTimer);
  const el = $id('catalog'); if (el) el.classList.add('hidden');
  history.replaceState(null, '', location.pathname);
  cur = null; setToken('');
  renderHome();
  showBrand(2400); // voltar ao início é uma transição
}

async function refresh() {
  if (!cur || document.hidden || document.querySelector('.cmodal')) return;
  try {
    const d = await api('/api/lists/' + cur.code);
    cur = { ...cur, ...d };
    if (results === null) renderGrid();
    renderHead();
  } catch (_) {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

function render() {
  const el = $id('catalog');
  const search = h('input', { type: 'search', placeholder: 'Buscar um filme para adicionar…', 'aria-label': 'Buscar filme', autocomplete: 'off', enterkeyhint: 'search' });
  search.oninput = () => {
    query = search.value.trim();
    clearTimeout(searchTimer);
    if (query.length < 2) { results = null; renderGrid(); return; }
    searchTimer = setTimeout(runSearch, 350);
  };
  const fbtn = h('button', { class: 'ibtn', type: 'button', id: 'btnFilter', 'aria-label': 'Filtros e ordem', 'aria-expanded': 'false', 'aria-controls': 'fpanel' }, icon('filter'), h('i', { class: 'pip' }));
  fbtn.onclick = () => toggleFilters();
  const form = h('form', { class: 'cat-search', role: 'search' }, search, fbtn); // Enter busca; o filtro fica à direita
  form.onsubmit = e => {
    e.preventDefault();
    query = search.value.trim();
    clearTimeout(searchTimer);
    if (query.length < 2) { say('Digite pelo menos 2 letras.'); return; }
    search.blur();
    runSearch();
  };
  el.replaceChildren(h('div', { class: 'cat-wrap' },
    h('div', { class: 'cat-top', id: 'catHead' }),
    h('div', { class: 'cat-tools' }, form, h('div', { class: 'fpanel hidden', id: 'fpanel' })),
    h('div', { id: 'catBody' }),
    h('p', { class: 'cat-foot' },
      'Dados e imagens de filmes: ',
      h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener' }, 'TMDB'),
      '. Este produto usa a API do TMDB, mas não é endossado nem certificado por ele.')));
  renderHead();
  renderFilters();
  renderGrid();
}

function renderHead() {
  const n = cur.members.length, f = cur.movies.length;
  const stat = (name, v, label) => h('span', { title: v + ' ' + label, 'aria-label': v + ' ' + label }, icon(name), String(v));
  $id('catHead').replaceChildren(
    h('button', { class: 'ibtn', onclick: closeList, 'aria-label': 'Voltar para o início', title: 'Voltar' }, icon('back')),
    h('div', { class: 'cat-title' }, h('div', { class: 'cat-name' }, h('h2', {}, cur.name),
        h('button', { class: 'pen', type: 'button', onclick: renameList, 'aria-label': 'Editar o nome da lista', title: 'Editar o nome' }, icon('pencil'))),
      h('div', { class: 'cat-meta' }, stat('people', n, n === 1 ? 'pessoa' : 'pessoas'), stat('film', f, f === 1 ? 'filme' : 'filmes'))),
    h('div', { class: 'cat-actions' },
      pushOn(cur.code)
        ? h('button', { class: 'ibtn bell on', onclick: togglePush, 'aria-pressed': 'true', 'aria-label': 'Avisos de sala ligados. Tocar para desligar', title: 'Avisos ligados' }, icon('bell'), h('i', { class: 'pip' }))
        : h('button', { class: 'ibtn bell', onclick: togglePush, 'aria-pressed': 'false', 'aria-label': 'Ligar avisos quando um amigo abrir uma sala', title: 'Avisar quando abrirem uma sala' }, icon('bell')),
      isOwner() ? h('button', { class: 'ibtn', onclick: manageList, 'aria-label': 'Gerenciar a lista', title: 'Gerenciar' }, icon('people')) : null,
      isOwner() ? h('button', { class: 'ibtn lamp', onclick: shareList, 'aria-label': 'Convidar amigos', title: 'Convidar' }, icon('share')) : null));
}

/* ---------- filtros e ordem (menu ao lado da busca) ---------- */
function toggleFilters(open) {
  const p = $id('fpanel'), b = $id('btnFilter');
  if (!p) return;
  const on = open === undefined ? p.classList.contains('hidden') : open;
  p.classList.toggle('hidden', !on);
  b.setAttribute('aria-expanded', String(on));
}
document.addEventListener('pointerdown', e => {
  const p = $id('fpanel');
  if (p && !p.classList.contains('hidden') && !e.target.closest('#fpanel, #btnFilter')) toggleFilters(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleFilters(false); });

function renderFilters() {
  const group = (title, opts, get, set) => h('div', { class: 'fgroup' }, h('h4', {}, title),
    h('div', { class: 'fopts' }, opts.map(([k, label]) =>
      h('button', { class: 'chipf', type: 'button', 'aria-pressed': String(get() === k), onclick: () => { set(k); renderFilters(); renderGrid(); } }, label))));
  $id('fpanel').replaceChildren(
    group('Mostrar', [['all', 'Todos'], ['todo', 'Para ver'], ['seen', 'Assistidos']], () => filter, k => { filter = k; }),
    group('Ordenar', [['recent', 'Recentes'], ['votes', 'Mais votados']], () => sort, k => { sort = k; }));
  $id('btnFilter').classList.toggle('on', filter !== 'all' || sort !== 'recent');
}

function renderGrid() {
  const body = $id('catBody');
  if (results !== null) return renderResults(body);
  const list = cur.movies.filter(m => filter === 'all' || (filter === 'seen') === !!m.watched);
  if (filter === 'seen') list.sort((a, b) => (b.watched_at || 0) - (a.watched_at || 0)); // histórico: o mais recente primeiro
  else if (sort === 'votes') list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || b.added_at - a.added_at);
  const live = renderLive();
  if (!list.length) {
    body.replaceChildren(...[live, h('div', { class: 'cat-empty' },
      h('strong', {}, cur.movies.length ? 'Nada por aqui' : 'A lista está vazia'),
      cur.movies.length ? 'Nenhum filme nesse filtro.' : 'Busque um filme acima e adicione o primeiro.')].filter(Boolean));
    return;
  }
  body.replaceChildren(...[live, h('div', { class: 'cat-grid' }, list.map(movieCard))].filter(Boolean));
}

/* ---------- salas ao vivo (cartas) ---------- */

function renderLive() {
  const rooms = cur.rooms || [];
  if (!rooms.length) return null;
  return h('section', { class: 'live' },
    h('h3', {}, h('span', { class: 'dot' }), 'Ao vivo agora'),
    h('div', { class: 'live-grid' }, rooms.map(r =>
      h('article', { class: 'lcard' },
        h('div', { class: 'poster' }, r.poster ? h('img', { src: posterUrl(r.poster), alt: '', loading: 'lazy' }) : h('div', { class: 'noimg' }, r.title)),
        h('div', { class: 'lbody' },
          h('b', {}, roomLabel(r)),
          h('small', {}, r.title + ' · ' + (r.host_name || 'alguém') + ' · ' + r.people + (r.people === 1 ? ' pessoa' : ' pessoas')),
          r.host_id === cur.me.id
            ? h('button', { class: 'cbtn lamp', onclick: () => renameRoom(r) }, 'Mudar o nome')
            : h('button', { class: 'cbtn lamp', onclick: () => joinRoom(r) }, 'Entrar na sala'))))));
}

// O criador muda o nome da própria sala (também dá pelo botão "Nome" dentro da sala)
async function renameList() {
  const v = await askForm({
    title: 'Nome da lista', text: 'Todos os amigos da lista veem o novo nome.',
    fields: [{ name: 'name', label: 'Nome da lista', value: cur.name, max: 40 }], submit: 'Salvar',
    onSubmit: async f => { await api('/api/lists/' + cur.code, { method: 'PATCH', body: { name: f.name } }); },
  });
  if (!v) return;
  cur.name = v.name.trim();
  const s = savedLists().find(x => x.code === cur.code);
  if (s) saveList({ ...s, name: cur.name });
  say('Nome da lista salvo'); renderHead();
}

async function renameRoom(r) {
  const v = await askForm({
    title: 'Nome da sala', text: 'Os amigos da lista veem esse nome na carta da sala. Deixe vazio para usar o nome padrão.',
    fields: [{ name: 'name', label: 'Nome', value: r.name || '', placeholder: 'Sala de ' + (r.host_name || 'você'), max: 40, optional: true }], submit: 'Salvar',
    onSubmit: async f => { await api('/api/lists/' + cur.code + '/rooms/' + r.room_code, { method: 'PUT', body: { tmdb_id: r.tmdb_id, people: r.people, name: f.name } }); },
  });
  if (v) { r.name = v.name || null; say('Nome da sala salvo'); renderGrid(); }
}

// Passa para a tela de sala que já existe (index.html), sem recarregar a página
let ctx = null;         // lista e filme da sala que estou criando
let hbTimer = 0, hbCtx = null;
function hideCatalog() {
  clearInterval(pollTimer);
  const el = $id('catalog'); if (el) el.classList.add('hidden');
}
function startRoom(m) {
  if (typeof enter !== 'function' || (typeof role !== 'undefined' && role)) return;
  ctx = { list: cur.code, token: cur.token, tmdb_id: m.tmdb_id, hostName: cur.me.name };
  hideCatalog();
  enter('host');
}
// Abre a sala de um filme escolhido na tela "O que vamos curtir hoje?"
function startRoomIn(entry, hostName, tmdbId, extra) {
  if (typeof enter !== 'function' || (typeof role !== 'undefined' && role)) return;
  ctx = { list: entry.code, token: entry.token, tmdb_id: tmdbId, hostName: hostName || savedName(), ...(extra || {}) };
  hideCatalog();
  enter('host');
}
const picker = CineCat.createPick({ startIn: startRoomIn, fallback: () => { ctx = null; enter('host'); } });
(function () { const b = $id('btnHost'); if (b) b.onclick = () => { if (typeof role !== 'undefined' && role) return; picker.open(); }; })();
// Modo cinema: esconde a barra superior da sala (lembra a escolha neste aparelho)
(function () {
  const room = $id('room'), btn = $id('btnCinema'), back = $id('cinemaBack');
  if (!room || !btn || !back) return;
  const KEY = 'cj-cinema';
  const set = on => {
    room.classList.toggle('cinema', on); btn.setAttribute('aria-pressed', String(on));
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (_) {}
  };
  btn.addEventListener('click', () => set(!room.classList.contains('cinema')));
  back.addEventListener('click', () => set(false));
  let saved = false; try { saved = localStorage.getItem(KEY) === '1'; } catch (_) {}
  if (saved) set(true);
})();
function joinRoom(r) {
  if (typeof enter !== 'function' || (typeof role !== 'undefined' && role)) return;
  ctx = null;
  hideCatalog();
  $id('codeIn').value = r.room_code;
  enter('guest');
}
function beat() {
  if (!hbCtx) return;
  const people = peopleNow();
  api('/api/lists/' + hbCtx.list + '/rooms/' + hbCtx.room, { method: 'PUT', token: hbCtx.token, body: { tmdb_id: hbCtx.tmdb_id, people, ...(hbCtx.kind ? { kind: hbCtx.kind, title: hbCtx.title, cover: hbCtx.cover } : {}) } }).catch(() => {});
}
// Filme da sala: "Sessão · nome do filme" no topo e capa + informações do TMDB dentro da tela do vídeo
let roomMovieFor = '';
async function loadRoomMovie(code, tries = 0) {
  roomMovieFor = code;
  try {
    const mine = ctx && typeof role !== 'undefined' && role === 'host';
    let info = mine ? ctx : null;
    if (!info) info = await api('/api/rooms/' + code, { auth: false });
    if (info.kind === 'yt' || info.kind === 'game') {           // vídeo ou jogo: título e capa já vêm na sala
      if (roomMovieFor === code) paintRoomMovie({ title: info.title, poster: info.cover, kind: info.kind });
      return;
    }
    const d = await api('/api/movie/' + info.tmdb_id, { auth: false });
    if (roomMovieFor === code) paintRoomMovie(d);
  } catch (_) {
    if (tries < 4 && roomMovieFor === code) setTimeout(() => loadRoomMovie(code, tries + 1), 2500);
  }
}
function paintRoomMovie(d) {
  const top = document.querySelector('#room .top');
  if (top) {
    let chip = $id('roomMovie');
    if (!chip) { chip = h('div', { class: 'chip rmovie', id: 'roomMovie' }); top.insertBefore(chip, $id('btnCopy').nextSibling); }
    chip.replaceChildren(h('small', {}, d.kind === 'yt' ? 'Vídeo' : d.kind === 'game' ? 'Jogo' : 'Sessão'), h('b', {}, d.title + (d.year ? ' (' + d.year + ')' : '')));
  }
  const empty = $id('empty'); if (!empty) return;
  const row = (k, v) => v ? h('div', {}, h('b', {}, k), v) : null;
  let box = $id('movieInfo');
  if (!box) { box = h('div', { class: 'minfo', id: 'movieInfo' }); empty.insertBefore(box, empty.firstChild); }
  box.replaceChildren(
    h('div', { class: 'poster' }, d.poster ? h('img', { src: posterUrl(d.poster, 'w342'), alt: '' }) : null),
    h('div', { class: 'meta' }, h('h3', {}, d.title),
      h('small', {}, [d.year, runtimeTxt(d.runtime), d.genres].filter(Boolean).join(' · ')),
      h('div', { class: 'facts' }, row('Direção', d.director), row('Elenco', d.cast),
        trailerRow(d.trailer, () => {
          const keep = [...box.childNodes];
          const back = () => { mo.disconnect(); box.replaceChildren(...keep); };
          const mo = new MutationObserver(() => { if (empty.classList.contains('hidden')) back(); }); // o filme começou: o trailer sai
          mo.observe(empty, { attributes: true, attributeFilter: ['class'] });
          box.replaceChildren(trailerPlayer(d.trailer, back));
        })),
      h('p', { class: 'over' }, d.overview || 'Sem sinopse.')));
  empty.classList.add('has-movie');
}
const peopleNow = () => typeof conns !== 'undefined' ? conns.length + 1 : 1;
function onRoomShown(code) {
  hideCatalog();
  try { const back = cur ? cur.code : ctx ? ctx.list : backList; if (back) sessionStorage.setItem('cine-voltar', back); } catch (_) {}
  loadRoomMovie(code);
  if (ctx && typeof role !== 'undefined' && role === 'host') {
    hbCtx = { ...ctx, room: code, name: '' };
    try { localStorage.setItem('cine-sala-host', JSON.stringify({ code, list: ctx.list, token: ctx.token, tmdb_id: ctx.tmdb_id, hostName: ctx.hostName, kind: ctx.kind, title: ctx.title, cover: ctx.cover, ts: Date.now() })); } catch (_) {}
    beat();
    clearInterval(hbTimer);
    hbTimer = setInterval(beat, 25000);
  }
}
// Sala fechou: tira a carta da lista na hora (se não der, ela some sozinha em 1 minuto)
window.addEventListener('pagehide', () => {
  if (!hbCtx) return;
  try { fetch(API + '/api/lists/' + hbCtx.list + '/rooms/' + hbCtx.room, { method: 'DELETE', keepalive: true, headers: { Authorization: 'Bearer ' + hbCtx.token } }); } catch (_) {}
});

function movieCard(m) {
  return h('button', { class: 'mcard' + (m.watched ? ' watched' : ''), onclick: () => showDetail(m, true) },
    h('div', { class: 'poster' },
      m.poster ? h('img', { src: posterUrl(m.poster), alt: '', loading: 'lazy' }) : h('div', { class: 'noimg' }, m.title),
      m.watched ? h('span', { class: 'badge' }, 'Assistido') : (m.votes ? h('span', { class: 'badge vote' }, '★ ' + m.votes) : null)),
    h('b', {}, m.title),
    h('small', {}, m.watched && m.watched_at ? 'Assistido em ' + dateTxt(m.watched_at)
      : [m.year, m.added_by_name ? 'por ' + m.added_by_name : ''].filter(Boolean).join(' · ')));
}

/* ---------- busca ---------- */
async function runSearch() {
  const seq = ++searchSeq;
  const body = $id('catBody');
  body.replaceChildren(h('div', { class: 'cat-empty' }, 'Buscando…'));
  try {
    const r = await api('/api/search?q=' + encodeURIComponent(query));
    if (seq !== searchSeq) return;
    results = r;
  } catch (e) {
    if (seq !== searchSeq) return;
    results = [];
    say(e.status === 503 ? 'A busca ainda não está configurada.' : e.message);
  }
  renderGrid();
}

function inList(id) { return cur.movies.some(m => m.tmdb_id === id); }

function renderResults(body) {
  if (!results.length) { body.replaceChildren(h('div', { class: 'cat-empty' }, h('strong', {}, 'Nenhum filme encontrado'), 'Tente outro nome ou o título original.')); return; }
  body.replaceChildren(h('div', { class: 'cat-results' }, results.map(r => {
    const added = inList(r.tmdb_id);
    const btn = h('button', { class: 'cbtn' + (added ? '' : ' lamp'), disabled: added }, added ? 'Na lista' : 'Adicionar');
    btn.onclick = async () => { btn.disabled = true; await addMovie(r.tmdb_id); renderGrid(); };
    return h('div', { class: 'res' },
      h('div', { class: 'mini' }, r.poster ? h('img', { src: posterUrl(r.poster, 'w154'), alt: '', loading: 'lazy' }) : null),
      h('div', { class: 'info' }, h('b', {}, r.title), h('small', {}, r.year || 'sem ano'),
        h('button', { onclick: () => showDetail(r, false) }, 'Ver detalhes')),
      btn);
  })));
}

async function addMovie(id) {
  try {
    const m = await api('/api/lists/' + cur.code + '/movies', { method: 'POST', body: { tmdb_id: id } });
    cur.movies.unshift(m);
    renderHead();
    say('Adicionado: ' + m.title);
    return true;
  } catch (e) { say(e.message); return false; }
}

/* ---------- detalhe do filme ---------- */
async function showDetail(m, listed) {
  const box = h('div', { class: 'body' }, h('div', { class: 'det-loading' }, 'Carregando…'));
  const modal = openModal(box);
  let d = m;
  if (!listed || m.director === undefined) {
    try { d = await api('/api/movie/' + m.tmdb_id); } catch (e) { modal.close(); say(e.message); return; }
  }
  const mine = listed && m.added_by === cur.me.id;
  const row = (k, v) => v ? h('div', {}, h('b', {}, k), v) : null;
  const actions = [h('button', { class: 'cbtn', onclick: modal.close }, 'Fechar')];
  if (listed) {
    const live = (cur.rooms || []).find(r => r.tmdb_id === m.tmdb_id);
    const go = h('button', { class: 'cbtn lamp' }, live ? 'Entrar em "' + roomLabel(live) + '"' : 'Criar sala');
    go.disabled = !!live && live.host_id === cur.me.id;
    go.onclick = () => { modal.close(); live ? joinRoom(live) : startRoom(m); };
    actions.push(go);
  }
  if (!listed) {
    const add = h('button', { class: 'cbtn lamp' }, inList(d.tmdb_id) ? 'Na lista' : 'Adicionar à lista');
    add.disabled = inList(d.tmdb_id);
    add.onclick = async () => { add.disabled = true; if (await addMovie(d.tmdb_id)) { modal.close(); renderGrid(); } else add.disabled = false; };
    actions.push(add);
  } else {
    const w = h('button', { class: 'cbtn' }, m.watched ? 'Marcar como não assistido' : 'Marcar como assistido');
    w.onclick = async () => {
      w.disabled = true;
      try { await api('/api/lists/' + cur.code + '/movies/' + m.tmdb_id, { method: 'PATCH', body: { watched: !m.watched } }); m.watched = m.watched ? 0 : 1; m.watched_at = m.watched ? Date.now() : null; modal.close(); renderGrid(); }
      catch (e) { say(e.message); w.disabled = false; }
    };
    actions.push(w);
    if (!m.watched) {
      const v = h('button', { class: 'cbtn' }, voteTxt(m));
      v.onclick = async () => {
        v.disabled = true;
        try {
          const r = await api('/api/lists/' + cur.code + '/movies/' + m.tmdb_id + '/vote', { method: 'POST', body: { on: !m.my_vote } });
          m.votes = r.votes; m.my_vote = r.my_vote; v.textContent = voteTxt(m); renderGrid();
        } catch (e) { say(e.message); }
        v.disabled = false;
      };
      actions.unshift(v);
    }
    if (mine) {
      const del = h('button', { class: 'cbtn danger' }, 'Remover');
      del.onclick = async () => {
        if (!confirm('Remover "' + m.title + '" da lista?')) return;
        try { await api('/api/lists/' + cur.code + '/movies/' + m.tmdb_id, { method: 'DELETE' }); cur.movies = cur.movies.filter(x => x.tmdb_id !== m.tmdb_id); modal.close(); renderHead(); renderGrid(); }
        catch (e) { say(e.message); }
      };
      actions.unshift(del);
    }
  }
  box.replaceChildren(
    h('div', { class: 'det-head' },
      h('div', { class: 'poster' }, d.poster ? h('img', { src: posterUrl(d.poster, 'w342'), alt: '' }) : null),
      h('div', { class: 'meta' }, h('h3', {}, d.title),
        h('small', {}, [d.year, runtimeTxt(d.runtime), d.genres].filter(Boolean).join(' · ')),
        listed && m.added_by_name ? h('small', {}, 'Adicionado por ' + m.added_by_name) : null,
        listed && m.watched && m.watched_at ? h('small', {}, 'Assistido em ' + dateTxt(m.watched_at)) : null)),
    h('div', { class: 'det-facts' }, row('Direção', d.director), row('Elenco', d.cast),
      trailerRow(d.trailer, () => { const head = box.querySelector('.det-head'); const p = trailerPlayer(d.trailer, () => p.replaceWith(head)); head.replaceWith(p); })),
    h('p', { class: 'det-over' }, d.overview || 'Sem sinopse.'),
    h('div', { class: 'actions' }, actions));
}

const voteTxt = m => (m.my_vote ? '★ Quero ver' : '☆ Quero ver') + (m.votes ? ' (' + m.votes + ')' : '');

/* ---------- início ---------- */
// Volta como anfitrião: recupera de qual lista e filme era a sala
function resume(r) { if (r && r.list) ctx = { list: r.list, token: r.token, tmdb_id: r.tmdb_id, hostName: r.hostName, kind: r.kind, title: r.title, cover: r.cover }; }
window.CineCatalog = { open: openList, onRoomShown, resume, _api: api };
if (typeof hostRejoin !== 'undefined' && hostRejoin) resume(hostRejoin); // a página abriu pelo link da própria sala
renderHome();
setupFlip();
setupDeck();
showBrand(3200);
syncPush();
let back = '';
try { back = sessionStorage.getItem('cine-voltar') || ''; sessionStorage.removeItem('cine-voltar'); } catch (_) {}
const param = new URLSearchParams(location.search).get('lista') || (location.hash.length > 1 ? '' : back);
if (param && !(location.hash.length > 1)) {
  const code = param.toUpperCase();
  const s = savedLists().find(x => x.code === code);
  const inv = new URLSearchParams(location.search).get('convite') || '';
  if (inv) history.replaceState(null, '', location.pathname + '?lista=' + code);
  if (s) openList(s); else if (/^[A-Z2-9]{8}$/.test(code)) joinCodeFlow(code, inv);
}
})();
