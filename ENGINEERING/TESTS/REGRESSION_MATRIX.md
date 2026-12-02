# Matriz de regressão
| ID | Funcionalidade | Prioridade | Verificação | Esperado | Dep. |
| --- | --- | --- | --- | --- | --- |
| R1 | Criar lista (dono) | Alta | smoke "criar lista" | 201, owner | D1 |
| R2 | Entrar sem convite em lista nova | Alta | smoke | 403 | R1 |
| R3 | Convite uso único | Alta | smoke (reuso) | 403 no 2º uso | R1 |
| R4 | Só dono convida/remove/abre | Alta | smoke | 403 para membro | R1 |
| R5 | Bloqueio por aparelho | Alta | smoke | 403 mesmo com convite novo | R3 |
| R6 | Limite de criação | Média | smoke | 429 na 6ª | — |
| R7 | Sintaxe e padrões perigosos | Alta | `check.sh` | exit 0 | — |
| R8 | Layout da Listas/botões | Média | medição Playwright | 0 linhas fora do padrão | — |
| R9 | Aprovar/recusar entrada na sala | Alta | MANUAL 2 pessoas | espera → entra/recusa | — |
| R10 | Remover/bloquear na sala | Alta | MANUAL | sai e não volta (bloqueio) | R9 |
| R11 | IP oculto (relay) | Média | MANUAL + TURN ativo | conecta via relay | TURN |
| R13 | Revogação de avisos ao remover/bloquear | Alta | `push_revocation.py` | só autorizados recebem | R4 |
| R14 | Painel Gerenciar mostra membros | Alta | e2e `B11` e `b11_manage.py` | membros listados (corrigido) | R4 |
| R15 | Porta da sala (aprovar/recusar/remover/bloquear/trancar) | Alta | e2e `S02`–`S07` (SIMULADO) | conforme esperado | R9 |
| R16 | Backend idêntico ao anterior (todas as rotas) | Alta | `diff_backend.py` (precisa de pasta de referência do worker antigo) | 0 diferenças | R1-R15 |
| R12 | Avisos push | Média | MANUAL | notificação ao abrir sala | VAPID |
