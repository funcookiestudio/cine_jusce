# Fase 1 — Testes de referência e checkpoint (2026-12-01)
Nenhum arquivo funcional do app foi alterado (comprovado por hash, seção 2). Sem commit, push ou deploy.

## 1. Estado inicial
- Branch `main`, HEAD `b80abd4` (dono/convites/bloqueio/aprovação de sala/IP oculto), sobre `b55586d` (avisos push).
- Alterações locais **não commitadas** a preservar: `worker.js` (correção S10, 3 linhas), `.assetsignore`, pasta `ENGINEERING/`, `.github/workflows/ci.yml`.
- O repositório local é **raso** (`git rev-parse --is-shallow-repository` = true).

## 2. Checkpoint e como recuperar
Criado em `/home/claude/checkpoints/` (fora do repositório e do site):
| Item | Conteúdo | Estado |
| --- | --- | --- |
| `fase1-20261201-222006-worktree.tar.gz` | Pasta inteira do projeto, incluindo `.git`, as alterações locais e `ENGINEERING/` | **Verificado:** extraído em pasta limpa, HEAD `b80abd4`, `git status` igual, hashes de todos os arquivos do app idênticos |
| `fase1-20261201-222006-tracked-changes.patch` | `git diff` dos arquivos rastreados (S10 + `.assetsignore`) | **Verificado:** aplica em cópia limpa do HEAD (`git apply --check`) |
| tag local `checkpoint/fase1-pre` | Marca o HEAD `b80abd4` | Só referência local; não foi enviada ao GitHub |
| `…bundle.INUTILIZAVEL-repo-raso` | Pacote Git | **Não funciona:** o repositório raso não tem o histórico completo. Mantido apenas como registro |
**Recuperar tudo (estado exato de agora):**
`tar xzf /home/claude/checkpoints/fase1-20261201-222006-worktree.tar.gz -C <destino>` (cria `<destino>/cine_jusce`).
**Voltar só os arquivos rastreados, em um clone limpo do commit `b80abd4`:** `git apply /home/claude/checkpoints/fase1-20261201-222006-tracked-changes.patch`.
**Prova de que o app não mudou nesta fase:** `ENGINEERING/TESTS/baseline/app_hashes_checkpoint.txt` guarda o SHA-256 de `index.html`, `catalog.js`, `catalog.css`, `worker.js`, `push.js`, `sw.js`, `manifest.webmanifest`, `wrangler.jsonc`, `.assetsignore`. Conferir com `sha256sum -c`-equivalente (diff) antes e depois de cada etapa futura.
Limite: o checkpoint fica neste ambiente de trabalho. Se quiser uma cópia garantida, o caminho seguro é um commit/branch seu no GitHub (não feito, pois você não pediu).

## 3. Testes criados (em `ENGINEERING/TESTS/`)
| Arquivo | O que cobre |
| --- | --- |
| `baseline/e2e_baseline.py` | Playwright contra o app **real** servido pelo Worker local: carregamento, PWA, criar lista, identificação, persistência, convites, permissões, remoção, bloqueio, sala (simulada) |
| `baseline/fake_peer.js` | PeerJS **falso** (BroadcastChannel entre duas páginas do mesmo navegador) para exercitar a lógica real da sala sem internet |
| `baseline/api_baseline.py` | 24 verificações de API: origem, token, listas, votos, assistido, salas, limite de 3, convite vencido, prévia, push inválido |
| `api_smoke.py`, `push_revocation.py`, `TOOLS/check.sh` | Já existiam (19 + 13 verificações + estática) |
| `layout/` | Cópia dos scripts de medição de layout e do stub de API (antes só em `/tmp`) |
| `baseline/app_hashes_checkpoint.txt` | Hashes do app no checkpoint |

