// Salas: consultar o filme da sala (público) e abrir/renovar/fechar a sala (anfitrião).

import { MAX_ROOMS_PER_HOST, ROOM_TTL } from './config.js';
import { json, readBody } from './http.js';
import { cleanName } from './util.js';
import { allowLight } from './limits.js';
import { notifyRoom } from './notifications.js';

const COVER_OK = ['https://i.ytimg.com/vi/', 'https://media.rawg.io/'];

export async function roomInfo(c) {
  const { request, env, origin, path, method, fail } = c;
  // Qual filme passa numa sala (quem tem o código da sala vê o filme na tela de espera)
  const m = /^\/api\/rooms\/([A-Za-z0-9]{4,10})$/.exec(path);
  if (m && method === 'GET') {
    if (!allowLight(request, 'room', 60, 60)) return fail(429, 'Muitas consultas. Espere um instante.');
    const r = await env.DB.prepare(
      `SELECT r.tmdb_id, r.name, r.kind, r.title, r.cover, (SELECT name FROM members WHERE id = r.host_id) AS host_name FROM rooms r WHERE r.room_code = ?`
    ).bind(m[1].toUpperCase()).first();
    if (!r) return fail(404, 'Sala não encontrada.');
    return json({ tmdb_id: r.tmdb_id, kind: r.kind || 'movie', title: r.title || null, cover: r.cover || null, name: r.name || null, host_name: r.host_name || null }, 200, origin);
  }
  return null;
}

export async function putRoom(c) {
  const { request, env, origin, ctx, method, fail, code, list, me, sub, roomCode } = c;
  // Fase 3: sala aberta (o anfitrião avisa que está no ar e quantas pessoas há)
  if (sub === 'rooms' && roomCode && method === 'PUT') {
    const b = await readBody(request);
    // Sala de YouTube ou jogo: não depende de um filme da lista (tmdb_id 0); título e capa vêm do anfitrião
    const kind = b && (b.kind === 'yt' || b.kind === 'game') ? b.kind : null;
    const title = kind ? cleanName(b.title, 150) : null;
    const cover = kind && typeof b.cover === 'string' && COVER_OK.some(p => b.cover.startsWith(p)) && b.cover.length < 300 ? b.cover : null;
    if (kind && !title) return fail(400, 'Faltou o título.');
    const id = kind ? 0 : Number(b && b.tmdb_id);
    const people = Math.max(1, Math.min(50, Number(b && b.people) || 1));
    // "name" é opcional: sem ele, o nome que a sala já tem continua; vazio volta ao nome padrão
    const hasName = !!b && typeof b.name === 'string';
    const name = hasName ? (cleanName(b.name, 40) || null) : null;
    const has = kind ? { title } : await env.DB.prepare('SELECT title FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, id).first();
    if (!has) return fail(404, 'Filme não encontrado na lista.');
    const existed = await env.DB.prepare('SELECT 1 FROM rooms WHERE room_code = ?').bind(roomCode).first();
    // Anfitrião com muitas salas abertas ao mesmo tempo: barra (renovar a própria sala continua valendo)
    const open = await env.DB.prepare('SELECT COUNT(*) AS n FROM rooms WHERE host_id = ? AND updated_at > ? AND room_code != ?')
      .bind(me.id, Date.now() - ROOM_TTL, roomCode).first();
    if (open.n >= MAX_ROOMS_PER_HOST) return fail(429, 'Você já tem salas demais abertas. Feche alguma antes.');
    const r = await env.DB.prepare(
      `INSERT INTO rooms (room_code, list_code, tmdb_id, host_id, people, updated_at, name, kind, title, cover) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(room_code) DO UPDATE SET people = excluded.people, updated_at = excluded.updated_at,
         name = CASE WHEN ? THEN excluded.name ELSE rooms.name END
       WHERE rooms.host_id = excluded.host_id AND rooms.list_code = excluded.list_code`
    ).bind(roomCode, code, id, me.id, people, Date.now(), name, kind, title, cover, hasName ? 1 : 0).run();
    if (!r.meta.changes) return fail(403, 'Essa sala é de outra pessoa.');
    // Sala nova (não é só o aviso de "continuo aqui"): avisa o grupo
    if (!existed && ctx) ctx.waitUntil(notifyRoom(env, { code, listName: list.name, host: me, movieTitle: has.title, roomCode }).catch(e => console.error('notifyRoom', e && (e.stack || e.message || e))));
    return json({ ok: true }, 200, origin);
  }
  return null;
}

export async function deleteRoom(c) {
  const { env, origin, method, code, me, sub, roomCode } = c;
  if (sub === 'rooms' && roomCode && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM rooms WHERE room_code = ? AND list_code = ? AND host_id = ?').bind(roomCode, code, me.id).run();
    return json({ ok: true }, 200, origin);
  }
  return null;
}

