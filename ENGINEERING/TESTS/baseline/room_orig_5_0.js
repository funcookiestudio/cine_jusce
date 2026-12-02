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

/* ---------------- Áudio local (microfone) ---------------- */
let actx = null, micReady = null, micTrack = null, selfAnalyser = null;

function ensureAudioCtx(){
  if (!actx){ try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch(_){} }
  if (actx && actx.state === 'suspended') actx.resume();
}
async function getMic(){
  try{
    const s = await navigator.mediaDevices.getUserMedia({ audio: {
      echoCancellation:true, noiseSuppression:true, autoGainControl:true,
      channelCount:1, sampleRate:48000, sampleSize:16
    }});
    micTrack = s.getAudioTracks()[0];
    micTrack.contentHint = 'speech';
    selfAnalyser = makeAnalyser(s);
    if (pref('sessao-mic') === 'off'){ micTrack.enabled = false; updateMicBtn(); }
    return s;
  }catch(e){
    log('Microfone indisponível: você ouve os outros, mas eles não te ouvem.', 'sys');
    const b = $('btnMic'); b.disabled = true; b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Microfone indisponível'); $('micLabel').textContent = 'Sem mic';
    // Stream silencioso para conseguir participar das chamadas
    if (actx) return actx.createMediaStreamDestination().stream;
    return new MediaStream();
  }
}
function makeAnalyser(s){
  if (!actx) return null;
  try{
    const an = actx.createAnalyser(); an.fftSize = 512;
    actx.createMediaStreamSource(s).connect(an);
    return an;
  }catch(_){ return null; }
}
const buf = new Float32Array(512);
function level(an){
  if (!an) return 0;
  an.getFloatTimeDomainData(buf);
  let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}
setInterval(() => {
  if (micTrack) $('selfRow').classList.toggle('talking', micTrack.enabled && level(selfAnalyser) > 0.02);
  people.forEach(p => p.row.classList.toggle('talking', !p.audio.muted && level(p.analyser) > 0.015));
}, 120);

/* ---------------- Pessoas (voz) ---------------- */
const people = new Map(); // peerId -> {name,row,audio,call,analyser}

function updateCount(){ $('peopleCount').textContent = people.size + 1; }

function setupMuteBtn(btn, label, onToggle){
  btn.innerHTML = SPEAKER_SVG;
  btn.setAttribute('aria-label', 'Silenciar ' + label);
  btn.onclick = () => {
    const muted = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', muted);
    btn.setAttribute('aria-label', (muted ? 'Reativar ' : 'Silenciar ') + label);
    onToggle(muted);
  };
}

