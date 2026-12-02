# Auditoria e correção — prévia do TMDB aparecendo sobre o filme (2026-12-02)
**Status: correção (variante B) IMPLEMENTADA — ver seção 11.** As seções 1–10 são o diagnóstico original. Antes da implementação valia: **Somente diagnóstico.** Nenhum arquivo do app foi alterado; sem commit, push ou deploy. Código lido na versão commitada `bad3927` (Fases 3, 4 e 5.0–5.3).

## 1. Resumo
**Causa: mecanismo CONFIRMADO em simulação (ver seção 7); gatilho real (queda de sinalização numa sessão com pessoas) ainda NÃO validado:** a "prévia do TMDB" (capa, sinopse, elenco, botão de trailer) vive **dentro do painel `#empty`**, que fica **por cima do `<video>`**, sem fundo. Esse painel é *mostrado* por ~17 chamadas diferentes a `showEmpty()`, mas só é *escondido* por dois pontos: os eventos `loadeddata/resize/playing` do `<video>` (`videoArrived`) e o início do compartilhamento no anfitrião. Ou seja: **mostrar é por nível (qualquer chamada), esconder é por evento (só quando o vídeo avisa que mudou)**. Qualquer `showEmpty()` que dispare **depois** de o filme já estar rodando, sem que o vídeo gere um novo evento, deixa a prévia por cima do filme até algo (por exemplo mudança de resolução) disparar `resize`.
**Gatilho mais provável:** o evento `open` do PeerJS é emitido **de novo** sempre que a conexão com o servidor de sinalização cai e volta (`keepSignaling` → `p.reconnect()`). Os dois tratadores de `open` (anfitrião e convidado) chamam `showEmpty(...)` incondicionalmente.
Nada no app reexibe a prévia por **temporizador periódico**; o "intervalo regular" só aparece se a sinalização cair com regularidade.

## 2. Elementos envolvidos (HTML)
| Elemento | Onde | Papel |
|---|---|---|
| `<video id="video">` | `index.html` l.111 | vídeo principal, `position:absolute; inset:0` (base.css l.325) |
| `<div class="empty" id="empty">` | `index.html` l.112, **depois** do `<video>` | painel de estado; recebe a prévia |
| `#emptyTitle`, `#emptyText`, `#btnRetry` | dentro de `#empty` | mensagem de estado |
| `#movieInfo.minfo` (capa, título, ano, direção, elenco, sinopse, "▶ Ver trailer") | criado por `paintRoomMovie` (`catalog.js` l.390–415), inserido como **primeiro filho de `#empty`** | **a prévia do TMDB** |
| `.tplayer` (trailer em iframe) | substitui o conteúdo de `#movieInfo` ao clicar em "Ver trailer" (`catalog-ui.js`) | trailer |
| `#roomMovie.chip.rmovie` ("Sessão · filme") | em `#room .top` | **não** sobrepõe o vídeo (está na barra superior) |
Todos ficam dentro de `<section class="screen" id="screen">`, o mesmo elemento que entra em tela cheia: a prévia **vai junto para a tela cheia**.

## 3. CSS (posicionamento, z-index, visibilidade)
- `.screen{position:relative; display:grid; background:#000}`; `.screen video{position:absolute; inset:0; object-fit:contain}`.
- `.empty{position:absolute; inset:0; display:grid; place-content:center; padding:20px}` (base.css l.326) — **sem `background`** e **sem `z-index`**: pinta por cima do vídeo apenas pela ordem no DOM e é **transparente**, então capa, texto e sinopse aparecem *sobrepostos à imagem do filme*, como no relato.
- `.hidden{display:none!important}` (base.css l.17) é o único mecanismo de esconder; funciona (o `has-movie` não define `display`).
- `catalog.css` l.395–431: `.empty.has-movie` (rolagem, centralização), `.minfo`, `.empty.has-movie.ready .minfo{order:-1}` (capa em destaque quando "Sala pronta"/"Você está na sala"). Nenhum `z-index` ou `opacity` próprio.
- Camadas acima do vídeo e do `#empty`: `.blackwarn` (z-index 3), `.pausebox`, `.screen::before` (cortina, z-index 2): não são parte do problema.
- **Não há conflito de empilhamento (z-index) entre prévia e controles**: os controles (`.controls`) são outra linha da grade, fora de `.screen`. A causa não é CSS e sim o estado da classe `hidden`.

