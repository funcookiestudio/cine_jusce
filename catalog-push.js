/* Catálogo · avisos de sala (Web Push) deste aparelho. */
(function () {
'use strict';
const CC = window.CineCat = window.CineCat || {};
const { say, api, ls, lsSet, savedLists } = CC;

function createPush({ getCur, renderHead }) {
  /* ---------- avisos (notificação push) ---------- */
  // Avisa quando um amigo abre uma sala numa lista. Funciona no Chrome/Edge/Firefox e, no iPhone,
  // só com o app instalado na Tela de Início (iOS 16.4 ou mais novo).
  const LS_PUSH = 'cine-avisos'; // códigos das listas com avisos ligados neste aparelho
  const PUSH_OK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol !== 'file:';
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  function pushCodes() { try { const a = JSON.parse(ls(LS_PUSH)); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
  function setPushCodes(a) { lsSet(LS_PUSH, JSON.stringify([...new Set(a)])); }
  const pushOn = code => PUSH_OK && Notification.permission === 'granted' && pushCodes().includes(code);
  function keyBytes(b64u) {
    const s = b64u.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
  }
  async function pushSubscription(create) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && create) {
      const { key } = await api('/api/push-key', { auth: false });
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    }
    return sub;
  }
  async function togglePush() {
    if (!getCur()) return;
    const code = getCur().code;
    if (pushOn(code)) { // desligar
      try {
        const sub = await pushSubscription(false);
        if (sub) await api('/api/lists/' + code + '/push', { method: 'DELETE', token: getCur().token, body: { endpoint: sub.endpoint } });
      } catch (_) {}
      setPushCodes(pushCodes().filter(c => c !== code));
      renderHead();
      say('Avisos desligados nesta lista');
      return;
    }
    if (!PUSH_OK) {
      say(isIOS && !isInstalled()
        ? 'No iPhone, toque em Compartilhar → Adicionar à Tela de Início e abra o Cine Jusce por lá.'
        : 'Este navegador não permite avisos.');
      return;
    }
    try {
      if (Notification.permission === 'denied') { say('Os avisos estão bloqueados. Libere nas configurações do navegador.'); return; }
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission(); // precisa vir de um toque
      if (perm !== 'granted') { say('Sem permissão, sem avisos.'); return; }
      const sub = (await pushSubscription(true)).toJSON();
      await api('/api/lists/' + code + '/push', { method: 'POST', token: getCur().token, body: { endpoint: sub.endpoint, keys: sub.keys } });
      setPushCodes([...pushCodes(), code]);
      renderHead();
      say('Avisos ligados: você será avisado quando um amigo abrir uma sala');
    } catch (e) { say(e.message || 'Não consegui ligar os avisos.'); }
  }
  // Ao abrir o app, renova as inscrições (o navegador pode ter trocado a chave do aparelho)
  async function syncPush() {
    const codes = pushCodes();
    if (!codes.length || !PUSH_OK || Notification.permission !== 'granted') return;
    try {
      const sub = await pushSubscription(false);
      if (!sub) { setPushCodes([]); return; }
      const j = sub.toJSON();
      for (const code of codes) {
        const s = savedLists().find(x => x.code === code);
        if (!s) { setPushCodes(pushCodes().filter(c => c !== code)); continue; }
        await api('/api/lists/' + code + '/push', { method: 'POST', token: s.token, body: { endpoint: j.endpoint, keys: j.keys } })
          .catch(e => { if (e.status === 401 || e.status === 404) setPushCodes(pushCodes().filter(c => c !== code)); });
      }
    } catch (_) {}
  }
  // Tocou no aviso com o app já aberto: vai para a sala, a não ser que você já esteja em uma
  if (PUSH_OK) navigator.serviceWorker.addEventListener('message', ev => {
    const d = ev.data;
    if (!d || d.type !== 'abrir-sala' || typeof d.url !== 'string') return;
    if (typeof role !== 'undefined' && role) { say((d.title || 'Uma sala abriu') + (d.body ? ': ' + d.body : '')); return; }
    const to = new URL(d.url, location.href);
    if (to.origin !== location.origin) return;
    location.href = to.href;
    location.reload();
  });

  return { pushOn, togglePush, syncPush };
}

Object.assign(CC, { createPush });
})();