// Limites para dados que chegam de outras pessoas
const cleanName = n => (typeof n === 'string' ? n : '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Alguém';
const cleanMsg  = m => (typeof m === 'string' ? m : '').trim().slice(0, 500);

function person(id, name){
  name = name ? cleanName(name) : name;
  let p = people.get(id);
  if (p){ if (name && name !== p.name){ p.name = name; p.nameEl.textContent = name; p.slider.setAttribute('aria-label', 'Volume de ' + name); } return p; }
  name = name || 'Alguém';
  const row = document.createElement('div'); row.className = 'person';
  const who = document.createElement('div'); who.className = 'who';
  const av = document.createElement('span'); av.className = 'avatar';
  const nm = document.createElement('span'); nm.className = 'name'; nm.textContent = name;
  who.append(av, nm);
  const pct = document.createElement('span'); pct.className = 'pct'; pct.textContent = '100%';
  const mute = document.createElement('button'); mute.className = 'mute'; mute.type = 'button'; mute.setAttribute('aria-pressed', 'false');
  const slider = document.createElement('input');
  slider.type = 'range'; slider.min = 0; slider.max = 100; slider.value = 100;
  slider.setAttribute('aria-label', 'Volume de ' + name);
  row.append(who, pct, mute, slider);
  $('people').appendChild(row);

  const audio = new Audio(); audio.autoplay = true;
  p = { id, name, row, nameEl: nm, slider, audio, call: null, analyser: null };
  slider.oninput = () => { audio.volume = slider.value / 100; pct.textContent = slider.value + '%'; };
  setupMuteBtn(mute, name, muted => { audio.muted = muted; });
  people.set(id, p);
  updateCount();
  return p;
}
function removePerson(id){
  const p = people.get(id); if (!p) return;
  try { p.call && p.call.close(); } catch(_){}
  p.audio.srcObject = null; p.row.remove();
  people.delete(id);
  updateCount();
}

function setupVoice(call, name){
  const p = person(call.peer, name);
  if (p.call && p.call !== call) try { p.call.close(); } catch(_){}
  p.call = call;
  tuneSenders(call, 'voice');
  call.on('stream', s => {
    if (p.audio.srcObject === s) return; // PeerJS às vezes emite duas vezes
    p.audio.srcObject = s;
    p.audio.play().catch(() => $('btnUnmute').classList.remove('hidden'));
    p.analyser = makeAnalyser(s);
  });
  call.on('close', () => { if (p.call === call) removePerson(call.peer); });
  watchDrop(call.peerConnection, () => { if (p.call === call) removePerson(call.peer); });
}
// Detecta quem caiu sem avisar (aba fechada, rede perdida).
function watchDrop(pc, onDrop){
  if (!pc) return;
  let timer = null;
  pc.addEventListener('connectionstatechange', () => {
    const st = pc.connectionState;
    clearTimeout(timer);
    if (st === 'failed' || st === 'closed') onDrop();
    else if (st === 'disconnected') timer = setTimeout(onDrop, 6000);
  });
}
async function callVoice(id, name){
  if (id === peer.id || (people.get(id) && people.get(id).call)) return;
  const s = await micReady;
  const call = peer.call(id, s, { metadata: { kind: 'voice', name: myName }, sdpTransform: voiceSdp });
  if (call) setupVoice(call, name);
}

function onCall(call){
  const meta = call.metadata || {};
  if (meta.kind === 'voice'){
    micReady.then(s => { call.answer(s, { sdpTransform: voiceSdp }); setupVoice(call, meta.name); });
    return;
  }
  if (role !== 'guest') return;
  // Tela do anfitrião
  if (screenCall && screenCall !== call) try { screenCall.close(); } catch(_){}
  screenCall = call;
  call.answer(undefined, { sdpTransform: screenSdp });
  showEmpty('Carregando o filme…');
  clearTimeout(videoWatchdog);
  videoWatchdog = setTimeout(() => checkVideo(call), 12000);
  call.on('stream', s => {
    const v = $('video'); if (v.srcObject === s) return;
    v.srcObject = s; v.muted = $('filmMute').getAttribute('aria-pressed') === 'true';
    v.volume = $('filmVol').value / 100;
    $('filmRow').classList.remove('hidden');
    v.play().catch(() => { v.muted = true; v.play(); $('btnUnmute').classList.remove('hidden'); });
  });
  call.on('close', () => {
    if (screenCall !== call) return;
    screenCall = null; clearTimeout(videoWatchdog);
    $('video').srcObject = null;
    showEmpty('Transmissão pausada', 'Aguardando o anfitrião compartilhar de novo.');
  });
}

/* O vídeo só aparece quando o primeiro quadro chega de verdade. */
let screenCall = null, videoWatchdog = null;
function videoArrived(){
  const v = $('video');
  if (v.srcObject && v.videoWidth > 0){ $('empty').classList.add('hidden'); clearTimeout(videoWatchdog); }
}
['loadeddata', 'resize', 'playing'].forEach(ev => $('video').addEventListener(ev, videoArrived));

// Diagnóstico: tipo de conexão e quanto vídeo chegou
async function netInfo(pc){
  const info = { state: pc ? pc.connectionState : 'sem conexão', relay: false, kb: 0 };
  if (!pc) return info;
  try{
    const st = await pc.getStats(); let pair = null;
    st.forEach(r => {
      if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId);
      if (r.type === 'inbound-rtp' && r.kind === 'video') info.kb = Math.round(r.bytesReceived / 1024);
    });
    if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
    if (pair){
      const l = st.get(pair.localCandidateId), rm = st.get(pair.remoteCandidateId);
      info.relay = (l && l.candidateType === 'relay') || (rm && rm.candidateType === 'relay');
    }
  }catch(_){}
  return info;
}
async function checkVideo(call){
  if (!call){ showEmpty('Transmissão pausada', 'O anfitrião não está compartilhando a tela agora.'); return; }
  if (call !== screenCall || $('video').videoWidth > 0) return;
  const n = await netInfo(call.peerConnection);
  if (call !== screenCall || $('video').videoWidth > 0) return;
  const how = n.state === 'connected'
    ? (n.relay ? 'conectado por servidor intermediário (mais lento)' : 'conexão direta')
    : 'a conexão de vídeo não abriu (' + n.state + ')';
  showEmpty('O filme não está chegando',
    'Diagnóstico: ' + how + ' · ' + n.kb + ' kB de vídeo recebidos. Toque em “Tentar de novo”. Se continuar, a rede de vocês provavelmente bloqueia conexão direta.');
  $('btnRetry').classList.remove('hidden');
}

/* ---------------- Utilidades ---------------- */
const genCode = () => {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({length:6}, () => c[Math.floor(Math.random()*c.length)]).join('');
};
function readName(fallback){
  return pref('sessao-nome').trim().slice(0, 24) || fallback;
}
function showRoom(code){
  clearTimeout(curtainTimer);
  setTimeout(() => setCurtain('open'), 150); // abre a cortina já na sala
  $('home').classList.add('hidden');
  $('room').classList.remove('hidden');
  $('roomCode').textContent = code;
  $('selfName').textContent = myName + ' (você)';
  history.replaceState(null, '', '#' + code);
  if (window.CineCatalog) CineCatalog.onRoomShown(code);
}
function showEmpty(title, text){
  $('empty').classList.remove('hidden');
  // Com o filme carregado, "sala pronta" some e dá lugar à capa e às informações
  $('empty').classList.toggle('ready', title === 'Sala pronta' || title === 'Você está na sala');
  $('empty').classList.toggle('guest', title === 'Você está na sala');
  $('emptyTitle').textContent = title; $('emptyText').textContent = text || '';
  $('btnRetry').classList.add('hidden');
}
function setStatus(txt, on){ $('statusTxt').textContent = txt; $('dot').classList.toggle('on', !!on); }

