// Avisos de sala (Web Push): inscrição neste aparelho, chave pública e envio aos membros.

import { json, readBody } from './http.js';
import { validEndpoint, vapidKeys, sendPush } from '../push.js';

// Avisa os outros membros da lista que uma sala abriu (quem ligou os avisos). Roda depois da resposta.
export async function notifyRoom(env, { code, listName, host, movieTitle, roomCode }) {
  const subs = await env.DB.prepare(
    'SELECT endpoint, p256dh, auth FROM push_subs WHERE list_code = ? AND member_id != ? AND member_id IN (SELECT id FROM members WHERE list_code = ?)'
  ).bind(code, host.id, code).all();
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

export async function pushKey(c) {
  const { env, origin, path, method } = c;
  // Chave pública dos avisos (o navegador precisa dela para se inscrever)
  if (path === '/api/push-key' && method === 'GET') {
    return json({ key: (await vapidKeys(env.DB)).publicKey }, 200, origin);
  }
  return null;
}

export async function pushSubscribe(c) {
  const { request, env, origin, method, fail, code, me, sub, seg } = c;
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
  return null;
}

export async function pushUnsubscribe(c) {
  const { request, env, origin, method, fail, code, me, sub, seg } = c;
  if (sub === 'push' && !seg && method === 'DELETE') {
    const b = await readBody(request);
    if (!b || typeof b.endpoint !== 'string') return fail(400, 'Inscrição inválida.');
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND list_code = ? AND member_id = ?')
      .bind(b.endpoint, code, me.id).run();
    return json({ ok: true }, 200, origin);
  }
  return null;
}

