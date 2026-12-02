# Política de testes
- Camadas: (1) estática `TOOLS/check.sh`; (2) API `TESTS/api_smoke.py` (servidor local); (3) layout/visual com Playwright em Python quando a tarefa mexe em CSS/HTML; (4) sala com 2 pessoas = manual, feita pelo usuário.
- Nunca dizer "funciona" sem rodar o que se aplica; relatar o estado real (TESTADO COM SUCESSO / NÃO TESTADO).
- Bug corrigido deve ganhar uma verificação no `api_smoke.py` ou linha na `REGRESSION_MATRIX.md`.
- Testes não dependem de TMDB nem de rede externa.
- Sem capturas de tela enviadas ao usuário; usar medições (DOM) em vez de imagens.