let toastTimer;
function toast(txt){
  const t = $('toast'); t.textContent = txt; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 1800);
}

let tab = 'chat', unread = 0;
function showTab(name){
  tab = name;
  $('tabChat').setAttribute('aria-selected', name === 'chat');
  $('tabPeople').setAttribute('aria-selected', name === 'people');
  $('paneChat').classList.toggle('hidden', name !== 'chat');
  $('panePeople').classList.toggle('hidden', name !== 'people');
  if (name === 'chat'){ unread = 0; $('unread').classList.add('hidden'); $('log').scrollTop = 1e9; }
}
function log(txt, cls='', from=''){
  const d = document.createElement('div');
  d.className = 'msg ' + cls;
  if (from){ const b = document.createElement('b'); b.textContent = from; d.appendChild(b); }
  d.appendChild(document.createTextNode(txt));
  $('log').appendChild(d); $('log').scrollTop = 1e9;
  if (!cls && tab !== 'chat'){ unread++; $('unread').textContent = unread; $('unread').classList.remove('hidden'); }
}
const countTxt = () => conns.length ? (conns.length + 1) + ' na sala' : 'Aguardando amigos';

/* ---------------- ANFITRIÃO ---------------- */
/* Quem abriu a sala volta a ser anfitrião nela (mesmo aparelho, até 12 h depois) */
const HOST_KEY = 'cine-sala-host';
function savedHostRoom(){ try { const r = JSON.parse(localStorage.getItem(HOST_KEY) || 'null'); return r && r.code && Date.now() - r.ts < 12 * 3600e3 ? r : null; } catch (_) { return null; } }
function rememberHostRoom(code){ const o = savedHostRoom(); try { localStorage.setItem(HOST_KEY, JSON.stringify(o && o.code === code ? { ...o, ts: Date.now() } : { code, ts: Date.now() })); } catch (_) {} }
let hostRejoin = null;
async function startHost(want, n = 0){
  role = 'host';
  const code = want || genCode();
  peer = new Peer(PREFIX + code, { config: await getIceConfig() });
  peer.on('error', e => {
    if (e.type === 'unavailable-id'){
      // Voltando à própria sala: o código antigo pode demorar alguns segundos para ser liberado
      if (want && n < 12){ try { peer.destroy(); } catch(_){} return setTimeout(() => startHost(want, n + 1), 2500); }
      return startHost();
    }
    if (e.type === 'peer-unavailable') return;
    if (NET_ERRORS.includes(e.type)) return onServerTrouble();
    setStatus('Erro: ' + e.type);
  });
  keepSignaling(peer);
  peer.on('call', onCall);
  peer.on('open', () => {
    rememberHostRoom(code);
    showRoom(code);
    $('lockRow').classList.remove('hidden'); $('approveRow').classList.remove('hidden');
    if (canShareScreen){
      $('btnShare').classList.remove('hidden');
      $('btnQuality').classList.remove('hidden'); updateQualityBtn();
      showEmpty('Sala pronta', 'Envie o link da sala e toque em “Compartilhar”. Escolha a aba do filme e marque “Compartilhar áudio da guia”.');
    } else {
      showEmpty('Sala pronta', 'Este aparelho não consegue compartilhar a tela. Para passar o filme, abra a sala no computador. Aqui dá para conversar por voz.');
    }
    setStatus(countTxt(), false);
  });
  peer.on('connection', conn => {
    // Sala trancada: avisa e recusa quem chegar
    if (roomLocked){
      conn.on('open', () => { conn.send({ t: 'locked' }); setTimeout(() => conn.close(), 400); });
      return;
    }
    const name = cleanName(conn.metadata && conn.metadata.name);
    const dev = /^[a-f0-9]{32}$/.test((conn.metadata && conn.metadata.dev) || '') ? conn.metadata.dev : '';
    if (dev && blockedDevs.has(dev)){
      conn.on('open', () => { conn.send({ t: 'denied', why: 'blocked' }); setTimeout(() => conn.close(), 400); });
      return;
    }
    conn.cineName = name; conn.cineDev = dev; conn.admitted = false;
    conns.push(conn);
    const admit = () => {
      if (conn.admitted || !conn.open) return;
      conn.admitted = true;
      const roster = [{ id: peer.id, name: myName }].concat(
        conns.filter(c => c !== conn && c.open && c.admitted).map(c => ({ id: c.peer, name: c.cineName }))
      );
      conn.send({ t: 'welcome' });
      conn.send({ t: 'roster', peers: roster });
      if (paused) conn.send({ t: 'pause', on: true, name: pausedBy });
      relay({ t: 'join', id: conn.peer, name }, conn);
      const p = person(conn.peer, name);
      addKick(p, conn);
      setStatus(countTxt(), true);
      log(name + ' entrou', 'sys');
      if (stream) callScreen(conn.peer);
      watchDrop(conn.peerConnection, () => conn.close());
    };
    conn.on('open', () => {
      if (!$('approveIn').checked){ admit(); return; }
      conn.send({ t: 'wait' });
      askEntry(conn, admit);
    });
    conn.on('data', d => {
      if (!d || typeof d !== 'object' || !conn.admitted) return;
      if (d.t === 'chat'){
        const msg = cleanMsg(d.msg); if (!msg) return;
        const m = { t: 'chat', msg, name };
        log(msg, '', name); relay(m, conn);
      }
      else if (d.t === 'resend' && stream) callScreen(conn.peer); // convidado pediu o vídeo de novo
      else if (d.t === 'pause'){
        const m = { t: 'pause', on: !!d.on, name };
        setPaused(m.on, name); relay(m, conn); log(name + (m.on ? ' pausou o filme' : ' continuou o filme'), 'sys');
      }
    });
    conn.on('close', () => {
      conns = conns.filter(c => c !== conn);
      dropEntry(conn);
      if (!conn.admitted) return;
      screenCalls = screenCalls.filter(c => { if (c.peer !== conn.peer) return true; try { c.close(); } catch(_){} return false; });
      retuneVideo(); // sobrou banda: os outros recebem mais qualidade
      removePerson(conn.peer);
      relay({ t: 'leave', id: conn.peer });
      setStatus(countTxt(), conns.length > 0);
      log(name + ' saiu', 'sys');
    });
  });
}
function relay(d, from){ conns.forEach(c => c !== from && c.open && c.admitted && c.send(d)); }

