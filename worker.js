// Cloudflare Worker do Cine Jusce.
//
// - Serve o site (index.html e arquivos estáticos).
// - GET /turn-credentials: credenciais temporárias do TURN da Cloudflare
//   (Realtime > TURN Server), para o vídeo passar quando a conexão direta
//   entre as pessoas não é possível.
// - /api/*: catálogo de filmes dos grupos (busca no TMDB + listas no D1).
//
// As chaves ficam como SEGREDOS do Worker, nunca no código:
//   TURN_KEY_ID         -> "Turn Token ID" da chave TURN
//   TURN_KEY_API_TOKEN  -> "API Token" da chave TURN
//   TMDB_API_KEY        -> chave v3 da API do TMDB
// Configure em: Workers & Pages > cine-jusce > Settings > Variables and Secrets (tipo Secret).
// O banco D1 "cine-jusce-db" entra como binding DB (veja wrangler.jsonc).
//
// Avisos (Web Push): quando alguém abre uma sala, os outros membros da lista que ligaram os avisos
// recebem uma notificação. As chaves VAPID são geradas aqui mesmo e guardadas no D1 (push.js).

import { validEndpoint, vapidKeys, sendPush } from './push.js';

// Sites que podem pedir credenciais (o próprio Worker e a cópia no GitHub Pages).
const ALLOWED_ORIGINS = [
  'https://cine-jusce.funcookiestudio.workers.dev',
  'https://funcookiestudio.github.io',
];
// Só para desenvolver no computador (wrangler dev); vale apenas para /api.
const DEV_ORIGINS = ['http://localhost:8787', 'http://127.0.0.1:8787'];

function json(body, status, origin, extra) {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra };
  if (origin && (ALLOWED_ORIGINS.includes(origin) || DEV_ORIGINS.includes(origin))) {
    headers['access-control-allow-origin'] = origin;
    headers['vary'] = 'Origin';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

// Só atende o próprio site (ou a cópia no GitHub Pages).
// Navegadores mandam Origin em pedidos de outro site e Sec-Fetch-Site em todos;
// isso barra o uso casual por outros sites e scripts simples.
function allowedRequest(request, origins = ALLOWED_ORIGINS) {
  const origin = request.headers.get('Origin');
  if (origin) return origins.includes(origin);
  const site = request.headers.get('Sec-Fetch-Site');
  const referer = request.headers.get('Referer') || '';
  return site === 'same-origin' && origins.some(o => referer.startsWith(o + '/'));
}

async function turnCredentials(env, origin) {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json([], 503, origin);

  const r = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ttl: 43200 }), // válidas por 12 h (uma sessão longa de filme)
    }
  );
  if (!r.ok) return json([], 502, origin);

  const data = await r.json();
  const list = Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers].filter(Boolean);

  // Navegadores bloqueiam a porta 53; a própria Cloudflare recomenda remover essas URLs.
  const servers = list
    .map(s => ({ ...s, urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(u => !/:53(\?|$)/.test(u)) }))
    .filter(s => s.urls.length);

  return json(servers, 200, origin);
}

/* ======================= Catálogo (API) ======================= */

const TMDB_DEFAULT = 'https://api.themoviedb.org/3';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 letras/números, sem O/0/I/1
const HEX = '0123456789abcdef';
const MAX_MOVIES = 300;   // por lista
const MAX_MEMBERS = 30;   // por lista
const MAX_ROOMS_PER_HOST = 3;   // salas abertas ao mesmo tempo por anfitrião
const INVITE_TTL = 24 * 3600e3; // convite de uso único vale 24 h
const ROOM_TTL = 60000;   // sala some da lista se o anfitrião ficar 60 s sem avisar

