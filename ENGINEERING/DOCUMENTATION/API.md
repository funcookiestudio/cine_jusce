# API (prefixo `/api`; todas exigem origem permitida)
| Rota | Auth | Nota |
| --- | --- | --- |
| GET `/config` | não | chave pública Turnstile |
| GET `/search`, `/movie/:id` | não | TMDB, limite leve |
| GET `/rooms/:code` | não | título/anfitrião da sala (risco S2) |
| POST `/lists` | não | limite 5/h, Turnstile; devolve `owner:true` |
| GET `/lists/:c/preview[?invite=]` | não | `invite_required`, `invite_ok` |
| POST `/lists/:c/join` | não | 20/h, convite se exigido, ban por aparelho |
| GET/PATCH `/lists/:c` | membro | PATCH: renomear (qualquer membro); `require_invite` (só dono) |
| POST `/lists/:c/invites` | dono | 30/h, 24 h |
| DELETE `/lists/:c/members/:id` | dono | `{block}` bloqueia aparelho |
| POST/PATCH/DELETE `/lists/:c/movies...`, `/vote` | membro | |
| PUT/DELETE `/lists/:c/rooms/:code` | membro | máx. 3 por anfitrião; avisa por push |
| GET `/push-key`, POST/DELETE `/lists/:c/push` | — / membro | avisos |
Erros: JSON `{error}` em português; 401 sem acesso, 403 sem permissão, 429 limite.
Também: GET `/turn-credentials` (origem permitida).