/* Porta da sala: fila de aprovação, remover e bloquear (o bloqueio vale só enquanto a sala existir) */
const blockedDevs = new Set();
const entryRows = new Map();
function askEntry(conn, admit){
  const row = document.createElement('div'); row.className = 'person entry';
  const nm = document.createElement('span'); nm.className = 'name'; nm.textContent = conn.cineName + ' quer entrar';
  const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'kick'; ok.textContent = 'Aceitar';
  const no = document.createElement('button'); no.type = 'button'; no.className = 'kick'; no.textContent = 'Recusar';
  ok.onclick = () => { dropEntry(conn); admit(); };
  no.onclick = () => { dropEntry(conn); try { conn.send({ t: 'denied', why: 'refused' }); } catch(_){} setTimeout(() => conn.close(), 400); };
  row.append(nm, ok, no);
  $('pending').append(row); entryRows.set(conn, row);
  log(conn.cineName + ' quer entrar', 'sys'); toast(conn.cineName + ' quer entrar');
  showTab('people');
}
function dropEntry(conn){ const r = entryRows.get(conn); if (r){ r.remove(); entryRows.delete(conn); } }
function addKick(p, conn){
  if (p.row.querySelector('.kick')) return;
  const mk = (txt, block) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kick'; b.textContent = txt;
    b.onclick = () => {
      if (!confirm((block ? 'Bloquear ' : 'Remover ') + conn.cineName + '?')) return;
      if (block && conn.cineDev) blockedDevs.add(conn.cineDev);
      try { conn.send({ t: 'denied', why: block ? 'blocked' : 'removed' }); } catch(_){}
      setTimeout(() => conn.close(), 400);
    };
    return b;
  };
  p.row.append(mk('Remover', false), mk('Bloquear', true));
}

/* Banda do anfitrião: cada convidado recebe uma cópia do vídeo, então o upload
   se multiplica. Com mais gente, cada cópia fica um pouco mais leve. */
