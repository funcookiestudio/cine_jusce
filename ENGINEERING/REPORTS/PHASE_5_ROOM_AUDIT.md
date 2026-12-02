# Fase 5 — Diagnóstico arquitetural da sala (2026-12-02)
**Somente leitura.** Nenhum arquivo funcional foi alterado, nenhum checkpoint novo foi criado, sem commit, push ou deploy. Este documento é planejamento: a migração só começa com autorização explícita.

## 0. Proteção verificada
- Git: HEAD `878de91`; alterações locais **não commitadas** das Fases 3 e 4 (`base.css`, `core.js`, `catalog-*.js`, `catalog.js`, `index.html`, `sw.js`, `ci.yml`, `check.sh`, relatórios, testes e memória). Nada fora disso.
- Checkpoint da Fase 4 existe: `/home/claude/checkpoints/fase4-20261202-012505-{worktree.tar.gz,tracked-changes.patch,hashes.txt}`, tag local `checkpoint/fase4-pre`, `orig_catalog_fase4.js`. Os checkpoints `fase1` a `fase3` também existem.
- Hash de `index.html`, `worker.js`, `catalog.js` e `sw.js` conferido antes e depois desta fase (ver fim do documento).
- Método da análise: parser JavaScript (acorn, ferramenta já existente na máquina, usada fora do projeto) sobre o script da sala extraído para `/tmp`; resolução de escopo para separar variáveis locais das globais; leitura integral do código. Contagens de "lida por / escrita por" são automáticas e conferidas por leitura nos pontos críticos.

## 1. Estrutura atual
`index.html` (59.590 bytes) carrega, na ordem: PeerJS 1.5.4 (CDN, com SRI) → `base.css` → `catalog.css` → `<body>` → `core.js` → script inline do tema (4 linhas) → **marcação (linhas 29–255)** → **script inline da sala (linhas 256–1200: 943 linhas, 44.778 bytes, 115 declarações de topo)** → `catalog-ui/store/deck/push/manage.js` → `catalog.js` → registro do service worker.

A sala é **um único script clássico**, sem funções envoltórias: tudo o que ele declara no topo (`let`, `const`, `function`) vive no escopo global léxico, visível por nome para os scripts seguintes. É isso que o catálogo usa hoje (ver seção 5).

Blocos, em ordem no arquivo:
| Linhas | Bloco |
|---|---|
| 257–262 | atalho `$`, `PREFIX`, estado compartilhado (`peer, role, stream, conns, myConn, myName, screenCalls`), `canShareScreen`, ícone |
| 264–364 | qualidade: Opus/SDP, `QUALITY`/`quality`, servidores ICE e TURN (`getIceConfig`), ajuste de remetentes (`tuneSenders`) |
| 366–411 | áudio local: microfone, analisador, indicador "falando" (intervalo de 120 ms) |
| 413–497 | pessoas e voz: `people`, linhas de participante, silenciar/volume, chamadas de voz |
| 499–565 | recepção de chamadas (`onCall`) e vigia do vídeo do convidado (`screenCall`, `videoWatchdog`, diagnóstico) |
| 567–618 | utilitários e interface: `showRoom`, `showEmpty`, `setStatus`, `toast`, abas, `log` |
| 620–790 | anfitrião: sala salva, `startHost`, `relay`, porta (aprovar/remover/bloquear), banda, trancar, erros do servidor PeerJS |
| 792–911 | compartilhar tela, tela preta, qualidade, pausa sincronizada, `stopShare` |
| 914–981 | convidado: `startGuest` |
| 983–1199 | cortina e tema, `enter`, perfil, ligação dos botões, `pagehide`, inicialização por `#CODIGO` |

