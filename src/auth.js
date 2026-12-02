// Quem está chamando: membro (token), aparelho, dono da lista.

import { HEX } from './config.js';
import { rand, sha256 } from './util.js';

// Quem está chamando: "Authorization: Bearer <idDoMembro>.<segredo>" da lista informada.
export async function authMember(request, env, code) {
  const m = /^Bearer ([A-Za-z0-9]{12})\.([a-f0-9]{32})$/.exec(request.headers.get('Authorization') || '');
  if (!m) return null;
  const row = await env.DB.prepare('SELECT id, name, token_hash FROM members WHERE id = ? AND list_code = ?')
    .bind(m[1], code).first();
  if (!row || row.token_hash !== await sha256(m[2])) return null;
  return { id: row.id, name: row.name };
}

export async function newMember(env, code, name, device) {
  const id = rand(12, 'abcdefghijklmnopqrstuvwxyz0123456789');
  const secret = rand(32, HEX);
  await env.DB.prepare('INSERT INTO members (id, list_code, name, token_hash, created_at, device) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, code, name, await sha256(secret), Date.now(), device || null).run();
  return { id, name, token: id + '.' + secret };
}

// Identificador do aparelho (aleatório, criado no próprio aparelho). Só o hash é guardado.
export async function deviceOf(request) {
  const d = (request.headers.get('X-Device') || '').trim();
  return /^[a-f0-9]{16,64}$/.test(d) ? sha256('dev:' + d) : null;
}

// Dono: quem criou a lista; em listas antigas, o primeiro membro.
export async function ownerOf(env, list) {
  if (list.owner_id) return list.owner_id;
  const r = await env.DB.prepare('SELECT id FROM members WHERE list_code = ? ORDER BY created_at LIMIT 1').bind(list.code).first();
  return r ? r.id : null;
}
