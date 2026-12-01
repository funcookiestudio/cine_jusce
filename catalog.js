/* Catálogo de filmes do grupo (Cine Jusce).
   Fala com o Worker em /api/* (veja worker.js). Tudo que vem de fora (TMDB, nomes
   digitados) entra na tela só como texto (textContent), nunca como HTML. */
(function () {
'use strict';

const API = /(^|\.)workers\.dev$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) && location.protocol !== 'file:'
  ? '' : 'https://cine-jusce.funcookiestudio.workers.dev';
const IMG = 'https://image.tmdb.org/t/p/';
const LS_LISTS = 'cine-listas';

/* ---------- utilitários ---------- */
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e[k] = v;
    else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const $id = id => document.getElementById(id);
const say = t => { if (typeof toast === 'function') toast(t); };
function ls(k) { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }

function savedLists() { try { const a = JSON.parse(ls(LS_LISTS)); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
function saveList(entry) {
  const a = savedLists().filter(x => x.code !== entry.code);
  a.unshift(entry);
  lsSet(LS_LISTS, JSON.stringify(a.slice(0, 12)));
}
function forgetList(code) { lsSet(LS_LISTS, JSON.stringify(savedLists().filter(x => x.code !== code))); }

let token = '';
async function api(path, opts = {}) {
  const headers = { ...(opts.body ? { 'Content-Type': 'application/json' } : {}) };
  const tk = opts.token || token;
  if (opts.auth !== false && tk) headers.Authorization = 'Bearer ' + tk;
  let r;
  try {
    r = await fetch(API + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined, keepalive: !!opts.keepalive });
  } catch (_) { throw Object.assign(new Error('Sem conexão. Tente de novo.'), { status: 0 }); }
  let data = null;
  try { data = await r.json(); } catch (_) {}
  if (!r.ok) throw Object.assign(new Error((data && data.error) || 'Algo deu errado.'), { status: r.status });
  return data;
}

const posterUrl = (p, size) => !p ? '' : p.startsWith('data:') ? p : IMG + (size || 'w342') + p;
const dateTxt = t => new Date(t).toLocaleDateString('pt-BR');
const runtimeTxt = m => m ? (m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'min' : '') : m + 'min') : '';

/* ---------- janelas ---------- */
function openModal(content, onClose) {
  const m = h('div', { class: 'cmodal', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'cbox' }, content));
  const close = () => { m.remove(); document.removeEventListener('keydown', key); if (onClose) onClose(); };
  const key = e => { if (e.key === 'Escape') close(); };
  m.addEventListener('mousedown', e => { if (e.target === m) close(); });
  document.addEventListener('keydown', key);
  document.body.append(m);
  return { el: m, close };
}

// Formulário simples: devolve os valores digitados, ou null se cancelou
function askForm({ title, text, fields, submit, onSubmit }) {
  return new Promise(resolve => {
    const err = h('div', { class: 'err', role: 'alert' });
    const inputs = fields.map(f => h('input', {
      name: f.name, value: f.value || '', maxlength: f.max || 40, placeholder: f.placeholder || '',
      class: f.code ? 'code' : '', autocomplete: 'off', autocapitalize: f.code ? 'characters' : 'words', spellcheck: 'false',
    }));
    const send = h('button', { class: 'cbtn lamp', type: 'submit' }, submit);
    let done = false;
    const form = h('form', {},
      h('h3', {}, title), text ? h('p', {}, text) : null,
      fields.map((f, i) => h('label', {}, f.label, inputs[i])), err,
      h('div', { class: 'actions' },
        h('button', { class: 'cbtn', type: 'button', onclick: () => modal.close() }, 'Cancelar'), send));
    form.onsubmit = async e => {
      e.preventDefault();
      const vals = {};
      fields.forEach((f, i) => { vals[f.name] = inputs[i].value.trim(); });
      if (fields.some((f, i) => !vals[f.name])) { err.textContent = 'Preencha todos os campos.'; return; }
      send.disabled = true; err.textContent = '';
      try { if (onSubmit) await onSubmit(vals); done = true; resolve(vals); modal.el.remove(); }
      catch (ex) { err.textContent = ex.message; send.disabled = false; }
    };
    const modal = openModal(form, () => { if (!done) resolve(null); });
    setTimeout(() => inputs[0] && inputs[0].focus(), 30);
  });
}

/* ---------- entrada: cartão "Nossa lista" ---------- */
function myName() { return ls('sessao-nome').trim().slice(0, 24); }

