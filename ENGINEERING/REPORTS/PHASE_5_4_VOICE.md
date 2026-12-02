# Fase 5.4 — Modularização do sistema de áudio (VOIP) — 2026-12-02

**Status: extração concluída e testada em simulação; teste real com duas pessoas PENDENTE. Sem commit, push ou deploy.**
Sem teste real, **o VOIP não está revalidado** por esta fase. A validação anterior de áudio entre duas pessoas vale para o código antigo; este código é o mesmo, só movido, mas isso é prova de texto, não de comportamento em rede real.

## 1. Estado inicial
- `main` em `63ca929` (correção da prévia TMDB), árvore limpa (0 arquivos modificados ou não rastreados).
- `index.html` 1.001 linhas; sala = `room-core.js`, `room-ui.js`, `room-theme.js` + 1 script inline. 115 nomes globais.

## 2. Checkpoint
- `/home/claude/checkpoints/fase5-4-pre-20261202-054701-worktree.tar.gz` (projeto inteiro com `.git`) + `-hashes.txt` (HEAD + sha256 de todos os arquivos); tag local `checkpoint/fase5-4-pre`; cópia do `index.html` em `orig_index_5_4.html`.
- **Recuperação testada** em `/tmp/rec54`: árvore limpa, HEAD `63ca929…`, `index.html` e `sw.js` com hashes idênticos aos originais.

## 3. Inventário e dependências
Nomes que são só do VOIP e foram movidos (16 dos 115): `actx`, `micReady`, `micTrack`, `selfAnalyser`, `ensureAudioCtx`, `getMic`, `makeAnalyser`, `buf`, `level`, `people`, `updateCount`, `person`, `removePerson`, `setupVoice`, `callVoice`, `updateMicBtn`; mais 2 instruções de topo: o `setInterval` de 120 ms (indicador "falando") e `$('btnMic').onclick`.

**Escrevem/leem variáveis globais do VOIP de fora** (continuam alcançáveis, pois são globais de script comum): `micReady = getMic()` (inline, `startHost`/`startGuest`, l.~690), `ensureAudioCtx()` (inline, mesma função e `btnUnmute`), `people`/`person`/`removePerson` (inline: aprovação do anfitrião, `roster`/`join`/`leave`/`welcome` do convidado, sair da sala), `callVoice` (inline, mensagem `roster`).
**O VOIP usa de fora, só em tempo de chamada, nunca ao carregar:** `$`, `pref`, `log`, `cleanName`, `SPEAKER_SVG`, `peer`, `myName`, `voiceSdp`, `tuneSenders` (room-core/ui/core.js/inline), `setupMuteBtn`, `watchDrop`. Nada em `room-voice.js` executa, ao carregar, algo que dependa de nomes declarados depois; a verificação estática de zona morta confirmou.

## 4. Arquivos
| Arquivo | Mudança |
|---|---|
| `room-voice.js` | **novo**, 124 linhas (120 movidas + 4 de cabeçalho `// [F5]`) |
| `index.html` | −119 linhas no script inline (1.001 → 882) + 1 tag `<script src="room-voice.js">` depois de `room-theme.js` e antes do inline + 1 linha em branco |
| `sw.js` | `cj-v6` → `cj-v7`; `room-voice.js` na lista `SHELL` (mais nada) |
| `ENGINEERING/TESTS/baseline/voice_sim.py`, `sw_voice_check.py` | novos testes (simulados/locais) |
| `ENGINEERING/TESTS/baseline/room_contracts_baseline.json` | regenerado (mesmos 115 nomes e mesmos hashes de função; muda só a lista de scripts) |
| Memória e matriz | atualizadas (R24, R25) |

Não alterados: `core.js`, `room-core.js`, `room-ui.js`, `room-theme.js`, `catalog*.js`, CSS, `worker.js`, `src/`, `push.js`, `room_static_check.js` (já aceita qualquer `room-*.js`).

## 5. Linhas extraídas (faixas originais do inline)
261–307 (microfone local, analisadores, indicador) · 308–312 (`people`, `updateCount`) · 324–373 (`person`, `removePerson`, `setupVoice`) · 385–391 (`callVoice`) · 931–941 (`btnMic.onclick`, `updateMicBtn`) = **120 linhas**.

## 6/7. Movidas × mantidas no HTML
**Mantidas** (a pedido do escopo: não mover o que serve a vídeo/tela/anfitrião):
- `onCall`: atende voz **e** a chamada de tela do convidado (vídeo).
- `setupMuteBtn`: também liga o botão de silenciar o **filme** (`filmMute`).
- `watchDrop`: também vigia a conexão de dados do anfitrião (`conn.peerConnection`, l.~525); está na lista de itens proibidos de mexer.
- `btnUnmute.onclick`: religa som do filme e das pessoas.
- `micReady = getMic()` e `ensureAudioCtx()` chamados em `startHost`/`startGuest` (host/guest não foram tocados).

