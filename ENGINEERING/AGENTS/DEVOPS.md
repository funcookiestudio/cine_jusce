# DevOps
**Escopo:** `wrangler.jsonc`, `.assetsignore`, `.github/workflows/ci.yml`, scripts. **Regras:** nunca deploy/push/alterar serviços sem pedido; Turnstile, variáveis e secrets são criados pelo usuário na Cloudflare (o agente entrega o passo a passo).
**CI atual:** `check.sh`, Gitleaks, Semgrep, Trivy. Roda no GitHub, não localmente.
