# Fase 2 — Modularização do backend (2026-12-01)
Escopo: só a organização interna do Worker. Nenhuma rota, formato, código HTTP, token, tabela, cabeçalho, chave de localStorage ou regra de negócio foi alterado. Sem commit, push ou deploy.

## 1. Proteção antes de começar
- Estado: `M .assetsignore, M catalog.js (B11), M worker.js (S10)`, não rastreados `.github/` e `ENGINEERING/`; HEAD `b80abd4`.
- Novo checkpoint (em `/home/claude/checkpoints/`): `fase2-20261201-224648-worktree.tar.gz` (projeto inteiro com .git e não rastreados), `fase2-20261201-224648-tracked-changes.patch`, `fase2-20261201-224648-hashes.txt`, tag local `checkpoint/fase2-pre`, e `orig_worker_fase2.js` (o worker.js de 719 linhas antes da divisão).
- Recuperação **testada**: tar extraído em pasta limpa → mesmo HEAD, mesmo `git status`, hashes idênticos, patch idêntico ao `git diff`.
- **Voltar ao estado anterior à Fase 2:** `tar xzf fase2-20261201-224648-worktree.tar.gz -C <destino>`; ou, no projeto atual, apagar a pasta `src/` e copiar `orig_worker_fase2.js` sobre `worker.js` (e tirar `src` do `.assetsignore`, `src/*.js` do `check.sh`).
- Observação: o repositório local continua raso; o tar é a cópia completa.

## 2. Diagnóstico do backend (antes)
`worker.js` (719 linhas) misturava tudo: CORS e filtro de origem, TURN, esquema do D1, utilitários, autenticação, limites, TMDB, avisos e uma função `api()` de ~300 linhas com todas as rotas em sequência de `if`.
**Bindings/ambiente:** `DB` (D1), `ASSETS`; segredos `TURN_KEY_ID`, `TURN_KEY_API_TOKEN`, `TMDB_API_KEY`, `TMDB_BASE` (só dev), `TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY`, `RL_SALT`. Objetos recebidos: `request`, `env`, `ctx` (só `ctx.waitUntil` para avisar a sala depois da resposta).
**Autenticação:** `Authorization: Bearer id12.secret32` (hash no banco); aparelho por `X-Device` (hash); dono = `lists.owner_id` (ou primeiro membro em listas antigas). **Erros:** `json({error}, status)`; exceção no `fetch` vira 500 genérico (404 se `e.status`=404). **push.js** só é usado por `vapidKeys`, `sendPush`, `validEndpoint`.
**Rotas (20):** GET /turn-credentials · GET /api/push-key · GET /api/config · GET /api/search · GET /api/movie/:id · GET /api/rooms/:sala · POST /api/lists · GET …/:code/preview · POST …/join · PATCH …/:code · POST …/invites · DELETE …/members/:id · GET …/:code · POST …/movies · PATCH …/movies/:id · DELETE …/movies/:id · POST …/movies/:id/vote · POST/DELETE …/push · PUT/DELETE …/rooms/:sala. Ordem de avaliação, 404/401/405 e limites de uso foram mantidos.