// Tabelas criadas na primeira chamada (CREATE IF NOT EXISTS), sem passo manual.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS lists (
     code TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS members (
     id TEXT PRIMARY KEY,
     list_code TEXT NOT NULL REFERENCES lists(code),
     name TEXT NOT NULL,
     token_hash TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_members_list ON members(list_code)`,
  `CREATE TABLE IF NOT EXISTS movies (
     list_code TEXT NOT NULL REFERENCES lists(code),
     tmdb_id INTEGER NOT NULL,
     title TEXT NOT NULL,
     original_title TEXT,
     year TEXT,
     poster TEXT,
     backdrop TEXT,
     overview TEXT,
     runtime INTEGER,
     genres TEXT,
     director TEXT,
     cast TEXT,
     trailer TEXT,
     added_by TEXT NOT NULL,
     added_at INTEGER NOT NULL,
     watched INTEGER NOT NULL DEFAULT 0,
     watched_at INTEGER,
     PRIMARY KEY (list_code, tmdb_id)
   )`,
  // "Quero ver": um voto por pessoa por filme
  `CREATE TABLE IF NOT EXISTS votes (
     list_code TEXT NOT NULL,
     tmdb_id INTEGER NOT NULL,
     member_id TEXT NOT NULL,
     PRIMARY KEY (list_code, tmdb_id, member_id)
   )`,
  // Salas abertas agora; o anfitrião renova updated_at a cada ~25 s
  `CREATE TABLE IF NOT EXISTS rooms (
     room_code TEXT PRIMARY KEY,
     list_code TEXT NOT NULL,
     tmdb_id INTEGER NOT NULL,
     host_id TEXT NOT NULL,
     people INTEGER NOT NULL DEFAULT 1,
     updated_at INTEGER NOT NULL,
     name TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS idx_rooms_list ON rooms(list_code)`,
  // Avisos: um aparelho (endpoint) pode estar inscrito em várias listas
  `CREATE TABLE IF NOT EXISTS push_subs (
     endpoint TEXT NOT NULL,
     list_code TEXT NOT NULL,
     member_id TEXT NOT NULL,
     p256dh TEXT NOT NULL,
     auth TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (endpoint, list_code)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_push_list ON push_subs(list_code)`,
  // Chaves VAPID do Worker (uma linha só)
  `CREATE TABLE IF NOT EXISTS push_keys (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     public_key TEXT NOT NULL,
     private_jwk TEXT NOT NULL
   )`,
  // Convites de uso único (guardamos só o hash do convite)
  `CREATE TABLE IF NOT EXISTS invites (
     token_hash TEXT PRIMARY KEY,
     list_code TEXT NOT NULL,
     created_by TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     used_by TEXT,
     used_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS idx_invites_list ON invites(list_code)`,
  // Bloqueados: valem para o aparelho (hash do identificador do aparelho), sem guardar quem é a pessoa
  `CREATE TABLE IF NOT EXISTS bans (
     list_code TEXT NOT NULL,
     device TEXT NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (list_code, device)
   )`,
  // Contagem de usos por janela de tempo (limite de uso); a chave é um hash, nunca o IP puro
  `CREATE TABLE IF NOT EXISTS hits (
     k TEXT NOT NULL,
     w INTEGER NOT NULL,
     n INTEGER NOT NULL,
     PRIMARY KEY (k, w)
   )`,
];
let schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.batch(SCHEMA.map(s => db.prepare(s)));
      // Bancos criados antes do nome da sala não têm a coluna "name"
      const cols = await db.prepare('PRAGMA table_info(rooms)').all();
      if (!cols.results.some(c => c.name === 'name')) await db.prepare('ALTER TABLE rooms ADD COLUMN name TEXT').run();
      // Dono da lista e "só com convite". Listas antigas continuam abertas (require_invite = 0) até o dono ligar.
      const lcols = await db.prepare('PRAGMA table_info(lists)').all();
      if (!lcols.results.some(c => c.name === 'owner_id')) await db.prepare('ALTER TABLE lists ADD COLUMN owner_id TEXT').run();
      if (!lcols.results.some(c => c.name === 'require_invite')) await db.prepare('ALTER TABLE lists ADD COLUMN require_invite INTEGER NOT NULL DEFAULT 0').run();
      const mcols = await db.prepare('PRAGMA table_info(members)').all();
      if (!mcols.results.some(c => c.name === 'device')) await db.prepare('ALTER TABLE members ADD COLUMN device TEXT').run();
    })().catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

function rand(n, chars) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, b => chars[b % chars.length]).join('');
}
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), b => HEX[b >> 4] + HEX[b & 15]).join('');
}
const cleanName = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const validCode = c => /^[A-Z2-9]{8}$/.test(c) && !/[OI]/.test(c);

async function readBody(request) {
  if (Number(request.headers.get('content-length') || 0) > 4096) return null;
  try { return await request.json(); } catch { return null; }
}

// Quem está chamando: "Authorization: Bearer <idDoMembro>.<segredo>" da lista informada.
async function authMember(request, env, code) {
  const m = /^Bearer ([A-Za-z0-9]{12})\.([a-f0-9]{32})$/.exec(request.headers.get('Authorization') || '');
  if (!m) return null;
  const row = await env.DB.prepare('SELECT id, name, token_hash FROM members WHERE id = ? AND list_code = ?')
    .bind(m[1], code).first();
  if (!row || row.token_hash !== await sha256(m[2])) return null;
  return { id: row.id, name: row.name };
}

async function newMember(env, code, name, device) {
  const id = rand(12, 'abcdefghijklmnopqrstuvwxyz0123456789');
  const secret = rand(32, HEX);
  await env.DB.prepare('INSERT INTO members (id, list_code, name, token_hash, created_at, device) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, code, name, await sha256(secret), Date.now(), device || null).run();
  return { id, name, token: id + '.' + secret };
}

// Identificador do aparelho (aleatório, criado no próprio aparelho). Só o hash é guardado.
async function deviceOf(request) {
  const d = (request.headers.get('X-Device') || '').trim();
  return /^[a-f0-9]{16,64}$/.test(d) ? sha256('dev:' + d) : null;
}

// Dono: quem criou a lista; em listas antigas, o primeiro membro.
async function ownerOf(env, list) {
  if (list.owner_id) return list.owner_id;
  const r = await env.DB.prepare('SELECT id FROM members WHERE list_code = ? ORDER BY created_at LIMIT 1').bind(list.code).first();
  return r ? r.id : null;
}

/* ---- Limite de uso ----
   Criação e entrada contam no banco (vale para todas as instâncias do Worker). Para consultas leves
   (busca, filmes) há uma contagem na memória, sem custo, que segura abusos grosseiros. */
const clientIp = request => request.headers.get('CF-Connecting-IP') || '0';
async function allow(env, request, name, max, seconds) {
  const win = Math.floor(Date.now() / (seconds * 1000));
  const k = (await sha256(name + '|' + clientIp(request) + '|' + (env.RL_SALT || 'cj'))).slice(0, 24);
  const r = await env.DB.prepare(
    'INSERT INTO hits (k, w, n) VALUES (?, ?, 1) ON CONFLICT(k, w) DO UPDATE SET n = n + 1 RETURNING n'
  ).bind(k, win).first();
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM hits WHERE w < ?').bind(win - 2 * Math.ceil(86400 / seconds)).run().catch(() => {});
  return r.n <= max;
}
const memHits = new Map();
function allowLight(request, name, max, seconds) {
  const win = Math.floor(Date.now() / (seconds * 1000)), k = name + '|' + clientIp(request);
  const cur = memHits.get(k);
  if (!cur || cur.w !== win) { if (memHits.size > 5000) memHits.clear(); memHits.set(k, { w: win, n: 1 }); return true; }
  return ++cur.n <= max;
}

// Verificação "não sou robô" (Cloudflare Turnstile). Só exige quando TURNSTILE_SECRET está configurado.
async function turnstileOk(env, request, token) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: clientIp(request) });
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const d = await r.json();
    return !!d.success;
  } catch (_) { return false; }
}

/* ---- TMDB ---- */
async function tmdb(env, path, params) {
  const base = env.TMDB_BASE || TMDB_DEFAULT;
  if (!env.TMDB_API_KEY && base === TMDB_DEFAULT) throw Object.assign(new Error('sem chave'), { status: 503 });
  const u = new URL(base + path);
  u.searchParams.set('api_key', env.TMDB_API_KEY || 'dev');
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const r = await fetch(u, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (r.status === 404) throw Object.assign(new Error('não achei'), { status: 404 });
  if (!r.ok) throw Object.assign(new Error('TMDB ' + r.status), { status: 502 });
  return r.json();
}

const shortMovie = d => ({
  tmdb_id: d.id,
  title: d.title || d.original_title || '',
  year: (d.release_date || '').slice(0, 4),
  poster: d.poster_path || null,
  overview: d.overview || '',
});

// Texto com letras que não são do alfabeto latino (japonês, coreano, russo, árabe…)
const NON_LATIN = /[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}\p{M}]/u;
// Nome de pessoa em letras latinas: "宮崎駿" vira "宮崎駿 (Hayao Miyazaki)". Se não achar, mantém o nome.
async function latinName(env, person) {
  const name = person.name || '';
  if (!NON_LATIN.test(name)) return name;
  try {
    const p = await tmdb(env, `/person/${person.id}`, { language: 'en-US' });
    const alt = (p.also_known_as || []).find(n => n && !NON_LATIN.test(n));
    return alt && alt !== name ? `${name} (${alt})` : name;
  } catch (_) { return name; }
}
async function latinNames(env, people) {
  return (await Promise.all(people.map(p => latinName(env, p)))).join(', ');
}

async function movieDetails(env, id) {
  const q = { language: 'pt-BR', append_to_response: 'credits,videos', include_video_language: 'pt,en,null' };
  const d = await tmdb(env, `/movie/${id}`, q);
  let en = null; // versão em inglês (título e sinopse de reserva)
  const needEn = !d.overview || NON_LATIN.test(d.title || d.original_title || '');
  if (needEn) { try { en = await tmdb(env, `/movie/${id}`, { language: 'en-US' }); } catch (_) {} }
  if (!d.overview && en) d.overview = en.overview || '';
  let title = d.title || d.original_title || '';
  // título em outro alfabeto: mostra também o título em inglês
  if (NON_LATIN.test(title) && en && en.title && !NON_LATIN.test(en.title) && en.title !== title) title = `${title} (${en.title})`;
  const vids = ((d.videos && d.videos.results) || []).filter(v => v.site === 'YouTube' && v.type === 'Trailer');
  const vid = vids.find(v => v.iso_639_1 === 'pt') || vids[0];
  const crew = (d.credits && d.credits.crew) || [];
  const cast = (d.credits && d.credits.cast) || [];
  const [director, castTxt] = await Promise.all([
    latinNames(env, crew.filter(c => c.job === 'Director').slice(0, 3)),
    latinNames(env, cast.slice(0, 8)),
  ]);
  return {
    tmdb_id: d.id,
    title,
    original_title: d.original_title || '',
    year: (d.release_date || '').slice(0, 4),
    poster: d.poster_path || null,
    backdrop: d.backdrop_path || null,
    overview: d.overview || '',
    runtime: d.runtime || null,
    genres: (d.genres || []).map(g => g.name).join(', '),
    director,
    cast: castTxt,
    trailer: vid ? vid.key : null,
  };
}

// Avisa os outros membros da lista que uma sala abriu (quem ligou os avisos). Roda depois da resposta.
async function notifyRoom(env, { code, listName, host, movieTitle, roomCode }) {
  const subs = await env.DB.prepare(
    'SELECT endpoint, p256dh, auth FROM push_subs WHERE list_code = ? AND member_id != ?'
  ).bind(code, host.id).all();
  if (!subs.results.length) return;
  const keys = await vapidKeys(env.DB);
  const message = {
    title: host.name + ' abriu uma sala',
    body: movieTitle + ' · ' + listName,
    url: './#' + roomCode,
    tag: 'sala-' + roomCode,
  };
  const dead = [];
  await Promise.all(subs.results.map(async s => {
    try { if (!(await sendPush(keys, s, message))) dead.push(s.endpoint); }
    catch (e) { console.error('push falhou', e && (e.message || e)); }
  }));
  // Inscrições que o navegador cancelou saem do banco
  if (dead.length) await env.DB.batch(dead.map(e => env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(e)));
}

async function findInvite(env, code, invite) {
  if (!/^[a-z0-9]{20}$/.test(invite)) return null;
  return env.DB.prepare('SELECT token_hash FROM invites WHERE token_hash = ? AND list_code = ? AND used_at IS NULL AND expires_at > ?')
    .bind(await sha256('inv:' + invite), code, Date.now()).first();
}

async function api(request, env, url, origin, ctx) {
  const path = url.pathname;
  const method = request.method;
  const fail = (status, error) => json({ error }, status, origin);

  if (!env.DB) return fail(503, 'banco indisponível');
  await ensureSchema(env.DB);

  // Chave pública dos avisos (o navegador precisa dela para se inscrever)
  if (path === '/api/push-key' && method === 'GET') {
    return json({ key: (await vapidKeys(env.DB)).publicKey }, 200, origin);
  }

  // Configuração pública do app (chave pública da verificação anti-robô, se houver)
  if (path === '/api/config' && method === 'GET') return json({ turnstile_site_key: env.TURNSTILE_SITE_KEY || null }, 200, origin);

  // Busca no TMDB
  if (path === '/api/search' && method === 'GET') {
    if (!allowLight(request, 'search', 60, 60)) return fail(429, 'Muitas buscas. Espere um instante.');
    const q = cleanName(url.searchParams.get('q'), 100);
    if (q.length < 2) return json([], 200, origin);
    const d = await tmdb(env, '/search/movie', { language: 'pt-BR', query: q, include_adult: 'false', page: '1' });
    return json((d.results || []).slice(0, 20).map(shortMovie), 200, origin);
  }
  let m = /^\/api\/movie\/(\d{1,9})$/.exec(path);
  if (m && method === 'GET') {
    if (!allowLight(request, 'movie', 90, 60)) return fail(429, 'Muitas consultas. Espere um instante.');
    return json(await movieDetails(env, m[1]), 200, origin);
  }

  // Qual filme passa numa sala (quem tem o código da sala vê o filme na tela de espera)
  m = /^\/api\/rooms\/([A-Za-z0-9]{4,10})$/.exec(path);
  if (m && method === 'GET') {
    if (!allowLight(request, 'room', 60, 60)) return fail(429, 'Muitas consultas. Espere um instante.');
    const r = await env.DB.prepare(
      `SELECT r.tmdb_id, r.name, (SELECT name FROM members WHERE id = r.host_id) AS host_name FROM rooms r WHERE r.room_code = ?`
    ).bind(m[1].toUpperCase()).first();
    if (!r) return fail(404, 'Sala não encontrada.');
    return json({ tmdb_id: r.tmdb_id, name: r.name || null, host_name: r.host_name || null }, 200, origin);
  }

  // Criar lista
  if (path === '/api/lists' && method === 'POST') {
    const b = await readBody(request);
    const name = cleanName(b && b.name, 40);
    const me = cleanName(b && b.member_name, 24);
    if (!name || !me) return fail(400, 'Informe o nome da lista e o seu nome.');
    if (!await allow(env, request, 'create-list', 5, 3600)) return fail(429, 'Muitas listas criadas por aqui. Tente mais tarde.');
    if (!await turnstileOk(env, request, b && b.turnstile)) return fail(403, 'Confirme que você não é um robô e tente de novo.');
    let code;
    for (let i = 0; i < 5; i++) {
      code = rand(8, CODE_CHARS);
      const dup = await env.DB.prepare('SELECT 1 FROM lists WHERE code = ?').bind(code).first();
      if (!dup) break;
      code = null;
    }
    if (!code) return fail(500, 'Tente de novo.');
    await env.DB.prepare('INSERT INTO lists (code, name, created_at, require_invite) VALUES (?, ?, ?, 1)').bind(code, name, Date.now()).run();
    const member = await newMember(env, code, me, await deviceOf(request));
    await env.DB.prepare('UPDATE lists SET owner_id = ? WHERE code = ?').bind(member.id, code).run();
    return json({ code, name, member, owner: true }, 201, origin);
  }

  m = /^\/api\/lists\/([A-Z2-9]{8})(?:\/(preview|join|movies|rooms|push|invites|members)(?:\/([A-Za-z0-9]{1,12})(?:\/(vote))?)?)?$/.exec(path);
  if (!m || !validCode(m[1])) return fail(404, 'não encontrado');
  const [, code, sub, seg, action] = m;
  const movieId = sub === 'movies' && /^\d{1,9}$/.test(seg || '') ? seg : null;
  const roomCode = sub === 'rooms' && /^[A-Z0-9]{6}$/.test(seg || '') ? seg : null;
  const memberId = sub === 'members' && /^[a-z0-9]{12}$/.test(seg || '') ? seg : null;
  if (seg && !movieId && !roomCode && !memberId) return fail(404, 'não encontrado');

  const list = await env.DB.prepare('SELECT code, name, owner_id, require_invite FROM lists WHERE code = ?').bind(code).first();
  if (!list) return fail(404, 'Lista não encontrada.');

  // Prévia (sem login): o nome da lista, para quem recebe o convite
  if (sub === 'preview' && method === 'GET') {
    if (!allowLight(request, 'preview', 60, 60)) return fail(429, 'Muitas consultas. Espere um instante.');
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE list_code = ?').bind(code).first();
    const inv = url.searchParams.get('invite');
    const invite_ok = !list.require_invite || (inv ? !!(await findInvite(env, code, inv)) : false);
    return json({ code, name: list.name, members: c.n, invite_required: !!list.require_invite, invite_ok }, 200, origin);
  }

  // Entrar na lista: com o código (listas abertas) ou com um convite de uso único
  if (sub === 'join' && method === 'POST') {
    const b = await readBody(request);
    const me = cleanName(b && b.name, 24);
    if (!me) return fail(400, 'Informe o seu nome.');
    if (!await allow(env, request, 'join', 20, 3600)) return fail(429, 'Muitas tentativas. Tente mais tarde.');
    const device = await deviceOf(request);
    if (device && await env.DB.prepare('SELECT 1 FROM bans WHERE list_code = ? AND device = ?').bind(code, device).first())
      return fail(403, 'Você não pode entrar nesta lista.');
    let inviteHash = null;
    if (list.require_invite) {
      const inv = b && typeof b.invite === 'string' ? b.invite : '';
      const row = inv ? await findInvite(env, code, inv) : null;
      if (!row) return fail(403, 'Esse convite não vale mais. Peça um novo link a quem criou a lista.');
      // reserva o convite de forma atômica: só uma pessoa consegue usá-lo
      const claim = await env.DB.prepare('UPDATE invites SET used_at = ?, used_by = ? WHERE token_hash = ? AND used_at IS NULL')
        .bind(Date.now(), 'pendente', row.token_hash).run();
      if (!claim.meta.changes) return fail(403, 'Esse convite já foi usado. Peça um novo link a quem criou a lista.');
      inviteHash = row.token_hash;
    }
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE list_code = ?').bind(code).first();
    if (c.n >= MAX_MEMBERS) {
      if (inviteHash) await env.DB.prepare('UPDATE invites SET used_at = NULL, used_by = NULL WHERE token_hash = ?').bind(inviteHash).run();
      return fail(403, 'A lista está cheia.');
    }
    const member = await newMember(env, code, me, device);
    if (inviteHash) await env.DB.prepare('UPDATE invites SET used_by = ? WHERE token_hash = ?').bind(member.id, inviteHash).run();
    return json({ code, name: list.name, member }, 201, origin);
  }

  // Daqui para baixo, só membros da lista
  const me = await authMember(request, env, code);
  if (!me) return fail(401, 'Entre na lista primeiro.');

  const owner = await ownerOf(env, list);
  const isOwner = owner === me.id;
  // Listas antigas ainda sem dono: grava quem é para não mudar depois
  if (!list.owner_id && owner) await env.DB.prepare('UPDATE lists SET owner_id = ? WHERE code = ? AND owner_id IS NULL').bind(owner, code).run();

  if (!sub && method === 'PATCH') {
    const b = await request.json().catch(() => null);
    // "Só com convite" liga/desliga: só o dono
    if (b && typeof b.require_invite === 'boolean') {
      if (!isOwner) return fail(403, 'Só quem criou a lista pode mudar isso.');
      await env.DB.prepare('UPDATE lists SET require_invite = ? WHERE code = ?').bind(b.require_invite ? 1 : 0, code).run();
      return json({ ok: true, require_invite: b.require_invite ? 1 : 0 }, 200, origin);
    }
    // qualquer membro pode renomear a lista
    const name = cleanName(b && b.name, 40);
    if (!name) return fail(400, 'Dê um nome para a lista.');
    await env.DB.prepare('UPDATE lists SET name = ? WHERE code = ?').bind(name, code).run();
    return json({ ok: true, name }, 200, origin);
  }

  // Novo convite de uso único (só o dono)
  if (sub === 'invites' && !seg && method === 'POST') {
    if (!isOwner) return fail(403, 'Só quem criou a lista pode convidar.');
    if (!await allow(env, request, 'invite', 30, 3600)) return fail(429, 'Muitos convites. Tente mais tarde.');
    const invite = rand(20, 'abcdefghijklmnopqrstuvwxyz0123456789');
    const now = Date.now();
    await env.DB.prepare('INSERT INTO invites (token_hash, list_code, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
      .bind(await sha256('inv:' + invite), code, me.id, now, now + INVITE_TTL).run();
    await env.DB.prepare('DELETE FROM invites WHERE expires_at < ?').bind(now - 7 * 86400e3).run(); // faxina
    return json({ invite, expires_at: now + INVITE_TTL }, 201, origin);
  }

  // Remover (e, se quiser, bloquear) alguém da lista (só o dono)
  if (sub === 'members' && memberId && method === 'DELETE') {
    if (!isOwner) return fail(403, 'Só quem criou a lista pode remover pessoas.');
    if (memberId === owner) return fail(400, 'O dono não pode ser removido.');
    const b = await readBody(request);
    const target = await env.DB.prepare('SELECT id, device FROM members WHERE id = ? AND list_code = ?').bind(memberId, code).first();
    if (!target) return fail(404, 'Pessoa não encontrada.');
    const stmts = [
      env.DB.prepare('DELETE FROM members WHERE id = ?').bind(memberId),
      env.DB.prepare('DELETE FROM votes WHERE list_code = ? AND member_id = ?').bind(code, memberId),
      env.DB.prepare('DELETE FROM rooms WHERE list_code = ? AND host_id = ?').bind(code, memberId),
    ];
    if (b && b.block && target.device)
      stmts.push(env.DB.prepare('INSERT OR IGNORE INTO bans (list_code, device, at) VALUES (?, ?, ?)').bind(code, target.device, Date.now()));
    await env.DB.batch(stmts);
    return json({ ok: true, blocked: !!(b && b.block && target.device) }, 200, origin);
  }

  if (!sub && method === 'GET') {
    const now = Date.now();
    await env.DB.prepare('DELETE FROM rooms WHERE updated_at < ?').bind(now - 3600000).run(); // faxina
    const [members, movies, rooms] = await Promise.all([
      env.DB.prepare('SELECT id, name FROM members WHERE list_code = ? ORDER BY created_at').bind(code).all(),
      env.DB.prepare(
        `SELECT mv.tmdb_id, mv.title, mv.original_title, mv.year, mv.poster, mv.backdrop, mv.overview, mv.runtime,
                mv.genres, mv.director, mv.cast, mv.trailer, mv.added_by, mv.added_at, mv.watched, mv.watched_at,
                (SELECT name FROM members WHERE id = mv.added_by) AS added_by_name,
                (SELECT COUNT(*) FROM votes v WHERE v.list_code = mv.list_code AND v.tmdb_id = mv.tmdb_id) AS votes,
                EXISTS(SELECT 1 FROM votes v WHERE v.list_code = mv.list_code AND v.tmdb_id = mv.tmdb_id AND v.member_id = ?) AS my_vote
           FROM movies mv WHERE mv.list_code = ? ORDER BY mv.added_at DESC`
      ).bind(me.id, code).all(),
      env.DB.prepare(
        `SELECT r.room_code, r.name, r.tmdb_id, r.people, r.host_id, mv.title, mv.year, mv.poster,
                (SELECT name FROM members WHERE id = r.host_id) AS host_name
           FROM rooms r JOIN movies mv ON mv.list_code = r.list_code AND mv.tmdb_id = r.tmdb_id
          WHERE r.list_code = ? AND r.updated_at > ? ORDER BY r.updated_at DESC`
      ).bind(code, now - ROOM_TTL).all(),
    ]);
    return json({ code, name: list.name, me, owner_id: owner, require_invite: list.require_invite ? 1 : 0, members: members.results, movies: movies.results, rooms: rooms.results }, 200, origin);
  }

  // Adicionar filme (os dados vêm do TMDB, nunca do navegador)
  if (sub === 'movies' && !seg && method === 'POST') {
    const b = await readBody(request);
    const id = Number(b && b.tmdb_id);
    if (!Number.isInteger(id) || id < 1 || id > 999999999) return fail(400, 'Filme inválido.');
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM movies WHERE list_code = ?').bind(code).first();
    if (c.n >= MAX_MOVIES) return fail(403, 'A lista chegou ao limite de filmes.');
    const dup = await env.DB.prepare('SELECT 1 FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, id).first();
    if (dup) return fail(409, 'Esse filme já está na lista.');
    const d = await movieDetails(env, id);
    await env.DB.prepare(
      `INSERT INTO movies (list_code, tmdb_id, title, original_title, year, poster, backdrop, overview, runtime,
                           genres, director, cast, trailer, added_by, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(code, d.tmdb_id, d.title, d.original_title, d.year, d.poster, d.backdrop, d.overview, d.runtime,
           d.genres, d.director, d.cast, d.trailer, me.id, Date.now()).run();
    return json({ ...d, added_by: me.id, added_by_name: me.name, added_at: Date.now(), watched: 0 }, 201, origin);
  }

  // Marcar como assistido (qualquer membro)
  if (sub === 'movies' && movieId && !action && method === 'PATCH') {
    const b = await readBody(request);
    const on = b && b.watched ? 1 : 0;
    const r = await env.DB.prepare('UPDATE movies SET watched = ?, watched_at = ? WHERE list_code = ? AND tmdb_id = ?')
      .bind(on, on ? Date.now() : null, code, Number(movieId)).run();
    if (!r.meta.changes) return fail(404, 'Filme não encontrado.');
    return json({ ok: true }, 200, origin);
  }

  // Remover filme (só quem adicionou)
  if (sub === 'movies' && movieId && !action && method === 'DELETE') {
    const row = await env.DB.prepare('SELECT added_by FROM movies WHERE list_code = ? AND tmdb_id = ?')
      .bind(code, Number(movieId)).first();
    if (!row) return fail(404, 'Filme não encontrado.');
    if (row.added_by !== me.id) return fail(403, 'Só quem adicionou pode remover.');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)),
      env.DB.prepare('DELETE FROM votes WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)),
      env.DB.prepare('DELETE FROM rooms WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)),
    ]);
    return json({ ok: true }, 200, origin);
  }

  // Fase 4: "quero ver" (liga/desliga o voto de quem chamou)
  if (sub === 'movies' && movieId && action === 'vote' && method === 'POST') {
    const b = await readBody(request);
    const has = await env.DB.prepare('SELECT 1 FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)).first();
    if (!has) return fail(404, 'Filme não encontrado.');
    if (b && b.on) {
      await env.DB.prepare('INSERT OR IGNORE INTO votes (list_code, tmdb_id, member_id) VALUES (?, ?, ?)').bind(code, Number(movieId), me.id).run();
    } else {
      await env.DB.prepare('DELETE FROM votes WHERE list_code = ? AND tmdb_id = ? AND member_id = ?').bind(code, Number(movieId), me.id).run();
    }
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM votes WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)).first();
    return json({ votes: c.n, my_vote: b && b.on ? 1 : 0 }, 200, origin);
  }

  // Avisos de sala: ligar (POST) e desligar (DELETE) neste aparelho, para esta lista
  if (sub === 'push' && !seg && method === 'POST') {
    const b = await readBody(request);
    const endpoint = b && b.endpoint, keys = b && b.keys;
    const p256dh = keys && keys.p256dh, authKey = keys && keys.auth;
    if (!validEndpoint(endpoint) || typeof p256dh !== 'string' || typeof authKey !== 'string'
        || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(authKey)) return fail(400, 'Inscrição inválida.');
    await env.DB.prepare(
      `INSERT INTO push_subs (endpoint, list_code, member_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint, list_code) DO UPDATE SET member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth`
    ).bind(endpoint, code, me.id, p256dh, authKey, Date.now()).run();
    return json({ ok: true }, 200, origin);
  }
  if (sub === 'push' && !seg && method === 'DELETE') {
    const b = await readBody(request);
    if (!b || typeof b.endpoint !== 'string') return fail(400, 'Inscrição inválida.');
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND list_code = ? AND member_id = ?')
      .bind(b.endpoint, code, me.id).run();
    return json({ ok: true }, 200, origin);
  }

  // Fase 3: sala aberta (o anfitrião avisa que está no ar e quantas pessoas há)
  if (sub === 'rooms' && roomCode && method === 'PUT') {
    const b = await readBody(request);
    const id = Number(b && b.tmdb_id);
    const people = Math.max(1, Math.min(50, Number(b && b.people) || 1));
    // "name" é opcional: sem ele, o nome que a sala já tem continua; vazio volta ao nome padrão
    const hasName = !!b && typeof b.name === 'string';
    const name = hasName ? (cleanName(b.name, 40) || null) : null;
    const has = await env.DB.prepare('SELECT title FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, id).first();
    if (!has) return fail(404, 'Filme não encontrado na lista.');
    const existed = await env.DB.prepare('SELECT 1 FROM rooms WHERE room_code = ?').bind(roomCode).first();
    // Anfitrião com muitas salas abertas ao mesmo tempo: barra (renovar a própria sala continua valendo)
    const open = await env.DB.prepare('SELECT COUNT(*) AS n FROM rooms WHERE host_id = ? AND updated_at > ? AND room_code != ?')
      .bind(me.id, Date.now() - ROOM_TTL, roomCode).first();
    if (open.n >= MAX_ROOMS_PER_HOST) return fail(429, 'Você já tem salas demais abertas. Feche alguma antes.');
    const r = await env.DB.prepare(
      `INSERT INTO rooms (room_code, list_code, tmdb_id, host_id, people, updated_at, name) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(room_code) DO UPDATE SET people = excluded.people, updated_at = excluded.updated_at,
         name = CASE WHEN ? THEN excluded.name ELSE rooms.name END
       WHERE rooms.host_id = excluded.host_id AND rooms.list_code = excluded.list_code`
    ).bind(roomCode, code, id, me.id, people, Date.now(), name, hasName ? 1 : 0).run();
    if (!r.meta.changes) return fail(403, 'Essa sala é de outra pessoa.');
    // Sala nova (não é só o aviso de "continuo aqui"): avisa o grupo
    if (!existed && ctx) ctx.waitUntil(notifyRoom(env, { code, listName: list.name, host: me, movieTitle: has.title, roomCode }).catch(e => console.error('notifyRoom', e && (e.stack || e.message || e))));
    return json({ ok: true }, 200, origin);
  }
  if (sub === 'rooms' && roomCode && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM rooms WHERE room_code = ? AND list_code = ? AND host_id = ?').bind(roomCode, code, me.id).run();
    return json({ ok: true }, 200, origin);
  }

  return fail(405, 'método não permitido');
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/turn-credentials' && request.method === 'GET') {
      const origin = request.headers.get('Origin') || url.origin;
      if (!allowedRequest(request)) return json([], 403, origin);
      return turnCredentials(env, origin);
    }

    if (url.pathname.startsWith('/api/')) {
      const origins = [...ALLOWED_ORIGINS, ...DEV_ORIGINS];
      const origin = request.headers.get('Origin') || url.origin;
      if (request.method === 'OPTIONS') { // pré-voo do navegador (site no GitHub Pages)
        if (!allowedRequest(request, origins)) return new Response(null, { status: 403 });
        return new Response(null, { status: 204, headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'access-control-allow-headers': 'Authorization, Content-Type, X-Device',
          'access-control-max-age': '86400',
          'vary': 'Origin',
        } });
      }
      if (!allowedRequest(request, origins)) return json({ error: 'não permitido' }, 403, origin);
      try {
        return await api(request, env, url, origin, ctx);
      } catch (e) {
        if (!e.status || e.status >= 500) console.error('api', request.method, url.pathname, e && (e.stack || e.message || e)); // aparece nos logs do Cloudflare
        return json({ error: e.status === 404 ? 'Não encontrado.' : 'Erro no servidor. Tente de novo.' }, e.status || 500, origin);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
