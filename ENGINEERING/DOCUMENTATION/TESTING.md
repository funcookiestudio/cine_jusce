# Testes — como rodar
1. Estática: `bash ENGINEERING/TOOLS/check.sh`
2. API: iniciar `wrangler dev --local --port 8787 --persist-to /tmp/wstate` e rodar `python3 ENGINEERING/TESTS/api_smoke.py` (19 verificações; usa IP aleatório para não esbarrar nos limites)
2b. Avisos (S10): `CINE_LOG=<log do wrangler> python3 ENGINEERING/TESTS/push_revocation.py` (conta destinatários pelos logs; endpoints falsos)
2c. Fase 1: `python3 ENGINEERING/TESTS/baseline/e2e_baseline.py` e `api_baseline.py` (exigem `wrangler dev` local; navegador sem internet usa `fake_peer.js`)
2d. Fase 2: `python3 ENGINEERING/TESTS/baseline/diff_backend.py <pasta_antiga> <pasta_nova>` (compara dois Workers com TMDB falso) e `b11_manage.py`
3. Layout: Playwright (Python) medindo o DOM nos tamanhos da `TEST_POLICY` — scripts de prévia ficam fora do repositório (`/tmp`), sem captura de tela.
4. Sala (voz/vídeo/aprovação/bloqueio/IP oculto): manual com 2 pessoas.
Sucesso = saída "TODOS OK", exit 0 e zero linhas fora do padrão nas medições.