## 8. Comparação antes/depois
- `room_static_check`: todas as linhas do inline original continuam existindo uma única vez, na mesma ordem relativa dentro de cada arquivo; 115 nomes, sem duplicata; nenhuma referência de topo a nome declarado depois.
- Corpos idênticos comprovados por faixa de linhas (`ensureAudioCtx`, `getMic`, `makeAnalyser`, `level`, `updateCount`, `person`, `removePerson`, `setupVoice`, `callVoice`, `updateMicBtn`, `btnMic.onclick`, bloco 261–306); `setupMuteBtn`, `watchDrop`, `onCall` idênticos no HTML.
- `room_contracts` no navegador: 115/115 iguais (tipo, propriedade de `window`, hash do texto de cada função), contratos do catálogo iguais.
- **Efeito de ordem (conferido, não só testado):** antes o `setInterval` e `btnMic.onclick` rodavam no começo do inline; agora rodam ao carregar `room-voice.js`, imediatamente antes dele, depois de `core.js`/`room-*.js`, com o DOM já presente (o botão fica na l.130). Nenhum outro código de topo do inline os lê.
- O comentário solto `// Limites para dados que chegam de outras pessoas` foi junto com `person` (sem sentido próprio, não corrigido).

## 9. Resultados dos testes
| Teste | Antes | Depois |
|---|---|---|
| `check.sh` | OK | OK |
| room_static_check | OK (115) | OK (115; 4 arquivos de sala) |
| room_contracts | 115/115 | 115/115 |
| API | 24/24 | 24/24 |
| smoke | TODOS OK | TODOS OK |
| S10 | TODOS OK | TODOS OK |
| B11 | 11/11 | 11/11 |
| e2e (isolado, estado novo) | 14 APROVADO · 2 PARCIAL · 9 SIMULADO · 3 NÃO EXECUTADO | idêntico por id |
| catalog_suite | 18 · 1 · 2 | 18 · 1 · 2 |
| overlay TMDB (`overlay_sim.py`) | — | prévia escondida nos cenários de `open`/`wait`/`welcome`; mensagens terminais aparecem; reprodução normal OK; sem erros |
| `voice_sim.py` (14 cenários, original × novo) | — | **idêntico nos dois** |
| `sw_voice_check.py` | — | cache `cj-v7` com `room-voice.js`; `cj-v6` antigo removido; abre offline com voz carregada; sem erros |

## 10. Reais × simulados
**Reais (navegador de verdade, Worker local, sem PeerJS):** check.sh, estática, contratos, API, smoke, S10, B11, SW (instalação, atualização de cache, offline), catálogo.
**SIMULADOS** (PeerJS falso por BroadcastChannel; microfone falso do Chromium; áudio remoto emitido à mão, sem WebRTC): todos os cenários de voz — mic do anfitrião e do convidado, pessoas pelo `roster`, chegada de áudio remoto, mutar/desmutar (microfone, pessoa, volume), indicador (próprio e remoto), permissão negada, microfone indisponível, preferência "mic desligado", encerrar chamada, saída de convidado, vídeo simultâneo (canvas).
**NÃO TESTADOS DE VERDADE (PENDENTE):** itens 3, 4 e 5 da sua lista ("anfitrião ouve o convidado", "convidado ouve o anfitrião", "nos dois sentidos") e o vídeo com voz reais. Eles exigem duas pessoas, dois navegadores/aparelhos, WebRTC real.

## 11. Problemas encontrados (não corrigidos)
1. **Suíte (`run_suite.sh`):** o limite de 5 listas/hora por IP do Worker local é gasto por `api_baseline`/`smoke`, e o e2e que roda depois pode cair (na 1ª execução desta fase: 4 aprovados, 11 falhas; "429" no log do Worker). Rodado isolado e com estado novo, o e2e dá o baseline (14·2·9·3). Em outras execuções da mesma suíte ele passou, então é intermitente; é problema da ordem/estado do teste, não do app. Sugestão: o e2e rodar logo depois de zerar o estado.
2. Reconexão do convidado abre outra conexão de dados e pede nova aprovação (já registrado na correção TMDB).
3. `voice_sim.py` mostra 404 de `sw.js` no console: é a rota do teste que bloqueia o SW, igual nas duas versões.

## 12. Riscos remanescentes
- Sem teste real, qualquer diferença de comportamento por ordem de carga só apareceria em rede real. Provavelidade baixa: o mesmo texto, o mesmo escopo global, a mesma ordem relativa de execução na página.
- **Quem já tem o app instalado** recebe `cj-v7` na próxima abertura; se `sw.js` novo vier com `index.html` velho em cache (ou o contrário), a página de uma versão carregaria sem `room-voice.js`. Mitigado porque o SW atualiza o cache inteiro na instalação (`addAll` atômico) e `skipWaiting`/`clients.claim` já existem; o teste de atualização cobriu só o caminho feliz.
- `person`/`people` também servem a lista de participantes (anfitrião/convidado): quem mexer em `room-voice.js` afeta também quem entrou, não só quem fala.

## 13. Vídeo, tela, catálogo, backend
Não alterados (`git status`: só `index.html`, `sw.js`, `room_contracts_baseline.json` e os arquivos novos). Compartilhamento de tela (`shareScreen`, `callScreen`, `tuneSenders`, `screenSdp`), host, guest, protocolo, reconexão, ICE/TURN/SDP e `getStats` seguem no mesmo lugar e com o mesmo texto.

## 14. Correção TMDB
Continua funcionando (simulado, `overlay_sim.py`), com as 6 guardas intactas no `index.html`.

## 15. Recomendação
1. **Antes de commit:** teste real com duas pessoas (anfitrião ↔ convidado), abrindo a sala nas duas pontas: ligar/desligar mic, ouvir nos dois sentidos, mutar pessoa, negar permissão num dos lados, sair e entrar, e uma transmissão de filme ao mesmo tempo; mais um cache velho (`cj-v6`) atualizando para `cj-v7`.
2. Só depois decidir sobre commit e a Fase 5.5 (não iniciada).
