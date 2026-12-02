// Anti-abuso: limites de uso e verificação anti-robô (Turnstile).

import { json, clientIp } from './http.js';
import { sha256 } from './util.js';

/* ---- Limite de uso ----
   Criação e entrada contam no banco (vale para todas as instâncias do Worker). Para consultas leves
   (busca, filmes) há uma contagem na memória, sem custo, que segura abusos grosseiros. */
export async function allow(env, request, name, max, seconds) {
  const win = Math.floor(Date.now() / (seconds * 1000));
  const k = (await sha256(name + '|' + clientIp(request) + '|' + (env.RL_SALT || 'cj'))).slice(0, 24);
  const r = await env.DB.prepare(
    'INSERT INTO hits (k, w, n) VALUES (?, ?, 1) ON CONFLICT(k, w) DO UPDATE SET n = n + 1 RETURNING n'
  ).bind(k, win).first();
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM hits WHERE w < ?').bind(win - 2 * Math.ceil(86400 / seconds)).run().catch(() => {});
  return r.n <= max;
}
const memHits = new Map();
export function allowLight(request, name, max, seconds) {
  const win = Math.floor(Date.now() / (seconds * 1000)), k = name + '|' + clientIp(request);
  const cur = memHits.get(k);
  if (!cur || cur.w !== win) { if (memHits.size > 5000) memHits.clear(); memHits.set(k, { w: win, n: 1 }); return true; }
  return ++cur.n <= max;
}

// Verificação "não sou robô" (Cloudflare Turnstile). Só exige quando TURNSTILE_SECRET está configurado.
export async function turnstileOk(env, request, token) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: clientIp(request) });
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const d = await r.json();
    return !!d.success;
  } catch (_) { return false; }
}

export async function appConfig(c) {
  const { env, origin, path, method } = c;
  // Configuração pública do app (chave pública da verificação anti-robô, se houver)
  if (path === '/api/config' && method === 'GET') return json({ turnstile_site_key: env.TURNSTILE_SITE_KEY || null }, 200, origin);
  return null;
}

