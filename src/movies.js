// Filmes: busca e detalhes no TMDB (públicos) e adicionar, assistido, remover e voto (membros).

import { MAX_MOVIES } from './config.js';
import { json, readBody } from './http.js';
import { cleanName } from './util.js';
import { allowLight } from './limits.js';
import { tmdb, shortMovie, movieDetails } from './tmdb.js';

export async function search(c) {
  const { request, env, url, origin, path, method, fail } = c;
  // Busca no TMDB
  if (path === '/api/search' && method === 'GET') {
    if (!allowLight(request, 'search', 60, 60)) return fail(429, 'Muitas buscas. Espere um instante.');
    const q = cleanName(url.searchParams.get('q'), 100);
    if (q.length < 2) return json([], 200, origin);
    const d = await tmdb(env, '/search/movie', { language: 'pt-BR', query: q, include_adult: 'false', page: '1' });
    return json((d.results || []).slice(0, 20).map(shortMovie), 200, origin);
  }
  return null;
}

export async function movieInfo(c) {
  const { request, env, origin, path, method, fail } = c;
  const m = /^\/api\/movie\/(\d{1,9})$/.exec(path);
  if (m && method === 'GET') {
    if (!allowLight(request, 'movie', 90, 60)) return fail(429, 'Muitas consultas. Espere um instante.');
    return json(await movieDetails(env, m[1]), 200, origin);
  }
  return null;
}

export async function addMovie(c) {
  const { request, env, origin, method, fail, code, me, sub, seg } = c;
  // Adicionar filme (os dados vêm do TMDB, nunca do navegador)
  if (sub === 'movies' && !seg && method === 'POST') {
    const b = await readBody(request);
    const id = Number(b && b.tmdb_id);
    if (!Number.isInteger(id) || id < 1 || id > 999999999) return fail(400, 'Filme inválido.');
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM movies WHERE list_code = ?').bind(code).first();
    if (c.n >= MAX_MOVIES) return fail(403, 'A lista chegou ao limite de filmes.');
    const dup = await env.DB.prepare('SELECT 1 FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, id).first();
    if (dup) return fail(409, 'Esse filme já está na lista.');
    const d = await movieDetails(env, id);
    await env.DB.prepare(
      `INSERT INTO movies (list_code, tmdb_id, title, original_title, year, poster, backdrop, overview, runtime,
                           genres, director, cast, trailer, added_by, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(code, d.tmdb_id, d.title, d.original_title, d.year, d.poster, d.backdrop, d.overview, d.runtime,
           d.genres, d.director, d.cast, d.trailer, me.id, Date.now()).run();
    return json({ ...d, added_by: me.id, added_by_name: me.name, added_at: Date.now(), watched: 0 }, 201, origin);
  }
  return null;
}

export async function setWatched(c) {
  const { request, env, origin, method, fail, code, sub, action, movieId } = c;
  // Marcar como assistido (qualquer membro)
  if (sub === 'movies' && movieId && !action && method === 'PATCH') {
    const b = await readBody(request);
    const on = b && b.watched ? 1 : 0;
    const r = await env.DB.prepare('UPDATE movies SET watched = ?, watched_at = ? WHERE list_code = ? AND tmdb_id = ?')
      .bind(on, on ? Date.now() : null, code, Number(movieId)).run();
    if (!r.meta.changes) return fail(404, 'Filme não encontrado.');
    return json({ ok: true }, 200, origin);
  }
  return null;
}

export async function removeMovie(c) {
  const { env, origin, method, fail, code, me, sub, action, movieId } = c;
  // Remover filme (só quem adicionou)
  if (sub === 'movies' && movieId && !action && method === 'DELETE') {
    const row = await env.DB.prepare('SELECT added_by FROM movies WHERE list_code = ? AND tmdb_id = ?')
      .bind(code, Number(movieId)).first();
    if (!row) return fail(404, 'Filme não encontrado.');
    if (row.added_by !== me.id) return fail(403, 'Só quem adicionou pode remover.');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)),
      env.DB.prepare('DELETE FROM votes WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)),
      env.DB.prepare('DELETE FROM rooms WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)),
    ]);
    return json({ ok: true }, 200, origin);
  }
  return null;
}

export async function vote(c) {
  const { request, env, origin, method, fail, code, me, sub, action, movieId } = c;
  // Fase 4: "quero ver" (liga/desliga o voto de quem chamou)
  if (sub === 'movies' && movieId && action === 'vote' && method === 'POST') {
    const b = await readBody(request);
    const has = await env.DB.prepare('SELECT 1 FROM movies WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)).first();
    if (!has) return fail(404, 'Filme não encontrado.');
    if (b && b.on) {
      await env.DB.prepare('INSERT OR IGNORE INTO votes (list_code, tmdb_id, member_id) VALUES (?, ?, ?)').bind(code, Number(movieId), me.id).run();
    } else {
      await env.DB.prepare('DELETE FROM votes WHERE list_code = ? AND tmdb_id = ? AND member_id = ?').bind(code, Number(movieId), me.id).run();
    }
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM votes WHERE list_code = ? AND tmdb_id = ?').bind(code, Number(movieId)).first();
    return json({ votes: c.n, my_vote: b && b.on ? 1 : 0 }, 200, origin);
  }
  return null;
}