## 4. Quem mostra e quem esconde `#empty`
**Esconde:** (a) `videoArrived()` (`index.html` l.423–426): `if (v.srcObject && v.videoWidth > 0) empty.add('hidden')`, ligado a `loadeddata`, `resize`, `playing` (l.427); (b) `shareScreen()` (anfitrião, l.643): `empty.add('hidden')` ao começar a compartilhar; (c) `MutationObserver` do trailer no catálogo só **reage** à classe (não esconde).
**Mostra (`showEmpty` remove `hidden`, `room-ui.js` l.23–29):** 17 chamadas. As que podem ocorrer **com o filme já rodando**:
| Chamada | Situação | Esconde de novo? |
|---|---|---|
| **l.483–494 `peer.on('open')` do anfitrião** ("Sala pronta…") | `open` re-emitido após `reconnect()` do PeerJS | **Não** (anfitrião continua exibindo o vídeo local, sem novo evento) |
| **l.758–760 `peer.on('open')` do convidado** ("Entrando na sala…") + novo `peer.connect` → "Aguardando o anfitrião" → `welcome` "Você está na sala" (mostra a prévia grande, `ready/guest`) | idem; o convidado volta a pedir entrada | só quando o anfitrião reenviar a transmissão e o vídeo gerar evento |
| l.403 `onCall` (convidado) "Carregando o filme…" | cada nova chamada de tela (reenvio, "Tentar de novo") | sim, quando o novo stream dispara `loadeddata` |
| l.417 `call.on('close')` "Transmissão pausada" | anfitrião fecha a chamada anterior em `callScreen` antes de abrir a nova (l.613) | sim, quando a nova chegar; **ordem de mensagens não garantida** → breve aparição |
| l.455 `checkVideo` "O filme não está chegando" | 12 s após `onCall`, **protegido** por `videoWidth > 0` | não dispara se o vídeo chegou (verificado) |
| l.728 `stopShare`, l.795 sala encerrada, `denied` | legítimos | n/a |
**Fato essencial:** nada compara "o vídeo está tocando agora?" antes de mostrar o painel, e nada reavalia depois.

## 5. Timers, intervalos e eventos periódicos (nenhum reexibe a prévia)
- `setInterval` do catálogo: `beat` 25 s (só API), `homeTimer`, `pollTimer` 15 s (só catálogo) — não tocam `#empty`.
- `setInterval` do indicador de voz (120 ms) e vigia de tela preta (2 s, só `blackWarn`) — não tocam `#empty`.
- `setTimeout` único `videoWatchdog` (12 s) — protegido, ver acima.
- `loadRoomMovie`/`paintRoomMovie`: só **preenche** `#movieInfo` e põe `has-movie`; **nunca remove `hidden`**. Se o TMDB responder tarde (até 4 tentativas de 2,5 s), a prévia é montada dentro de `#empty` já escondido: invisível.
- `onRoomShown` é chamado por `showRoom`, que roda em cada `open`; portanto o `open` re-emitido também reinicia `loadRoomMovie` e o `hbTimer` (inofensivo, mas confirma que o `open` é executado de novo).
- Pausar/retomar (`setPaused`, `pauseBox`), tela cheia (`toggleFull`) e abrir/fechar painéis **não** chamam `showEmpty` nem mexem em `#empty`. **Nenhum evento periódico foi encontrado.**

