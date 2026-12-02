# Fase 5 (parcial) — etapas 5.0 a 5.3 da sala (2026-12-02)
Autorização: somente 5.0, 5.1, 5.2 e 5.3. **5.4 a 5.7 não foram iniciadas.** Sem commit, push ou deploy. Backend, catálogo (`catalog*.js`), `core.js`, CSS, `worker.js` e `src/` não foram tocados (hash idêntico ao checkpoint 5.0). Nenhum nome foi renomeado, nenhuma função foi editada, nenhum módulo ES, nenhuma função envoltória.

## Visão geral
| | Antes (Fase 4) | Depois (5.3) |
|---|---|---|
| `index.html` | 59.590 bytes; script inline da sala com 943 linhas / 115 nomes | 49.396 bytes; inline da sala com 732 linhas / 62 nomes |
| Arquivos da sala | — | `room-core.js` (6.776 B, 132 l., 32 nomes), `room-ui.js` (2.882 B, 56 l., 14 nomes), `room-theme.js` (1.464 B, 29 l., 7 nomes) |
| Ordem de carga | PeerJS → `core.js` → tema → marcação → **sala inline** → catálogo | PeerJS → `core.js` → tema → marcação → `room-core.js` → `room-ui.js` → `room-theme.js` → **sala inline (restante)** → catálogo |
Total movido: 211 das 943 linhas; 53 nomes de 115. Cada bloco foi movido por script, com conferência automática; linhas novas são só dois comentários de cabeçalho `// [F5]` por arquivo.

## Etapa 5.0 — Proteção e testes
- Git: HEAD `878de91`; 24 itens sujos (Fases 3 e 4 sem commit). Fases 1–4 e checkpoint `fase4-20261202-012505-*` presentes e intactos.
- **Checkpoint novo (não substitui os antigos):** `/home/claude/checkpoints/fase5-0-20261202-021128-{worktree.tar.gz,tracked-changes.patch,hashes.txt}`, tag local `checkpoint/fase5-0-pre`, `orig_index_fase5.html`. **Recuperação testada** em pasta separada: HEAD, 24 itens de `git status`, patch e hash de todos os arquivos idênticos.
- Contratos: `TESTS/baseline/room_globals.json` (115 nomes, tipo e linha); `room_contracts_baseline.json` (no navegador: tipo, se é propriedade de `window`, hash do texto de cada função, valor das constantes, chaves de `CineCatalog`, `typeof` de `enter/setCurtain/toast/role/conns/hostRejoin`, IDs do HTML, `#room .top`, `hostRejoin` com `#CODIGO`, console sem erros). Gerado 2 vezes: idêntico.
- Testes novos: `TOOLS/room_static_check.js` (nomes únicos == 115; cada linha do original existe nos arquivos novos, na mesma ordem relativa; nenhum uso na carga de nome declarado depois, ou seja, zona morta); `TESTS/baseline/room_contracts.py`; `room_style_dump.py` + `room_style_cmp.py` (aparência da sala); `TOOLS/run_suite.sh` (bateria completa). **O verificador estático foi testado com defeitos plantados** (nome duplicado, nome ausente, linha nova, ordem trocada, uso antes da declaração): detectou os 9.
- Baseline completa antes de mexer: check.sh OK; API 24/24; smoke OK; S10 OK; B11 11/11; e2e 14 APROVADO · 2 PARCIAL · 9 SIMULADO · 3 NÃO EXECUTADO; `catalog_suite` 18 APROVADO · 1 PARCIAL · 2 SIMULADO; estilo da sala 72 estados / 18.540 elementos (2 execuções: 0 diferenças entre si); estilo do catálogo 13.269; home 2.322.
- Problemas do teste (não do app) resolvidos: o código aleatório da sala mudava a largura de 3 elementos (falso positivo) → sala de teste com código fixo `ABCDEF` (via `#ABCDEF` + sala salva); um clique no cartão da bilheteria era interceptado → `dispatch_event`.

## Etapa 5.1 — `room-theme.js` (linhas 985–1011)
- **Movido:** `curtainTimer`, `setCurtain`, `reduceMotion`, `theme`, `transMs`, `THEME_TEXT`, `applyTheme` (7 nomes).
- **Preservado:** nomes, escopo global (`setCurtain`/`applyTheme` continuam em `window`; `let/const` continuam fora de `window`), referências ao DOM (`#curtain`, `#tMarquee`, `#tVhs`, `#brandSmall`, `#createAd`, `#joinTicket`, `#joinAd`), uso por `enter/openProfile/previewTheme/revertTheme` e pelo catálogo (`setCurtain`). Eventos e ordem: nada de topo foi movido, a não ser declarações (a única instrução de carga, `matchMedia`, não depende de nada).
- **Também alterado (suporte):** `index.html` (uma tag), `sw.js` (`SHELL` + `VERSION` `cj-v4`), `check.sh`/`ci.yml` (`room*.js`: sem isso as verificações de `innerHTML`/`eval` deixariam de olhar o código movido).
- **Resultado:** tudo igual ao baseline (ver tabela abaixo). Checkpoint `fase5-1-ok.tar.gz` (recuperação testada).

## Etapa 5.2 — `room-ui.js` (linhas 430–431 e 567–618)
- **Movido:** `cleanName`, `cleanMsg`, `genCode`, `readName`, `showRoom`, `showEmpty`, `setStatus`, `toastTimer`, `toast`, `tab`, `unread`, `showTab`, `log`, `countTxt` (14 nomes).
- **Preservado:** todos os IDs; `toast` (contrato do catálogo) e `showRoom → CineCatalog.onRoomShown`; textos de `showEmpty` (alimentam as classes `ready/guest`); sem nenhuma lógica de WebRTC no arquivo (as funções chamam WebRTC só indiretamente: não chamam `peer`/`call`).
- `sw.js` `cj-v5`. **Resultado:** igual ao baseline. Checkpoint `fase5-2-ok.tar.gz`.

