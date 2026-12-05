// YouTube: lê um link de vídeo e devolve título, canal e miniatura (oEmbed oficial, sem chave).

import { json } from './http.js';
import { allowLight } from './limits.js';

// Aceita youtube.com/watch?v=, youtu.be/, /shorts/, /embed/ e /live/. Devolve o id de 11 caracteres ou ''.
export function ytId(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return ''; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com') {
    const m = /^\/(?:shorts|embed|live)\/([^/?]+)/.exec(u.pathname);
    id = u.pathname === '/watch' ? (u.searchParams.get('v') || '') : (m ? m[1] : '');
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
}

export async function youtube(c) {
  const { request, url, origin, path, method, fail } = c;
  if (path !== '/api/yt' || method !== 'GET') return null;
  if (!allowLight(request, 'yt', 30, 60)) return fail(429, 'Muitas buscas. Espere um instante.');
  const id = ytId(url.searchParams.get('url'));
  if (!id) return fail(400, 'Link do YouTube inválido.');
  let d;
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
    if (r.status === 401 || r.status === 403 || r.status === 404) return fail(404, 'Vídeo não encontrado ou não pode ser incorporado.');
    if (!r.ok) return fail(502, 'O YouTube não respondeu. Tente de novo.');
    d = await r.json();
  } catch { return fail(502, 'O YouTube não respondeu. Tente de novo.'); }
  return json({ id, title: String(d.title || '').slice(0, 150), author: String(d.author_name || '').slice(0, 80), thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' }, 200, origin);
}
