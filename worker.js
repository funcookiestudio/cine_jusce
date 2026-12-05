// Cloudflare Worker do Cine Jusce.
//
// - Serve o site (index.html e arquivos estáticos).
// - GET /turn-credentials: credenciais temporárias do TURN da Cloudflare
//   (Realtime > TURN Server), para o vídeo passar quando a conexão direta
//   entre as pessoas não é possível.
// - /api/*: catálogo de filmes dos grupos (busca no TMDB + listas no D1).
//
// As chaves ficam como SEGREDOS do Worker, nunca no código:
//   TURN_KEY_ID         -> "Turn Token ID" da chave TURN
//   TURN_KEY_API_TOKEN  -> "API Token" da chave TURN
//   TMDB_API_KEY        -> chave v3 da API do TMDB
//   RAWG_KEY            -> chave da RAWG (busca de jogos; opcional)
// Configure em: Workers & Pages > cine-jusce > Settings > Variables and Secrets (tipo Secret).
// O banco D1 "cine-jusce-db" entra como binding DB (veja wrangler.jsonc).

import { json, allowedRequest } from './src/http.js';
import { ALLOWED_ORIGINS, DEV_ORIGINS } from './src/config.js';
import { turnCredentials } from './src/turn.js';
import { api } from './src/router.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/turn-credentials' && request.method === 'GET') {
      const origin = request.headers.get('Origin') || url.origin;
      if (!allowedRequest(request)) return json([], 403, origin);
      return turnCredentials(env, origin);
    }

    if (url.pathname.startsWith('/api/')) {
      const origins = [...ALLOWED_ORIGINS, ...DEV_ORIGINS];
      const origin = request.headers.get('Origin') || url.origin;
      if (request.method === 'OPTIONS') { // pré-voo do navegador (site no GitHub Pages)
        if (!allowedRequest(request, origins)) return new Response(null, { status: 403 });
        return new Response(null, { status: 204, headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'access-control-allow-headers': 'Authorization, Content-Type, X-Device',
          'access-control-max-age': '86400',
          'vary': 'Origin',
        } });
      }
      if (!allowedRequest(request, origins)) return json({ error: 'não permitido' }, 403, origin);
      try {
        return await api(request, env, url, origin, ctx);
      } catch (e) {
        if (!e.status || e.status >= 500) console.error('api', request.method, url.pathname, e && (e.stack || e.message || e)); // aparece nos logs do Cloudflare
        return json({ error: e.status === 404 ? 'Não encontrado.' : 'Erro no servidor. Tente de novo.' }, e.status || 500, origin);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
