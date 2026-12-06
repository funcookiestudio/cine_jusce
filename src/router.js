// Roteador: valida banco, resolve a rota e entrega ao módulo responsável.

import { json } from './http.js';
import { validCode } from './util.js';
import { ensureSchema } from './db.js';
import { authMember, ownerOf } from './auth.js';
import { appConfig } from './limits.js';
import { pushKey, pushSubscribe, pushUnsubscribe } from './notifications.js';
import { createInvite, removeMember } from './members.js';
import { createList, preview, join, patchList, getList } from './lists.js';
import { search, movieInfo, addMovie, setWatched, removeMovie, vote } from './movies.js';
import { youtube } from './youtube.js';
import { suggest } from './suggest.js';
import { games } from './games.js';
import { roomInfo, putRoom, deleteRoom } from './rooms.js';

export async function api(request, env, url, origin, ctx) {
  const path = url.pathname;
  const method = request.method;
  const fail = (status, error) => json({ error }, status, origin);

  if (!env.DB) return fail(503, 'banco indisponível');
  await ensureSchema(env.DB);
  const c = { request, env, url, origin, ctx, path, method, fail };

  // Rotas públicas (sem lista)
  for (const h of [pushKey, appConfig, search, youtube, games, movieInfo, roomInfo, createList]) {
    const r = await h(c);
    if (r) return r;
  }

  const m = /^\/api\/lists\/([A-Z2-9]{8})(?:\/(preview|join|movies|rooms|push|invites|members|suggest)(?:\/([A-Za-z0-9]{1,12})(?:\/(vote))?)?)?$/.exec(path);
  if (!m || !validCode(m[1])) return fail(404, 'não encontrado');
  const [, code, sub, seg, action] = m;
  const movieId = sub === 'movies' && /^\d{1,9}$/.test(seg || '') ? seg : null;
  const roomCode = sub === 'rooms' && /^[A-Z0-9]{6}$/.test(seg || '') ? seg : null;
  const memberId = sub === 'members' && /^[a-z0-9]{12}$/.test(seg || '') ? seg : null;
  if (seg && !movieId && !roomCode && !memberId) return fail(404, 'não encontrado');

  const list = await env.DB.prepare('SELECT code, name, owner_id, require_invite FROM lists WHERE code = ?').bind(code).first();
  if (!list) return fail(404, 'Lista não encontrada.');
  Object.assign(c, { code, sub, seg, action, movieId, roomCode, memberId, list });

  // Sem login: prévia e entrada
  for (const h of [preview, join]) {
    const r = await h(c);
    if (r) return r;
  }

  // Daqui para baixo, só membros da lista
  const me = await authMember(request, env, code);
  if (!me) return fail(401, 'Entre na lista primeiro.');

  const owner = await ownerOf(env, list);
  const isOwner = owner === me.id;
  // Listas antigas ainda sem dono: grava quem é para não mudar depois
  if (!list.owner_id && owner) await env.DB.prepare('UPDATE lists SET owner_id = ? WHERE code = ? AND owner_id IS NULL').bind(owner, code).run();
  Object.assign(c, { me, owner, isOwner });

  // Só membros
  for (const h of [suggest, patchList, createInvite, removeMember, getList, addMovie, setWatched, removeMovie, vote, pushSubscribe, pushUnsubscribe, putRoom, deleteRoom]) {
    const r = await h(c);
    if (r) return r;
  }

  return fail(405, 'método não permitido');
}
