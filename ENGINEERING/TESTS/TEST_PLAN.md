# Plano de testes
Camadas e comandos em `DOCUMENTATION/TESTING.md`. Ordem por tarefa: `check.sh` → `api_smoke.py` (se `worker.js`) → layout (se tela) → matriz.
Baseline da Fase 1: `TESTS/baseline/` (e2e com PeerJS falso, API), `TESTS/layout/`; ver `REPORTS/PHASE_1_BASELINE.md`. Lacunas conhecidas: sem testes automáticos de sala (WebRTC), de `push.js` e de TMDB; sem CI executando `api_smoke.py` (precisa de wrangler no runner).
