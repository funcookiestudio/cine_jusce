# Auditoria estrutural — Cine Jusce (2026-12-01)

Só diagnóstico. Nenhum arquivo do app foi alterado. Medições feitas sobre o código real (commit `b80abd4` + correção S10 local).

## 1. Resumo executivo
- **Sua suspeita se confirma só em parte.** O front não está em um arquivo só: são 3 (`index.html` 90 KB, `catalog.js` 46 KB, `catalog.css` 30 KB). Mas `index.html` mistura 3 coisas: CSS (418 linhas), marcação (~230) e toda a lógica da sala (~955 linhas, 60 funções).
- **No servidor**, `worker.js` (37 KB) tem uma função `api()` de ~300 linhas com ~20 rotas em sequência, mais schema, limites, TMDB e avisos no mesmo arquivo. `push.js` já é um módulo separado.
- **O problema real** não é o tamanho, é o *acoplamento implícito* entre `index.html` e `catalog.js` por variáveis globais, e a falta de testes automáticos da sala. Isso encarece mudanças e revisões e deixa a segurança da sala (aprovação/bloqueio) no navegador.
- **Recomendação:** modularização gradual e de baixo risco, sem framework nem build, começando por testes de referência e pelo servidor. Detalhes nas seções 11 a 20.

## 2. Estrutura atual
Aplicativo sem build, hospedado como um único Worker da Cloudflare (API + arquivos estáticos). Banco D1. Sinalização WebRTC pelo PeerJS público. Deploy por push no GitHub.

## 3. Inventário
| Categoria | Arquivos | Papel |
| --- | --- | --- |
| HTML | `index.html` (1.630 linhas) | Casca, 3 temas, sala completa (anfitrião, convidado, voz, tela, chat), perfil, cortina |
| JS do navegador | `catalog.js` (886 linhas, 61 funções) | Entrada, catálogo, listas, convites, painel do dono, trailer, avisos push |
| | `sw.js` (47) | Cache offline, recebe avisos push |
| CSS | `catalog.css` (447) e `<style>` do `index.html` (418) | Catálogo; temas e sala |
| Worker (servidor) | `worker.js` (718), `push.js` (109) | API, banco, TMDB, TURN, avisos (push.js: criptografia e VAPID) |
| Configuração | `wrangler.jsonc`, `.assetsignore`, `manifest.webmanifest` | Deploy, o que não é publicado, PWA |
| Assets | `icons/` (4 PNG) | Ícones do app |
| CI e testes | `.github/workflows/ci.yml`, `ENGINEERING/` | Novos, ainda sem commit |
| Dependências | PeerJS 1.5.4 (CDN com SRI), Google Fonts (CDN) | Sem `package.json` nem lockfile |
| Banco | D1 `cine-jusce-db`, 10 tabelas | Schema criado em execução |
| Autenticação | Token de membro, dono da lista, convite de uso único, bloqueio por aparelho | No `worker.js` |
| Notificações | Web Push (`push.js` + `sw.js` + `catalog.js`) | Funcional, sem teste de ponta a ponta |
| Integrações | TMDB, Cloudflare TURN, Turnstile (opcional), PeerJS cloud | |

## 4. Diagnóstico do HTML
**Blocos de `index.html`** (linhas aproximadas):
| Bloco | Linhas | Independência |
| --- | --- | --- |
| CSS de entrada, temas (cortina/marquise/locadora), transições, sala, celular | 19–437 | **Alta.** Só depende de variáveis CSS e ids. Separável sem tocar em lógica |
| Marcação: entrada (`#home`), sala (`#room`), perfil, cortina | 448–672 | Média: ids usados por ~154 chamadas `$('id')` |
| Qualidade e vídeo (QUALITY, bitrate) | 681–791 | Média: usa estado global da sala |
| Áudio do microfone | 792–838 | **Alta** |
| Pessoas e voz (malha de chamadas) | 839–992 | Média |
| Utilidades (toast, tabs, nomes, log) | 993–1045 | **Alta**, mas outras partes dependem delas |
| Anfitrião (porta, aprovação, tela, sincronização de pausa) | 1046–1338 | Baixa: concentra o estado da sala |
| Convidado | 1339–1408 | Baixa |
| UI (perfil, temas, eventos, sair, copiar link) | 1409–1628 | Média |