## 2. Inventário de variáveis globais (48)
Os `let`/`const` de topo **não** são propriedades de `window`; só os `function` são. Colunas: "Arquivo proposto" é da seção 7.
| Variável | Decl. | Arquivo proposto | Escrita por | Lida por | Catálogo |
|---|---|---|---|---|---|
| `PREFIX` (const) | 258 | room-core | — | startHost, startGuest | não |
| `peer` (let) | 259 | room-core | startHost, startGuest | callVoice, startHost, onServerTrouble, keepSignaling, callScreen, startGuest, enter +1 | não |
| `role` (let) | 259 | room-core | startHost, onServerTrouble, startGuest, enter | onCall, setPaused, togglePause, startGuest, enter, openProfile, init:1056 +5 | lê (typeof) |
| `stream` (let) | 259 | room-core | shareScreen, stopShare | startHost, callScreen, shareScreen, watchBlack, setQuality, setPaused, stopShare | não |
| `conns` (let) | 259 | room-core | startHost | countTxt, startHost, relay, shareScreen, init:1113, init:1164 | lê (typeof) |
| `myConn` (let) | 259 | room-core | startGuest | togglePause, startGuest, init:1095, init:1164 | não |
| `myName` (let) | 259 | room-core | enter | callVoice, showRoom, startHost, togglePause, stopShare, startGuest, init:1164 | não |
| `screenCalls` (let) | 260 | room-core | startHost, callScreen, stopShare | startHost, videoBitrate, retuneVideo, callScreen, stopShare | não |
| `canShareScreen` (const) | 261 | room-core | — | startHost | não |
| `SPEAKER_SVG` (const) | 262 | room-core | — | setupMuteBtn | não |
| `VOICE_OPUS` (const) | 267 | room-core | — | voiceSdp | não |
| `SCREEN_OPUS` (const) | 268 | room-core | — | screenSdp | não |
| `QUALITY` (const) | 270 | room-core | — | init:272, videoBitrate, shareScreen, setQuality, init:1056 | não |
| `quality` (let) | 271 | room-core | init:272, setQuality | videoBitrate, shareScreen, updateQualityBtn, openProfile, init:1056, init:1104 | não |
| `TURN_CREDENTIALS_URL` (const) | 282 | room-core | — | getIceBase | não |
| `EXTRA_TURN` (const) | 285 | room-core | — | ICE_CONFIG | não |
| `ICE_CONFIG` (const) | 286 | room-core | — | getIceBase | não |
| `icePromise` (let) | 291 | room-core | getIceBase | getIceBase | não |
| `actx` (let) | 367 | room-voice | ensureAudioCtx | ensureAudioCtx, getMic, makeAnalyser | não |
| `micReady` (let) | 367 | room-voice | enter | callVoice, onCall | não |
| `micTrack` (let) | 367 | room-voice | getMic | getMic, init:408, init:1139, updateMicBtn | não |
| `selfAnalyser` (let) | 367 | room-voice | getMic | init:408 | não |
| `buf` (const) | 401 | room-voice | — | level | não |
| `people` (const) | 414 | room-voice | — | init:408, updateCount, person, removePerson, callVoice, startGuest, init:1133 | não |
| `screenCall` (let) | 529 | room-video | onCall | onCall, checkVideo, init:1095 | não |
| `videoWatchdog` (let) | 529 | room-video | onCall, init:1095 | onCall, videoArrived, init:1095 | não |
| `toastTimer` (let) | 595 | room-ui | toast | toast | não |
| `tab` (let) | 601 | room-ui | showTab | log | não |
| `unread` (let) | 601 | room-ui | showTab, log | log | não |
| `HOST_KEY` (const) | 622 | room-host | — | savedHostRoom, rememberHostRoom | não |
| `hostRejoin` (let) | 625 | room-host | init:1179 | enter, init:1030, init:1031 | lê (typeof, no carregamento) |
| `blockedDevs` (const) | 720 | room-host | — | startHost, addKick | não |
| `entryRows` (const) | 721 | room-host | — | askEntry, dropEntry | não |
| `roomLocked` (let) | 770 | room-core | init:1108 | startHost, init:1108 | não |
| `lockedOut` (let) | 770 | room-core | startGuest | startGuest | não |
| `NET_ERRORS` (const) | 774 | room-core | — | startHost, startGuest | não |
| `blackTimer` (let) | 834 | room-screen | watchBlack, stopBlackWatch | stopBlackWatch | não |
| `blackCount` (let) | 834 | room-screen | watchBlack, stopBlackWatch | watchBlack | não |
| `blackCanvas` (const) | 835 | room-screen | — | init:836, frameIsBlack | não |
| `paused` (let) | 880 | room-screen | setPaused | startHost, togglePause, stopShare | não |
| `pausedBy` (let) | 880 | room-screen | setPaused | startHost | não |
| `curtainTimer` (let) | 986 | room-theme | enter | showRoom, onServerTrouble, enter | não |
| `reduceMotion` (const) | 993 | room-theme | — | transMs, previewTheme, init:1199 | não |
| `THEME_TEXT` (const) | 998 | room-theme | — | applyTheme | não |
| `pendingEnter` (let) | 1034 | room-boot | openProfile, init:1056, init:1090, init:1091 | init:1056 | não |
| `themeBefore` (let) | 1073 | room-boot | openProfile | revertTheme | não |
| `previewTimer` (let) | 1073 | room-boot | previewTheme | previewTheme, revertTheme | não |
| `cursorTimer` (let) | 1128 | room-boot | init:1129 | init:1129 | não |


**Estado mutável compartilhado (o coração do acoplamento):** `peer, role, stream, conns, myConn, myName, screenCalls, quality, actx, micReady, micTrack, selfAnalyser, screenCall, videoWatchdog, paused, pausedBy, roomLocked, lockedOut, hostRejoin, curtainTimer, icePromise`. Variáveis de uso interno de um único bloco (podem acompanhar o bloco sem risco): `toastTimer, tab, unread, blackTimer, blackCount, pendingEnter, themeBefore, previewTimer, cursorTimer, buf, blackCanvas, entryRows, blockedDevs`.

**Globais que NÃO são da sala mas ela usa:** `Peer` (PeerJS/CDN), `pref`, `setPref`, `deviceId` (`core.js`), `CineCatalog` (catálogo, opcional por `window.CineCatalog &&`). Três pontos usam `localStorage` direto, sem `pref`: `quality` (l.272), `savedHostRoom/rememberHostRoom` (l.623–624) e `setQuality` (l.869). Não é bug; é uma observação para a migração (não mexer agora).

## 3. Inventário de funções (67)

