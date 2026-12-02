# (Fase 5.0–5.3, executada) Cada arquivo room-*.js é carregado ANTES do script inline restante e contém blocos movidos literalmente (linhas marcadas `// [F5]` são só cabeçalho). Conferência automática: room_static_check.js (linhas, nomes, zona morta) + room_contracts.py (115 nomes). check.sh/ci.yml passaram a cobrir `room*.js`.

# (Fase 5, proposta) sala: scripts comuns SEM IIFE e SEM módulo ES, código movido verbatim; ES module/IIFE esconderia `role/conns/hostRejoin` (typeof silencioso) e inverteria a ordem com catalog.js. Não dividir o interior de startHost/startGuest nem onCall.

# (Fase 4) catálogo em scripts comuns + um único global `CineCat`; push/manage são fábricas (getCur, renderHead). Estado e integração com a sala ficam em catalog.js. Ordem: ui, store, deck, push, manage, catalog.

# (Fase 3) core.js é script comum, NÃO type=module (a sala usa ~44 globais). Carregar antes da sala e do catálogo. base.css = CSS antigo do index.html.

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
