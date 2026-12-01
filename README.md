# Cine Jusce

*Filmes estranhos de produtoras duvidosas.*

Site para assistir filmes junto, cada um na sua casa, conversando por voz.
Feito para sessões entre amigos de infância da escola Juscelino Kubitschek.

## Como usar

1. **Quem passa o filme** toca em **Criar sala**, envia o link e toca em
   **Compartilhar**. Escolhe a aba do filme e marca "Compartilhar áudio da guia".
2. **Quem assiste** abre o link (vê o ingresso VIP dourado) e toca em **Entrar**.
3. No botão de perfil (canto superior direito) dá para trocar o nome, a
   qualidade (720p/1080p), o microfone ao entrar e o visual
   (Cortina, Marquise ou Locadora).

Sem cadastro. Funciona no Chrome e no Edge (compartilhar a tela pede um computador).

### Catálogo do grupo

1. Na entrada, **Nossa lista de filmes** → **Criar lista** (nome do grupo + seu nome) e
   toque em **Convidar** para mandar o link (`?lista=CODIGO`).
2. Cada pessoa abre o link, escolhe um nome e entra. Todo mundo busca filmes (dados do TMDB:
   capa, sinopse, elenco, direção, trailer) e adiciona à lista.
3. Tocando na capa: **Criar sala** (ou **Entrar na sala de Fulano**, se já estiver aberta),
   **Quero ver** (votos), **Marcar como assistido** (vira o histórico) e **Remover** (só quem adicionou).
4. No topo da lista, as salas abertas aparecem em cartas em **Ao vivo agora**.

## Como funciona

- **`index.html`**: interface, voz e vídeo, sem build. O catálogo fica em `catalog.js` e `catalog.css`.
- **Conexão direta entre as pessoas (WebRTC)** pelo [PeerJS](https://peerjs.com/).
  O servidor público da PeerJS só apresenta as pessoas; voz e vídeo vão direto.
- **Voz**: todo mundo fala com todo mundo (Opus 128 kbps, cancelamento de eco).
  Bom até umas 4 ou 5 pessoas.
- **Filme**: o anfitrião envia uma cópia para cada convidado (até 1080p / 8 Mbps,
  som estéreo 510 kbps). Com mais convidados, cada cópia fica mais leve.
- **Retransmissão (TURN)**: quando a conexão direta não passa, o vídeo vai pelo
  TURN da Cloudflare. O `worker.js` gera credenciais temporárias em
  `/turn-credentials`, só para o próprio site.

- **Catálogo**: o `worker.js` também serve `/api/*`. Busca no [TMDB](https://www.themoviedb.org)
  (a chave fica no segredo `TMDB_API_KEY`) e guarda listas, filmes, votos e salas abertas no
  banco D1 `cine-jusce-db` (binding `DB`). As tabelas são criadas sozinhas na primeira chamada.
  Não há senha: quem tem o link entra, e cada pessoa recebe um token guardado no navegador.
  O anfitrião avisa o Worker a cada ~25 s que a sala está aberta; sem aviso por 1 minuto, a carta some.

### Avisos de sala (notificação push)

No topo de cada lista, o **sino** liga os avisos neste aparelho: quando um amigo abre uma sala
nessa lista, chega uma notificação ("Ana abriu uma sala · Interestelar"). Tocar nela abre o app
com o código da sala já preenchido. Quem abriu a sala não recebe o próprio aviso.

- Chrome, Edge e Firefox (computador e Android): funciona com o app aberto ou fechado.
- **iPhone/iPad**: só com o app instalado (Compartilhar → Adicionar à Tela de Início, iOS 16.4+)
  e aberto por esse ícone; o aviso só pode ser pedido depois de um toque no sino.
- Desligar: toque de novo no sino. Cada lista tem o seu sino.
- Por trás: `push.js` (criptografia Web Push e assinatura VAPID, só WebCrypto) e as tabelas
  `push_subs` e `push_keys` no D1. As chaves VAPID são geradas pelo Worker na primeira vez e ficam
  no D1; não há segredo novo para configurar. O envio acontece quando a sala é criada
  (primeiro aviso do anfitrião a `/api/lists/CODIGO/rooms/SALA`).

## Arquivos

| Arquivo | Para quê |
| --- | --- |
| `index.html` | Entrada, salas, voz e vídeo |
| `catalog.js`, `catalog.css` | Catálogo de filmes do grupo e botão de avisos |
| `worker.js` | Cloudflare Worker: serve o site, o TURN e a API do catálogo |
| `push.js` | Web Push (criptografia e VAPID) usado pelo Worker |
| `wrangler.jsonc` | Configuração do Worker |
| `.assetsignore` | O que não é publicado como parte do site |

## Publicação

- **Cloudflare Workers**: `https://cine-jusce.funcookiestudio.workers.dev`
  Segredos do Worker (Settings → Variables and Secrets, tipo Secret):
  `TURN_KEY_ID` e `TURN_KEY_API_TOKEN`, da chave em Realtime → TURN Server, e
  `TMDB_API_KEY`, a chave v3 da API do TMDB.
  Nunca coloque essas chaves no código.
- **GitHub Pages**: cópia em `https://funcookiestudio.github.io/cine_jusce`
  (usa o mesmo TURN do Worker).

## Desenvolver no computador

`npx wrangler dev` sobe o site e a API em `http://localhost:8787` com um D1 local.
Coloque `TMDB_API_KEY=...` em `.dev.vars` (já ignorado pelo git).

## Limites conhecidos

- Quem tem o link da lista entra nela (sem senha). Cada lista aceita até 30 pessoas e 300 filmes.
- Avisos: a entrega depende do serviço de push do navegador (Google, Apple, Mozilla) e pode atrasar;
  a notificação vale por 5 minutos. Se o app está instalado em mais de um endereço (workers.dev e
  GitHub Pages), cada um precisa ligar o sino por conta própria.

- Netflix, Prime Video e outros com proteção contra cópia geralmente aparecem
  pretos ao compartilhar a tela. É uma trava deles.
- O botão Pausar avisa todos e congela a imagem dos convidados, mas o anfitrião
  precisa pausar o filme na aba dele: o navegador não deixa um site controlar
  outra aba.
- Se o anfitrião sair, a sala acaba.

---

Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.

FUN🍪COOKIE STUDIO

## App instalável (PWA)

O site pode ser instalado na tela inicial (Chrome/Android: "Instalar app"; iPhone: Compartilhar → "Adicionar à Tela de Início").
Arquivos: `manifest.webmanifest`, `sw.js` (service worker: rede primeiro, cache só offline; nunca guarda `/api` nem `/turn-credentials`) e `icons/`.
Ao mudar arquivos do site, não é preciso mexer no `sw.js`: ele busca sempre a versão nova quando há rede.
