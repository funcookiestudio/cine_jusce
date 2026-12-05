// Listas: criar, prévia, entrar, renomear/ligar convite e ler a lista completa.

import { CODE_CHARS, MAX_MEMBERS, ROOM_TTL } from './config.js';
import { json, readBody } from './http.js';
import { rand, cleanName } from './util.js';
import { newMember, deviceOf } from './auth.js';
import { allow, allowLight, turnstileOk } from './limits.js';
import { findInvite } from './members.js';

export async function createList(c) {
  const { request, env, origin, path, method, fail, code, me, owner } = c;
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
  return null;
}

export async function preview(c) {
  const { request, env, url, origin, method, fail, code, list, sub } = c;
  // Prévia (sem login): o nome da lista, para quem recebe o convite
  if (sub === 'preview' && method === 'GET') {
    if (!allowLight(request, 'preview', 60, 60)) return fail(429, 'Muitas consultas. Espere um instante.');
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE list_code = ?').bind(code).first();
    const inv = url.searchParams.get('invite');
    const invite_ok = !list.require_invite || (inv ? !!(await findInvite(env, code, inv)) : false);
    return json({ code, name: list.name, members: c.n, invite_required: !!list.require_invite, invite_ok }, 200, origin);
  }
  return null;
}

export async function join(c) {
  const { request, env, origin, method, fail, code, list, me, sub } = c;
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
  return null;
}

export async function patchList(c) {
  const { request, env, origin, method, fail, code, isOwner, sub } = c;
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
  return null;
}

export async function getList(c) {
  const { env, origin, method, code, list, me, owner, sub } = c;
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
        `SELECT r.room_code, r.name, r.tmdb_id, r.people, r.host_id, r.kind, COALESCE(mv.title, r.title) AS title, mv.year,
                COALESCE(mv.poster, r.cover) AS poster,
                (SELECT name FROM members WHERE id = r.host_id) AS host_name
           FROM rooms r LEFT JOIN movies mv ON mv.list_code = r.list_code AND mv.tmdb_id = r.tmdb_id
          WHERE r.list_code = ? AND r.updated_at > ? ORDER BY r.updated_at DESC`
      ).bind(code, now - ROOM_TTL).all(),
    ]);
    return json({ code, name: list.name, me, owner_id: owner, require_invite: list.require_invite ? 1 : 0, members: members.results, movies: movies.results, rooms: rooms.results }, 200, origin);
  }
  return null;
}

