# Banco de dados (D1)
**Escopo:** `SCHEMA` e `ensureSchema` em `worker.js`. **Regras:** só mudanças aditivas (`CREATE IF NOT EXISTS`, `ALTER ADD COLUMN` condicional), sem perder listas existentes; índice para toda consulta por `list_code`; hash para tudo que identifica (token, convite, aparelho, IP).
**Antes de mudar:** descrever impacto e testar em `--local` com dados anteriores.