## Etapa 5.3 — `room-core.js` (linhas 257–364 e 769–790)
- **Movido:** `$`, `PREFIX`, `peer`, `role`, `stream`, `conns`, `myConn`, `myName`, `screenCalls`, `canShareScreen`, `SPEAKER_SVG`, `VOICE_OPUS`, `SCREEN_OPUS`, `QUALITY`, `quality`, `TURN_CREDENTIALS_URL`, `EXTRA_TURN`, `ICE_CONFIG`, `icePromise`, `privateMode`, `getIceConfig`, `getIceBase`, `tuneOpus`, `voiceSdp`, `tuneVideoStart`, `screenSdp`, `tuneSenders`, `roomLocked`, `lockedOut`, `NET_ERRORS`, `onServerTrouble`, `keepSignaling` (32 nomes).
- **Não movido de propósito** (continuam no inline, fora desta autorização): `screenCall`, `paused`, `hostRejoin`, `micReady/micTrack`, `people`, e todas as funções de voz, vídeo, tela, anfitrião, convidado, `onCall`, `startHost`, `startGuest`, `enter`. As variáveis `screenCall`, `paused` e `hostRejoin` ficam onde estavam; continuam globais e com o mesmo nome (115/115).
- **Preservado:** `role`, `peer`, `conns`, `myConn`, `stream`, `screenCalls`, `roomLocked`, `lockedOut` e demais, com as mesmas declarações (`let` em uma linha com a mesma lista); PeerJS, WebRTC e protocolo não foram tocados (apenas mudaram de arquivo `tuneSenders`, `keepSignaling`, `onServerTrouble`, `getIceConfig`, sem editar uma linha). Observação: `tuneSenders` chama `videoBitrate()` e `onServerTrouble` chama `setCurtain/toast/setStatus`, que estão em outros arquivos; só são chamadas em tempo de execução (conferido pelo verificador de zona morta).
- `sw.js` `cj-v6`. **Resultado:** igual ao baseline. Checkpoint `fase5-3-ok.tar.gz`.

## Testes por etapa (todos iguais ao baseline)
| Teste | Baseline 5.0 | 5.1 | 5.2 | 5.3 | Natureza |
|---|---|---|---|---|---|
| `check.sh` (inclui `room*.js`) | OK | OK | OK | OK | real |
| `room_static_check.js` | OK | OK | OK | OK | real |
| `room_contracts.py` (115 nomes + catálogo + ordem + console) | 115/115 | 115/115 | 115/115 | 115/115 | real |
| API de referência / smoke | 24/24 · OK | igual | igual | igual | real |
| S10 (avisos, revogação) | OK | OK | OK | OK | real |
| B11 (gerenciar lista) | 11/11 | 11/11 | 11/11 | 11/11 | real |
| e2e | 14 APROV · 2 PARC · 9 SIM · 3 NÃO EXEC | idêntico (por id) | idêntico | idêntico | catálogo real; sala SIMULADA |
| `catalog_suite` (21; inclui C16 escopo/ordem, C19/C20 sala) | 18 · 1 · 2 | idêntico por id | idêntico | idêntico | real, exceto C19/C20 SIMULADO |
| Estilo da sala, 72 estados | — | 0/18.540 | 0/18.540 | 0/18.540 | SIMULADO (PeerJS falso) |
| Estilo do catálogo com lista aberta | — | 0/13.269 | 0/13.269 | 0/13.269 | real |
| Estilo da home (antigo × novo, 3 temas × 3 larguras) | — | 0/2.322 | 0/2.322 | 0/2.322 | real |
| Console / ordem de carga | sem erros | igual | igual | igual | real |
Nenhuma regressão: nenhuma etapa precisou ser revertida.

## Limitações (o que NÃO foi provado)
- **Nenhuma sessão real com duas pessoas.** Sala, entrada, aprovação, bloqueio, chat e pausa foram testados só com PeerJS falso (BroadcastChannel): **SIMULADO**. Não cobre WebRTC, voz, vídeo, tela, `tuneSenders`, `watchDrop`, `getStats`, relay/IP oculto nem reconexão.
- Estas etapas moveram apenas tema, interface e configuração, que não dependem desses recursos, mas o arquivo `room-core.js` contém `tuneSenders`, `getIceConfig` e os ajustes de SDP, que só rodam com WebRTC real. O texto de cada função foi comparado (hash) e é idêntico; **o comportamento com chamadas reais não foi exercitado**.
- PeerJS do CDN bloqueado no ambiente de teste; sem celular real; sem navegadores além do Chromium; TMDB e push reais não executados.
- Possível efeito de desempenho: 3 requisições a mais antes dos botões responderem (mesma origem, service worker rede-primeiro). **Não medido.**
- Primeiro deploy: conferir que o service worker novo (`cj-v6`) substitui o cache nos aparelhos que já têm o app.

## Recuperação
- Reverter só uma etapa: restaurar `index.html`, `sw.js` e (se for a 5.1) apagar o arquivo da etapa a partir do `fase5-N-ok.tar.gz` da etapa anterior (`fase5-0-*` volta ao estado original, que também está em `orig_index_fase5.html`; o script original da sala está em `TESTS/baseline/room_orig_5_0.js`).
- Reverter tudo (volta à Fase 4): extrair `fase5-0-20261202-021128-worktree.tar.gz`, ou `cp orig_index_fase5.html index.html`, apagar `room-*.js` e restaurar `sw.js`/`check.sh`/`ci.yml` do patch.