- **Estado:** ~44 declarações globais (`peer`, `role`, `stream`, `conns`, `myConn`, `myName`, `paused`, `roomLocked`…). Não há módulos nem objeto de estado.
- **Eventos:** 21 `.onclick =` e 11 `addEventListener`, todos no escopo global, sem remoção organizada.
- **Mistura de responsabilidades:** o bloco do anfitrião trata conexão, aprovação, repasse de mensagens, chamada de vídeo e pausa na mesma região.
- **Pontos fortes:** comentários claros por seção, nomes consistentes, mensagens da sala curtas e uniformes, sem `eval`, `innerHTML` só com SVG fixo.

**Complexidade:** o arquivo cabe em leitura, mas **ler tudo para uma mudança pequena é caro**. Hoje o acesso eficiente já é por `grep` e `sed -n`, o que funciona porque as seções têm cabeçalho.

## 5. Diagnóstico do backend
`worker.js`: **vive tudo junto, mas está organizado em ordem lógica.**
| Responsabilidade | Onde | Observação |
| --- | --- | --- |
| Roteamento | `api()` linhas 382–~684 | ~20 rotas por `if` + regex; função única de ~300 linhas |
| Schema e migração | `SCHEMA`, `ensureSchema` | 10 tabelas; migração por `ALTER` condicional, sem versões |
| Autenticação/autorização | `authMember`, `ownerOf`, checagens inline | Reutilizável, bem localizado |
| Convites, bloqueios, remoções | rotas `invites`, `join`, `members` | Testadas (19 verificações) |
| Limites | `allow` (D1), `allowLight` (memória) | `allowLight` é por instância |
| TMDB | `tmdb`, `movieDetails`, nomes latinos | Isolável |
| Avisos | `notifyRoom`, rotas `push`, `push.js` | `push.js` já modular |
| TURN | `turnCredentials` | Isolável |
| CORS e origem | `allowedRequest`, `json` | |
| Tempo real | **Não há WebSocket.** Tempo real é WebRTC entre navegadores | Sessões e sala não existem no servidor, só uma lista de salas abertas |
| Cache | Nenhum (`no-store`); o SW faz cache do front | |
| Sessões | Sem sessão: token fixo por membro | Sem expiração |
**Conclusão:** concentrado em um arquivo, mas ainda legível. O custo real é a função `api()` única e a ausência de testes automáticos para a maioria das rotas (filmes, votos, salas, push).

## 6. Mapa de dependências
```
Navegador
  index.html ──(globais: ctx, enter, role, conns, setCurtain, hostRejoin)── catalog.js
     │  sala: PeerJS ─────────────► servidor PeerJS público (sinalização)
     │          └─ WebRTC (mídia e dados) ─► outros navegadores   [TURN Cloudflare como reserva]
     │  GET /turn-credentials ────► Worker ─► API Cloudflare (TURN)
  catalog.js ── /api/* (X-Device, Bearer) ──► Worker ─┬─► D1 (listas, membros, filmes, salas, convites, bloqueios, push)
                                                       ├─► TMDB
                                                       ├─► Turnstile (verificação)
                                                       └─► serviços de push (FCM/Mozilla/Apple) ─► sw.js
  sw.js ◄── push do navegador;  abre #CODIGO na sala
```
**Acoplamentos fortes (comprovados):**
1. `catalog.js` consulta ~14 vezes globais da sala (`typeof role/enter/conns/setCurtain/hostRejoin`) para decidir o que fazer; a sala chama `CineCatalog.onRoomShown/resume`. Mudar o nome de qualquer um quebra o outro **sem erro de sintaxe**.
2. **Duplicação:** `deviceId()` existe nos dois arquivos; `ls/lsSet` (catalog) e `pref/setPref` (index) fazem o mesmo; chaves de `localStorage` espalhadas (`sessao-*`, `cine-*`).
3. `index.html` e `sw.js` dependem de nomes de arquivo em `SHELL`.
4. A segurança da porta da sala depende do cliente do anfitrião (S1).

