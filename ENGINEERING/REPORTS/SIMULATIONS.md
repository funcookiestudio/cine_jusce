# Simulações (2026-12-01) — sobre o projeto real, sem alterar o app
| # | Cenário | Agentes | Leitura necessária | Verificação | Resultado |
| --- | --- | --- | --- | --- | --- |
| 1 | Trocar o texto do botão "Tenho um código" | Só o Orquestrador (N1) | `grep` achou 1 ocorrência em `catalog.js` (1 linha de 886) | `check.sh` | Não acionou Arquiteto, Backend, Banco, DevOps nem Segurança. OK |
| 2 | Bug: removido continua recebendo avisos (caso real, achado nesta auditoria) | Orquestrador + Backend + QA | 2 buscas dirigidas (`push_subs`, bloco de remoção, ~15 linhas de 718) | Leitura do lote de `DELETE`; teste de API não cobre push | Causa confirmada (S10). Correção de 1 linha NÃO aplicada (pede aprovação, N4). Teste a criar junto da correção |
| 3 | Nova função: mostrar classificação indicativa | Orquestrador + Backend (`movieDetails`, `worker.js:320`) + Frontend (`catalog.js`, painel de filme) + QA | só essas duas regiões; sem Arquiteto/Banco (dados vêm do TMDB, sem tabela nova) | `check.sh`, `api_smoke.py`, medição de layout | Roteamento coerente: N2. Não implementada (usuário ainda não aceitou) |
| 4 | Auditoria de segurança | Orquestrador + Segurança | partiu de `DOCUMENTATION/SECURITY.md`; leu só trechos do `worker.js` | `check.sh` + 19 testes de API | Gerou S1–S10 e confirmou S10 pelo código; sem repetir a auditoria anterior |
| 5 | Economia de tokens, tarefa simples | Orquestrador | Memória + `SYSTEM.md` = ~3,6 KB (2.011 B de `MEMORY/` + 1.632 B de `SYSTEM.md`) em vez de reabrir `index.html` (1.632 linhas) | — | Sem releitura, sem agentes extras, relatório de poucas linhas |
Ajuste feito após a simulação: `SYSTEM.md` ficou com uma única tabela de roteamento e regra explícita de resolver N1 sem agentes.
Limite honesto: as simulações 1, 3 e 5 foram de planejamento (não houve mudança no app); 2 e 4 usaram o código real.