| Função | Linhas | Arquivo proposto | Chamada/usada por | Catálogo |
|---|---|---|---|---|
| `$` | 257 | room-core | getMic, init:408, updateCount, person, setupVoice, onCall, videoArrived +54 | não |
| `privateMode` | 293 | room-core | getIceConfig, init:1106 | não |
| `getIceConfig` (async) | 294–298 | room-core | startHost, startGuest | não |
| `getIceBase` | 299–312 | room-core | getIceConfig | não |
| `tuneOpus` | 314–325 | room-core | voiceSdp, screenSdp | não |
| `voiceSdp` | 326 | room-core | callVoice, onCall | não |
| `tuneVideoStart` | 328–337 | room-core | screenSdp | não |
| `screenSdp` | 338 | room-core | onCall, callScreen | não |
| `tuneSenders` | 341–364 | room-core | setupVoice, callScreen | não |
| `ensureAudioCtx` | 369–372 | room-voice | enter, init:1133 | não |
| `getMic` (async) | 373–392 | room-voice | enter | não |
| `makeAnalyser` | 393–400 | room-voice | getMic, setupVoice | não |
| `level` | 402–407 | room-voice | init:408 | não |
| `updateCount` | 416 | room-voice | person, removePerson | não |
| `setupMuteBtn` | 418–427 | room-voice | person, init:1151 | não |
| `cleanName` | 430 | room-ui | person, startHost, startGuest | não |
| `cleanMsg` | 431 | room-ui | startHost, startGuest | não |
| `person` | 433–458 | room-voice | setupVoice, startHost, startGuest | não |
| `removePerson` | 459–465 | room-voice | setupVoice, startHost, startGuest | não |
| `setupVoice` | 467–480 | room-voice | callVoice, onCall | não |
| `watchDrop` | 482–491 | room-voice | setupVoice, startHost | não |
| `callVoice` (async) | 492–497 | room-voice | startGuest | não |
| `onCall` | 499–526 | room-video | startHost, startGuest | não |
| `videoArrived` | 530–533 | room-video | init:534 | não |
| `netInfo` (async) | 537–553 | room-video | checkVideo | não |
| `checkVideo` (async) | 554–565 | room-video | onCall, init:1095 | não |
| `genCode` | 568–571 | room-ui | startHost | não |
| `readName` | 572–574 | room-ui | enter | não |
| `showRoom` | 575–584 | room-ui | startHost, startGuest | não |
| `showEmpty` | 585–592 | room-ui | onCall, checkVideo, startHost, stopShare, startGuest, init:1095 | não |
| `setStatus` | 593 | room-ui | startHost, onServerTrouble, startGuest | não |
| `toast` | 596–599 | room-ui | askEntry, onServerTrouble, setQuality, setPaused, enter, init:1107, init:1108 +1 | chama (typeof, via say) |
| `showTab` | 602–609 | room-ui | askEntry, init:1152, init:1153 | não |
| `log` | 610–617 | room-ui | getMic, startHost, askEntry, shareScreen, watchBlack, startGuest, init:1108 +1 | não |
| `countTxt` | 618 | room-ui | startHost | não |
| `savedHostRoom` | 623 | room-host | rememberHostRoom, init:1179 | não |
| `rememberHostRoom` | 624 | room-host | startHost | não |
| `startHost` (async) | 626–716 | room-host | enter | não |
| `relay` | 717 | room-host | startHost, togglePause, stopShare | não |
| `askEntry` | 722–733 | room-host | startHost | não |
| `dropEntry` | 734 | room-host | startHost, askEntry | não |
| `addKick` | 735–748 | room-host | startHost | não |
| `videoBitrate` | 752–756 | room-screen | tuneSenders, retuneVideo | não |
| `retuneVideo` (async) | 757–767 | room-screen | startHost, callScreen, setQuality | não |
| `onServerTrouble` | 775–785 | room-core | startHost, startGuest | não |
| `keepSignaling` | 786–790 | room-core | startHost, startGuest | não |
| `callScreen` | 792–800 | room-screen | startHost, shareScreen | não |
| `shareScreen` (async) | 802–830 | room-screen | init:1102 | não |
| `frameIsBlack` | 837–846 | room-screen | watchBlack | não |
| `watchBlack` | 847–859 | room-screen | shareScreen | não |
| `stopBlackWatch` | 860 | room-screen | watchBlack, stopShare | não |
| `updateQualityBtn` | 863–866 | room-screen | startHost, setQuality | não |
| `setQuality` (async) | 867–875 | room-screen | init:1056, init:1104 | não |
| `setPaused` | 881–893 | room-screen | startHost, togglePause, stopShare, startGuest | não |
| `togglePause` | 894–900 | room-screen | init:1105 | não |
| `stopShare` | 902–911 | room-screen | shareScreen, init:1103 | não |
| `startGuest` (async) | 914–981 | room-guest | enter | não |
| `setCurtain` | 987–992 | room-theme | showRoom, onServerTrouble, enter, previewTheme, revertTheme, init:1113, init:1199 | chama (typeof) |
| `theme` | 994 | room-theme | transMs, openProfile, themeBefore,previewTimer, revertTheme, init:1197 | não |
| `transMs` | 996 | room-theme | enter, previewTheme, init:1113 | não |
| `applyTheme` | 1003–1011 | room-theme | init:1056, previewTheme, revertTheme, init:1197 | não |
| `enter` | 1013–1028 | room-boot | init:1029, init:1030, init:1031, init:1056 | chama (typeof) |
| `updateAvatar` | 1035–1040 | room-boot | init:1056, init:1178 | não |
| `openProfile` | 1041–1055 | room-boot | enter, init:1093, init:1094 | não |
| `previewTheme` | 1074–1085 | room-boot | init:1086 | não |
| `revertTheme` | 1087–1089 | room-boot | init:1090, init:1091 | não |
| `updateMicBtn` | 1144–1149 | room-boot | getMic, init:1139 | não |

