// Credenciais temporárias do TURN da Cloudflare (GET /turn-credentials).

import { json } from './http.js';

export async function turnCredentials(env, origin) {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json([], 503, origin);

  const r = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ttl: 43200 }), // válidas por 12 h (uma sessão longa de filme)
    }
  );
  if (!r.ok) return json([], 502, origin);

  const data = await r.json();
  const list = Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers].filter(Boolean);

  // Navegadores bloqueiam a porta 53; a própria Cloudflare recomenda remover essas URLs.
  const servers = list
    .map(s => ({ ...s, urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(u => !/:53(\?|$)/.test(u)) }))
    .filter(s => s.urls.length);

  return json(servers, 200, origin);
}
