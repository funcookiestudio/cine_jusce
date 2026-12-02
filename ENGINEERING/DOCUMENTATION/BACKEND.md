# Backend (`worker.js`)
- `api()` única, rotas por regex. Autenticação: `Authorization: Bearer <id12>.<secret32>`; `authMember`. Dono: `lists.owner_id` (`ownerOf`, legado = membro mais antigo).
- Limites: `allow()` (D1, por IP com hash) e `allowLight()` (memória). Salas por anfitrião: 3. Listas: 300 filmes, 30 membros.
- Convites: 20 caracteres, só o hash guardado, uso único (reivindicação atômica), validade 24 h. Bloqueio por hash de `X-Device`.
- TMDB: `tmdb()`, `movieDetails()`, nomes em alfabeto latino. Push: `push.js` (VAPID no D1), `notifyRoom`.
- Turnstile: verificado só se `TURNSTILE_SECRET` existir; chave pública em `GET /api/config`.
- Variáveis: `TMDB_API_KEY`, `TMDB_BASE` (opcional), `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`, `RL_SALT`, `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`.