**Funções chamadas por outros arquivos (contrato com o catálogo):** apenas `enter`, `setCurtain`, `toast`. As três são declarações `function` (por isso também viram propriedades de `window`); o catálogo as chama por nome, com `typeof … === 'function'`.

### 3.1 Eventos, listeners, temporizadores (levantamento automático)
- **PeerJS (sinalização):** `peer.on('error' | 'open' | 'call' | 'connection' | 'disconnected')`, em `startHost` (l.630–715) e `startGuest` (l.921–981).
- **Canal de dados (DataConnection):** anfitrião `conn.on('open' | 'data' | 'close')`; convidado `myConn.on('open' | 'data' | 'close')`.
- **Chamadas de mídia:** `call.on('stream' | 'close')` (voz l.472–478, tela l.513–525).
- **WebRTC direto:** `pc.addEventListener('connectionstatechange')` em `tuneSenders` (l.362) e `watchDrop` (l.485); `getStats` em `netInfo`; `getSenders/setParameters` em `tuneSenders`/`retuneVideo`.
- **Temporizadores/intervalos:** `setInterval` indicador de voz 120 ms (l.408) e vigia de tela preta 2 s (l.849); `setTimeout` de atraso da cortina (`transMs`), fallback de 15 s do `enter` (l.1024), reconexão do host (2,5 s, até 12 vezes, l.633), reconexão do PeerJS (2 s, l.787), nova tentativa do convidado (4 s, até 30, l.929), vigia de vídeo 12 s (l.512, 1100), `watchDrop` 6 s (l.489), fechamento após `denied/locked` 400 ms (l.658, 664, 728, 743), toast 1,8 s.
- **DOM:** 22 ligações estáticas de botões/formulários (`onclick/onchange/oninput/onsubmit`, l.1029–1164), 5 dinâmicas (linhas de pessoa e da porta) e 8 `addEventListener` (`loadeddata/resize/playing` no `<video>`, `keydown` no código, `change` dos temas, `cancel/close` do perfil, `mousemove` na tela, `ended` na faixa de vídeo, `pagehide` na janela).
- **Nenhum** `message`/`storage`/`visibilitychange` na sala (esses estão no catálogo).

## 4. Matriz de dependências
As tabelas das seções 2 e 3 são a matriz: cada linha mostra onde a variável/função é declarada (linha), quem a **escreve**, quem a **lê/chama** e se o **catálogo** a usa. "init:N" é uma instrução de topo na linha N (código executado no carregamento, fora de função).

### 4.1 Dependências de execução e de evento (as que importam)
1. `enter()` é o único ponto de entrada de sala: define `myName`, `micReady = getMic()`, abre a cortina, arma o fallback de 15 s e, depois de `transMs()`, chama `startHost` ou `startGuest`. Ambos escrevem `role` **de forma síncrona na primeira linha**, o que serve de trava contra entrada dupla (`if (role) return`, também usada pelo catálogo).
2. `peer.on('open')` → `showRoom(code)` → `CineCatalog.onRoomShown(code)`. É o gatilho que inicia o batimento do catálogo.
3. Voz: o convidado recebe `roster` e chama `callVoice` para cada pessoa; `onCall` (voz) responde com `micReady.then(...)`. `micReady` precisa existir antes de qualquer chamada: é criado em `enter`.
4. Vídeo: o anfitrião, ao admitir alguém com `stream` ativo, chama `callScreen`; o convidado recebe em `onCall` (`role === 'guest'`).
5. A pausa, o bloqueio, o trancamento, a aprovação e o chat são mensagens `{ t: … }` no canal de dados; o protocolo está **espalhado dentro dos dois `conn.on('data')`** (anfitrião l.691–703, convidado l.949–971).
6. Estado ↔ tela: `showEmpty(title)` compara o **texto do título** com `'Sala pronta'` e `'Você está na sala'` para ligar as classes `ready`/`guest`. Alterar um texto muda o visual (contrato implícito entre lógica e CSS).

