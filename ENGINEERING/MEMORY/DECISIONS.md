# (Fase 2) worker.js fica como entrada; código novo em src/ (ignorado nos estáticos); rotas = funções (c) que devolvem Response ou null, tentadas em ordem. push.js fica na raiz.

# Decisões
| Data | Decisão | Motivo | Status |
| --- | --- | --- | --- |
| 2026-12-01 | Dono + convite de uso único + bloqueio por aparelho | Segurança mantendo anonimato | Feito |
| 2026-12-01 | Aprovação/bloqueio da sala no cliente do anfitrião | Sem servidor próprio de sinalização | Provisório (plano fase 5) |
| 2026-12-01 | Ferramentas de segurança só no CI | Download de binários bloqueado aqui; zero custo de tokens | Feito |
| 2026-12-01 | Sem frameworks de agentes; papéis em arquivos | Compatibilidade e economia | Feito |
| 2026-12-01 | S10: apagar inscrição ao remover + `notifyRoom` filtra por membro | Cobre também inscrições órfãs antigas sem excluir dados | Feito (local) |
| 2026-12-01 | Recomendado: modularização gradual com módulos ES nativos, sem framework/build; ordem: testes de referência, backend, CSS/core, catálogo, sala | Menor risco e custo | Proposto, aguardando aprovação |
| 2026-12-01 | Login opcional adiado | Pedido do usuário | Adiado |
