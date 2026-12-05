/* Catálogo · peças de tela sem estado: criar elementos, ícones, janelas, formulários, trailer. Tudo que vem de fora entra como texto. */
(function () {
'use strict';
const CC = window.CineCat = window.CineCat || {};

const IMG = 'https://image.tmdb.org/t/p/';

/* ---------- utilitários ---------- */
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e[k] = v;
    else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const $id = id => document.getElementById(id);
const say = t => { if (typeof toast === 'function') toast(t); };

/* Ícones (SVG fixos, sem texto de fora) */
const SVG = {
  back:   '<path d="M15 5l-7 7 7 7"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.2c2.6.1 4.5 1.9 4.5 5"/>',
  film:   '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  filter: '<path d="M3 5h18l-7 8.5V19l-4-2v-3.5z"/>',
  pencil: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M14.5 6l3.5 3.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  share:  '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v6h14v-6"/>',
  bell:   '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z"/><path d="M10 21.5a2.2 2.2 0 0 0 4 0"/>',
  booth:  '<rect x="8" y="2.5" width="8" height="3.5" rx="1"/><path d="M6 21V8.5h12V21M3.5 21h17"/><path d="M9 15.5v-3a3 3 0 0 1 6 0v3z"/><path d="M9 18.5h6"/>',
};
function icon(name) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVG[name] + '</svg>';
  return s;
}

const posterUrl = (p, size) => !p ? '' : (p.startsWith('data:') || p.startsWith('https://')) ? p : IMG + (size || 'w342') + p;
const dateTxt = t => new Date(t).toLocaleDateString('pt-BR');
const runtimeTxt = m => m ? (m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'min' : '') : m + 'min') : '';

/* ---------- janelas ---------- */
function openModal(content, onClose) {
  const m = h('div', { class: 'cmodal', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'cbox' }, content));
  const close = () => { m.remove(); document.removeEventListener('keydown', key); if (onClose) onClose(); };
  const key = e => { if (e.key === 'Escape') close(); };
  m.addEventListener('mousedown', e => { if (e.target === m) close(); });
  document.addEventListener('keydown', key);
  document.body.append(m);
  return { el: m, close };
}

// Formulário simples: devolve os valores digitados, ou null se cancelou
function askForm({ title, text, fields, submit, onSubmit, extra, afterOpen }) {
  return new Promise(resolve => {
    const err = h('div', { class: 'err', role: 'alert' });
    const inputs = fields.map(f => h('input', {
      name: f.name, value: f.value || '', maxlength: f.max || 40, placeholder: f.placeholder || '',
      class: f.code ? 'code' : '', autocomplete: 'off', autocapitalize: f.code ? 'characters' : 'words', spellcheck: 'false',
    }));
    const send = h('button', { class: 'cbtn lamp', type: 'submit' }, submit);
    let done = false;
    const form = h('form', {},
      h('h3', {}, title), text ? h('p', {}, text) : null,
      fields.map((f, i) => h('label', {}, f.label, inputs[i])), extra || null, err,
      h('div', { class: 'actions' },
        h('button', { class: 'cbtn', type: 'button', onclick: () => modal.close() }, 'Cancelar'), send));
    form.onsubmit = async e => {
      e.preventDefault();
      const vals = {};
      fields.forEach((f, i) => { vals[f.name] = inputs[i].value.trim(); });
      if (fields.some((f, i) => !f.optional && !vals[f.name])) { err.textContent = 'Preencha todos os campos.'; return; }
      send.disabled = true; err.textContent = '';
      try { if (onSubmit) await onSubmit(vals); done = true; resolve(vals); modal.el.remove(); }
      catch (ex) { err.textContent = ex.message; send.disabled = false; }
    };
    const modal = openModal(form, () => { if (!done) resolve(null); });
    setTimeout(() => { if (afterOpen) afterOpen(); if (inputs[0]) inputs[0].focus(); }, 30);
  });
}

const roomLabel = r => r.name || 'Sala de ' + (r.host_name || 'alguém');

/* ---------- trailer dentro do site ---------- */
function trailerPlayer(key, onBack) {
  const url = 'https://www.youtube.com/watch?v=' + encodeURIComponent(key);
  return h('div', { class: 'tplayer' },
    h('div', { class: 'tframe' }, h('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(key) + '?autoplay=1&rel=0&playsinline=1', title: 'Trailer',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' })),
    h('div', { class: 'tbar' }, h('button', { class: 'cbtn', type: 'button', onclick: onBack }, '← Voltar'),
      h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Não abre? Abrir no YouTube')));
}
const trailerRow = (key, onOpen) => key ? h('div', {}, h('b', {}, 'Trailer'), h('button', { class: 'linkbtn', type: 'button', onclick: onOpen }, '▶ Ver trailer')) : null;

Object.assign(CC, { h, $id, say, icon, posterUrl, dateTxt, runtimeTxt, openModal, askForm, roomLabel, trailerPlayer, trailerRow });
})();