function renderHomeTicket() {
  const host = $id('homeTicket');
  if (!host) return;
  let t = $id('listTicket');
  if (!t) {
    t = h('section', { class: 'ticket', id: 'listTicket' });
    host.append(t);
  }
  const saved = savedLists();
  t.replaceChildren(
    h('span', { class: 'ad' }, 'CATÁLOGO · DO GRUPO'),
    h('h2', {}, 'Nossa lista de filmes'),
    h('p', {}, saved.length ? 'Abra a lista do seu grupo ou crie outra.' : 'Cada grupo monta a sua lista, e todo mundo adiciona filmes.'),
    saved.length ? h('div', { class: 'saved' }, saved.map(s => {
      const small = h('small', {}, 'abrir');
      api('/api/lists/' + s.code, { token: s.token }).then(d => {
        const n = d.rooms.length;
        if (n) { small.textContent = '● ' + n + (n > 1 ? ' salas ao vivo' : ' sala ao vivo'); small.className = 'live-now'; }
      }).catch(() => {});
      return h('button', { class: 'btn', onclick: () => openSaved(s) }, h('span', {}, s.name), small);
    })) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: createListFlow }, 'Criar lista'),
      h('button', { class: 'btn ghost', onclick: joinCodeFlow }, 'Tenho um código')));
}

async function createListFlow() {
  let created;
  await askForm({
    title: 'Criar lista', text: 'Dê um nome para o grupo. Depois é só mandar o link para os amigos.',
    fields: [
      { name: 'name', label: 'Nome da lista', placeholder: 'Turma do Juscelino', max: 40 },
      { name: 'member_name', label: 'Seu nome', value: myName(), max: 24 },
    ],
    submit: 'Criar',
    onSubmit: async v => { created = await api('/api/lists', { method: 'POST', auth: false, body: v }); },
  });
  if (created) afterJoin(created);
}

async function joinCodeFlow(prefillCode) {
  const code = typeof prefillCode === 'string' ? prefillCode : '';
  let joined;
  let preview = null;
  if (code) { try { preview = await api('/api/lists/' + code + '/preview', { auth: false }); } catch (e) { say(e.message); return; } }
  await askForm({
    title: preview ? 'Entrar em "' + preview.name + '"' : 'Entrar em uma lista',
    text: preview ? preview.members + (preview.members === 1 ? ' pessoa está' : ' pessoas estão') + ' nessa lista. Escolha como quer aparecer.' : 'Digite o código da lista que seu amigo mandou.',
    fields: [
      ...(preview ? [] : [{ name: 'code', label: 'Código da lista', placeholder: 'ABCD2345', max: 8, code: true }]),
      { name: 'name', label: 'Seu nome', value: myName(), max: 24 },
    ],
    submit: 'Entrar',
    onSubmit: async v => { joined = await api('/api/lists/' + (code || v.code.toUpperCase()) + '/join', { method: 'POST', auth: false, body: { name: v.name } }); },
  });
  if (joined) afterJoin(joined);
}

function afterJoin(r) {
  if (!myName()) lsSet('sessao-nome', r.member.name);
  saveList({ code: r.code, name: r.name, token: r.member.token });
  renderHomeTicket();
  openList({ code: r.code, name: r.name, token: r.member.token });
}

function openSaved(s) { openList(s); }

/* ---------- tela do catálogo ---------- */
let cur = null;          // { code, name, token, me, members, movies }
let filter = 'all', sort = 'recent';
let searchTimer = 0, searchSeq = 0, pollTimer = 0;
let query = '';
let results = null;

