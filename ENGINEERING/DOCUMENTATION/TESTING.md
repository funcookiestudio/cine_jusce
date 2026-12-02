# Testes — como rodar
1. Estática: `bash ENGINEERING/TOOLS/check.sh`
2. API: iniciar `wrangler dev --local --port 8787 --persist-to /tmp/wstate` e rodar `python3 ENGINEERING/TESTS/api_smoke.py` (19 verificações; usa IP aleatório para não esbarrar nos limites)
2b. Avisos (S10): `CINE_LOG=<log do wrangler> python3 ENGINEERING/TESTS/push_revocation.py` (conta destinatários pelos logs; endpoints falsos)
2c. Fase 1: `python3 ENGINEERING/TESTS/baseline/e2e_baseline.py` e `api_baseline.py` (exigem `wrangler dev` local; navegador sem internet usa `fake_peer.js`)
2d. Fase 2: `python3 ENGINEERING/TESTS/baseline/diff_backend.py <pasta_antiga> <pasta_nova>` (compara dois Workers com TMDB falso) e `b11_manage.py`
2e. Fase 3: `python3 ENGINEERING/TESTS/baseline/css_diff.py <urlA> <urlB>` (estilo calculado, 3 temas x 3 larguras)
2f. Fase 4: `catalog_suite.py <url>` (precisa de `wrangler dev --var TMDB_BASE:http://127.0.0.1:9911`) e `catalog_style_dump.py <url> <saida.json>` (comparar dois arquivos)
2g. Fase 5: `bash ENGINEERING/TOOLS/run_suite.sh <pasta> <rótulo>` roda check.sh, `room_static_check.js`, `room_contracts.py`, API, smoke, S10, B11, e2e e `catalog_suite`; `room_style_dump.py <url> <saida>` + `room_style_cmp.py a b` comparam a aparência da sala. Referências: `room_contracts_baseline.json`, `room_globals.json` (115 nomes), `room_orig_5_0.js` (script original da sala).
3. Layout: Playwright (Python) medindo o DOM nos tamanhos da `TEST_POLICY` — scripts de prévia ficam fora do repositório (`/tmp`), sem captura de tela.
4. Sala (voz/vídeo/aprovação/bloqueio/IP oculto): manual com 2 pessoas.
Sucesso = saída "TODOS OK", exit 0 e zero linhas fora do padrão nas medições.
