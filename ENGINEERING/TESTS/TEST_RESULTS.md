# Resultados (2026-12-01)
| Teste | Estado | Detalhe |
| --- | --- | --- |
| `TOOLS/check.sh` | TESTADO COM SUCESSO | sintaxe de 5 JS + 3 scripts do index.html, sem segredos, sem `eval`/`document.write`, `innerHTML` só com SVG fixo |
| `TESTS/api_smoke.py` (servidor local) | TESTADO COM SUCESSO | 19/19 (R1–R6) |
| Layout (Playwright, medições) | TESTADO COM SUCESSO | rodado antes desta implantação: 0 linhas fora do padrão e sala OK nos 3 temas e tamanhos |
| Sala: aprovação, remover/bloquear, IP oculto (R9–R11) | NÃO TESTADO | manual, 2 pessoas |
| Avisos push (R12) | NÃO TESTADO | manual |
| CI (Gitleaks, Semgrep, Trivy) | NÃO TESTADO | só roda no GitHub depois do push |
| `TESTS/push_revocation.py` | TESTADO COM SUCESSO | Antes da correção: 4 falhas (B e C seguiam inscritos; 3 avisados). Depois: todos OK, executado 2x |
