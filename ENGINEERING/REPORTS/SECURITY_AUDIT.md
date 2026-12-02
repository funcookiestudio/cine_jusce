# Auditoria de segurança (2026-12-01)
| # | Risco | Item | Estado |
| --- | --- | --- | --- |
| S1 | ALTO | Sinalização PeerJS pública; porta da sala decidida no navegador do anfitrião | Aberto (fase 5) |
| S2 | ALTO | `GET /api/rooms/:code` sem login devolve filme e anfitrião | Aberto |
| S3 | MÉDIO | Filtro de origem forjável fora do navegador | Aceito/mitigado por token + limites |
| S4 | MÉDIO | `allowLight` por instância | Aberto |
| S5 | MÉDIO | Sem CSP/cabeçalhos; fontes Google e CDN | Aberto |
| S6 | MÉDIO | Token em localStorage | Mitigar com S5 |
| S7 | MÉDIO | Turnstile/`RL_SALT` ausentes = sem proteção | Depende do usuário |
| S8 | BAIXO | Bloqueio por aparelho contornável limpando dados | Aceito (anonimato) |
| S9 | BAIXO | `/turn-credentials` consumível fora do navegador | Aberto |
| S10 | MÉDIO | CORRIGIDO e testado (2026-12-01). Causa: a remoção apagava membro, votos e salas, mas não `push_subs`, e `notifyRoom` não conferia se o dono da inscrição ainda era membro. Correção em `worker.js`: (1) a remoção também apaga as inscrições do membro; (2) `notifyRoom` só avisa quem ainda é membro (cobre inscrições órfãs antigas, sem apagar dados). Teste: `TESTS/push_revocation.py` | Fechado (não publicado) |
Verificado nesta sessão (comprovado por teste): convite reutilizado, membro comum convidar/remover/abrir lista e bloqueado voltar com convite novo — todos barrados.
