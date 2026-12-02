# Perfil do projeto
- **Nome:** Cine Jusce — catálogo de filmes em grupo e salas para assistir juntos (PWA).
- **Front:** HTML/CSS/JS puro, sem build. `index.html` (sala + temas), `catalog.js`/`catalog.css` (catálogo), `sw.js` (offline/avisos), PeerJS 1.5.4 (CDN com SRI).
- **Backend:** Cloudflare Worker `worker.js` (+ `push.js` para Web Push), assets pelo próprio Worker (`wrangler.jsonc`, `.assetsignore`).
- **Banco:** Cloudflare D1 `cine-jusce-db`; schema criado em execução (`SCHEMA` + `ensureSchema`).
- **Externos:** TMDB (filmes), Cloudflare TURN (`/turn-credentials`), Turnstile (opcional), PeerJS público (sinalização).
- **Auth:** token de membro `id12.secret32` (hash no banco); dono da lista; convites de uso único; bloqueio por aparelho.
- **Ambiente:** Node 22, Python 3.13, `wrangler dev --local --port 8787 --persist-to /tmp/wstate`. Requisições locais precisam de `Origin: http://localhost:8787`.
- **Repositório:** github.com/funcookiestudio/cine_jusce (branch `main`); deploy automático pela Cloudflare ao subir.
- **Restrições:** sem build/empacotador; sem testes de navegador para a sala (voz/vídeo/WebRTC); o usuário não quer capturas de tela nem testes que ele não pediu.
