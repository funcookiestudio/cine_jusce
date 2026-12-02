# Problemas conhecidos
- **P1 CORRIGIDO localmente (sem commit):** `manageList` usava `replaceChildren` com array; agora espalhado (`...`). Teste `b11_manage.py` 11/11. Histórico original (abaixo):
- ~~P1 (ALTO):~~ painel "Gerenciar lista" mostra `[object HTMLDivElement]` em vez dos membros (`manageList`, `catalog.js`); dono não remove/bloqueia pela interface. Teste B11 falha de propósito até corrigir. Aguarda aprovação.
- Repositório local é raso (sem histórico completo); bundle do Git inutilizável.
- S10 corrigido localmente (2026-12-01), sem commit.
- Acoplamento catálogo↔sala por globais (~14 consultas `typeof` em `catalog.js`); `deviceId`/storage duplicados em `index.html` e `catalog.js`.
- Segurança S1–S10: ver `REPORTS/SECURITY_AUDIT.md`.
- Botão "Tenho um código" no PC: CSS de correção foi aplicado, sem revalidação isolada.
- Prévia (artifact) não tem sino de avisos nem a sala real.
- Sem testes automáticos de sala, push e TMDB.
- Classificação indicativa (TMDB) oferecida, não aceita.

- (2026-12-02) run_suite.sh: o limite de 5 listas/hora por IP (Worker local) é gasto por api_baseline/smoke e o e2e seguinte às vezes cai com 429 (4 aprovados). Rodar o e2e isolado, com estado novo do Worker, reproduz o baseline 14·2·9·3. Problema de ordem do teste, não do app; não corrigido.
