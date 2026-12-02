// [F5] Sala — interface: cleanName, cleanMsg, genCode, readName, showRoom, showEmpty, setStatus, toast, showTab, log, countTxt
// [F5] Script comum (sem módulo e sem função envoltória): trecho movido literalmente de index.html (Fase 5). Mantém os mesmos nomes globais.
const cleanName = n => (typeof n === 'string' ? n : '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Alguém';
const cleanMsg  = m => (typeof m === 'string' ? m : '').trim().slice(0, 500);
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
