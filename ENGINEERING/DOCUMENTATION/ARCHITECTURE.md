# Arquitetura (fatos do código)
- **Um Worker** serve a API (`/api/*`), `/turn-credentials` e os arquivos estáticos (binding `ASSETS`).
- **Catálogo** (`catalog.js`): listas, filmes, votos, convites, painel do dono, avisos push. Fala só com `/api`.
- **Sala** (`index.html`): PeerJS (WebRTC). Anfitrião = peer `sessao-a-dois-<CODIGO>`; convidados conectam por dados e chamadas de mídia (voz em malha, tela do anfitrião).
- **Ponte catálogo↔sala:** variáveis globais (`ctx`, `enter`, `hostRejoin`, `setCurtain`) e `window.CineCatalog`. Ponto frágil.
- **Dados:** D1. **Filmes:** TMDB via Worker (chave no servidor). **Rede:** STUN Google/Cloudflare + TURN Cloudflare sob credenciais temporárias.
- **Pontos críticos:** (1) sinalização PeerJS pública: aprovação/bloqueio da sala são decididos no navegador do anfitrião; (2) `allowLight` é por instância; (3) schema criado em execução.
- Plano de modularização: documento "Cine Jusce: auditoria e plano de refatoração".
