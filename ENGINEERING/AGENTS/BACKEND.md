# Backend
**Escopo:** `worker.js`, `push.js`. **Regras:** SQL sempre com `bind`; toda rota autenticada por `authMember` (exceto `config`, `preview`, `join`, criação); autorização de dono por `ownerOf`; limites por `allow`/`allowLight`; erros em português sem detalhes internos.
**Fecha com:** `check.sh` + `api_smoke.py`.