## 5. Contratos entre sala, catálogo e núcleo compartilhado
**Catálogo lê da sala (nunca escreve variável da sala):**
| Nome | Como o catálogo usa | Onde |
|---|---|---|
| `role` | `typeof role !== 'undefined' && role` (sala ativa?) e `role === 'host'` | catalog.js l.88, 360, 366, 382, 421; catalog-push.js l.81 |
| `conns` | `typeof conns !== 'undefined' ? conns.length + 1 : 1` (pessoas na sala) | catalog.js l.416 |
| `hostRejoin` | lido **uma vez no carregamento** de `catalog.js` (l.560) para reabrir a própria sala | catalog.js l.560 |
| `enter(kind)` | iniciar sala como anfitrião ou convidado | catalog.js l.91, 363, 370 |
| `setCurtain(state)` | abrir/fechar a cortina quando o catálogo aparece ou some | catalog.js l.196–202 |
| `toast(txt)` | mensagens curtas (via `say`) | catalog-ui.js l.20 |
**Catálogo escreve no DOM da sala:** `#codeIn.value` (código da sala); injeta `#roomMovie` em `#room .top` (depois de `#btnCopy`); injeta `#movieInfo` dentro de `#empty` e adiciona a classe `has-movie`; observa a classe `hidden` de `#empty` com `MutationObserver` (o trailer sai quando o filme começa); lê `#btnCopy`.
**Sala lê do catálogo:** `window.CineCatalog` (`open, onRoomShown, resume, _api`), sempre protegido por `window.CineCatalog &&`.
**Núcleo (`core.js`):** a sala usa `pref`, `setPref`, `deviceId` (l.293, 382, 573, 943, 1006, 1017, 1036, 1043, 1050, 1061, 1063, 1107 do `index.html`). O catálogo usa o mesmo núcleo via `catalog-store.js`.
**Contratos implícitos que não aparecem em nenhuma assinatura:**
1. **Bare identifiers**: o `typeof role` do catálogo só funciona porque `role` é um `let` global de classe-script. Se a variável passar a viver dentro de um módulo ou de uma função, `typeof role` vira `'undefined'` **sem erro** e o catálogo passa a achar que nunca há sala aberta (entra em salas duplicadas).
2. **Ordem de carga**: o script da sala roda **antes** do catálogo. Por isso `window.CineCatalog` ainda não existe quando a sala trata `#CODIGO` (l.1190): essa chamada a `CineCatalog.resume` é, hoje, **código inalcançável na prática**; quem faz o retorno de fato é `catalog.js` l.560 lendo `hostRejoin`. Qualquer divisão deve manter `hostRejoin` definido **antes** de `catalog.js` executar.
3. **Estrutura do HTML**: `#room .top`, `#btnCopy`, `#empty`, `#codeIn`, `#curtain`, `#home`, `#room`.
4. **Textos como estado**: `showEmpty('Sala pronta' | 'Você está na sala')` (item 6 da seção 4.1).
5. **`conns` é reatribuído** (`conns = conns.filter(...)`, l.705): quem guardar uma referência à lista antiga a perde. O catálogo lê sempre pelo nome, o que é seguro.
6. **Mensagem do service worker** `abrir-sala` é tratada pelo catálogo (`catalog-push.js`), que consulta `role` antes de agir.
7. **Backend**: a sala só fala com o Worker em `GET /turn-credentials` (URL absoluta no `workers.dev`, com limite de 4 s e fallback só-STUN). Todo o resto do backend (listas, salas, batimento, push) é chamado pelo catálogo.

## 6. Dependências de inicialização (ordem que precisa ser preservada)
Executado no carregamento do script da sala, nesta ordem:
1. `$`, constantes e estado; `quality` lido do `localStorage` (l.272) → depende de `QUALITY`.
2. `setInterval` do indicador de voz (l.408): o callback usa `people`, declarado só na l.414. Hoje é seguro porque o script é **inline e síncrono**.
3. Ouvintes do `<video>` (l.534) → só precisam do markup.
4. `blackCanvas` (l.835–836).
5. Constantes de tema: `reduceMotion = matchMedia(...)` (l.993).
6. Ligação de todos os botões (l.1029–1172) e `pagehide` (l.1175).
7. Inicialização: `updateAvatar()`, tratamento de `#CODIGO` (define `hostRejoin`), `applyTheme(theme())`, `setTimeout(() => setCurtain('framed'), 300)` (l.1178–1199).
Depois: scripts do catálogo; `catalog.js` lê `hostRejoin` (l.560).

**Armadilhas de ordem se o script for repartido em arquivos externos** (importantes porque hoje tudo é inline):
- **Timer entre scripts.** Entre duas tags `<script src>` o navegador espera a rede; um `setInterval` que já começou pode disparar nesse intervalo. O de l.408 usa `people` (zona morta temporal se `people` estiver em arquivo carregado depois) → o intervalo e `people` **têm de ficar no mesmo arquivo**. Regra geral: nenhum código de topo pode chamar, nem agendar chamada imediata, a algo declarado em arquivo posterior.
- **`const`/`let` não sobem (hoisting com zona morta)**; `function` sobe só dentro do mesmo script. Cada instrução de topo que usa uma `const` precisa de um arquivo anterior.
- **Redeclaração** de `let/const` com o mesmo nome em dois scripts é erro de sintaxe que derruba o segundo script inteiro. Mover verbatim e conferir duplicatas (script de verificação, seção 8).
- **Atraso de resposta**: hoje os botões funcionam assim que o HTML é lido; com N arquivos externos eles só respondem depois do último carregar (o service worker usa rede primeiro; o primeiro acesso paga N requisições pequenas). Medir antes e depois.