## 6. Evidência do gatilho
- `keepSignaling(p)` (`room-core.js`): em `disconnected`, após 2 s chama `p.reconnect()`.
- Fonte do PeerJS 1.5.4 (`lib/peer.ts`), consultada: `reconnect()` chama `_initialize(lastServerId)`; ao receber `ServerMessageType.Open` o PeerJS faz `this.emit("open", this.id)` **de novo**. Logo, **cada reconexão com o servidor de sinalização reexecuta o tratador de `open`**. O servidor público do PeerJS e redes móveis derrubam a sinalização de vez em quando (inatividade, troca de rede); isso explica "ocasionalmente" e, se a rede oscilar de forma regular, "em intervalos regulares".
- A conexão de mídia e o canal de dados já estabelecidos **continuam vivos** durante a queda de sinalização; por isso o filme segue tocando enquanto a prévia reaparece por cima.

## 7. Reprodução e simulação (executada em 2026-12-02)
**O que foi feito:** `ENGINEERING/TESTS/baseline/overlay_sim.py` (novo; não altera o app). Chromium com PeerJS **falso** (`fake_peer.js`, BroadcastChannel) e arquivos servidos do disco por interceptação de rotas; API do TMDB **simulada** (filme "Filme de Teste") para o catálogo real montar `#movieInfo`; vídeo tocando **simulado** com `canvas.captureStream()` ligado ao `<video>` (o `videoArrived` real escondeu o painel pelos eventos reais `loadeddata/playing`). A correção proposta foi aplicada **só na resposta HTML em memória do navegador de teste** (variantes A e B abaixo); nenhum arquivo do app foi modificado. O "open reemitido" foi disparado com `peer.emit('open', id)`, o mesmo evento que o PeerJS 1.5.4 emite após `reconnect()` (conferido no fonte).
**Classificação:** SIMULADO. Não é WebRTC real, não é sessão com duas pessoas, e a queda real de sinalização não foi provocada. O que foi **validado de fato** é o comportamento do código do app (tratadores, `showEmpty`, CSS) quando o `open` é reemitido com o vídeo já reproduzindo.
**Variantes:** `orig` = código atual. `A` = guarda `!(video.srcObject && video.videoWidth > 0)` nos 3 pontos da recomendação inicial (`open` do anfitrião ×2 chamadas, `open` do convidado). `B` = A + a mesma guarda em "Aguardando o anfitrião" (×2) e "Você está na sala" do convidado.
| Cenário (todos com filme "rodando") | orig (atual) | A | B |
|---|---|---|---|
| Filme rodando, sem nenhum evento por 20 s (anfitrião e convidado) | `#empty` escondido; 0 reaparições | — | — |
| Tela cheia | escondido | escondido | escondido |
| **Anfitrião: `open` reemitido** (itens 1–3 do escopo) | **`#empty` perde `hidden`; "Sala pronta" + capa/sinopse do TMDB cobrem o vídeo (elemento no centro do vídeo = `#movieInfo`, fundo transparente); vídeo continua tocando por baixo; não volta a esconder** | escondido ✔ | escondido ✔ |
| **Convidado: `open` reemitido** | **"Entrando na sala…" → "Aguardando o anfitrião" (3×) por cima do vídeo; o anfitrião recebe novo pedido de entrada (1 pendente)** | ainda aparece "Aguardando o anfitrião" ✘ | escondido ✔ |
| Convidado após o anfitrião aceitar de novo | **"Você está na sala" com a prévia grande do TMDB sobre o vídeo (permanece)** | ainda aparece ✘ | escondido ✔ |
| Convidado removido pelo anfitrião ("Você saiu da sala") | mostra | mostra ✔ | mostra ✔ |
| Anfitrião sai ("A sala foi encerrada" no convidado) | mostra | mostra ✔ | mostra ✔ |
| Anfitrião para o compartilhamento ("Compartilhamento parado") | mostra | mostra ✔ | mostra ✔ |
| Erros de JavaScript na página | 0 | 0 | 0 |
**Confirmado (simulado):** (1) os tratadores de `open` do anfitrião e do convidado chamam `showEmpty()`; (2) `showEmpty` remove `hidden` de `#empty`; (3) `#empty` é transparente e cobre o vídeo, então a prévia do TMDB aparece sobre o filme e **permanece** (nenhum evento do vídeo a esconde de novo); (4) sem o `open` reemitido, nada reexibe o painel em 20 s, e tela cheia não interfere (não há mecanismo periódico).
**Descoberta que muda a recomendação:** a guarda só no `open` (variante A) **protege o anfitrião, mas não o convidado**, porque depois do `open` o convidado se reconecta e recebe `wait`/`welcome`, que chamam `showEmpty` de novo. A variante **B** resolve os dois lados e manteve as três mensagens importantes testadas.
**Não validado:** queda real de sinalização; reconexão real do PeerJS; sessão real; relato "a cada X minutos" (a simulação cobriu 20 s sem eventos; não rodou minutos); mensagens "Transmissão pausada" vindas de `call.on('close')` real e `checkVideo` (dependem de WebRTC real); "Sala trancada" e "Entrada recusada/bloqueada" (não simuladas; usam o mesmo `showEmpty` fora dos pontos guardados, mas sem teste); qualquer dispositivo móvel.
**Passo a passo manual (continua necessário):** anfitrião cria sala, convidado entra, anfitrião compartilha e reproduz; bloquear só `0.peerjs.com` por ~10 s no anfitrião e depois no convidado; observar se a prévia reaparece e se o convidado fica sem vídeo ou é pedido de novo.

