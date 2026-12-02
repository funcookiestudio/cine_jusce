// Convites de uso único e remoção/bloqueio de participantes (só o dono).

import { INVITE_TTL } from './config.js';
import { json, readBody } from './http.js';
import { rand, sha256 } from './util.js';
import { allow } from './limits.js';

export async function findInvite(env, code, invite) {
  if (!/^[a-z0-9]{20}$/.test(invite)) return null;
  return env.DB.prepare('SELECT token_hash FROM invites WHERE token_hash = ? AND list_code = ? AND used_at IS NULL AND expires_at > ?')
    .bind(await sha256('inv:' + invite), code, Date.now()).first();
}

export async function createInvite(c) {
  const { request, env, origin, method, fail, code, me, isOwner, sub, seg } = c;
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
  return null;
}

export async function removeMember(c) {
  const { request, env, origin, method, fail, code, owner, isOwner, sub, memberId } = c;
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
      env.DB.prepare('DELETE FROM push_subs WHERE list_code = ? AND member_id = ?').bind(code, memberId), // revoga os avisos de quem saiu
    ];
    if (b && b.block && target.device)
      stmts.push(env.DB.prepare('INSERT OR IGNORE INTO bans (list_code, device, at) VALUES (?, ?, ?)').bind(code, target.device, Date.now()));
    await env.DB.batch(stmts);
    return json({ ok: true, blocked: !!(b && b.block && target.device) }, 200, origin);
  }
  return null;
}

