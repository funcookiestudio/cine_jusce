# Fase 4 — Modularização do catálogo (2026-12-02)
Só organização do `catalog.js`. Contratos com a sala, API, schema, design e comportamento não mudaram. Sem commit, push ou deploy. Backend (`worker.js`, `src/`) intocado.

## 1. Checkpoint
Estado inicial: `878de91` + alterações locais da Fase 3 ainda **não commitadas** (`base.css`, `core.js`, `index.html`, `catalog.js`, `sw.js`, `ci.yml`, `check.sh`, relatórios). Checkpoint: `/home/claude/checkpoints/fase4-20261202-012505-worktree.tar.gz` (projeto inteiro com .git e não rastreados) + `-tracked-changes.patch` + `-hashes.txt` + tag local `checkpoint/fase4-pre` + `orig_catalog_fase4.js`. Recuperação **testada** em pasta separada: HEAD igual, 15 itens de `git status` iguais, hashes OK, patch idêntico.
**Voltar atrás:** extrair o tar; ou copiar `orig_catalog_fase4.js` sobre `catalog.js`, apagar `catalog-{ui,store,deck,push,manage}.js` e restaurar as 4 linhas de `<script>` do `index.html`, o `sw.js` e o `check.sh`/`ci.yml` (`git diff` mostra o que mudou).

## 2. Mapa do catálogo (antes: 1 arquivo, 877 linhas, 45.753 bytes, ~94 nomes no mesmo escopo)
| Responsabilidade | Onde ficou | Depende de |
| --- | --- | --- |
| Utilitários de tela (`h`, `$id`, ícones, URLs de pôster, datas), janelas e formulários, trailer | **catalog-ui.js** | só do DOM (`toast` da sala, por `typeof`) |
| Persistência local (listas salvas, nome), base da API e `api()` com token e `X-Device` | **catalog-store.js** | `pref/setPref/deviceId` de `core.js` |
| Tela inicial: título que some, bilheteria que gira, três cartões deslizantes | **catalog-deck.js** | ui |
| Avisos de sala (push): sino, inscrição, renovação, mensagem do service worker | **catalog-push.js** (fábrica) | ui, store, lista aberta |
| Dono: convidar, "só por convite", remover/bloquear | **catalog-manage.js** (fábrica) | ui, store, lista aberta |
| Estado (lista aberta, filtros, busca, home, sala em criação), inicialização, painéis da home, criar/entrar em lista, grade, filtros, busca, detalhe do filme, renomear, **integração com a sala**, eventos | **catalog.js** (fachada) | todos |
Por que não dividi mais: detalhe do filme, grade, busca e a integração com a sala compartilham o estado mutável (`cur`, `ctx`, `home`…) e chamam uns aos outros; separá-los exigiria passar dezenas de dependências ou trocar o estado por um objeto compartilhado, o que é reescrever, não organizar. Ficam para quando houver testes cobrindo-os melhor.

## 3. Estrutura nova
| Arquivo | Linhas | Bytes |
| --- | --- | --- |
| `catalog.js` (fachada/entrada) | 576 | 29.081 |
| `catalog-ui.js` | 99 | 5.656 |
| `catalog-store.js` | 37 | 1.858 |
| `catalog-deck.js` | 69 | 3.802 |
| `catalog-push.js` | 92 | 4.794 |
| `catalog-manage.js` | 60 | 3.152 |
| **Total** | 933 | 48.343 (antes 45.753; a diferença são envoltórios e comentários) |
**Técnica:** scripts **comuns** (não módulos), cada um dentro de uma função que se executa na hora, publicando suas peças em **um único objeto global novo, `CineCat`**. `catalog.js` as pega com `const { h, api, … } = CineCat`. Os arquivos que precisam da lista aberta (push, manage) são fábricas que recebem `getCur` e `renderHead`; dentro deles só `cur` virou `getCur()` (15 linhas) e `token = …` virou `setToken(…)` (2 linhas). **O resto do código foi movido por script, linha a linha** (conferido: todas as 791 linhas de código originais existem nos novos arquivos, exceto essas 15 alterações intencionais).

## 4. Compatibilidade com a sala (preservada)
Nenhum arquivo da sala mudou além das tags `<script>` no `index.html` (1 tag virou 6). Continuam em `catalog.js`, com o mesmo texto: o uso de `role`, `enter`, `conns`, `setCurtain`, `hostRejoin`, `toast`, dos elementos `codeIn`, `empty`, `btnCopy`, `#room .top`, e a exportação `window.CineCatalog = { open, onRoomShown, resume, _api }` (conferido pelo teste C16). Os mesmos listeners (`visibilitychange`, `pointerdown`, `keydown`, `pagehide`, mensagem do service worker) são registrados, na mesma ordem de execução síncrona. **Nenhum nome interno virou global** (C16: `h`, `api`, `savedLists`, `openList`, `renderHead`, `showDetail`, `togglePush`, `manageList` continuam não globais); o único nome novo é `CineCat`.
**Ordem de carga:** `peerjs` → `base.css` → `catalog.css` → `core.js` → tema → marcação → script da sala → `catalog-ui` → `catalog-store` → `catalog-deck` → `catalog-push` → `catalog-manage` → `catalog.js` (→ registro do service worker). Cada arquivo só usa o que os anteriores já publicaram; `catalog.js` roda a inicialização no fim, como antes.