function videoBitrate(){
  const n = Math.max(1, screenCalls.length);
  const share = n === 1 ? 1 : n === 2 ? 0.7 : 0.5;
  return Math.round(QUALITY[quality].bitrate * share);
}
async function retuneVideo(){
  for (const c of screenCalls){
    const pc = c.peerConnection; if (!pc) continue;
    for (const s of pc.getSenders()){
      if (!s.track || s.track.kind !== 'video') continue;
      const p = s.getParameters(); if (!p.encodings || !p.encodings.length) continue;
      p.encodings[0].maxBitrate = videoBitrate();
      try { await s.setParameters(p); } catch(_){}
    }
  }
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

function callScreen(id){
  // Uma transmissão por pessoa: fecha a anterior antes de mandar de novo
  screenCalls = screenCalls.filter(c => { if (c.peer !== id) return true; try { c.close(); } catch(_){} return false; });
  const call = peer.call(id, stream, { metadata: { kind: 'screen' }, sdpTransform: screenSdp });
  if (!call) return;
  screenCalls.push(call);
  tuneSenders(call, 'screen');
  retuneVideo(); // mais um convidado: redistribui a banda
}

async function shareScreen(){
  // Continua na aba do Cine Jusce em vez de pular para a aba compartilhada (Chrome/Edge)
  const controller = window.CaptureController ? new CaptureController() : null;
  try{
    const opts = {
      video: { width: { ideal: QUALITY[quality].w }, height: { ideal: QUALITY[quality].h }, frameRate: { ideal: 30, max: 60 } },
      audio: { echoCancellation:false, noiseSuppression:false, autoGainControl:false, channelCount:2, sampleRate:48000 },
      systemAudio: 'include'
    };
    if (controller) opts.controller = controller;
    stream = await navigator.mediaDevices.getDisplayMedia(opts);
  }catch(e){ return; }
  const vt = stream.getVideoTracks()[0];
  if (controller && controller.setFocusBehavior){
    const surface = vt.getSettings().displaySurface;
    if (surface === 'browser' || surface === 'window'){
      try { controller.setFocusBehavior('no-focus-change'); } catch(_){}
    }
  }
  if ('contentHint' in vt) vt.contentHint = 'motion';
  stream.getAudioTracks().forEach(t => { if ('contentHint' in t) t.contentHint = 'music'; });
  const v = $('video'); v.srcObject = stream; v.muted = true; v.play();
  $('empty').classList.add('hidden');
  $('btnShare').classList.add('hidden'); $('btnStop').classList.remove('hidden');
  conns.forEach(c => c.open && callScreen(c.peer));
  if (!stream.getAudioTracks().length) log('Sem som do filme: ao compartilhar, marque “Compartilhar áudio da guia”.', 'sys');
  vt.addEventListener('ended', stopShare);
  watchBlack();
}
/* Aviso de tela preta: o anfitrião confere a própria imagem compartilhada.
   Se ficar totalmente preta por ~10 s seguidos (uma cena escura não chega a zero),
   provavelmente o serviço do filme bloqueou a captura de tela. */
let blackTimer = null, blackCount = 0;
const blackCanvas = document.createElement('canvas');
blackCanvas.width = 32; blackCanvas.height = 18;
function frameIsBlack(){
  const v = $('video');
  if (!v.videoWidth) return false;
  const ctx = blackCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(v, 0, 0, 32, 18);
  const px = ctx.getImageData(0, 0, 32, 18).data;
  let max = 0;
  for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i], px[i+1], px[i+2]);
  return max < 10;
}
function watchBlack(){
  stopBlackWatch();
  blackTimer = setInterval(() => {
    if (!stream) return stopBlackWatch();
    let black = false;
    try { black = frameIsBlack(); } catch(_){}
    blackCount = black ? blackCount + 1 : 0;
    const warn = blackCount >= 5; // 5 checagens × 2 s
    const box = $('blackWarn'), was = !box.classList.contains('hidden');
    box.classList.toggle('hidden', !warn);
    if (warn && !was) log('O vídeo que você compartilhou está preto: seu amigo também vê preto.', 'sys');
  }, 2000);
}
function stopBlackWatch(){ clearInterval(blackTimer); blackTimer = null; blackCount = 0; $('blackWarn').classList.add('hidden'); }

/* Qualidade: vale na hora, mesmo com o filme já passando */
function updateQualityBtn(){
  $('qualLabel').textContent = quality + 'p';
  $('btnQuality').setAttribute('aria-label', 'Qualidade do vídeo: ' + quality + 'p. Toque para trocar');
}
async function setQuality(q){
  quality = q; updateQualityBtn();
  try { localStorage.setItem('sessao-qualidade', String(q)); } catch(_){}
  if (!stream) return;
  const vt = stream.getVideoTracks()[0];
  try { await vt.applyConstraints({ width: { ideal: QUALITY[q].w }, height: { ideal: QUALITY[q].h }, frameRate: { ideal: 30, max: 60 } }); } catch(_){}
  await retuneVideo();
  toast('Qualidade: ' + q + 'p');
}

/* Pausa em sincronia: o navegador não deixa um site pausar o filme de outra aba,
   então todo mundo vê o aviso, os convidados congelam a imagem e o anfitrião
   é avisado para pausar o filme na aba compartilhada. */
let paused = false, pausedBy = '';
function setPaused(on, by){
  paused = on; pausedBy = by || '';
  $('pauseBox').classList.toggle('hidden', !on);
  $('pauseWho').textContent = on ? (by || 'Alguém') + ' pausou o filme' : '';
  $('pauseHint').textContent = on && role === 'host' && stream ? 'Pause o filme na aba compartilhada.' : '';
  $('btnPause').classList.toggle('on', on);
  $('pauseLabel').textContent = on ? 'Continuar' : 'Pausar';
  $('btnPause').setAttribute('aria-label', on ? 'Continuar o filme para todos' : 'Pausar o filme para todos');
  const v = $('video');
  if (role === 'guest'){
    if (on) v.pause(); else v.play().catch(() => $('btnUnmute').classList.remove('hidden'));
  } else if (!on && stream) toast('Pode continuar o filme');
}
function togglePause(){
  const on = !paused;
  setPaused(on, myName);
  const d = { t: 'pause', on, name: myName };
  if (role === 'host') relay(d);
  else if (myConn && myConn.open) myConn.send(d);
}

function stopShare(){
  if (!stream) return;
  if (paused){ setPaused(false); relay({ t: 'pause', on: false, name: myName }); }
  stopBlackWatch();
  stream.getTracks().forEach(t => t.stop()); stream = null;
  screenCalls.forEach(c => { try { c.close(); } catch(_){} }); screenCalls = [];
  $('video').srcObject = null;
  showEmpty('Compartilhamento parado', 'Toque em “Compartilhar” para voltar a passar o filme.');
  $('btnShare').classList.remove('hidden'); $('btnStop').classList.add('hidden');
}

