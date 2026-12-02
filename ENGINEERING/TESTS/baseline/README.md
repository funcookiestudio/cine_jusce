# Testes de referência (Fase 1)
Pré-requisito: `wrangler dev --local --port 8787 --persist-to /tmp/wstate` rodando a partir da raiz do projeto.
- `python3 e2e_baseline.py` — app real no Playwright (sala com PeerJS falso = SIMULADO). Grava `results_e2e.json`. Hoje 1 FALHOU de propósito (B11, defeito P1).
- `python3 api_baseline.py` — 24 verificações de API. Grava `results_api.json`.
- `app_hashes_checkpoint.txt` — SHA-256 do app no checkpoint da Fase 1.
Cada execução usa IP aleatório (cabeçalho `CF-Connecting-IP`) para não esbarrar nos limites de uso.