## 5. Arquivos
**Criados:** `catalog-ui.js`, `catalog-store.js`, `catalog-deck.js`, `catalog-push.js`, `catalog-manage.js`, `ENGINEERING/TESTS/baseline/catalog_suite.py`, `catalog_style_dump.py`, este relatório. **Modificados:** `catalog.js` (877→576 linhas), `index.html` (só as tags de script), `sw.js` (lista offline + versão `cj-v3`), `ENGINEERING/TOOLS/check.sh` e `.github/workflows/ci.yml` (`catalog*.js`), memória e matriz. **Intocados (hash idêntico ao checkpoint):** `worker.js`, `src/*`, `push.js`, `catalog.css`, `base.css`, `core.js`, `manifest.webmanifest`, `wrangler.jsonc`, `.assetsignore`.

## 6. Testes (mesmos testes no app antigo e no novo)
| Teste | Antes | Depois | Natureza |
| --- | --- | --- | --- |
| `check.sh` + bundle do Worker | OK | OK | real |
| API de referência / smoke / S10 | 24/24 · 19/19 · 13/13 | 24/24 · 19/19 · 13/13 | real |
| B11 (`b11_manage`) | 11/11 | 11/11 | real |
| e2e (home, navegação, identificação, convites, sala) | 14 APROV. · 2 PARC. · 9 SIM. · 3 NÃO EXEC. · 0 FALHOU | **idêntico** | catálogo real; sala SIMULADA |
| **`catalog_suite` (novo, 21 testes, catálogo com lista aberta, TMDB falso)** | rodado no app antigo: 18 APROVADO · 1 PARCIAL · 2 SIMULADO | **idêntico, teste a teste** | real, exceto C19/C20 (sala) |
| Estilo do catálogo com lista aberta: grade, filtros, detalhe, gerenciar × 3 temas × 3 larguras | — | **0 diferenças em 13.269 elementos / 36 estados** | real |
| Estilo da home (Fase 3) | 0 | 0 em 2.322 | real |
`catalog_suite` cobre: abertura e contagens; cartões, assistido e voto; carta de sala ao vivo; filtros e ordem; busca (curta, resultados, "Na lista", adicionar); detalhe (assistir, voto, remover, filme de outro membro); botões criar/entrar em sala; **B11**: vários membros, dono fora da lista, remover, bloquear, lista só com o dono, **erro de API** ao remover (linha fica e a mensagem aparece), conteúdo dinâmico; renomear; convidar; sino; voltar; escopo global e ordem de carga; membro comum sem Gerenciar/Convidar; console sem erros.
**Classificação honesta:** C19/C20 (criar e entrar numa sala a partir do catálogo) usam PeerJS falso ⇒ **SIMULADO**, não valem como sessão real com duas pessoas. C14 (sino) só cobre o caminho "permissão bloqueada"; ligar avisos de verdade e entrega real **NÃO EXECUTADO**. C17 **PARCIAL** (a conta usada já tinha sido removida no teste anterior; o caso válido é o C18). Não executados: TMDB real, WebRTC/vídeo reais, celular real.
O teste de estilo exigiu 3 ajustes de método (ruído de transição de hover e do título animado); sem eles havia falsos positivos também entre duas execuções do mesmo código.

## 7. Publicação e cache
Servidor local com o `.assetsignore` do projeto: `catalog-ui/-store/-deck/-push/-manage.js`, `catalog.js`, `core.js`, `base.css`, `catalog.css`, `sw.js` → **200**; `worker.js`, `push.js`, `src/*`, `wrangler.jsonc`, `ENGINEERING/`, `.github/` → **404**. `.assetsignore` não mudou nem bloqueia nada necessário. Todos os itens do `SHELL` do `sw.js` respondem 200 (o `addAll` do service worker falharia inteiro se um faltasse). `VERSION` `cj-v3` apaga os caches antigos na ativação e o fetch continua "rede primeiro", então não há mistura de versões. Worker/backend continua funcionando (testes de API).

## 8. Problemas e limitações
- Fases 3 e 4 estão **sem commit** (o checkpoint cobre as duas).
- O catálogo continua com ~576 linhas e estado compartilhado dentro de `catalog.js`; dividir mais exigirá um objeto de estado único e mais testes.
- Visual por estilo calculado (sem capturas); celular real e fontes externas não medidos.
- No primeiro deploy conferir o service worker em aparelhos com o app instalado.
- S1 a S5 abertos; B11 e S10 preservados. **Fase 5 não iniciada.**
