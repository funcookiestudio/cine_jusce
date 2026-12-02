// Integração com o TMDB (busca e detalhes de filmes).

import { TMDB_DEFAULT } from './config.js';

/* ---- TMDB ---- */
export async function tmdb(env, path, params) {
  const base = env.TMDB_BASE || TMDB_DEFAULT;
  if (!env.TMDB_API_KEY && base === TMDB_DEFAULT) throw Object.assign(new Error('sem chave'), { status: 503 });
  const u = new URL(base + path);
  u.searchParams.set('api_key', env.TMDB_API_KEY || 'dev');
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const r = await fetch(u, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (r.status === 404) throw Object.assign(new Error('não achei'), { status: 404 });
  if (!r.ok) throw Object.assign(new Error('TMDB ' + r.status), { status: 502 });
  return r.json();
}

export const shortMovie = d => ({
  tmdb_id: d.id,
  title: d.title || d.original_title || '',
  year: (d.release_date || '').slice(0, 4),
  poster: d.poster_path || null,
  overview: d.overview || '',
});

// Texto com letras que não são do alfabeto latino (japonês, coreano, russo, árabe…)
const NON_LATIN = /[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}\p{M}]/u;
// Nome de pessoa em letras latinas: "宮崎駿" vira "宮崎駿 (Hayao Miyazaki)". Se não achar, mantém o nome.
export async function latinName(env, person) {
  const name = person.name || '';
  if (!NON_LATIN.test(name)) return name;
  try {
    const p = await tmdb(env, `/person/${person.id}`, { language: 'en-US' });
    const alt = (p.also_known_as || []).find(n => n && !NON_LATIN.test(n));
    return alt && alt !== name ? `${name} (${alt})` : name;
  } catch (_) { return name; }
}
export async function latinNames(env, people) {
  return (await Promise.all(people.map(p => latinName(env, p)))).join(', ');
}

export async function movieDetails(env, id) {
  const q = { language: 'pt-BR', append_to_response: 'credits,videos', include_video_language: 'pt,en,null' };
  const d = await tmdb(env, `/movie/${id}`, q);
  let en = null; // versão em inglês (título e sinopse de reserva)
  const needEn = !d.overview || NON_LATIN.test(d.title || d.original_title || '');
  if (needEn) { try { en = await tmdb(env, `/movie/${id}`, { language: 'en-US' }); } catch (_) {} }
  if (!d.overview && en) d.overview = en.overview || '';
  let title = d.title || d.original_title || '';
  // título em outro alfabeto: mostra também o título em inglês
  if (NON_LATIN.test(title) && en && en.title && !NON_LATIN.test(en.title) && en.title !== title) title = `${title} (${en.title})`;
  const vids = ((d.videos && d.videos.results) || []).filter(v => v.site === 'YouTube' && v.type === 'Trailer');
  const vid = vids.find(v => v.iso_639_1 === 'pt') || vids[0];
  const crew = (d.credits && d.credits.crew) || [];
  const cast = (d.credits && d.credits.cast) || [];
  const [director, castTxt] = await Promise.all([
    latinNames(env, crew.filter(c => c.job === 'Director').slice(0, 3)),
    latinNames(env, cast.slice(0, 8)),
  ]);
  return {
    tmdb_id: d.id,
    title,
    original_title: d.original_title || '',
    year: (d.release_date || '').slice(0, 4),
    poster: d.poster_path || null,
    backdrop: d.backdrop_path || null,
    overview: d.overview || '',
    runtime: d.runtime || null,
    genres: (d.genres || []).map(g => g.name).join(', '),
    director,
    cast: castTxt,
    trailer: vid ? vid.key : null,
  };
}
