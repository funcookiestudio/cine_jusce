// Respostas JSON com CORS, filtro de origem e leitura do corpo.

import { ALLOWED_ORIGINS, DEV_ORIGINS } from './config.js';

export function json(body, status, origin, extra) {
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
export function allowedRequest(request, origins = ALLOWED_ORIGINS) {
  const origin = request.headers.get('Origin');
  if (origin) return origins.includes(origin);
  const site = request.headers.get('Sec-Fetch-Site');
  const referer = request.headers.get('Referer') || '';
  return site === 'same-origin' && origins.some(o => referer.startsWith(o + '/'));
}

export async function readBody(request) {
  if (Number(request.headers.get('content-length') || 0) > 4096) return null;
  try { return await request.json(); } catch { return null; }
}

export const clientIp = request => request.headers.get('CF-Connecting-IP') || '0';