## 7. Problemas encontrados (comprovados)
1. Acoplamento por globais entre catálogo e sala (seção 6).
2. `deviceId`, leitura/gravação de `localStorage` duplicados.
3. `api()` do worker é uma função única de ~300 linhas.
4. Schema sem migrações numeradas.
5. Sem testes automáticos para: sala, push (ponta a ponta), TMDB, filmes, votos. Só `api_smoke.py`, `push_revocation.py` e `check.sh`.
6. Não há `package.json`; a verificação local depende do `wrangler` em `/tmp`.
7. Sem CSP e cabeçalhos de segurança (S5).
8. `allowLight` não é global (S4).

## 8. Riscos (potenciais, não comprovados em falha)
- Renomear uma global compartilhada quebrar o catálogo ou a sala em silêncio.
- Uma função de 300 linhas dificultar revisão de segurança de rotas novas (já houve falha S10 por esquecer uma tabela ao remover membro).
- Mudar o schema sem versão, em produção, sem como voltar.
- Crescimento do `index.html` aumentar o custo de qualquer leitura.

## 9. Classificação
**Monolito funcional bem comentado, com modularização parcial** (3 arquivos de front, `push.js`, `sw.js`). Não é "um HTML só", nem está desorganizado: está **organizado por seções dentro de arquivos grandes**.

## 10. Notas de 0 a 10
| Critério | Nota | Justificativa |
| --- | --- | --- |
| Organização | 7 | Seções com cabeçalho, nomes claros, comentários em português |
| Modularidade | 4 | Front em 3 arquivos, mas a sala (955 linhas) e a API (300) são blocos únicos |
| Separação de responsabilidades | 5 | Catálogo x sala separados por arquivo; dentro de cada um, mistura |
| Acoplamento | 4 | Globais compartilhadas e duplicação entre `index.html` e `catalog.js` |
| Manutenção | 6 | Fácil de achar por `grep`; revisão difícil nos blocos grandes |
| Escalabilidade | 6 | Cloudflare escala; D1 simples; `allowLight` e sinalização pública são limites |
| Testabilidade | 3 | Sem módulos para teste unitário; sala não automatizável; testes de API recentes |
| Segurança | 6 | Boas bases (hashes, tokens, convites); S1/S2/S5 abertos |
| Facilidade para IA | 5 | Seções ajudam; arquivos grandes e globais exigem leitura extra |

## 11. Arquitetura recomendada
Manter a tecnologia: JavaScript puro, **módulos ES nativos** (sem empacotador), Worker + D1. Separar por responsabilidade e **sem mudar comportamento**. Não recomendo framework, TypeScript, nem novo banco.

## 12. Estrutura sugerida
```
index.html            casca (só marcação + <link> + <script type=module>)
css/    base.css  temas.css  sala.css  catalogo.css
js/
  app.js                          ponto de entrada
  core/    dom.js  storage.js  device.js  api.js  eventos.js
  catalogo/ listas.js  filmes.js  convites.js  dono.js  avisos.js  salas-ao-vivo.js
  sala/    estado.js  anfitriao.js  convidado.js  porta.js  voz.js  video.js  chat.js  mensagens.js
  temas/   cortina.js  marquise.js  locadora.js
sw.js  manifest.webmanifest  icons/
worker/
  index.js  http.js  cors.js  auth.js  limites.js  turnstile.js
  rotas/   listas.js membros.js convites.js filmes.js salas.js push.js config.js
  servicos/ tmdb.js  turn.js  push.js  nomes.js
  db/      schema.js  migracoes/
```
Nomes e fases já descritos no documento "Cine Jusce: auditoria e plano de refatoração".

