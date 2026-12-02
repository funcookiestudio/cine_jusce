# Economia de tokens
- Ler só o trecho necessário (`sed -n`, `grep -n`); nunca arquivo inteiro sem motivo. `index.html` tem 1.600+ linhas.
- Consultar `DOCUMENTATION/` e `MEMORY/` antes de abrir código.
- Acionar o mínimo de agentes (ver `SYSTEM.md`). N1 não usa agentes.
- Contexto de cada agente: tarefa, arquivos, decisões aplicáveis, critério de pronto. Nunca o histórico.
- Investigação limitada: causa provável → arquivos → 1 correção. Duas tentativas sem nova hipótese = parar e reportar evidências.
- Relatórios compactos: o que mudou, arquivos, testes, resultado, pendências.
- Não repetir testes pesados em mudanças pequenas; usar testes direcionados.
