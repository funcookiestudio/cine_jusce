# Fase 3 — CSS externo e núcleo compartilhado (2026-12-01)
Só organização: o visual e o comportamento não mudaram. Sem commit, push ou deploy. Backend (Fase 2) intocado.

## 1. Checkpoint
Estado inicial: árvore limpa em `878de91` (Fases 1 e 2, B11 e S10 já commitados). Checkpoint: `/home/claude/checkpoints/fase3-20261201-234412-worktree.tar.gz` + `fase3-20261201-234412-hashes.txt` + tag local `checkpoint/fase3-pre`. Recuperação **testada** (extraído em pasta limpa: mesmo HEAD, `git status` limpo, hashes idênticos).
**Voltar atrás:** `git checkout 878de91 -- index.html catalog.js sw.js .github/workflows/ci.yml ENGINEERING/TOOLS/check.sh` e apagar `base.css` e `core.js`; ou extrair o tar.

## 2. CSS extraído
`index.html`: o bloco `<style>` (417 linhas) foi para `base.css`, **byte a byte** (`diff` idêntico ao original). No lugar ficou `<link rel="stylesheet" href="base.css">`, na mesma posição; `catalog.css` continua logo depois, então ordem, especificidade, media queries, animações, variáveis e a imagem em `data:` ficaram como eram. `index.html`: 1.632 → 1.204 linhas.

## 3. Núcleo compartilhado (`core.js`, 16 linhas)
Duplicações comprovadas (comparando os nomes de todas as funções de nível superior da sala e do catálogo): só duas, com corpo idêntico.
| Antes | Depois |
| --- | --- |
| `pref/setPref` (sala) = `ls/lsSet` (catálogo) | `core.js` define `pref` e `setPref`; o catálogo usa `const ls = pref, lsSet = setPref` (mesmos nomes internos, nenhuma chamada mudou) |
| `deviceId` na sala e no catálogo | uma só, em `core.js` (mesma regra `^[a-f0-9]{32}$`, mesma chave `cine-device`) |
`people` aparece nos dois, mas é coisa diferente em cada um; não foi tocada. Não criei abstrações para funções específicas da sala ou do catálogo.

## 4. Compatibilidade e ordem de carga
`core.js` é script **comum, não `type="module"`**: módulos têm escopo próprio e deixariam de ser globais para o script inline da sala e para o catálogo; por isso foi evitado. Ele declara `pref`, `setPref` e `deviceId` como globais, exatamente como a sala já tinha.
Ordem: `peerjs` (CDN) → `base.css` → `catalog.css` → `core.js` → script do tema → marcação → script da sala (~44 globais, inalterado) → `catalog.js` (usa `pref/setPref/deviceId` de `core.js`) → registro do service worker. Nenhuma variável global foi renomeada, nenhum listener/evento/callback mudou, a ordem de inicialização é a mesma.
Fora do pedido, mas necessário: `sw.js` ganhou `base.css` e `core.js` na lista offline e `VERSION` `cj-v1`→`cj-v2` (senão o app instalado ficaria sem o CSS offline e com cache antigo). `ci.yml` e `check.sh` passaram a incluir `core.js`/`src`.

## 5. Arquivos
**Criados:** `base.css`, `core.js`, `ENGINEERING/TESTS/baseline/css_diff.py`, este relatório. **Modificados:** `index.html`, `catalog.js` (−12 linhas), `sw.js`, `.github/workflows/ci.yml`, `ENGINEERING/TOOLS/check.sh`, memória e matriz. **Não tocados (hash idêntico ao checkpoint):** `worker.js`, `src/*`, `push.js`, `catalog.css`, `manifest.webmanifest`, `wrangler.jsonc`, `.assetsignore`.

## 6. Testes e comparação com o baseline
| Teste | Baseline | Fase 3 | Natureza |
| --- | --- | --- | --- |
| `check.sh` (+ bundle do Worker) | OK | OK | real |
| `api_baseline` / `api_smoke` | 24/24 · 19/19 | 24/24 · 19/19 | real |
| `push_revocation` (S10) | 13/13 | 13/13 | real (endpoints de push falsos) |
| `b11_manage` (Gerenciar: remover/bloquear pela interface) | 11/11 | 11/11 | real |
| `e2e_baseline` (carregamento, navegação, catálogo, identificação/`deviceId`, convites, permissões, persistência, console sem erros, sala) | 14 APROVADO · 2 PARCIAL · 9 SIMULADO · 3 NÃO EXEC. · 0 FALHOU | **idêntico** | catálogo real; sala SIMULADA (PeerJS falso); TMDB/push/vídeo não executados |
| **`css_diff` (novo)**: estilo calculado de **todos** os elementos (258, incl. ocultos e a marcação da sala), 3 temas × 3 larguras (390/768/1280), versão antiga × nova | — | **0 diferenças em 2.322 comparações** | real |
Observação do método: o Chrome lista as propriedades calculadas em ordem diferente entre as duas versões; o teste compara ordenado (sem isso dava falso positivo).
**Não coberto:** catálogo aberto com lista (elementos criados dinamicamente; o CSS dele, `catalog.css`, não mudou e o fluxo passou nos testes funcionais), mensagens de rodapé em celular real, fontes do Google (sem internet no teste), WebRTC/vídeo reais.

## 7. Verificação de publicação (local, sem deploy)
Servidor local servindo a pasta com o mesmo `.assetsignore`: `base.css` 200 `text/css`; `core.js`, `catalog.js`, `sw.js` 200 `text/javascript`; `catalog.css` 200. **Protegidos (404):** `worker.js`, `push.js`, `src/router.js`, `src/members.js`, `wrangler.jsonc`, `.assetsignore`, `ENGINEERING/`, `.github/`. O Worker carregou `src/` normalmente (os testes de API passaram e o bundle do `check.sh` fecha). `.assetsignore` não bloqueia `base.css` nem `core.js`.

## 8. Limitações e problemas
- Sem teste em produção; o deploy real e o service worker de aparelhos já instalados devem ser conferidos no primeiro deploy.
- Aparência comparada por estilo calculado (não por captura de tela, por regra do projeto); layout em celular real não medido.
- Problema encontrado no meu teste (não no app): ordem das propriedades calculadas, já corrigida.
- S1 a S5 seguem abertos; nenhuma funcionalidade nova.
**Fase 4 não iniciada.**