## 7. Proposta de arquitetura
### 7.1 Scripts comuns ou módulos ES?
**Scripts comuns, sem função envoltória, com o código movido literalmente.** Motivos concretos (nenhum é preferência):
1. Módulos ES têm escopo próprio: `role`, `conns`, `hostRejoin` deixariam de ser visíveis ao catálogo e `typeof role` falharia **em silêncio** (seção 5, item 1). Para evitar, seria preciso criar um objeto/contrato novo, ou seja, mudar contratos globais.
2. Módulos são adiados (`defer`) por definição: executariam **depois** do `catalog.js` (clássico), invertendo a ordem e quebrando `hostRejoin` (seção 5, item 2) e o `window.CineCatalog`.
3. O app tem tratamento explícito para `file:` (`sw.js` só registra fora de `file:`); navegadores bloqueiam `<script type="module">` por `file://`.
4. Não há ganho concreto: não existe `import` a aproveitar, nem empacotador, nem teste que dependa de módulos.
5. Diferente da Fase 4: lá o catálogo era uma IIFE e usei um namespace (`CineCat`). Na sala **não é preciso nem desejável** criar namespace: como os `let/const/function` de topo já são compartilhados entre scripts comuns, **mover um trecho inteiro para outro arquivo, sem mudar uma linha, preserva todos os nomes**. É a forma de menor risco.
Desvantagem aceita: continuam os mesmos 115 nomes no escopo global (igual a hoje). Encapsulamento (IIFE) fica fora de escopo; só seria considerado depois, com testes reais.

### 7.2 Divisão proposta (9 arquivos, na ordem de carga)
| # | Arquivo | Conteúdo (linhas originais) | Acoplamento |
|---|---|---|---|
| 1 | `room-core.js` | 257–338 (estado compartilhado, constantes, ICE/TURN, SDP), 340–364 (`tuneSenders`), 770 (`roomLocked, lockedOut`), 772–790 (erros do PeerJS, `keepSignaling`) | baixo; quase tudo sem estado, só declara |
| 2 | `room-voice.js` | 366–497 exceto `cleanName/cleanMsg` (microfone, analisador, `people`, voz, `watchDrop`) | médio: o intervalo de 120 ms **precisa** ficar aqui junto de `people` |
| 3 | `room-video.js` | 499–565 (`onCall`, `screenCall`, `videoWatchdog`, vigia, `netInfo`, `checkVideo`) | médio: `onCall` atende voz **e** tela |
| 4 | `room-ui.js` | 430–431, 567–618 (`genCode`, `readName`, `showRoom`, `showEmpty`, `setStatus`, `toast`, abas, `log`, `countTxt`) | baixo por dentro; alto por fora (todos chamam) |
| 5 | `room-host.js` | 620–748 (sala salva, `hostRejoin`, `startHost`, `relay`, porta/bloqueio) | **alto**: `startHost` usa quase tudo |
| 6 | `room-screen.js` | 750–767, 792–911 (banda, `callScreen`, `shareScreen`, tela preta, qualidade, **pausa**, `stopShare`) | médio: pausa é usada por anfitrião e convidado |
| 7 | `room-guest.js` | 914–981 (`startGuest`) | **alto**: tratador de mensagens do convidado |
| 8 | `room-theme.js` | 985–1011 (`curtainTimer`, `setCurtain`, `reduceMotion`, `theme`, `transMs`, `THEME_TEXT`, `applyTheme`) | baixo; `setCurtain` é contrato com o catálogo |
| 9 | `room-boot.js` | 1013–1199 (`enter`, perfil, ligação de botões, `pagehide`, inicialização) | **último**: depende de todos; `enter` é contrato |
Os arquivos 1, 4 e 8 são "puros" (declaram, quase não têm efeito de carga). 5, 6, 7 são os de maior risco.

### 7.3 O que NÃO deve ser dividido (ver seção 10)
Os **interiores** de `startHost` e `startGuest` (os tratadores `conn.on('data')`/`myConn.on('data')`, que concentram o protocolo e fecham sobre variáveis locais como `name`, `admit`, `tries`, `joinHost`) **não devem ser quebrados**: separar o protocolo em funções novas obrigaria a mexer dentro das funções e não é mais uma mudança de lugar, é reescrita. Também não separar `onCall` (voz e tela dividem a mesma porta), nem `micReady/getMic` de `enter` (a ordem importa), nem `quality` de `setQuality`/perfil.

### 7.4 Por que não dividir mais, nem tratar tudo como obrigatório
O ganho de dividir é legibilidade e a possibilidade de ensaiar partes isoladas; o custo é risco de ordem e mais requisições. A proposta é de **menor divisão que ainda separa responsabilidades reais**. Cada etapa pode ser abandonada sem desfazer as anteriores. Se após as etapas 1 a 3 o benefício parecer pequeno, é legítimo parar.

## 8. Plano incremental de migração
Regra comum a todas as etapas: (a) criar checkpoint **completo antes da etapa** (tar + patch + hashes + tag, e testar a recuperação em outra pasta, como nas fases anteriores); (b) **mover o texto literal** por script (sem editar à mão), com conferência linha a linha entre o bloco original e o arquivo novo; (c) substituir no `index.html` o trecho movido por `<script src>` **na mesma posição** (o script inline é fatiado nos pontos de corte; os arquivos novos entram na ordem da tabela, antes de `catalog-ui.js`); (d) atualizar `SHELL` e `VERSION` de `sw.js`, o glob de `check.sh`/`ci.yml` (`room*.js`) e a checagem de sintaxe do inline; (e) sem commit até a autorização.

