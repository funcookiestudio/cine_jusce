// Núcleo compartilhado entre a sala (index.html) e o catálogo (catalog.js).
// Script comum (não módulo): carrega antes dos dois e deixa estas funções como globais, como antes.

// localStorage sem quebrar quando o navegador bloqueia o armazenamento
function pref(k){ try { return localStorage.getItem(k) || ''; } catch(_){ return ''; } }
function setPref(k, v){ try { localStorage.setItem(k, v); } catch(_){} }

// Aparelho anônimo (aleatório, criado no próprio aparelho): serve só para o bloqueio de quem foi expulso
function deviceId(){
  let d = pref('cine-device');
  if (!/^[a-f0-9]{32}$/.test(d)){
    d = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    setPref('cine-device', d);
  }
  return d;
}