/* ---------------- CONVIDADO ---------------- */
async function startGuest(code){
  role = 'guest';
  code = code.trim().toUpperCase();
  if (code.length < 6) return;
  peer = new Peer(undefined, { config: await getIceConfig() });
  keepSignaling(peer);
  let tries = 0, retryTimer, joinHost = () => {};
  peer.on('error', e => {
    if (e.type === 'peer-unavailable' && myConn && myConn.open) return; // outro convidado sumiu
    if (NET_ERRORS.includes(e.type)) return onServerTrouble();
    if (e.type === 'peer-unavailable'){
      // A sala pode ainda não ter aberto: fica esperando e tenta de novo sozinho (cerca de 2 minutos)
      if (++tries <= 30){
        setStatus('Aguardando…', false);
        showEmpty('Já vai começar', 'A sala ainda não abriu. Assim que o anfitrião entrar, você entra junto.');
        clearTimeout(retryTimer); retryTimer = setTimeout(() => { if (role === 'guest') joinHost(); }, 4000);
      } else {
        setStatus('Sala não encontrada', false);
        showEmpty('Sala não encontrada', 'O anfitrião não chegou. Confira o código com quem te convidou e tente de novo.');
      }
      return;
    }
    setStatus('Erro: ' + e.type);
  });
  peer.on('call', onCall);
  peer.on('open', () => {
    showRoom(code);
    showEmpty('Entrando na sala…');
    joinHost = () => {
    myConn = peer.connect(PREFIX + code, { reliable: true, metadata: { name: myName, dev: deviceId() } });
    myConn.on('open', () => {
      tries = 0; clearTimeout(retryTimer);
      setStatus('Aguardando…', false);
      showEmpty('Aguardando o anfitrião', 'Assim que ele deixar você entrar, o filme aparece aqui.');
    });
    myConn.on('data', d => {
      if (d.t === 'wait'){ setStatus('Aguardando…', false); showEmpty('Aguardando o anfitrião', 'Assim que ele deixar você entrar, o filme aparece aqui.'); }
      else if (d.t === 'welcome'){ setStatus('Na sala', true); showEmpty('Você está na sala', 'O filme aparece aqui assim que o anfitrião compartilhar.'); }
      else if (d.t === 'denied'){
        lockedOut = true; setStatus('Fora da sala', false);
        const m = { refused: ['Entrada recusada', 'O anfitrião não liberou sua entrada.'], removed: ['Você saiu da sala', 'O anfitrião removeu você desta sala.'], blocked: ['Entrada bloqueada', 'O anfitrião bloqueou este aparelho nesta sala.'] }[d.why] || ['Fora da sala', 'Você não pode entrar nesta sala.'];
        showEmpty(m[0], m[1]);
        [...people.keys()].forEach(removePerson);
      }
      else if (d.t === 'locked'){
        lockedOut = true;
        setStatus('Sala trancada', false);
        showEmpty('Sala trancada', 'Quem criou a sala trancou a entrada. Peça para destrancar e tente de novo.');
      }
      else if (d.t === 'chat') log(cleanMsg(d.msg), '', cleanName(d.name));
      else if (d.t === 'roster') d.peers.forEach(p => callVoice(p.id, p.name));
      else if (d.t === 'pause') { setPaused(!!d.on, d.name); log(d.name + (d.on ? ' pausou o filme' : ' continuou o filme'), 'sys'); }
      else if (d.t === 'join') { person(d.id, d.name); log(d.name + ' entrou', 'sys'); }
      else if (d.t === 'leave') {
        const p = people.get(d.id); if (p) log(p.name + ' saiu', 'sys');
        removePerson(d.id);
      }
    });
    myConn.on('close', () => {
      if (lockedOut) return; // a mensagem de sala trancada já está na tela
      setStatus('Sala encerrada', false);
      [...people.keys()].forEach(removePerson);
      showEmpty('A sala foi encerrada', 'O anfitrião saiu. Toque em “Sair” para voltar ao início e criar ou entrar em outra sala.');
    });
    };
    joinHost();
  });
}

/* ---------------- UI ---------------- */