## 4. Resultados individuais
Legenda: APROVADO = executado e validado · FALHOU · PARCIAL · SIMULADO · NÃO EXECUTADO.
**e2e (app real + Worker/D1 local):**
| ID | Teste | Resultado |
| --- | --- | --- |
| B01 | Carregamento inicial (3 cartões, sem erro de página) | APROVADO |
| B02 | Manifest e service worker registrado | APROVADO |
| B03 | Criar lista pela interface | APROVADO |
| B04 | Identificação: `cine-device`, token salvo, `X-Device` em todas as chamadas | APROVADO |
| B05 | Persistência: lista volta ao recarregar, pelo cartão e por `?lista=` | APROVADO |
| B06 | Dono vê Gerenciar e Convidar | APROVADO |
| B07 | Gerar convite de uso único (link copiado) | APROVADO |
| B08 | Entrar pelo link; convite some da URL | APROVADO |
| B09 | Membro comum sem Gerenciar/Convidar | APROVADO |
| B10 | Convite já usado é recusado, com mensagem | APROVADO |
| **B11** | **Remover membro pela interface do dono: lista de membros no painel Gerenciar** | **FALHOU** (defeito real, seção 5) |
| B11b | Remoção (por API): membro perde acesso e a lista é esquecida | APROVADO |
| B12 | Bloqueio (por API): bloqueado barrado com convite novo no mesmo aparelho | APROVADO |
| B13 | Filme na lista aparece (dado inserido no banco) | PARCIAL (adicionar pela busca depende do TMDB) |
| B14 | Busca TMDB | NÃO EXECUTADO (HTTP 503: sem chave/internet) |
| S01 | Criar sala | SIMULADO |
| S02 | Entrada com aprovação (espera, aceita, entra, contagem) | SIMULADO |
| S03 | Chat nos dois sentidos | SIMULADO |
| S04 | Recusar entrada | SIMULADO |
| S05 | Remover participante | SIMULADO |
| S06 | Bloquear participante e tentativa de voltar (mesmo aparelho) | SIMULADO |
| S07 | Sala trancada | SIMULADO |
| S08 | Sincronização de pausa/retomada | SIMULADO |
| S09 | Só o anfitrião copia o link | SIMULADO |
| S10 | Ocultar IP: configuração ICE vira relay | PARCIAL (relay real não verificado) |
| S11 | Player de vídeo e compartilhamento de tela | NÃO EXECUTADO |
| S12 | Entrega real de avisos push | NÃO EXECUTADO |
| X01 | Nenhum erro de JavaScript durante tudo | APROVADO |
**Outras suítes:** `api_baseline.py` 24/24 APROVADO · `api_smoke.py` 19/19 APROVADO · `push_revocation.py` 13/13 APROVADO · `check.sh` APROVADO · layout (27 medições nos 3 temas e tamanhos) e sala (30 medições) com HTML/CSS reais e API simulada: PARCIAL, 0 fora do padrão.
**Totais (87):** APROVADO 70 · FALHOU 1 · PARCIAL 4 · SIMULADO 9 · NÃO EXECUTADO 3.

## 5. Problemas preexistentes (não são regressões futuras)
| # | Problema | Evidência | Gravidade |
| --- | --- | --- | --- |
| P1 | **Painel "Gerenciar lista" não mostra os membros** (texto `[object HTMLDivElement]`): o dono não consegue remover/bloquear pela interface. A API funciona. Causa provável: lista de membros passada como array a `replaceChildren` em `manageList` (`catalog.js`) | teste B11 | ALTO (função principal quebrada); **não corrigido nesta fase** |
| P2 | Riscos S1–S5 da auditoria de segurança seguem abertos; S2 confirmado (`GET /api/rooms/:code` sem login: A13) | `REPORTS/SECURITY_AUDIT.md` | ALTO/MÉDIO |
| P3 | Quem foi removido e reabre o link de convite vê só "Entre na lista de novo" e precisa abrir o link outra vez | teste B12 | BAIXO (UX) |
| P4 | Ao chegar um pedido de entrada, o anfitrião é levado à aba Pessoas, saindo do chat | teste S03 | INFORMATIVO |
| P5 | S10 está corrigido **só localmente** (sem commit) | `git diff worker.js` | INFORMATIVO |

## 6. Limitações
- O navegador de teste não tem internet: PeerJS (CDN), fontes e TMDB não carregam. A sala usa PeerJS falso; **WebRTC, voz, vídeo, relay TURN e push reais não foram exercitados**.
- Os testes de sala só reproduzem a lógica do app (porta, chat, pausa); por isso são SIMULADO e não APROVADO.
- Layout: usa a prévia com API simulada (não o app real nos três temas em celular).
- Sem teste de nada que dependa de TMDB (busca, detalhes, trailer, nomes em alfabeto latino).
- Os scripts exigem `wrangler dev` local e `/tmp/wr` (instalação existente); nenhuma dependência nova foi instalada.

## 7. O que ainda não pode ser testado adequadamente (precisa de pessoas e de internet)
Voz, compartilhamento de tela e vídeo, pausa sobre vídeo real, conexão por relay (IP oculto), avisos push chegando ao celular, instalação como PWA, app em celulares reais, busca/detalhes via TMDB, comportamento do Turnstile.
**Roteiro manual mínimo antes/depois de cada fase futura (2 pessoas):** criar sala, entrar com aprovação, recusar, remover, bloquear, voz nos dois sentidos, compartilhar aba com som, pausar e continuar, sair e voltar como anfitrião, IP oculto, aviso push de sala aberta.

