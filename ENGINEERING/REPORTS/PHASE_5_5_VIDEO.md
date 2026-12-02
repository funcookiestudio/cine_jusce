# Fase 5.5 — Modularização do vídeo (recepção do filme) — 2026-12-02

**Status: extração feita e testada (automática + simulada). Teste real com duas pessoas PENDENTE: a fase NÃO está aprovada. Sem commit, push ou deploy.**

## 1. Diagnóstico e decisão de escopo
- **O app não tem câmera nem vídeo de participantes.** `getUserMedia` só existe para áudio (`room-voice.js`). O único vídeo é o **filme que o anfitrião compartilha pela tela** (`getDisplayMedia`) e o convidado recebe no `<video id="video">`. Esse código é compartilhamento de tela, anfitrião e convidado, que a autorização proíbe mover.
- Perguntei e você escolheu **"só o lado de recepção"**: mover apenas o diagnóstico de recepção do filme. Os itens de câmera da lista de testes (permissão, ausência, ligar/desligar câmera) **não se aplicam**.

## 2. Dependências (mapa)
| Nome | Tipo | Quem usa |
|---|---|---|
| `screenCall`, `videoWatchdog` (let) | estado | lidos/escritos por `onCall` (inline, guest) e por `startGuest` (l.~784 inline, Tentar de novo); lidos por `checkVideo` |
| `videoArrived` | função + 3 listeners no `<video>` (`loadeddata`, `resize`, `playing`) | só ela; esconde `#empty`; **é a mesma condição `srcObject && videoWidth>0` das guardas TMDB** |
| `netInfo` | função | só `checkVideo` (usa `getStats` do `RTCPeerConnection`; movido sem alteração) |
| `checkVideo` | função | `onCall` (timer de 12 s) e `startGuest` |
| Usa em tempo de chamada | — | `$`, `showEmpty` (room-ui.js) |
Nada disso roda código que dependa de nomes declarados depois ao carregar; o único código de topo é o `forEach` que registra os 3 listeners, e o `<video>` já está no HTML.

## 3. Arquivos
`room-video.js` (novo, 41 linhas = 38 movidas + 3 de cabeçalho); `index.html` (inline 883 → 846 linhas, +1 tag `<script src="room-video.js">` depois de `room-voice.js`); `sw.js` (`cj-v7` → `cj-v8`, `room-video.js` no SHELL); testes: `video_sim.py` e `sw_check.py` novos, `sw_voice_check.py` substituído por `sw_check.py` (testa cj-v8), baseline de contratos regenerada, matriz e memória.
**Extraídos:** `screenCall`, `videoWatchdog`, `videoArrived` (+ listeners), `netInfo`, `checkVideo`.
**Mantidos no HTML:** `onCall` (voz + tela), `shareScreen`, `callScreen`, `retuneVideo`, `videoBitrate`, `watchBlack`/`frameIsBlack`, `setQuality`, pausa, `stopShare` (compartilhamento de tela/anfitrião), `startGuest` e `btnRetry`, `btnFull`, `filmVol`/`filmMute`, `btnUnmute` (controles que também tocam voz ou fazem parte do guest/host).
Ordem de carga: PeerJS → `core.js` → `room-core.js` → `room-ui.js` → `room-theme.js` → `room-voice.js` → **`room-video.js`** → inline → catálogo.

## 4. Equivalência
`room_static_check`: linhas só movidas, ordem relativa mantida, 115 nomes, sem zona morta (5 arquivos). Bloco 38 linhas conferido literalmente (idêntico). Contratos no navegador: 115/115 (hash do texto de cada função) e catálogo iguais. Único efeito de ordem: os 3 listeners do `<video>` são registrados ao carregar `room-video.js`, antes do inline; não há outros listeners no `<video>`, então a ordem de disparo não muda.

## 5. Resultados (antes = 279b021, depois)
check.sh OK/OK · estática OK/OK · contratos 115/115 · API 24/24 · smoke OK · S10 OK · B11 11/11 · e2e (isolado) 14·2·9·3 idêntico · catálogo 18·1·2 idêntico · `voice_sim.py` 14 cenários idênticos · `overlay_sim.py` (TMDB) igual: prévia escondida com filme tocando, mensagens terminais aparecem · **`video_sim.py` (novo) 12 cenários idênticos original × novo**: chamada chega → "Carregando o filme…"; stream recebido → painel some e vídeo toca; evento `resize`; voz junto (mic ativo); chamada encerrada → "Transmissão pausada"; sem stream por 12 s → "O filme não está chegando" com diagnóstico e botão; "Tentar de novo"; `checkVideo(null)`; zero erros.
**Service Worker (real):** `cj-v8` contém `room-video.js` e `room-voice.js`; `cj-v7` antigo removido; abre offline com `checkVideo` e voz carregados; sem erros.

## 6. Reais × simulados
**Reais (navegador, Worker local):** check, estática, contratos, API, smoke, S10, B11, catálogo, SW. **SIMULADOS:** tudo de recepção/sala/voz (PeerJS falso, `canvas.captureStream`; sem WebRTC). **NÃO EXECUTADOS / PENDENTES (humano):** vídeo remoto real, diagnóstico `getStats` real (`relay`, kB recebidos), vídeo + voz em rede real, compartilhamento de tela real, reconexão real, e a atualização do SW a partir de um app com `cj-v7` instalado (só testei a instalação nova com um cache `cj-v7` falso).

## 7. Problemas não corrigidos
1. `run_suite.sh`: o e2e às vezes cai por limite de criação de listas (já em KNOWN_ISSUES); rodado isolado, ok.
2. Itens de câmera da autorização não existem no app (premissa do pedido).
3. `videoWatchdog` não é zerado após `clearTimeout` (mesmo comportamento antes; só estado interno).

## 8. Riscos
Sem teste real, só a prova de texto e de simulação. Risco de ordem baixo (acima). Atualização do SW de `cj-v7` para `cj-v8` coberta só em simulação de cache.

## 9. Teste real (roteiro, 2 pessoas)
(a) Anfitrião cria a sala; convidado entra; ambos ligam o mic; (b) anfitrião compartilha uma aba com áudio; convidado vê o filme, ouve o filme e a voz; (c) convidado derruba a rede ~10 s e volta; (d) anfitrião para e recompartilha ("Transmissão pausada" → volta); (e) bloquear conexão direta, se possível, para ver o texto de diagnóstico; (f) sair da sala; (g) abrir o app já instalado com `cj-v7` e conferir que atualiza para `cj-v8`.

## 10. Checkpoint
`/home/claude/checkpoints/fase5-5-pre-20261202-062827-{worktree.tar.gz,hashes.txt,.patch,-head.patch}`, tag local `checkpoint/fase5-5-pre`, `orig_index_5_5.html`. Recuperação testada em `/tmp/rec55`: árvore limpa, HEAD `279b021`, hashes de `index.html`, `sw.js`, `room-voice.js` idênticos.