## 13. Plano de migração gradual
| Fase | O que | Risco |
| --- | --- | --- |
| 1 Preparação | Tag/branch de checkpoint; `package.json` só com scripts; testes de referência (`api_smoke`, `push_revocation`, mais rotas de filmes/votos/salas); medição de layout nos 3 temas; roteiro manual da sala | Baixo |
| 2 Elementos independentes | Mover o CSS do `index.html` para `css/` (sem mudar regras); extrair `core/` (`device`, `storage`) e remover a duplicação | Baixo |
| 3 Front | Catálogo em módulos; depois sala, de baixo para cima: utilidades, áudio, qualidade, pessoas, convidado, anfitrião. Contrato de eventos no lugar das globais | Médio (sala) |
| 4 Backend | Dividir `api()` em rotas e serviços, uma rota por vez, com o `api_smoke` verde a cada passo; migrações numeradas | Médio |
| 5 Regressão | Rodar toda a matriz; comparar respostas da API antes/depois; teste manual da sala com 2 pessoas | |
| 6 Consolidação | Remover duplicação comprovada; atualizar `ENGINEERING/DOCUMENTATION` | Baixo |

## 14. Ordem de prioridade
1. Testes de referência e checkpoint (obrigatório antes de qualquer mudança).
2. Backend em módulos (mais testável, maior ganho de segurança).
3. CSS fora do HTML e `core/` (baixo risco, ganho imediato de leitura).
4. Catálogo em módulos.
5. Sala em módulos (por último; maior risco).
6. Itens de segurança S1/S2/S5 em paralelo, conforme decisão sua (S1 tem custo).

## 15. Riscos da migração
- Módulos ES exigem `type=module` e caminhos; o SW precisa listar os novos arquivos (cache velho).
- Ordem de carregamento: hoje as globais existem por ordem de script.
- Sala não tem teste automático: regressão pode passar despercebida. Mitigar com roteiro manual fixo.
- Muitos arquivos pequenos aumentam requisições (HTTP/2 mitiga; medir).

## 16. Estratégia de testes
- **Antes e depois de cada passo:** `check.sh`, `api_smoke.py`, `push_revocation.py`, medição de layout (3 temas × tamanhos).
- **Novos antes da fase 4:** filmes, votos, salas (limite 3), convites vencidos, push (inscrição e revogação), TMDB com resposta simulada.
- **Obrigatórios manuais (2 pessoas):** criar sala; entrar com aprovação; recusar; remover; bloquear; voz; compartilhar tela; pausa; sair e voltar como anfitrião; IP oculto.
- Comparar comportamento: gravar respostas da API de referência e comparar após cada módulo.
- Reversão: um commit por passo, checkpoint em tag.

## 17. Impacto na economia de tokens
- **Hoje:** ler o `index.html` inteiro custa muito para uma mudança pequena. O que mitiga: cabeçalhos de seção e `grep`. Os documentos de `ENGINEERING/` já evitam reler o código.
- **Ajudaria de verdade:** arquivos pequenos por responsabilidade (a sala toda deixa de ser o contexto padrão), contrato claro entre módulos (menos leitura cruzada), rotas separadas no worker (revisar uma rota sem abrir as outras), testes por módulo.
- **Só melhoria organizacional:** renomear pastas, dividir CSS por tema, comentários.
- Não estimo percentuais: dependem do tipo de tarefa.

## 18. O que deve permanecer como está
- Sem build nem framework; Worker + D1; PeerJS/WebRTC.
- `push.js` e `sw.js` (já separados).
- Temas, textos e aparência.
- Formatos de API, tokens, convites, hashes.
- Comentários por seção e a convenção em português.

## 19. O que não deve ser alterado
- Contratos externos: rotas `/api/*`, formato de token, link `?lista=…&convite=…` e `#CODIGO`, prefixo `sessao-a-dois-` das salas.
- Chaves de `localStorage` (`sessao-nome`, `cine-listas`, `cine-device`…): mudar perde dados de quem já usa.
- Esquema do banco já em produção (apenas mudanças aditivas).
- Credenciais, variáveis e secrets da Cloudflare.

## 20. Recomendação final
Fazer, **sem pressa e sem reescrever**: fase 1 (testes de referência e checkpoint) → backend em módulos → CSS e `core/` → catálogo → sala. A sala só entra depois de existir um roteiro manual fixo e, de preferência, depois de decidir o servidor de sinalização próprio, porque isso mudará o mesmo código.
O tamanho dos arquivos não é o problema; o acoplamento por globais e a falta de testes são. **Aguardando sua aprovação** para iniciar a fase 1.