Conferências automáticas a criar (arquivos novos em `ENGINEERING/TOOLS`, sem tocar no app): **(i)** todas as linhas do script original existem, na mesma ordem relativa, nos arquivos novos (exceto o que for declarado como mudança); **(ii)** nenhum nome de topo declarado duas vezes; **(iii)** lista de globais (`let/const/function`) do conjunto novo == lista atual (115 nomes); **(iv)** nenhuma instrução de topo usa nome declarado em arquivo posterior; **(v)** `window` expõe as mesmas funções.
| Etapa | O que migra | Por que nesta posição | Validação específica | Reversão isolada |
|---|---|---|---|---|
| **5.0** | Só preparar: scripts de conferência (i–v) e um teste que **fotografa** os contratos (seção 5) | sem tocar no app | rodar no estado atual: tudo igual | apagar os scripts |
| **5.1** | `room-theme.js` (8) | quase sem estado; `setCurtain` é visível ao catálogo, então testa o contrato cedo | contratos 5; `catalog_suite`; estilo; console | restaurar o trecho inline, remover a tag e o item do `SHELL` |
| **5.2** | `room-ui.js` (4) | funções simples; `toast` é contrato | idem + e2e S01–S09 | idem |
| **5.3** | `room-core.js` (1) | constantes e ICE/SDP; depois dela o resto pode ser movido | idem + S10 (IP oculto: o ICE precisa continuar `relay`) | idem |
| **5.4** | `room-voice.js` (2) | intervalo + `people` juntos; voz | idem; **teste manual de voz com 2 pessoas** | idem |
| **5.5** | `room-video.js` (3) e `room-screen.js` (6) | toca em WebRTC direto; exige validação com pessoas reais | e2e + **sessão real** (compartilhar, pausar, qualidade) | idem |
| **5.6** | `room-host.js` (5) e `room-guest.js` (7) | os mais acoplados; só depois de todos os outros | e2e S01–S12 + **sessão real completa** | idem |
| **5.7** | `room-boot.js` (9) | o que sobra; fecha o ciclo | tudo | idem |
Ordem de dependências em tempo de carga: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → (`catalog-ui.js` …). Se uma etapa intermediária for abandonada, o trecho correspondente simplesmente continua no script inline, porque os cortes são feitos em fronteiras de declaração de topo.
**Interfaces globais a preservar em todas as etapas:** `role`, `conns`, `hostRejoin`, `enter`, `setCurtain`, `toast`, os IDs do HTML da seção 5, `window.CineCatalog`, o texto de `showEmpty` que alimenta `ready/guest`, a ordem sala → catálogo, e os 115 nomes de topo.

## 9. Plano de testes
### 9.1 O que cada recurso permite testar
| Recurso | Sem pessoas reais | PeerJS falso (um navegador, `BroadcastChannel`) | Dois navegadores/instâncias | Duas pessoas reais | Serviços externos |
|---|---|---|---|---|---|
| Interface (tema, cortina, perfil, abas, chat local) | **sim, real** | n/a | n/a | n/a | n/a |
| Catálogo ↔ sala (contratos da seção 5) | **sim, real** (ler `role`, `typeof enter`…) | n/a | n/a | n/a | n/a |
| Entrada, aprovação, recusa, remover, bloquear, trancar, chat, pausa, roster | n/a | **SIMULADO** (S01–S09 existentes) | **SIMULADO** (mesma limitação: só o canal de dados) | **real**, manual | n/a |
| Voz (microfone, `getUserMedia`, `call.answer`, `stream`) | parcial: negação de permissão, caminhos de erro | **não cobre**: `Call.answer()` é vazio, não há `peerConnection` nem `stream` | só com Chromium com mídia falsa + PeerJS real (exige internet/servidor de sinalização) | **real**, manual | PeerJS cloud, STUN |
| Compartilhar tela e vídeo (`getDisplayMedia`, `callScreen`, `onCall` de tela, vigia de 12 s, tela preta) | só funções puras (`tuneOpus`, `tuneVideoStart`, `videoBitrate`) | **não cobre** (S11 hoje: NÃO EXECUTADO) | idem voz | **real**, manual | STUN/TURN |
| `tuneSenders`, `watchDrop`, `netInfo`, `getStats`, relay/IP oculto | só a escolha do ICE (S10 PARCIAL) | **não cobre**: com o falso, `peerConnection` é indefinido e esses ramos **são pulados** | exigiria WebRTC real | **real**, manual (IP realmente oculto) | TURN Cloudflare |
| `GET /turn-credentials` | sim com Worker local (já testado nas fases anteriores) | n/a | n/a | n/a | Cloudflare real só em produção |
| Push (entrega) | n/a | n/a | n/a | **real**, manual | FCM etc. (S12 NÃO EXECUTADO) |
### 9.2 Automatizável vs. manual
- **Automatizável e útil como regressão (real):** conferências (i–v) da seção 8; contratos sala↔catálogo; ordem de carga; escopo global; console sem erros; estilo computado do `#room` em 3 temas × 3 larguras (a fazer: `css_diff` só cobre a home e o catálogo); `catalog_suite` e `e2e_baseline` S01–S09 como **simulados**; funções puras de SDP/banda (extraíveis por `vm`).
- **Manual com pessoas reais (não substituível):** voz bidirecional; compartilhar tela com áudio; pausa com vídeo; qualidade 720p/1080p; relay (IP oculto); reconexão (derrubar rede); 3+ participantes; navegadores diferentes (Chrome/Edge/Safari/Firefox, celular); push.
- **Nada do falso vale como WebRTC ou como sessão de duas pessoas**: S01–S09 permanecem SIMULADO; S11/S12 NÃO EXECUTADO.
### 9.3 Lacunas hoje (para decidir antes da etapa 5.4)
Não há teste automático de **voz**, **tela**, **`watchDrop`**, **`tuneSenders`** nem de **reconexão do host (`unavailable-id`)**. Sem eles, as etapas 5.4 a 5.6 só podem ser validadas por sessão real.

