# Seleção de ferramentas
| Ferramenta | Função | Licença | Decisão | Justificativa |
| --- | --- | --- | --- | --- |
| [Gitleaks](https://github.com/gitleaks/gitleaks) | Segredos no Git | MIT | IMPLEMENTAR (só no CI) | Download do binário foi bloqueado neste ambiente; roda no GitHub Actions |
| [Semgrep](https://github.com/semgrep/semgrep) | Análise estática | LGPL-2.1 (motor); regras `p/javascript`, `p/owasp-top-ten` | IMPLEMENTAR (CI) | Escopo restrito aos 5 arquivos JS; sem regras ruidosas |
| [Trivy](https://github.com/aquasecurity/trivy) | Vulnerabilidades/config/segredos | Apache-2.0 | IMPLEMENTAR (CI, CRITICAL/HIGH) | Hoje sem dependências npm; cobre config e segredos |
| [Playwright](https://github.com/microsoft/playwright) | Navegador | Apache-2.0 | UTILIZAR (já instalado, Python) | Medições de layout; E2E de sala não é viável (WebRTC com 2 pessoas) |
| [GitHub Actions](https://github.com/features/actions) | CI | — | IMPLEMENTAR | `.github/workflows/ci.yml` simples |
| [OWASP Cheat Sheets](https://github.com/OWASP/CheatSheetSeries) | Referência | CC BY-SA | UTILIZAR COMO REFERÊNCIA | Consulta por tema, sem copiar |
| [anthropics/skills](https://github.com/anthropics/skills) | Skills | varia | NÃO AVALIADO | Sem acesso verificado ao conteúdo; skills nativas já cobrem docs/planilhas |
| [knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins) | Plugins | varia | NÃO AVALIADO | idem; não foi necessário |
Impacto em tokens: zero (CI roda fora da conversa). Regra: nada instalado localmente além do que já existia.
