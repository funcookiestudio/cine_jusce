# Frontend
- Sem build. Temas: `data-theme` = cortina | marquise | locadora. Textos em português, sem emojis.
- `index.html`: CSS dos temas e da sala + um `<script>` com Qualidade, Áudio, Pessoas, Utilidades, ANFITRIÃO, CONVIDADO, UI. Fluxo: início → catálogo → sala; `#CODIGO` abre a sala.
- `catalog.js` (IIFE): `api()` (envia `X-Device`), `askForm`, `openModal`, `createListFlow` (Turnstile se configurado), `joinCodeFlow(code, convite)`, `openList`, `renderHead`, `shareList` (cria convite de uso único), `manageList` (dono), avisos (`togglePush`).
- Sala: porta com fila de aprovação (`askEntry`), remover/bloquear (`addKick`), `privateMode()` (relay TURN, `cine-privado`), mensagens `wait/welcome/denied/roster/chat/pause/join/leave/locked`.
- Armazenamento local: `cine-device`, `cine-listas`, `sessao-nome`, `cine-privado`, `cine-avisos`.