## 8. Correção mínima recomendada (não implementada)
**Princípio:** não mostrar o painel de espera quando o vídeo já está tocando, exceto em mensagens que realmente interrompem o filme.
1. **Anfitrião (`index.html`, `peer.on('open')`, l.483–494):** só chamar `showEmpty('Sala pronta', …)` (2 chamadas) se o vídeo ainda não está em exibição (`!($('video').srcObject && $('video').videoWidth > 0)`); manter `showRoom`, `setStatus` e o restante.
2. **Convidado (`index.html`):** a mesma guarda em `showEmpty('Entrando na sala…')` (l.760), em `showEmpty('Aguardando o anfitrião', …)` (2 chamadas, l.766 e 769) e em `showEmpty('Você está na sala', …)` (l.770). **A simulação mostrou que a guarda só no `open` não basta para o convidado (variante B).** Total: 7 chamadas guardadas, nenhuma mensagem terminal.
3. Alternativa (menos recomendada: afeta as 17 chamadas) em `showEmpty` (`room-ui.js`): se a mensagem não é terminal e o vídeo está tocando, não remover `hidden`. Mensagens terminais (que devem aparecer sempre): "Transmissão pausada", "Compartilhamento parado", "A sala foi encerrada", "Entrada recusada/removida/bloqueada", "Sala trancada".
4. **Não** mexer em CSS, no player, na sincronização, em áudio/vídeo/WebRTC nem no catálogo.
Observação (fora do escopo, não corrigir agora): após reconexão da sinalização o convidado executa `joinHost` outra vez e abre uma segunda conexão de dados com o anfitrião mesmo com a anterior viva, o que pode pedir nova aprovação; isso agrava o efeito para o convidado e merece investigação própria.

## 9. Riscos de regressão
- Esconder `#empty` quando não devia: a sala ficaria sem mensagem em casos como "Transmissão pausada" → manter as mensagens terminais fora da regra.
- `videoWidth` é 0 enquanto o vídeo carrega; a condição precisa tratar esse caso como "ainda não tocando" (mostra o painel, como hoje).
- Mudar `showEmpty` afeta as 17 chamadas e a classe `ready/guest` (contrato implícito com o CSS do catálogo): preferir mexer só nos dois tratadores de `open`.
- A sala está só parcialmente testada com pessoas reais; qualquer mudança em `index.html`/`room-*.js` mantém 115 contratos (`room_contracts.py`) e linhas movidas (`room_static_check.js`: ajustar a baseline se linhas forem editadas).

