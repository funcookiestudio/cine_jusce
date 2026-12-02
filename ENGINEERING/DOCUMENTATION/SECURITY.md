# Segurança — estado
**Proteções:** SQL parametrizado; token e convite só como hash; IP e aparelho só como hash; convite de uso único com validade; dono/expulsar/bloquear; limites por IP; Turnstile opcional; filtro de origem; PeerJS com SRI; `.assetsignore` impede servir o código do Worker; CORS restrito.
**Riscos abertos (detalhe em `REPORTS/SECURITY_AUDIT.md`):** S1 sinalização pública (ALTO), S2 `/rooms/:code` sem login (ALTO), S3 filtro de origem forjável fora do navegador (MÉDIO), S4 limite leve por instância (MÉDIO), S5 sem CSP/cabeçalhos (MÉDIO).
**Corrigido:** S10 (removido/bloqueado recebendo avisos push) — revogação na remoção + filtro por membro em `notifyRoom`.
**Configuração pendente do usuário:** Turnstile (`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`), `RL_SALT`.
