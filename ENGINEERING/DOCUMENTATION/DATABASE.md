# Banco (D1 `cine-jusce-db`)
Tabelas: `lists` (code, name, owner_id, require_invite…), `members` (id, list_code, name, token_hash, device…), `movies`, `votes`, `rooms` (room_code, host_id, updated_at, name), `invites` (token_hash, expires_at, used_by…), `bans` (list_code, device), `hits` (limites por janela), `push_subs`, `push_keys`.
Migração: `ensureSchema` cria o que falta e adiciona colunas com `PRAGMA table_info` + `ALTER`. Sem versionamento numerado (pendência: ver plano de refatoração, fase 1).
Integridade: remoção de membro apaga votos e salas dele (feito em lote).
