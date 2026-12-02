# Central de Engenharia — Cine Jusce

Equipe virtual enxuta para desenvolver, testar, revisar e proteger o Cine Jusce, sem pesar o contexto.

**Como usar:** peça em linguagem natural ("corrija este bug", "audite a segurança", "revise esta alteração"). O Orquestrador lê `SYSTEM.md`, classifica o nível (1 a 4) e aciona só os agentes necessários.

| Pasta | Para quê |
| --- | --- |
| `SYSTEM.md` | Regras de roteamento e níveis de tarefa (leia primeiro) |
| `CONFIG/` | Políticas: tokens, agentes, testes, segurança, mudanças, perfil do projeto |
| `AGENTS/` | 8 especialistas (Orquestrador, Arquiteto, Frontend, Backend, Banco, QA, Segurança, Revisor, DevOps) |
| `WORKFLOWS/` | Roteiros: funcionalidade, bug, auditoria, revisão, regressão, release |
| `DOCUMENTATION/` | Fatos do projeto real (arquitetura, API, banco, segurança, testes, funções) e seleção de ferramentas |
| `TESTS/` | `api_smoke.py` (executável), plano, matriz de regressão, resultados |
| `TOOLS/` | `check.sh` (verificação estática local, sem instalar nada) |
| `MEMORY/` | Estado atual, decisões, problemas conhecidos, próximos passos |
| `REPORTS/` | Auditorias e status da implantação |

Fora desta pasta: `.github/workflows/ci.yml` (Gitleaks, Semgrep, Trivy e `check.sh` no GitHub).
Esta pasta não vai para o site (`.assetsignore`).
