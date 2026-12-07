# Matriz de regressão
| ID | Funcionalidade | Prioridade | Verificação | Esperado | Dep. |
| --- | --- | --- | --- | --- | --- |
| R1 | Criar lista (dono) | Alta | smoke "criar lista" | 201, owner | D1 |
| R2 | Entrar sem convite em lista nova | Alta | smoke | 403 | R1 |
| R3 | Convite uso único | Alta | smoke (reuso) | 403 no 2º uso | R1 |
| R4 | Só dono convida/remove/abre | Alta | smoke | 403 para membro | R1 |
| R5 | Bloqueio por aparelho | Alta | smoke | 403 mesmo com convite novo | R3 |
| R6 | Limite de criação | Média | smoke | 429 na 6ª | — |
| R7 | Sintaxe e padrões perigosos | Alta | `check.sh` | exit 0 | — |
| R8 | Layout da Listas/botões | Média | medição Playwright | 0 linhas fora do padrão | — |
| R9 | Aprovar/recusar entrada na sala | Alta | MANUAL 2 pessoas | espera → entra/recusa | — |
| R10 | Remover/bloquear na sala | Alta | MANUAL | sai e não volta (bloqueio) | R9 |
| R11 | IP oculto (relay) | Média | MANUAL + TURN ativo | conecta via relay | TURN |
| R13 | Revogação de avisos ao remover/bloquear | Alta | `push_revocation.py` | só autorizados recebem | R4 |
| R14 | Painel Gerenciar mostra membros | Alta | e2e `B11` e `b11_manage.py` | membros listados (corrigido) | R4 |
| R15 | Porta da sala (aprovar/recusar/remover/bloquear/trancar) | Alta | e2e `S02`–`S07` (SIMULADO) | conforme esperado | R9 |
| R16 | Backend idêntico ao anterior (todas as rotas) | Alta | `diff_backend.py` (precisa de pasta de referência do worker antigo) | 0 diferenças | R1-R15 |
| R17 | Aparência idêntica após mover o CSS | Alta | `css_diff.py` (duas cópias em portas diferentes) | 0 diferenças | R1 |
| R18 | Catálogo com lista aberta (grade, filtros, busca, detalhe, gerenciar, convite, renomear, sala simulada) | Alta | `catalog_suite.py` (rodar no antigo e no novo) | 18 APROV · 1 PARC · 2 SIM | R4, R14 |
| R19 | Aparência do catálogo com lista aberta | Alta | `catalog_style_dump.py` (antigo x novo) | 0 diferenças | R17 |
| R20 | 115 nomes globais da sala (tipo, window, texto das funções, valores) e contratos com o catálogo (`role`, `conns`, `hostRejoin`, `enter`, `setCurtain`, `toast`, `CineCatalog`) | Alta | `room_contracts.py --compare room_contracts_baseline.json` | 115/115 iguais | R4 |
| R21 | Divisão da sala: nomes únicos, linhas só movidas, sem uso na carga antes da declaração | Alta | `room_static_check.js` | OK | R20 |
| R22 | Aparência da sala (sala, chat, pessoas, perfil, pedido, convidado) em 3 temas × 3 larguras (PeerJS falso, SIMULADO) | Alta | `room_style_dump.py` + `room_style_cmp.py` contra `room_style_baseline_5_0.json` | 0 diferenças em 18.540 elementos | R17 |
| R23 | Prévia TMDB não cobre o filme em reprodução após `open` reemitido, `wait` e `welcome`; mensagens terminais continuam | Alta | `overlay_sim.py` (SIMULADO) + MANUAL 2 pessoas | escondido / mostra conforme tabela da seção 11 | R9 |
| R24 | VOIP em `room-voice.js`: mic, mutar, indicador, pessoas, chamadas de voz, permissão negada / sem mic, saída | Alta | `voice_sim.py` (SIMULADO, original × novo idêntico) + **MANUAL 2 pessoas (PENDENTE)** | iguais nas duas versões | R9 |
| R25 | Service Worker cj-v9 inclui `room-voice.js` e `room-video.js`, remove cj-v8, abre offline | Média | `sw_check.py` (real, Worker local) | cache e offline OK | R2 |
| R26 | Recepção do filme em `room-video.js`: carregando, quadro chega, pausada, 12 s sem filme → diagnóstico, tentar de novo | Alta | `video_sim.py` (SIMULADO, original × novo) + **MANUAL 2 pessoas (PENDENTE)** | iguais nas duas versões | R9 |
| R27 | Home só com os ingressos de criar e entrar (sem a cabine TICKETS que girava); mesmas medidas da cabine aberta | Média | `home_layout.py` (7 telas × com/sem convite, medidas do DOM, sem capturas) | nenhuma diferença; botões presentes | R2 |
| R28 | Tela "O que vamos curtir hoje?" (Criar sala): abas Filme/YouTube/Jogo, em alta, filtros de gênero e ano, busca com filtros, seleção e sala aberta com `kind/title/cover` | Alta | `picker_smoke.py` (API simulada, 15 verificações, sem capturas) + `api` de `/api/yt`, `/api/games`, `/api/discover` (stub) | Rodar após mudar `catalog-pick.js`, `src/games.js`, `src/youtube.js`, `src/movies.js` ou `src/rooms.js` |
| R29 | Modo cinema da sala: botão "Cinema" esconde a barra superior, botão do topo a traz de volta, escolha lembrada (`cj-cinema`) | Média | `cinema_check.py` (computador e celular, sem capturas) | Rodar após mudar `#room .top`, `.controls` ou o bloco do modo cinema em `catalog.js` |
| R12 | Avisos push | Média | MANUAL | notificação ao abrir sala | VAPID |
