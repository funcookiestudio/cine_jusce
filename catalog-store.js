/* Catálogo · dados deste aparelho (listas salvas, nome) e chamadas ao Worker (/api/*). */
(function () {
'use strict';
const CC = window.CineCat = window.CineCat || {};

const API = /(^|\.)workers\.dev$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) && location.protocol !== 'file:'
  ? '' : 'https://cine-jusce.funcookiestudio.workers.dev';
const LS_LISTS = 'cine-listas';
const ls = pref, lsSet = setPref; // vêm de core.js
function savedName() { return ls('sessao-nome').trim().slice(0, 24); }

function savedLists() { try { const a = JSON.parse(ls(LS_LISTS)); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
function saveList(entry) {
  const a = savedLists().filter(x => x.code !== entry.code);
  a.unshift(entry);
  lsSet(LS_LISTS, JSON.stringify(a.slice(0, 12)));
}
function forgetList(code) { lsSet(LS_LISTS, JSON.stringify(savedLists().filter(x => x.code !== code))); }

let token = '';
const setToken = t => { token = t; }; // quem está logada na lista aberta; o catálogo troca ao abrir/fechar
async function api(path, opts = {}) {
  const headers = { 'X-Device': deviceId(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) };
  const tk = opts.token || token;
  if (opts.auth !== false && tk) headers.Authorization = 'Bearer ' + tk;
  let r;
  try {
    r = await fetch(API + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined, keepalive: !!opts.keepalive });
  } catch (_) { throw Object.assign(new Error('Sem conexão. Tente de novo.'), { status: 0 }); }
  let data = null;
  try { data = await r.json(); } catch (_) {}
  if (!r.ok) throw Object.assign(new Error((data && data.error) || 'Algo deu errado.'), { status: r.status });
  return data;
}

Object.assign(CC, { API, ls, lsSet, savedName, savedLists, saveList, forgetList, api, setToken });
})();