## 10. Testes necessários após a correção
1. `check.sh`, `room_static_check.js` (atualizar `room_orig_5_0.js` ou aceitar as linhas editadas de forma explícita), `room_contracts.py` (115 nomes), API, smoke, S10, B11, e2e, `catalog_suite`, estilo da sala (SIMULADO).
2. **Teste simulado já pronto:** `overlay_sim.py` (rodar sem as variantes em memória, contra o app corrigido: os cenários `open` do anfitrião e do convidado devem ficar escondidos e os cenários 7–9 visíveis).
3. Casos que **devem** continuar mostrando o painel: sala vazia, antes de compartilhar, "Transmissão pausada", "Compartilhamento parado", sala encerrada, recusado/removido/bloqueado, sala trancada, `checkVideo`.
4. **Manual com duas pessoas (obrigatório):** compartilhar, derrubar só a sinalização do anfitrião e do convidado por ~10 s, pausar/retomar, tela cheia ↔ normal, sair/entrar na sala, e conferir que a prévia **não** reaparece sobre o filme e que a reconexão não deixa o convidado sem vídeo.

## 11. Correção aplicada (autorizada: variante B) — 2026-12-02
**Checkpoint antes de alterar:** `/home/claude/checkpoints/overlay-pre-<data>-{worktree.tar.gz,hashes.txt}` (recuperação testada em outra pasta), tag local `checkpoint/overlay-pre`, `orig_index_overlay.html`. Partia do commit `bad3927` com a árvore limpa.
**Arquivo alterado no app:** somente `index.html` (6 linhas, nenhuma adicionada ou removida). Nada em CSS, catálogo, `room-*.js`, `core.js`, backend, PeerJS, WebRTC, protocolo ou reconexão.
| Função (dentro de) | Linha | Chamada guardada |
|---|---|---|
| `startHost` → `peer.on('open')` | 490, 492 | `showEmpty('Sala pronta', …)` ×2 |
| `startGuest` → `peer.on('open')` | 760 | `showEmpty('Entrando na sala…')` |
| `startGuest` → `myConn.on('open')` | 766 | `showEmpty('Aguardando o anfitrião', …)` |
| `startGuest` → `myConn.on('data')`, `wait` | 769 | `showEmpty('Aguardando o anfitrião', …)` |
| `startGuest` → `myConn.on('data')`, `welcome` | 770 | `showEmpty('Você está na sala', …)` |
Em cada uma, o código passou a ser `($('video').srcObject && $('video').videoWidth > 0) || showEmpty(…)`: a mensagem só é mostrada se o vídeo ainda **não** está em exibição. **Confirmado por comparação de texto: o `index.html` resultante é idêntico, byte a byte, ao da variante B testada em memória.**
**Mensagens preservadas (sem guarda):** "Sala encerrada", "Você saiu da sala" (removido), "Entrada bloqueada", "Entrada recusada", "Sala trancada", "Transmissão pausada", "Compartilhamento parado", "O filme não está chegando", "Carregando o filme…" (nova transmissão).
**Ferramentas de teste ajustadas (não são parte do app):** `room_known_edits.json` + `room_static_check.js` (aceitam explicitamente as 6 linhas editadas; qualquer outra mudança continua sendo erro); `room_contracts_baseline.json` regenerado (o anterior ficou em `room_contracts_baseline_5_3.json`); `overlay_sim.py` ampliado.

