// [F5] Sala — núcleo (estado e configuração): estado compartilhado, constantes, ICE/TURN, SDP, tuneSenders, trancar sala e erros do servidor PeerJS
// [F5] Script comum (sem módulo e sem função envoltória): trecho movido literalmente de index.html (Fase 5). Mantém os mesmos nomes globais.
const $ = id => document.getElementById(id);
const PREFIX = 'sessao-a-dois-';
let peer, role, stream = null, conns = [], myConn = null, myName = '';
let screenCalls = [];
const canShareScreen = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
const SPEAKER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4z"/><path class="wave" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/><path class="x" d="M16 9l5 6M21 9l-5 6"/></svg>';

/* ---------------- Qualidade ----------------
   Opus é configurado via SDP: os parâmetros de fmtp dizem ao outro lado
   como ele deve ENVIAR para nós, então os dois lados ajustam a sua SDP. */
const VOICE_OPUS  = { minptime:10, useinbandfec:1, usedtx:0, stereo:0, maxaveragebitrate:128000 };
const SCREEN_OPUS = { minptime:10, useinbandfec:1, usedtx:0, stereo:1, 'sprop-stereo':1, maxaveragebitrate:510000, maxplaybackrate:48000 };
// Qualidade do vídeo do filme (escolhida pelo anfitrião)
const QUALITY = { 720: { w: 1280, h: 720, bitrate: 4_000_000 }, 1080: { w: 1920, h: 1080, bitrate: 8_000_000 } };
let quality = 1080;
try { if (QUALITY[localStorage.getItem('sessao-qualidade')]) quality = +localStorage.getItem('sessao-qualidade'); } catch(_){}

/* Servidores para atravessar roteadores/NAT.
   STUN: ajudam a conexão direta (melhor qualidade).
   TURN: retransmitem o vídeo quando a conexão direta é impossível.
   O TURN gratuito da PeerJS não existe mais. Usamos o TURN da Cloudflare:
   o worker.js (no Cloudflare Workers) gera credenciais temporárias em
   /turn-credentials, sem expor as chaves aqui.
   - TURN_CREDENTIALS_URL: endereço que devolve a lista de iceServers em JSON
   - EXTRA_TURN: credenciais fixas, ex.: { urls: 'turn:servidor:3478', username: '...', credential: '...' } */
const TURN_CREDENTIALS_URL = 'https://cine-jusce.funcookiestudio.workers.dev/turn-credentials';
// O Open Relay (TURN público) foi testado em 2026-11 e não respondia; um TURN morto
// só atrasa a conexão, então ficou de fora. Se um dia houver outro TURN, entra aqui.
const EXTRA_TURN = [];
const ICE_CONFIG = { iceServers: [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
  ...EXTRA_TURN
]};
let icePromise = null;
// Sala privada: tudo passa pelo servidor TURN, ninguém vê o IP do outro
const privateMode = () => pref('cine-privado') === '1';
async function getIceConfig(){
  const c = await getIceBase();
  const hasTurn = c.iceServers.some(s => [].concat(s.urls).some(u => /^turns?:/.test(u)));
  return privateMode() && hasTurn ? { ...c, iceTransportPolicy: 'relay' } : c;
}
function getIceBase(){
  if (!icePromise) icePromise = (async () => {
    if (!TURN_CREDENTIALS_URL) return ICE_CONFIG;
    try{
      const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(TURN_CREDENTIALS_URL, { signal: ctrl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('TURN ' + r.status);
      const servers = await r.json();
      if (Array.isArray(servers) && servers.length) return { iceServers: [...ICE_CONFIG.iceServers, ...servers] };
    }catch(_){}
    return ICE_CONFIG;
  })();
  return icePromise;
}

function tuneOpus(sdp, params){
  const m = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/i);
  if (!m) return sdp;
  const pt = m[1];
  const re = new RegExp('a=fmtp:' + pt + ' ([^\\r\\n]*)');
  const fm = sdp.match(re);
  const cur = {};
  if (fm) fm[1].split(';').forEach(kv => { const [k, v] = kv.trim().split('='); if (k) cur[k] = v; });
  Object.assign(cur, params);
  const line = 'a=fmtp:' + pt + ' ' + Object.entries(cur).map(([k, v]) => k + '=' + v).join(';');
  return fm ? sdp.replace(re, line) : sdp.replace(m[0], m[0] + '\r\n' + line);
}
const voiceSdp  = sdp => tuneOpus(sdp, VOICE_OPUS);
// Vídeo do filme já começa com ~3 Mbps (em vez de subir devagar a partir de quase nada)
function tuneVideoStart(sdp){
  const extra = 'x-google-start-bitrate=3000;x-google-min-bitrate=1000';
  const pts = [...sdp.matchAll(/a=rtpmap:(\d+) (VP8|VP9|H264|AV1)\/90000/gi)].map(m => m[1]);
  for (const pt of pts){
    const re = new RegExp('a=fmtp:' + pt + ' ([^\\r\\n]*)');
    if (re.test(sdp)) sdp = sdp.replace(re, (l, p) => p.includes('x-google-start') ? l : 'a=fmtp:' + pt + ' ' + p + ';' + extra);
    else sdp = sdp.replace(new RegExp('(a=rtpmap:' + pt + ' [^\\r\\n]*)'), '$1\r\na=fmtp:' + pt + ' ' + extra);
  }
  return sdp;
}
const screenSdp = sdp => tuneVideoStart(tuneOpus(sdp, SCREEN_OPUS));

// Ajusta bitrate/prioridade dos senders assim que a conexão sobe.
function tuneSenders(call, kind){
  const pc = call.peerConnection;
  if (!pc) return;
  const apply = async () => {
    for (const s of pc.getSenders()){
      if (!s.track) continue;
      const p = s.getParameters();
      if (!p.encodings || !p.encodings.length) continue;
      const e = p.encodings[0];
      e.priority = 'high'; e.networkPriority = 'high';
      if (s.track.kind === 'video'){
        e.maxBitrate = videoBitrate(); e.maxFramerate = 30;
        // Sem banda: reduz um pouco a fluidez E a resolução, para o texto continuar legível
        p.degradationPreference = 'balanced';
      } else {
        e.maxBitrate = kind === 'screen' ? 510000 : 128000;
      }
      try { await s.setParameters(p); } catch(_){}
    }
  };
  const check = () => pc.connectionState === 'connected' && apply();
  pc.addEventListener('connectionstatechange', check);
  check();
}
/* Trancar a sala */
let roomLocked = false, lockedOut = false;

/* Servidor de conexão (PeerJS): se cair antes de entrar, volta à entrada com aviso;
   se cair com a sala aberta, quem já está continua junto e tentamos reconectar. */
const NET_ERRORS = ['network', 'server-error', 'socket-error', 'socket-closed'];
function onServerTrouble(){
  if (!$('home').classList.contains('hidden')){
    clearTimeout(curtainTimer);
    setCurtain('framed');
    toast('O servidor de conexão não respondeu. Tente de novo em instantes.');
    role = null;
    try { peer && peer.destroy(); } catch(_){}
  } else {
    setStatus('Reconectando…', false);
  }
}
function keepSignaling(p){
  p.on('disconnected', () => setTimeout(() => {
    if (p === peer && !p.destroyed && p.disconnected){ try { p.reconnect(); } catch(_){} }
  }, 2000));
}
