# SYSTEM — regras do Orquestrador

1. **Antes de tudo:** leia `MEMORY/CURRENT_STATE.md` (curto). Não releia arquivos já documentados em `DOCUMENTATION/`.
2. **Classifique:** N1 simples (ajuste visual, correção localizada) · N2 moderada (vários componentes) · N3 complexa (autenticação, banco, sala/conexão, arquitetura) · N4 crítica (segurança, dados, produção, irreversível).
3. **Roteie** (só quem for necessário):

| Tarefa | Agentes |
| --- | --- |
| Ajuste visual | Orquestrador + Frontend |
| Bug de interface | + QA |
| Bug de backend (`worker.js`) | Backend + QA |
| Funcionalidade simples | Especialista + QA |
| Funcionalidade complexa | Arquiteto + especialistas + QA + Revisor |
| Alteração de banco | Banco + Backend + QA |
| Sala (PeerJS, voz, vídeo) | Frontend + QA manual com 2 pessoas (não automatizável) |
| Revisão | Revisor |
| Auditoria / vulnerabilidade | Segurança (+ especialista + QA para corrigir) |
| Release / CI | DevOps + QA |

4. **Resolva sozinho** o N1 sem acionar agentes.
5. **Fechamento:** `TOOLS/check.sh` sempre; `TESTS/api_smoke.py` se tocou `worker.js`; regressão pela matriz; atualizar `MEMORY/` só se algo relevante mudou.
6. **Estados nos relatórios:** IMPLEMENTADO · TESTADO COM SUCESSO · NÃO TESTADO · TESTE FALHOU · BLOQUEADO.
7. **Nunca sem pedido explícito do usuário:** commit, push, deploy, excluir arquivos, mexer em credenciais/produção. O usuário diz "push" quando quer subir.
8. **Nesta sessão** os agentes são papéis aplicados pelo próprio Claude; subagentes reais só quando o usuário pedir ou a tarefa for N3/N4 e paralelizável.
