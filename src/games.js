// Jogos: busca na RAWG (chave só no servidor, em RAWG_KEY). Dados dos jogos: RAWG.io.

import { json } from './http.js';
import { cleanName } from './util.js';
import { allowLight } from './limits.js';

export const shortGame = g => ({
  id: g.id,
  title: String(g.name || '').slice(0, 150),
  year: String(g.released || '').slice(0, 4),
  cover: typeof g.background_image === 'string' && g.background_image.startsWith('https://media.rawg.io/') ? g.background_image : null,
  platforms: ((g.parent_platforms || []).map(p => p.platform && p.platform.name).filter(Boolean)).slice(0, 4).join(', '),
});

export async function games(c) {
  const { request, env, url, origin, path, method, fail } = c;
  if (path !== '/api/games' || method !== 'GET') return null;
  if (!allowLight(request, 'games', 30, 60)) return fail(429, 'Muitas buscas. Espere um instante.');
  const q = cleanName(url.searchParams.get('q'), 100);
  if (q.length < 2) return json([], 200, origin);
  if (!env.RAWG_KEY) return fail(503, 'A busca de jogos ainda não está configurada.');
  let d;
  try {
    const u = new URL('https://api.rawg.io/api/games');
    u.searchParams.set('key', env.RAWG_KEY); u.searchParams.set('search', q); u.searchParams.set('page_size', '20');
    const r = await fetch(u, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!r.ok) return fail(502, 'A busca de jogos não respondeu. Tente de novo.');
    d = await r.json();
  } catch { return fail(502, 'A busca de jogos não respondeu. Tente de novo.'); }
  return json((d.results || []).slice(0, 20).map(shortGame), 200, origin);
}