/* Cortina: closed (fechada) · framed (moldura da entrada) · open (sala) */
let curtainTimer;
function setCurtain(state){
  $('curtain').className = 'curtain ' + state;
  const on = state === 'closed';
  $('tMarquee').classList.toggle('on', on);
  $('tVhs').classList.toggle('on', on);
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const theme = () => document.documentElement.dataset.theme || 'cortina';
// Tempo da transição de cada tema
const transMs = () => reduceMotion ? 0 : ({ cortina: 1000, marquise: 900, locadora: 700 }[theme()] || 1000);

const THEME_TEXT = {
  cortina:  { small: '— APRESENTA —', create: 'ADMIT · ONE', join: 'ADMIT · ONE' },
  marquise: { small: 'EM CARTAZ',     create: '',            join: '' },
  locadora: { small: '',              create: 'LANÇAMENTO',  join: 'DEVOLVER REBOBINADA' },
};
function applyTheme(t, save = true){
  if (!THEME_TEXT[t]) t = 'cortina';
  document.documentElement.dataset.theme = t;
  if (save) setPref('sessao-tema', t);
  const tx = THEME_TEXT[t];
  $('brandSmall').textContent = tx.small;
  $('createAd').textContent = tx.create;
  if (!$('joinTicket').classList.contains('vip')) $('joinAd').textContent = tx.join;
}

function enter(kind){
  if (role) return;
  const code = $('codeIn').value.trim();
  if (kind === 'guest' && code.length < 6) return $('codeIn').focus();
  if (!pref('sessao-nome')) return openProfile(kind); // primeira vez: pede o nome antes
  ensureAudioCtx(); // dentro do toque, para o navegador liberar o áudio
  myName = readName(kind === 'host' ? 'Anfitrião' : 'Convidado ' + Math.floor(10 + Math.random()*90));
  micReady = getMic();
  setCurtain('closed');
  // Se a sala não abrir, a cortina volta a mostrar a entrada
  clearTimeout(curtainTimer);
  curtainTimer = setTimeout(() => {
    if (!$('home').classList.contains('hidden')){ setCurtain('framed'); toast('Não foi possível conectar. Tente de novo.'); role = null; try { peer && peer.destroy(); } catch(_){} }
  }, 15000);
  setTimeout(() => kind === 'host' ? startHost(hostRejoin && hostRejoin.code) : startGuest(code), transMs());
}
$('btnHost').onclick = () => enter('host');
$('btnJoin').onclick = () => enter(hostRejoin ? 'host' : 'guest');
$('codeIn').addEventListener('keydown', e => e.key === 'Enter' && enter(hostRejoin ? 'host' : 'guest'));

/* Perfil */
let pendingEnter = null;
function updateAvatar(){
  const n = pref('sessao-nome');
  const html = n ? n.trim()[0].toUpperCase().replace(/[<>&]/g, '')
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
  $('btnProfile').innerHTML = html; $('btnProfileRoom').innerHTML = html;
}
function openProfile(next){
  pendingEnter = next || null;
  $('nameIn').value = pref('sessao-nome');
  $('nameIn').disabled = !!role;
  $('nameLocked').classList.toggle('hidden', !role);
  $('profileWhy').classList.toggle('hidden', !next);
  $('profileTitle').textContent = next ? 'Quase lá' : 'Seu perfil';
  $('profileSave').textContent = next ? (next === 'host' ? 'Criar sala' : 'Entrar') : 'Salvar';
  document.querySelectorAll('[name=pfQuality]').forEach(r => r.checked = +r.value === quality);
  $('pfMic').checked = pref('sessao-mic') !== 'off';
  themeBefore = theme();
  document.querySelectorAll('[name=pfTheme]').forEach(r => r.checked = r.value === theme());
  $('profile').showModal();
  if (!role) setTimeout(() => $('nameIn').focus(), 50);
}
$('profileForm').onsubmit = e => {
  e.preventDefault();
  if (!role){
    const n = $('nameIn').value.trim().slice(0, 24);
    if (!n) return $('nameIn').focus();
    setPref('sessao-nome', n);
  }
  setPref('sessao-mic', $('pfMic').checked ? 'on' : 'off');
  const th = (document.querySelector('[name=pfTheme]:checked') || {}).value;
  if (th) applyTheme(th);
  const q = +(document.querySelector('[name=pfQuality]:checked') || {}).value;
  if (QUALITY[q] && q !== quality) setQuality(q);
  $('profile').close(); updateAvatar();
  if (pendingEnter){ const k = pendingEnter; pendingEnter = null; enter(k); }
};
/* Visual em tempo real: ao tocar numa opção, o site muda na hora e mostra a transição.
   Cancelar (ou Esc) volta ao visual de antes. */
let themeBefore = theme(), previewTimer;
function previewTheme(t){
  applyTheme(t, false);
  clearTimeout(previewTimer);
  setCurtain('closed');
  // O perfil desce enquanto a transição toca e volta depois de mostrar o visual novo
  const dlg = $('profile');
  dlg.classList.add('peek');
  previewTimer = setTimeout(() => {
    setCurtain(role ? 'open' : 'framed');
    previewTimer = setTimeout(() => dlg.classList.remove('peek'), reduceMotion ? 900 : 1600);
  }, transMs() + 500);
}
document.querySelectorAll('[name=pfTheme]').forEach(r => r.addEventListener('change', () => r.checked && previewTheme(r.value)));
function revertTheme(){
  if (theme() !== themeBefore){ clearTimeout(previewTimer); applyTheme(themeBefore, false); setCurtain(role ? 'open' : 'framed'); }
}
$('profile').addEventListener('cancel', () => { pendingEnter = null; revertTheme(); });
$('profileCancel').onclick = () => { pendingEnter = null; revertTheme(); $('profile').close(); };
$('profile').addEventListener('close', () => $('profile').classList.remove('peek'));
$('btnProfile').onclick = () => openProfile();
$('btnProfileRoom').onclick = () => openProfile();
$('btnRetry').onclick = () => {
  if (!myConn || !myConn.open) return;
  myConn.send({ t: 'resend' });
  showEmpty('Carregando o filme…', 'Pedindo o vídeo de novo ao anfitrião.');
  clearTimeout(videoWatchdog);
  videoWatchdog = setTimeout(() => checkVideo(screenCall), 12000); // se nenhuma nova transmissão chegar
};
$('btnShare').onclick = shareScreen;
$('btnStop').onclick = stopShare;
$('btnQuality').onclick = () => setQuality(quality === 1080 ? 720 : 1080);
$('btnPause').onclick = togglePause;
$('privIn').checked = privateMode();
$('privIn').onchange = () => { setPref('cine-privado', $('privIn').checked ? '1' : '0'); toast($('privIn').checked ? 'IP oculto na próxima sala' : 'IP normal na próxima sala'); };
$('lockIn').onchange = () => {
  roomLocked = $('lockIn').checked;
  log(roomLocked ? 'Sala trancada: ninguém novo entra' : 'Sala destrancada', 'sys');
  toast(roomLocked ? 'Sala trancada' : 'Sala destrancada');
};
$('btnLeave').onclick = () => {
  // A sala depende do anfitrião: sair encerra para todos, então confirma antes
  if (role === 'host' && conns.length && !confirm('Se você sair, a sala acaba para todos. Quer mesmo sair?')) return;
  history.replaceState(null,'',location.pathname);
  setCurtain('closed');
  setTimeout(() => location.reload(), transMs());
};
$('btnFull').onclick = () => {
  const s = $('screen'), v = $('video');
  if (document.fullscreenElement || document.webkitFullscreenElement) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  if (s.requestFullscreen) s.requestFullscreen();
  else if (s.webkitRequestFullscreen) s.webkitRequestFullscreen();
  else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
};
// Em tela cheia o cursor some; volta por 2 s quando o mouse mexe
let cursorTimer;
$('screen').addEventListener('mousemove', () => {
  const s = $('screen'); s.classList.add('show-cursor');
  clearTimeout(cursorTimer); cursorTimer = setTimeout(() => s.classList.remove('show-cursor'), 2000);
});
$('btnUnmute').onclick = () => {
  ensureAudioCtx();
  if ($('filmMute').getAttribute('aria-pressed') !== 'true') $('video').muted = false;
  people.forEach(p => p.audio.play().catch(() => {}));
  $('btnUnmute').classList.add('hidden');
};
$('btnMic').onclick = () => {
  if (!micTrack) return;
  micTrack.enabled = !micTrack.enabled;
  updateMicBtn();
};
function updateMicBtn(){
  const b = $('btnMic');
  b.setAttribute('aria-pressed', micTrack.enabled);
  b.setAttribute('aria-label', micTrack.enabled ? 'Desligar microfone' : 'Ligar microfone');
  $('micLabel').textContent = micTrack.enabled ? 'Microfone' : 'Mudo';
}
$('filmVol').oninput = () => { $('video').volume = $('filmVol').value / 100; $('filmPct').textContent = $('filmVol').value + '%'; };
setupMuteBtn($('filmMute'), 'filme', muted => { $('video').muted = muted; });
$('tabChat').onclick = () => showTab('chat');
$('tabPeople').onclick = () => showTab('people');
$('btnCopy').onclick = async () => {
  if (role !== 'host'){ toast('Só o anfitrião envia convites'); return; }
  const link = location.origin + location.pathname + '#' + $('roomCode').textContent;
  if (navigator.share && matchMedia('(pointer:coarse)').matches){
    try { await navigator.share({ title: 'Cine Jusce', text: 'Vem assistir comigo no Cine Jusce:', url: link }); } catch(_){}
    return;
  }
  try { await navigator.clipboard.writeText(link); toast('Link copiado'); }
  catch { prompt('Copie o link:', link); }
};
$('chatForm').onsubmit = e => {
  e.preventDefault();
  const msg = $('chatIn').value.trim(); if (!msg) return;
  const d = { t:'chat', msg, name: myName };
  if (role === 'host') conns.forEach(c => c.open && c.send(d));
  else if (myConn && myConn.open) myConn.send(d);
  else return;
  log(msg, 'me'); $('chatIn').value = '';
};

// Fecha as conexões ao sair/fechar a aba, para os outros saberem na hora
window.addEventListener('pagehide', () => { try { peer && peer.destroy(); } catch(_){} });

// Nome salvo e link com #CODIGO (convite: “Entrar” vira a ação principal)
updateAvatar();
if (location.hash.length > 1){
  $('codeIn').value = location.hash.slice(1, 7).toUpperCase();
  $('homeTicket').classList.add('invited');
  $('joinTicket').classList.add('vip');
  $('joinAd').textContent = 'CONVITE · ESPECIAL';
  $('joinTitle').textContent = 'VIP';
  $('joinText').textContent = 'Você foi convidado. Seu código já está aqui, é só entrar.';
  const mine = savedHostRoom();
  if (mine && mine.code === $('codeIn').value){
    // O link é da sala que este aparelho abriu: volta como anfitrião, não como convidado
    hostRejoin = mine;
    if (window.CineCatalog && CineCatalog.resume) CineCatalog.resume(mine);
    $('joinAd').textContent = 'ANFITRIÃO';
    $('joinTitle').textContent = 'Sua sala';
    $('joinText').textContent = 'Você abriu esta sala. Toque para reabrir como anfitrião.';
    $('btnJoin').textContent = 'Reabrir';
  }
}
applyTheme(theme());
// A cortina (ou a transição do tema) abre ao carregar a página
setTimeout(() => setCurtain('framed'), reduceMotion ? 0 : 300);