### Resultados — SIMULADOS (PeerJS falso, vídeo por `canvas.captureStream`, TMDB simulado)
| Cenário (vídeo já reproduzindo) | Antes | Depois |
|---|---|---|
| Anfitrião: `open` reemitido | prévia cobre o vídeo e permanece | **escondido** |
| Convidado: `open` reemitido | "Aguardando o anfitrião" sobre o vídeo; novo pedido na porta do anfitrião | **escondido** (o pedido na porta continua existindo: comportamento da reconexão, não alterado) |
| `wait` / `welcome` durante a reconexão | aparecem (a prévia grande no `welcome`) | **escondidos** |
| Reprodução normal após reconexão (nova chamada de tela + `stream`) | vídeo volta e painel escondido | **igual** (vídeo tocando, painel escondido) |
| Sala encerrada | mostra | **mostra** |
| Removido / Bloqueado | mostra | **mostra** |
| Entrada recusada / Sala trancada (convidado ainda sem vídeo) | mostra | **mostra** |
| Transmissão pausada (chamada de tela do fake fechada) | mostra | **mostra** |
| Compartilhamento parado (anfitrião) | mostra | **mostra** |
| Tela cheia; 20 s sem eventos | sem reaparecer | sem reaparecer |
| Erros de JavaScript | 0 | 0 |
**Resíduo conhecido (não corrigido, fora da variante B):** quando o anfitrião reenvia a transmissão após a reconexão, `onCall` (convidado) mostra "Carregando o filme…" **até o novo `stream` chegar**; isso é a sinalização legítima de uma nova transmissão e some sozinho (cenário 14b), mas durante essa janela a prévia fica visível sobre o último quadro. Se o `stream` real demorar, a janela cresce. Deixei como está porque a variante autorizada não o inclui e porque esconder esse estado poderia mascarar uma falha real de recepção.

### Regressão (SUITE real, exceto onde indicado)
| Teste | Resultado |
|---|---|
| `check.sh` (inclui `room*.js`) | OK |
| `room_static_check.js` | OK (115 nomes; 6 edições declaradas) |
| `room_contracts.py` contra a baseline 5.3 | 113/115 iguais; **diferem exatamente `startHost` e `startGuest`** (texto de função, esperado, pois as linhas editadas estão dentro delas); com a nova baseline: 115/115 |
| API 24/24 · smoke OK · **S10 OK** · **B11 11/11** | iguais ao baseline |
| e2e | 14 APROVADO · 2 PARCIAL · 9 SIMULADO · 3 NÃO EXECUTADO; idêntico por id ao baseline |
| `catalog_suite` | 18 · 1 parcial · 2 simulados; idêntico por id |
| Estilo (sala, catálogo, home) | **não reexecutado**: nenhuma regra CSS nem marcação mudou; só 6 expressões JavaScript |

### Limitações (o que NÃO foi validado)
- **Nenhum teste em sessão real com duas pessoas.** Tudo acima sobre a sala é SIMULADO; **não foi provada** a queda real de sinalização do PeerJS, nem a reconexão real, nem o vídeo real (WebRTC) após reconectar.
- "Transmissão pausada" e "Carregando o filme…" foram simulados com chamadas do PeerJS falso (sem mídia); "O filme não está chegando" (`checkVideo`) **não** foi exercitado.
- `videoWidth > 0` é a mesma condição do `videoArrived`; um vídeo congelado pela rede (mas com `srcObject`) continua contando como "em exibição", então mensagens transitórias não aparecem sobre ele. Isso é o comportamento desejado, mas significa que o painel não cobre um vídeo travado; para isso existe o aviso de rede já existente.
- Sem teste em celular, outros navegadores, nem por minutos de duração (a simulação sem eventos cobriu 20 s).
- **Teste manual necessário:** anfitrião e convidado em sessão real; bloquear só `0.peerjs.com` ~10 s em cada lado; conferir que a prévia não reaparece sobre o filme, que o convidado continua assistindo, e que removido/bloqueado/sala encerrada ainda aparecem.

### Recuperação
Reverter só esta correção: `cp /home/claude/checkpoints/orig_index_overlay.html index.html` e restaurar `room_contracts_baseline.json` a partir de `room_contracts_baseline_5_3.json` (ou `git checkout index.html`, pois a árvore estava limpa em `bad3927`). Sem commit, push ou deploy.