## 8. Prontidão para a Fase 2
**Pronto com ressalva.** Fase 2 (CSS fora do HTML e núcleo comum) é de baixo risco e já tem proteção: hashes do app, 70 verificações automáticas, layout e sala simulada. Antes dela recomendo:
1. Decidir sobre **P1** (correção de 1 trecho em `manageList`), porque a interface de remoção/bloqueio está quebrada hoje. Se for corrigido antes, o teste B11 passa a servir de proteção.
2. Fazer **commit** do estado atual (S10 + Central) quando você disser "push", para o checkpoint também existir no GitHub.
3. Combinar quem faz o roteiro manual da sala após cada etapa.

## 9. Correção isolada do B11 (2026-12-01, etapa intermediária autorizada)
**Histórico preservado:** na Fase 1 o teste B11 falhou (seção 4 e P1). Esta seção registra a correção; os resultados originais acima não foram apagados.
**Causa raiz:** em `manageList` (`catalog.js`), o painel é montado com `box.replaceChildren(...)`. O auxiliar `h()` aceita arrays e os achata, mas `replaceChildren` do navegador não: ele recebeu o array de linhas de membros (resultado de `others.map(...)`) como um único argumento e o converteu em texto, o que gerou `[object HTMLDivElement]`. O caso "lista vazia" estava certo porque passava um único elemento, não um array. Os dados dos membros e a API estavam corretos.
**Solução (2 linhas em `catalog.js`):** espalhar o array com `...(…)` e embrulhar o ramo "vazia" em `[ ]` para o espalhamento valer nos dois ramos. Nenhuma outra função, rota, token, tabela ou chave de localStorage foi tocada. Visual e comportamento são os mesmos já previstos (linha `.mrow`, botões Remover/Bloquear).
**Arquivos modificados nesta etapa:** `catalog.js` (as 2 linhas), `ENGINEERING/TESTS/baseline/b11_manage.py` (novo), `results_b11.json` (gerado), este relatório e a memória/`REGRESSION_MATRIX`. `worker.js` e `.assetsignore` seguem como antes (S10 preservado).
**Testes depois da correção** (`b11_manage.py`, app real + Worker/D1 locais; membros criados por API, remoção e bloqueio feitos **pela interface**):
| ID | Verificação | Resultado |
| --- | --- | --- |
| M1 | Lista vazia: mensagem "Ninguém além de você" e nenhuma linha | APROVADO |
| M2 | Título, caixa "só por convite" e botão Fechar presentes | APROVADO |
| M3 | Vários participantes: 3 linhas com Ana, Beto e Caio, sem `[object` | APROVADO |
| M4 | Proprietário não aparece como removível | APROVADO |
| M5 | Cada linha tem Remover e Bloquear | APROVADO |
| M6 | Remover pela interface: linha some e o servidor concorda | APROVADO |
| M7 | Bloquear pela interface: linha some e o servidor concorda | APROVADO |
| M8 | Cabeçalho do catálogo atualizado após as operações | APROVADO |
| M9 | Removendo o último volta à mensagem de lista vazia | APROVADO |
| M10 | Caixa "só por convite" grava no servidor (compatibilidade com a API) | APROVADO |
| M11 | Nenhum erro de JavaScript | APROVADO |
**Regressão:** e2e baseline agora 14 APROVADO (B11 passou de FALHOU para APROVADO), 2 PARCIAL, 9 SIMULADO, 3 NÃO EXECUTADO, 0 FALHOU; `api_baseline` 24/24; `api_smoke` 19/19; `push_revocation` 13/13; `check.sh` OK. O efeito do bloqueio no aparelho bloqueado continua coberto por B12 (APROVADO).
**Limites:** "participantes" aqui são membros criados por API, sem uma segunda pessoa real operando o aparelho dela; o efeito visto pelo removido está em B11b/B12 (APROVADO, remoção por API). Layout em celular real do painel não foi medido.
**Nota de método:** `push_revocation.py` lê o log do servidor (`CINE_LOG`); com um servidor antigo ainda ativo ele conta 0 avisos e falha por engano. Rodar com o log do servidor que atende a porta.
**Confirmação de escopo:** hashes de `index.html`, `catalog.css`, `worker.js`, `push.js`, `sw.js`, `manifest.webmanifest`, `wrangler.jsonc` e `.assetsignore` idênticos ao checkpoint; `git diff catalog.js` = só as 2 linhas. Sem commit, push ou deploy. Fase 2 não iniciada.
**Riscos:** S10 corrigido localmente (sem commit). S1 a S5 inalterados e abertos.