## 3. Arquitetura nova
`worker.js` continua sendo a entrada (`wrangler.jsonc` e `main` inalterados); `push.js` ficou onde estava.
| Arquivo | Responsabilidade | Linhas |
| --- | --- | --- |
| `worker.js` | Entrada: /turn-credentials, CORS/pré-voo, filtro de origem, tratamento central de erros, arquivos estáticos | 55 |
| `src/router.js` | Banco disponível + esquema; resolve a URL da lista; autentica; entrega ao módulo (listas de manipuladores, mesma ordem) | 64 |
| `src/config.js` | Origens permitidas e limites/constantes | 18 |
| `src/http.js` | `json`, filtro de origem, leitura do corpo, IP do cliente | 30 |
| `src/util.js` | aleatório, SHA-256, limpeza de nomes, validação de código | 16 |
| `src/db.js` | `SCHEMA` e `ensureSchema` (migrações de colunas) — idêntico | 115 |
| `src/auth.js` | membro por token, novo membro, aparelho, dono | 35 |
| `src/limits.js` | limite de uso (D1 e memória), Turnstile, `/api/config` | 45 |
| `src/tmdb.js` | chamadas ao TMDB e detalhes de filme | 76 |
| `src/turn.js` | credenciais TURN | 30 |
| `src/notifications.js` | envio de avisos de sala, chave pública, ligar/desligar avisos | 65 |
| `src/members.js` | convites de uso único e remover/bloquear (inclui revogação de push, S10) | 52 |
| `src/lists.js` | criar, prévia, entrar, renomear/convite obrigatório, ler lista | 128 |
| `src/movies.js` | busca/detalhes (públicos), adicionar, assistido, remover, voto | 105 |
| `src/rooms.js` | consultar sala (público), abrir/renovar, fechar | 64 |
Método: o código das rotas foi **movido por script, linha a linha** (sem reescrita); cada rota virou uma função `(c)` que devolve a resposta ou `null` para o roteador tentar a próxima, o que preserva a ordem original. Só as variáveis do contexto (`request, env, code, me…`) passam a vir de `c`.
**Segurança do empacotamento:** o site é servido da pasta do projeto, então `src` foi adicionado ao `.assetsignore` (senão o código-fonte ficaria baixável).
**Arquivos modificados:** `worker.js`, `.assetsignore` (+`src`), `ENGINEERING/TOOLS/check.sh` (checa `src/*.js` e empacota com esbuild se disponível). **Criados:** `src/*.js` (14), `ENGINEERING/TESTS/baseline/diff_backend.py`, `results_diff.json`, este relatório. **Não tocados:** `index.html`, `catalog.js` (B11 preservado), `catalog.css`, `push.js`, `sw.js`, `manifest.webmanifest`, `wrangler.jsonc`, schema.

## 4. Testes e resultados (comparados ao baseline)
| Teste | Antes (baseline) | Depois da Fase 2 |
| --- | --- | --- |
| `check.sh` (sintaxe, segredos, padrões, **bundle esbuild**) | OK | OK (bundle ok) |
| `api_baseline.py` (auth, permissões, salas, convites, persistência) | 24/24 | 24/24 |
| `api_smoke.py` | 19/19 | 19/19 |
| `push_revocation.py` (S10: remover/bloquear revoga avisos) | 13/13 | 13/13 |
| `b11_manage.py` (painel Gerenciar, remover/bloquear pela UI) | 11/11 | 11/11 |
| `e2e_baseline.py` (app real) | 14 APROVADO · 2 PARCIAL · 9 SIMULADO · 3 NÃO EXEC. · 0 FALHOU | **idêntico** |
| **`diff_backend.py` (novo): mesma sequência de 78 requisições no Worker antigo e no novo** | — | **0 diferenças** em status, corpo, CORS, cache-control e content-type |
O teste diferencial usa um TMDB falso local, então cobre as 20 rotas incluindo adicionar/assistido/voto/remover filme, salas (com limite de 3), avisos, convites, remoção, bloqueio e erros (401/403/404/405/429). **Validado:** alterei de propósito uma mensagem de erro e ele acusou a diferença (1 de 78); depois restaurei.
Também: no **primeiro** teste de erro, o wrangler recusou o código (duas chaves `}` faltando em 2 rotas, por limite de linha errado do meu script); foi corrigido e o `check.sh` agora empacota com esbuild para pegar isso. Uma execução de `push_revocation` falhou uma vez porque os avisos de teste anteriores ainda estavam sendo contados no log (passou nas 2 repetições seguintes).

## 5. Limitações
- Executado só localmente (wrangler dev + D1 local); não foi feito deploy nem teste em produção/Cloudflare.
- Sem TMDB real, TURN real, Turnstile ligado nem entrega de push real (já eram limites do baseline).
- A sala continua simulada (PeerJS falso); WebRTC real exige 2 pessoas.
- O teste diferencial usa o Worker antigo salvo no checkpoint; `wrangler deploy` pelo GitHub deve ser observado no primeiro deploy (confirmar que o bundle inclui `src/` — o esbuild do wrangler já o inclui localmente).

## 6. Riscos
S10 corrigido e **preservado** (revogação em `src/members.js`, filtro em `src/notifications.js`). S1 a S5 **inalterados e abertos**. Nenhuma funcionalidade nova.

## 7. Condição de conclusão
Todas as rotas funcionam (diferencial 0/78) · contratos preservados · testes de referência iguais ao baseline · B11 aprovado · S10 corrigido · nada fora do escopo alterado. **Fase 3 não iniciada.**
