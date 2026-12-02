// [F5] Sala — voz (VOIP): microfone local, analisadores de voz, lista de pessoas e suas chamadas de áudio, botão do microfone
// [F5] Movido sem alteração do script inline de index.html (Fase 5.4). Script comum: tudo aqui é global, como antes.
// [F5] Usa de room-core.js/room-ui.js/inline (só em tempo de chamada): $ pref log cleanName peer myName voiceSdp tuneSenders SPEAKER_SVG setupMuteBtn watchDrop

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

// Limites para dados que chegam de outras pessoas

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
async function callVoice(id, name){
  if (id === peer.id || (people.get(id) && people.get(id).call)) return;
  const s = await micReady;
  const call = peer.call(id, s, { metadata: { kind: 'voice', name: myName }, sdpTransform: voiceSdp });
  if (call) setupVoice(call, name);
}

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
