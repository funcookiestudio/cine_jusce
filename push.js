// Web Push do Cine Jusce, só com WebCrypto (sem dependências), para rodar no Worker.
//
// - Mensagem criptografada no padrão aes128gcm (RFC 8188 / RFC 8291).
// - Identificação do servidor com VAPID (RFC 8292).
// As chaves VAPID são geradas pelo próprio Worker na primeira vez e guardadas no D1
// (tabela push_keys), então não há segredo para configurar no painel.

const enc = new TextEncoder();

// Quem a Cloudflare/Google/Apple/Mozilla/Microsoft podem contatar caso algo dê errado.
const VAPID_SUBJECT = 'https://cine-jusce.funcookiestudio.workers.dev';

// O Worker só envia para serviços de push conhecidos (evita usar o Worker para chamar sites quaisquer).
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
export const validEndpoint = e => typeof e === 'string' && e.length <= 1000 && PUSH_HOSTS.test(e);

export const b64u = bytes => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = str => {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
};
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

/* ---------- chaves VAPID (guardadas no D1) ---------- */
let keyCache = null;
export async function vapidKeys(db) {
  if (keyCache) return keyCache;
  let row = await db.prepare('SELECT public_key, private_jwk FROM push_keys WHERE id = 1').first();
  if (!row) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    // Se dois pedidos chegarem juntos, vale o primeiro a gravar
    await db.prepare('INSERT OR IGNORE INTO push_keys (id, public_key, private_jwk) VALUES (1, ?, ?)')
      .bind(b64u(pub), JSON.stringify(jwk)).run();
    row = await db.prepare('SELECT public_key, private_jwk FROM push_keys WHERE id = 1').first();
  }
  const signKey = await crypto.subtle.importKey('jwk', JSON.parse(row.private_jwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  keyCache = { publicKey: row.public_key, signKey };
  return keyCache;
}

// Cabeçalho Authorization do VAPID para o serviço de push do endpoint
export async function vapidHeader(keys, endpoint) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600, // no máximo 24 h
    sub: VAPID_SUBJECT,
  })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.signKey, enc.encode(head + '.' + claims)));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${keys.publicKey}`;
}

/* ---------- criptografia da mensagem (RFC 8291) ---------- */
async function hkdf(secret, salt, info, bytes) {
  const k = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}

// sub: { p256dh, auth } (base64url, como o navegador entrega). Devolve o corpo do POST.
export async function encryptPayload(sub, payload) {
  const ua = unb64u(sub.p256dh);       // chave pública do navegador (65 bytes)
  const authSecret = unb64u(sub.auth); // segredo de autenticação (16 bytes)
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));

  const ikm = await hkdf(shared, authSecret, concat(enc.encode('WebPush: info\0'), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12);

  const plain = concat(typeof payload === 'string' ? enc.encode(payload) : payload, new Uint8Array([2])); // 0x02 = último bloco
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));

  // cabeçalho: salt (16) + tamanho do bloco (4096) + tamanho da chave (65) + chave pública do servidor
  return concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPub.length]), asPub, cipher);
}

// Envia uma notificação. Devolve false se a inscrição não vale mais (o navegador cancelou).
export async function sendPush(keys, sub, message, opts = {}) {
  const body = await encryptPayload(sub, JSON.stringify(message));
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(keys, sub.endpoint),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(opts.ttl || 300),   // sala aberta perde a graça rápido: 5 min
      Urgency: 'high',
    },
    body,
  });
  if (r.status === 404 || r.status === 410) return false;
  if (!r.ok) console.error('push', r.status, new URL(sub.endpoint).host);
  return true;
}
