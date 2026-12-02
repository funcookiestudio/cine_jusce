// [F5] Sala — vídeo (recepção): chamada de tela atual, espera do primeiro quadro, diagnóstico de rede quando o filme não chega
// [F5] Movido sem alteração do script inline (Fase 5.5). Script comum, tudo global. Usa só em tempo de chamada: $ showEmpty (room-ui.js) e os globais do inline.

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
