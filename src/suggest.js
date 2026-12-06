// Sugestões para a lista: filmes parecidos com os últimos assistidos (recomendações do TMDB);
// se faltar, completa com os mais populares. Só para membros da lista.

import { json } from './http.js';
import { allowLight } from './limits.js';
import { tmdb, shortMovie } from './tmdb.js';

const BASE_MAX = 6;     // quantos assistidos recentes servem de base
const OUT_MAX = 20;

export async function suggest(c) {
  const { request, env, origin, method, fail, code, sub } = c;
  if (sub !== 'suggest' || method !== 'GET') return null;
  if (!allowLight(request, 'suggest', 20, 60)) return fail(429, 'Muitas consultas. Espere um instante.');
  const rows = (await env.DB.prepare('SELECT tmdb_id, title, watched FROM movies WHERE list_code = ? ORDER BY watched_at DESC, added_at DESC').bind(code).all()).results;
  const inList = new Set(rows.map(r => r.tmdb_id));
  const base = rows.filter(r => r.watched).slice(0, BASE_MAX);
  const score = new Map();   // id -> { m, n, because }
  const lists = await Promise.all(base.map(b => tmdb(env, '/movie/' + b.tmdb_id + '/recommendations', { language: 'pt-BR', page: '1' }).catch(() => null)));
  lists.forEach((d, i) => {
    for (const r of (d && d.results) || []) {
      if (inList.has(r.id) || !r.poster_path) continue;
      const e = score.get(r.id) || { m: shortMovie(r), n: 0, because: base[i].title };
      e.n++; score.set(r.id, e);
    }
  });
  const items = [...score.values()].sort((a, b) => b.n - a.n).slice(0, OUT_MAX).map(e => ({ ...e.m, because: e.because }));
  const have = new Set(items.map(i => i.tmdb_id));
  if (items.length < OUT_MAX) {   // poucos assistidos: completa com os mais vistos (populares)
    try {
      const d = await tmdb(env, '/movie/popular', { language: 'pt-BR', page: '1' });
      for (const r of d.results || []) {
        if (items.length >= OUT_MAX) break;
        if (inList.has(r.id) || have.has(r.id) || !r.poster_path) continue;
        items.push({ ...shortMovie(r), because: null }); have.add(r.id);
      }
    } catch (_) { /* sem populares: devolve só o que tem */ }
  }
  return json({ basis: base.length, items }, 200, origin);
}
