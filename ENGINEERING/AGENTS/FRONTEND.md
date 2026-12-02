# Frontend
**Escopo:** `index.html`, `catalog.js`, `catalog.css`, `sw.js`. **Respeita:** os 3 temas (cortina, marquise, locadora), sem emojis, textos em português, sem alterar visual fora do pedido.
**Checar:** telas 320×568 a 1920 e paisagem; texto nunca vaza do botão; `TOOLS/check.sh`; `sw.js` VERSION sobe se mudar a lista de arquivos em cache.
**Cuidado:** variáveis globais compartilhadas entre catálogo e sala (`ctx`, `enter`, `hostRejoin`, `setCurtain`).
