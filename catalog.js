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
function savedName() { return ls('sessao-nome').trim().slice(0, 24); }

function savedLists() { try { const a = JSON.parse(ls(LS_LISTS)); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
function saveList(entry) {
  const a = savedLists().filter(x => x.code !== entry.code);
  a.unshift(entry);
  lsSet(LS_LISTS, JSON.stringify(a.slice(0, 12)));
}
function forgetList(code) { lsSet(LS_LISTS, JSON.stringify(savedLists().filter(x => x.code !== code))); }

let token = '';
// Identificador anônimo deste aparelho: serve só para o bloqueio de quem foi expulso
function deviceId() {
  let d = ls('cine-device');
  if (!/^[a-f0-9]{32}$/.test(d)) {
    d = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    lsSet('cine-device', d);
  }
  return d;
}
async function api(path, opts = {}) {
  const headers = { 'X-Device': deviceId(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) };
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

/* Ícones (SVG fixos, sem texto de fora) */
const SVG = {
  back:   '<path d="M15 5l-7 7 7 7"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.2c2.6.1 4.5 1.9 4.5 5"/>',
  film:   '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  filter: '<path d="M3 5h18l-7 8.5V19l-4-2v-3.5z"/>',
  pencil: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M14.5 6l3.5 3.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  share:  '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v6h14v-6"/>',
  bell:   '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z"/><path d="M10 21.5a2.2 2.2 0 0 0 4 0"/>',
  booth:  '<rect x="8" y="2.5" width="8" height="3.5" rx="1"/><path d="M6 21V8.5h12V21M3.5 21h17"/><path d="M9 15.5v-3a3 3 0 0 1 6 0v3z"/><path d="M9 18.5h6"/>',
};
function icon(name) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVG[name] + '</svg>';
  return s;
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
function askForm({ title, text, fields, submit, onSubmit, extra, afterOpen }) {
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
      fields.map((f, i) => h('label', {}, f.label, inputs[i])), extra || null, err,
      h('div', { class: 'actions' },
        h('button', { class: 'cbtn', type: 'button', onclick: () => modal.close() }, 'Cancelar'), send));
    form.onsubmit = async e => {
      e.preventDefault();
      const vals = {};
      fields.forEach((f, i) => { vals[f.name] = inputs[i].value.trim(); });
      if (fields.some((f, i) => !f.optional && !vals[f.name])) { err.textContent = 'Preencha todos os campos.'; return; }
      send.disabled = true; err.textContent = '';
      try { if (onSubmit) await onSubmit(vals); done = true; resolve(vals); modal.el.remove(); }
      catch (ex) { err.textContent = ex.message; send.disabled = false; }
    };
    const modal = openModal(form, () => { if (!done) resolve(null); });
    setTimeout(() => { if (afterOpen) afterOpen(); if (inputs[0]) inputs[0].focus(); }, 30);
  });
}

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

// O título (— APRESENTA — / Cine Jusce / frase) só aparece ao abrir o app e nas transições; depois some e libera espaço aos cards
let brandTimer = 0;
function showBrand(ms) {
  const b = document.querySelector('#home .brand'); if (!b) return;
  clearTimeout(brandTimer);
  b.classList.remove('gone'); void b.offsetWidth; b.classList.remove('fade');
  brandTimer = setTimeout(() => {
    b.classList.add('fade');
    brandTimer = setTimeout(() => b.classList.add('gone'), 500);
  }, ms || 3000);
}

// A bilheteria é um cartão que gira: o desenho da cabine na frente, os ingressos atrás
function setBox(open) {
  const flip = $id('flip'); if (!flip) return;
  flip.classList.toggle('open', open);
  flip.querySelector('.front').inert = open;   // o lado escondido não recebe toque nem foco
  flip.querySelector('.back').inert = !open;
}
function setupFlip() {
  const flip = $id('flip'); if (!flip) return;
  flip.querySelector('.front').onclick = () => setBox(true);
  // celular deitado: os ingressos já ficam à mostra, como nos outros cards (sem a cabine)
  const land = matchMedia('(orientation: landscape) and (max-height: 500px)');
  const sync = () => setBox(land.matches || location.hash.length > 1);
  land.addEventListener('change', sync);
  sync(); // quem chega por convite também já vê os ingressos
}