async function openList(entry) {
  token = entry.token;
  let data;
  try { data = await api('/api/lists/' + entry.code); }
  catch (e) {
    if (e.status === 401 || e.status === 404) { forgetList(entry.code); renderHomeTicket(); say(e.status === 404 ? 'Essa lista não existe mais.' : 'Entre na lista de novo.'); return; }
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
  clearInterval(pollTimer);
  pollTimer = setInterval(refresh, 15000);
}

function closeList() {
  clearInterval(pollTimer);
  const el = $id('catalog'); if (el) el.classList.add('hidden');
  history.replaceState(null, '', location.pathname);
  cur = null; token = '';
  renderHomeTicket();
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
  el.replaceChildren(h('div', { class: 'cat-wrap' },
    h('div', { class: 'cat-top', id: 'catHead' }),
    h('div', { class: 'cat-tools' },
      h('div', { class: 'cat-search' }, search),
      h('div', { class: 'cat-chips', id: 'catChips' })),
    h('div', { id: 'catBody' }),
    h('p', { class: 'cat-foot' },
      'Dados e imagens de filmes: ',
      h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener' }, 'TMDB'),
      '. Este produto usa a API do TMDB, mas não é endossado nem certificado por ele.')));
  renderHead();
  renderChips();
  renderGrid();
}

function renderHead() {
  const n = cur.members.length;
  $id('catHead').replaceChildren(
    h('button', { class: 'cbtn', onclick: closeList, 'aria-label': 'Voltar para o início' }, '← Início'),
    h('h2', {}, cur.name, h('small', {}, n + (n === 1 ? ' pessoa' : ' pessoas') + ' · ' + cur.movies.length + (cur.movies.length === 1 ? ' filme' : ' filmes') + ' · você é ' + cur.me.name)),
    h('button', { class: 'cbtn lamp', onclick: shareList }, 'Convidar'));
}

function renderChips() {
  const opts = [['all', 'Todos'], ['todo', 'Para ver'], ['seen', 'Assistidos']];
  const sorts = [['recent', 'Recentes'], ['votes', 'Mais votados']];
  $id('catChips').replaceChildren(
    ...opts.map(([k, label]) =>
      h('button', { class: 'chipf', 'aria-pressed': String(filter === k), onclick: () => { filter = k; renderChips(); renderGrid(); } }, label)),
    h('span', { class: 'sep', 'aria-hidden': 'true' }),
    ...sorts.map(([k, label]) =>
      h('button', { class: 'chipf', 'aria-pressed': String(sort === k), onclick: () => { sort = k; renderChips(); renderGrid(); } }, label)));
}

function renderGrid() {
  const body = $id('catBody');
  if (results !== null) return renderResults(body);
  const list = cur.movies.filter(m => filter === 'all' || (filter === 'seen') === !!m.watched);
  if (filter === 'seen') list.sort((a, b) => (b.watched_at || 0) - (a.watched_at || 0)); // histórico: o mais recente primeiro
  else if (sort === 'votes') list.sort((a, b) => (b.votes || 0) - (a.votes || 0) || b.added_at - a.added_at);
  const live = renderLive();
  if (!list.length) {
    body.replaceChildren(live, h('div', { class: 'cat-empty' },
      h('strong', {}, cur.movies.length ? 'Nada por aqui' : 'A lista está vazia'),
      cur.movies.length ? 'Nenhum filme nesse filtro.' : 'Busque um filme acima e adicione o primeiro.'));
    return;
  }
  body.replaceChildren(live, h('div', { class: 'cat-grid' }, list.map(movieCard)));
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
          h('b', {}, r.title),
          h('small', {}, 'Sala de ' + (r.host_name || 'alguém') + ' · ' + r.people + (r.people === 1 ? ' pessoa' : ' pessoas')),
          h('button', { class: 'cbtn lamp', disabled: r.host_id === cur.me.id, onclick: () => joinRoom(r) }, r.host_id === cur.me.id ? 'Sua sala' : 'Entrar na sala'))))));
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
  ctx = { list: cur.code, token: cur.token, tmdb_id: m.tmdb_id };
  hideCatalog();
  enter('host');
}
function joinRoom(r) {
  if (typeof enter !== 'function' || (typeof role !== 'undefined' && role)) return;
  ctx = null;
  hideCatalog();
  $id('codeIn').value = r.room_code;
  enter('guest');
}
function beat() {
  if (!hbCtx) return;
  const people = typeof conns !== 'undefined' ? conns.length + 1 : 1;
  api('/api/lists/' + hbCtx.list + '/rooms/' + hbCtx.room, { method: 'PUT', token: hbCtx.token, body: { tmdb_id: hbCtx.tmdb_id, people } }).catch(() => {});
}
function onRoomShown(code) {
  hideCatalog();
  try { if (cur) sessionStorage.setItem('cine-voltar', cur.code); else if (ctx) sessionStorage.setItem('cine-voltar', ctx.list); } catch (_) {}
  if (ctx && typeof role !== 'undefined' && role === 'host') {
    hbCtx = { ...ctx, room: code };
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
    const go = h('button', { class: 'cbtn lamp' }, live ? 'Entrar na sala de ' + (live.host_name || 'alguém') : 'Criar sala');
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
      d.trailer ? h('div', {}, h('b', {}, 'Trailer'), h('a', { href: 'https://www.youtube.com/watch?v=' + encodeURIComponent(d.trailer), target: '_blank', rel: 'noopener', style: 'color:var(--lamp)' }, 'Assistir no YouTube')) : null),
    h('p', { class: 'det-over' }, d.overview || 'Sem sinopse.'),
    h('div', { class: 'actions' }, actions));
}

const voteTxt = m => (m.my_vote ? '★ Quero ver' : '☆ Quero ver') + (m.votes ? ' (' + m.votes + ')' : '');

/* ---------- compartilhar ---------- */
async function shareList() {
  const link = location.origin + location.pathname + '?lista=' + cur.code;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ title: 'Cine Jusce', text: 'Entre na lista "' + cur.name + '" no Cine Jusce:', url: link }); } catch (_) {}
    return;
  }
  try { await navigator.clipboard.writeText(link); say('Link da lista copiado'); }
  catch (_) { prompt('Copie o link da lista:', link); }
}

/* ---------- início ---------- */
window.CineCatalog = { open: openList, onRoomShown, _api: api };
renderHomeTicket();
let back = '';
try { back = sessionStorage.getItem('cine-voltar') || ''; sessionStorage.removeItem('cine-voltar'); } catch (_) {}
const param = new URLSearchParams(location.search).get('lista') || (location.hash.length > 1 ? '' : back);
if (param && !(location.hash.length > 1)) {
  const code = param.toUpperCase();
  const s = savedLists().find(x => x.code === code);
  if (s) openList(s); else if (/^[A-Z2-9]{8}$/.test(code)) joinCodeFlow(code);
}
})();