## 10. Riscos e pontos que não devem ser separados
| Risco / ponto | Por quê | Mitigação |
|---|---|---|
| **R1 Escopo (`typeof role` silencioso)** | módulo ES ou IIFE esconderia `role/conns/hostRejoin` | só scripts comuns, sem envoltório |
| **R2 Ordem de carga** | `hostRejoin` precisa existir antes de `catalog.js`; `room-boot.js` antes de `catalog-ui.js` | ordem fixa + conferência (iv) |
| **R3 Intervalo × `people`** (l.408) | zona morta se separados | manter no mesmo arquivo (`room-voice.js`) |
| **R4 Interior de `startHost`/`startGuest`** | protocolo fechado sobre variáveis locais | não dividir |
| **R5 `onCall` único para voz e tela** | duas finalidades na mesma porta | não dividir |
| **R6 `showEmpty` por texto** | alimenta classes de CSS | não alterar textos nem a lógica |
| **R7 `enter` e `micReady = getMic()`** | `getUserMedia` precisa estar dentro do gesto do usuário (`ensureAudioCtx` também) | não introduzir `await`/atraso antes deles; não alterar ordem |
| **R8 Mais requisições** | botões só respondem depois de carregar todos | medir tempo até interativo antes/depois; se piorar, parar |
| **R9 Cache do service worker** | arquivo ausente no `SHELL` quebra `addAll`; versão velha misturada | atualizar `SHELL` e `VERSION` a cada etapa; rede primeiro já existe |
| **R10 Redeclaração** | `SyntaxError` derruba o arquivo inteiro | conferência (ii) |
| **R11 `conns` reatribuído** (l.705) e **`stream`/`screenCalls`** | quem copiar referência perde atualização | só nomes, nunca cópias |
| **R12 WebRTC sem teste automático** | nenhuma simulação cobre `tuneSenders`, `watchDrop`, vídeo | validação manual obrigatória nas etapas 5.4–5.6 |
| **R13 CI/`check.sh`** | verifica só `<script>` inline e `catalog*.js` | incluir `room*.js` na mesma etapa que criar o arquivo |
**Observações de leitura (não corrigidas, fora do escopo; só para registro):** (1) o tratador do convidado (l.949–971) não confere `d` nulo nem `d.peers` array, ao contrário do anfitrião (l.692); o remetente é o anfitrião, então o risco é baixo; (2) a chamada `CineCatalog.resume(mine)` da l.1190 nunca roda no carregamento (seção 5, item 2); (3) três usos de `localStorage` fora de `pref`. Nenhum bloqueia a migração e nenhum será alterado sem pedido.

## 11. Estratégia de recuperação
- **Antes de cada etapa:** novo checkpoint nomeado `fase5-<etapa>-<data>` (não substitui nenhum existente), com tar do projeto inteiro incluindo `.git`, patch, hashes e tag local `checkpoint/fase5-<etapa>-pre`; recuperação testada em pasta separada.
- **Reverter uma etapa isoladamente:** (1) recolocar no `index.html` o trecho inline correspondente (guardado integralmente em `ENGINEERING/TESTS/baseline/room_orig_<etapa>.js`, a ser criado como nas fases anteriores); (2) apagar a tag `<script src>` e o arquivo `room-*.js` da etapa; (3) restaurar `sw.js` (`SHELL`, `VERSION`), `check.sh`, `ci.yml`. As etapas são independentes porque os cortes são em fronteiras de declaração de topo.
- **Estado atual preservado:** `fase4-20261202-012505-*` (inclui Fases 3 e 4 sem commit), `orig_catalog_fase4.js`, tag `checkpoint/fase4-pre`. Recomendação: **fazer "push" das Fases 3 e 4 antes de começar a Fase 5 de código**, para que cada etapa parta de um commit e não de um diretório sujo (decisão sua).

## 12. Pendências para a decisão do usuário
1. Autorizar ou não a etapa 5.0 (só scripts de conferência e fotografia dos contratos) e 5.1 a 5.3 (partes sem WebRTC).
2. Decidir se as etapas 5.4 a 5.7 (voz, vídeo, anfitrião, convidado) valem o risco: exigem **sessão real com duas pessoas** para validar.
3. Autorizar um commit das Fases 3 e 4 antes de começar.

## Verificação de integridade desta fase (somente leitura)
`sha256sum` de `index.html`, `worker.js`, `catalog.js` e `sw.js` idêntico antes e depois desta fase. Os únicos arquivos escritos foram este relatório e a memória técnica (`ENGINEERING/MEMORY/*`); os scripts de análise ficaram em `/tmp`.