// Os três cartões: no celular deslizam de lado (os vizinhos aparecem 25%); no computador ficam lado a lado
function setupDeck() {
  const deck = $id('deck'), dots = $id('deckDots');
  if (!deck || !dots) return;
  const panels = [...deck.children];
  const names = ['Em cartaz', 'Bilheteria', 'Listas'];
  const mq = matchMedia('(min-width: 900px), (orientation: landscape) and (max-height: 500px)'); // PC e celular deitado: os três cards inteiros, sem carrossel
  let active = 1, raf = 0;
  const goTo = (i, smooth) => {
    const p = panels[i];
    deck.scrollTo({ left: p.offsetLeft + p.offsetWidth / 2 - deck.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  dots.replaceChildren(...panels.map((_, i) => h('button', { type: 'button', 'aria-label': names[i], onclick: () => goTo(i, true) })));
  panels.forEach((p, i) => { p.querySelector('.pcover').onclick = () => goTo(i, true); });
  deck.addEventListener('click', e => { if (e.target.closest('.boothbtn')) { goTo(1, true); setBox(true); } }); // a bilheteria leva aos ingressos
  const update = () => {
    if (mq.matches) { panels.forEach(p => { p.classList.remove('off'); p.firstElementChild.inert = false; }); return; }
    const mid = deck.scrollLeft + deck.clientWidth / 2;
    let best = 0, bd = Infinity;
    panels.forEach((p, i) => { const d = Math.abs(p.offsetLeft + p.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    if (active === 1 && best !== 1) setBox(false); // saiu da bilheteria: ela volta a mostrar a cabine
    active = best;
    panels.forEach((p, i) => { p.classList.toggle('off', i !== best); p.firstElementChild.inert = i !== best; }); // vizinho: só o toque na borda
    [...dots.children].forEach((d, i) => d.setAttribute('aria-current', String(i === best)));
  };
  deck.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
  const start = () => { if (!mq.matches) goTo(1, false); update(); };
  addEventListener('resize', () => { if (!mq.matches) goTo(active, false); update(); });
  requestAnimationFrame(start);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start);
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

async function openList(entry) {
  token = entry.token;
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
  cur = null; token = '';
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

/* ---------- avisos (notificação push) ---------- */
// Avisa quando um amigo abre uma sala numa lista. Funciona no Chrome/Edge/Firefox e, no iPhone,
// só com o app instalado na Tela de Início (iOS 16.4 ou mais novo).
const LS_PUSH = 'cine-avisos'; // códigos das listas com avisos ligados neste aparelho
const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol !== 'file:';
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function pushCodes() { try { const a = JSON.parse(ls(LS_PUSH)); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
function setPushCodes(a) { lsSet(LS_PUSH, JSON.stringify([...new Set(a)])); }
const pushOn = code => PUSH_OK && Notification.permission === 'granted' && pushCodes().includes(code);
function keyBytes(b64u) {
  const s = b64u.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
}
async function pushSubscription(create) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && create) {
    const { key } = await api('/api/push-key', { auth: false });
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  }
  return sub;
}
async function togglePush() {
  if (!cur) return;
  const code = cur.code;
  if (pushOn(code)) { // desligar
    try {
      const sub = await pushSubscription(false);
      if (sub) await api('/api/lists/' + code + '/push', { method: 'DELETE', token: cur.token, body: { endpoint: sub.endpoint } });
    } catch (_) {}
    setPushCodes(pushCodes().filter(c => c !== code));
    renderHead();
    say('Avisos desligados nesta lista');
    return;
  }
  if (!PUSH_OK) {
    say(isIOS && !isInstalled()
      ? 'No iPhone, toque em Compartilhar → Adicionar à Tela de Início e abra o Cine Jusce por lá.'
      : 'Este navegador não permite avisos.');
    return;
  }
  try {
    if (Notification.permission === 'denied') { say('Os avisos estão bloqueados. Libere nas configurações do navegador.'); return; }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission(); // precisa vir de um toque
    if (perm !== 'granted') { say('Sem permissão, sem avisos.'); return; }
    const sub = (await pushSubscription(true)).toJSON();
    await api('/api/lists/' + code + '/push', { method: 'POST', token: cur.token, body: { endpoint: sub.endpoint, keys: sub.keys } });
    setPushCodes([...pushCodes(), code]);
    renderHead();
    say('Avisos ligados: você será avisado quando um amigo abrir uma sala');
  } catch (e) { say(e.message || 'Não consegui ligar os avisos.'); }
}
// Ao abrir o app, renova as inscrições (o navegador pode ter trocado a chave do aparelho)
async function syncPush() {
  const codes = pushCodes();
  if (!codes.length || !PUSH_OK || Notification.permission !== 'granted') return;
  try {
    const sub = await pushSubscription(false);
    if (!sub) { setPushCodes([]); return; }
    const j = sub.toJSON();
    for (const code of codes) {
      const s = savedLists().find(x => x.code === code);
      if (!s) { setPushCodes(pushCodes().filter(c => c !== code)); continue; }
      await api('/api/lists/' + code + '/push', { method: 'POST', token: s.token, body: { endpoint: j.endpoint, keys: j.keys } })
        .catch(e => { if (e.status === 401 || e.status === 404) setPushCodes(pushCodes().filter(c => c !== code)); });
    }
  } catch (_) {}
}
// Tocou no aviso com o app já aberto: vai para a sala, a não ser que você já esteja em uma
if (PUSH_OK) navigator.serviceWorker.addEventListener('message', ev => {
  const d = ev.data;
  if (!d || d.type !== 'abrir-sala' || typeof d.url !== 'string') return;
  if (typeof role !== 'undefined' && role) { say((d.title || 'Uma sala abriu') + (d.body ? ': ' + d.body : '')); return; }
  const to = new URL(d.url, location.href);
  if (to.origin !== location.origin) return;
  location.href = to.href;
  location.reload();
});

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
const roomLabel = r => r.name || 'Sala de ' + (r.host_name || 'alguém');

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
  api('/api/lists/' + hbCtx.list + '/rooms/' + hbCtx.room, { method: 'PUT', token: hbCtx.token, body: { tmdb_id: hbCtx.tmdb_id, people } }).catch(() => {});
}
// Filme da sala: "Sessão · nome do filme" no topo e capa + informações do TMDB dentro da tela do vídeo
let roomMovieFor = '';
async function loadRoomMovie(code, tries = 0) {
  roomMovieFor = code;
  try {
    let id = (ctx && typeof role !== 'undefined' && role === 'host') ? ctx.tmdb_id : null;
    if (!id) id = (await api('/api/rooms/' + code, { auth: false })).tmdb_id;
    const d = await api('/api/movie/' + id, { auth: false });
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
    chip.replaceChildren(h('small', {}, 'Sessão'), h('b', {}, d.title + (d.year ? ' (' + d.year + ')' : '')));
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
    try { localStorage.setItem('cine-sala-host', JSON.stringify({ code, list: ctx.list, token: ctx.token, tmdb_id: ctx.tmdb_id, hostName: ctx.hostName, ts: Date.now() })); } catch (_) {}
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

/* ---------- trailer dentro do site ---------- */
function trailerPlayer(key, onBack) {
  const url = 'https://www.youtube.com/watch?v=' + encodeURIComponent(key);
  return h('div', { class: 'tplayer' },
    h('div', { class: 'tframe' }, h('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(key) + '?autoplay=1&rel=0&playsinline=1', title: 'Trailer',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' })),
    h('div', { class: 'tbar' }, h('button', { class: 'cbtn', type: 'button', onclick: onBack }, '← Voltar'),
      h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Não abre? Abrir no YouTube')));
}
const trailerRow = (key, onOpen) => key ? h('div', {}, h('b', {}, 'Trailer'), h('button', { class: 'linkbtn', type: 'button', onclick: onOpen }, '▶ Ver trailer')) : null;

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

/* ---------- compartilhar ---------- */
const isOwner = () => !!(cur && cur.me && cur.owner_id && cur.owner_id === cur.me.id);

// Gera um convite de uso único (vale 24 h) e entrega o link
async function shareList() {
  let inv;
  try { inv = await api('/api/lists/' + cur.code + '/invites', { method: 'POST', body: {} }); }
  catch (e) { say(e.message); return; }
  const link = location.origin + location.pathname + '?lista=' + cur.code + '&convite=' + inv.invite;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ title: 'Cine Jusce', text: 'Entre na lista "' + cur.name + '" no Cine Jusce (link de uso único):', url: link }); } catch (_) {}
    return;
  }
  try { await navigator.clipboard.writeText(link); say('Convite copiado. Vale para 1 pessoa, por 24 horas.'); }
  catch (_) { prompt('Copie o convite (1 pessoa, 24 horas):', link); }
}

// Painel do dono: só por convite, remover e bloquear
function manageList() {
  const box = h('div', { class: 'manage' });
  const draw = () => {
    const others = cur.members.filter(m => m.id !== cur.owner_id);
    const only = h('input', { type: 'checkbox' });
    only.checked = !!cur.require_invite;
    only.onchange = async () => {
      try { await api('/api/lists/' + cur.code, { method: 'PATCH', body: { require_invite: only.checked } }); cur.require_invite = only.checked ? 1 : 0; }
      catch (e) { only.checked = !only.checked; say(e.message); }
    };
    box.replaceChildren(
      h('h3', {}, 'Gerenciar lista'),
      h('label', { class: 'chk' }, only, ' Só entra quem tiver convite'),
      h('p', {}, 'Cada convite vale para uma pessoa e vence em 24 horas.'),
      ...(others.length ? others.map(m => h('div', { class: 'mrow' }, h('span', {}, m.name),
        h('button', { class: 'cbtn', type: 'button', onclick: () => kick(m, false) }, 'Remover'),
        h('button', { class: 'cbtn', type: 'button', onclick: () => kick(m, true) }, 'Bloquear'))) : [h('p', {}, 'Ninguém além de você, por enquanto.')]),
      h('div', { class: 'actions' }, h('button', { class: 'cbtn', type: 'button', onclick: () => modal.close() }, 'Fechar')));
  };
  const kick = async (m, block) => {
    if (!confirm((block ? 'Bloquear ' : 'Remover ') + m.name + '?' + (block ? ' Esse aparelho não poderá voltar.' : ''))) return;
    try {
      await api('/api/lists/' + cur.code + '/members/' + m.id, { method: 'DELETE', body: { block } });
      cur.members = cur.members.filter(x => x.id !== m.id); renderHead(); draw();
    } catch (e) { say(e.message); }
  };
  const modal = openModal(box);
  draw();
}

/* ---------- início ---------- */
// Volta como anfitrião: recupera de qual lista e filme era a sala
function resume(r) { if (r && r.list) ctx = { list: r.list, token: r.token, tmdb_id: r.tmdb_id, hostName: r.hostName }; }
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
