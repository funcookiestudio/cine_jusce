// Jogos: busca na RAWG (chave só no servidor, em RAWG_KEY). Dados dos jogos: RAWG.io.

import { json } from './http.js';
import { cleanName } from './util.js';
import { allowLight } from './limits.js';

// Gêneros da RAWG aceitos e ordenações: populares, lançamentos, melhor nota
export const GENRES = ['action', 'adventure', 'role-playing-games-rpg', 'shooter', 'strategy', 'puzzle', 'racing', 'sports', 'simulation', 'indie', 'platformer', 'fighting', 'family', 'arcade'];
const ORDER = { pop: '-added', new: '-released', rate: '-rating' };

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
  if (q.length === 1) return json([], 200, origin);
  const genre = GENRES.includes(url.searchParams.get('genre')) ? url.searchParams.get('genre') : '';
  const ym = /^(\d{4})(?:-(\d{4}))?$/.exec(url.searchParams.get('year') || '');
  const y0 = ym ? Number(ym[1]) : 0, y1 = ym ? Number(ym[2] || ym[1]) : 0;
  const yOk = y0 >= 1950 && y1 >= y0 && y1 <= 2100;
  const ordering = ORDER[url.searchParams.get('sort')] || '-added';
  if (!env.RAWG_KEY) return fail(503, 'A busca de jogos ainda não está configurada.');
  let d;
  try {
    const u = new URL('https://api.rawg.io/api/games');
    u.searchParams.set('key', env.RAWG_KEY); u.searchParams.set('page_size', '20'); u.searchParams.set('ordering', ordering);
    if (q) u.searchParams.set('search', q);
    if (genre) u.searchParams.set('genres', genre);
    if (yOk) u.searchParams.set('dates', y0 + '-01-01,' + y1 + '-12-31');
    else if (!q && !genre) {                                  // vitrine "em alta": o mais adicionado nos últimos 12 meses
      const now = new Date(), ago = new Date(now.getTime() - 365 * 864e5), f = d => d.toISOString().slice(0, 10);
      u.searchParams.set('dates', f(ago) + ',' + f(now));
    }
    const r = await fetch(u, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!r.ok) return fail(502, 'A busca de jogos não respondeu. Tente de novo.');
    d = await r.json();
  } catch { return fail(502, 'A busca de jogos não respondeu. Tente de novo.'); }
  return json((d.results || []).slice(0, 20).map(shortGame), 200, origin);
}
