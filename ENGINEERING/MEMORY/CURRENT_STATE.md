# Estado atual (2026-12-01)
- Último commit no `main`: `b80abd4` (dono/convites/bloqueio/limites/anti-robô/aprovação de sala/IP oculto), sobre `b55586d` (avisos push, outra sessão).
- Central de Engenharia criada nesta sessão, **sem commit** (pasta `ENGINEERING/`, `.github/workflows/ci.yml`, `.assetsignore` ampliado).
- Testes: `check.sh` OK; `api_smoke.py` 19/19 OK. Sala e push: não testados.
- S10 corrigido em `worker.js` (sem commit); testes: `push_revocation.py` e `api_smoke.py` OK.
- Auditoria estrutural feita (`REPORTS/ARCHITECTURE_AUDIT.md`): front em 3 arquivos (index.html 1.630 linhas = CSS 418 + marcação ~230 + sala ~955), `api()` do worker ~300 linhas; problema real = acoplamento por globais e poucos testes. Migração NÃO iniciada, aguarda aprovação.
- **Fase 1 concluída (2026-12-01):** checkpoint em `/home/claude/checkpoints/fase1-20261201-222006-*` (tar verificado), testes de referência em `TESTS/baseline/` (87 verificações: 70 APROVADO, 1 FALHOU, 4 PARCIAL, 9 SIMULADO, 3 NÃO EXECUTADO). Detalhes: `REPORTS/PHASE_1_BASELINE.md`. Fase 2 aguarda autorização.
- **Fase 2 (backend modular) concluída e testada (2026-12-01):** `worker.js` virou entrada de 55 linhas + 14 módulos em `src/` (router, config, http, util, db, auth, limits, tmdb, turn, notifications, members, lists, movies, rooms). Equivalência: teste diferencial 78 requisições novo x antigo = 0 diferenças; baseline igual. Checkpoint `fase2-*` em `/home/claude/checkpoints/`. Detalhes: `REPORTS/PHASE_2_BACKEND.md`. Sem commit. Fase 3 aguarda autorização.
- Pendente do usuário: Turnstile (chaves), decidir custo do sinalizador próprio, "push" quando quiser subir.
