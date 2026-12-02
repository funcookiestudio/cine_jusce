# Política de segurança
- Segredos só em variáveis/secrets da Cloudflare (`TMDB_API_KEY`, `TURNSTILE_SECRET`, `RL_SALT`, `TURN_*`); nunca no repositório.
- Privacidade: IP nunca é guardado puro (hash com sal); aparelho identificado só por hash; sem e-mail/telefone.
- Toda rota nova: autenticação por token, autorização (dono/membro), validação de entrada, limite de uso, resposta sem dados desnecessários.
- Risco classificado em CRÍTICO / ALTO / MÉDIO / BAIXO / INFORMATIVO; hipótese não é vulnerabilidade comprovada.
- Referência: OWASP Cheat Sheet Series, consultada por tema (não copiada).
- Correção de vulnerabilidade = N4: exige aprovação antes de qualquer ação irreversível.
