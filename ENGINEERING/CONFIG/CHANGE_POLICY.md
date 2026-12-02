# Política de mudanças
Toda alteração registra (no resumo final): objetivo, escopo, arquivos, impacto, risco, testes.
Checagens antes de concluir: arquivos fora do escopo? dependência nova desnecessária? duplicação? funcionalidade existente afetada? dá para ser mais simples? respeita a arquitetura?
Regras: mudanças pequenas; sem refatoração oportunista; sem excluir arquivos; sem commit/push/deploy sem pedido; banco só por mudança compatível (`ALTER` condicional) e sem perder dados.
