/* Catálogo · ações do dono da lista: convidar, só por convite, remover e bloquear participantes. */
(function () {
'use strict';
const CC = window.CineCat = window.CineCat || {};
const { h, say, api, openModal } = CC;

function createManage({ getCur, renderHead }) {
  /* ---------- compartilhar ---------- */
  const isOwner = () => !!(getCur() && getCur().me && getCur().owner_id && getCur().owner_id === getCur().me.id);
  
  // Gera um convite de uso único (vale 24 h) e entrega o link
  async function shareList() {
    let inv;
    try { inv = await api('/api/lists/' + getCur().code + '/invites', { method: 'POST', body: {} }); }
    catch (e) { say(e.message); return; }
    const link = location.origin + location.pathname + '?lista=' + getCur().code + '&convite=' + inv.invite;
    if (navigator.share && matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ title: 'Cine Jusce', text: 'Entre na lista "' + getCur().name + '" no Cine Jusce (link de uso único):', url: link }); } catch (_) {}
      return;
    }
    try { await navigator.clipboard.writeText(link); say('Convite copiado. Vale para 1 pessoa, por 24 horas.'); }
    catch (_) { prompt('Copie o convite (1 pessoa, 24 horas):', link); }
  }
  
  // Painel do dono: só por convite, remover e bloquear
  function manageList() {
    const box = h('div', { class: 'manage' });
    const draw = () => {
      const others = getCur().members.filter(m => m.id !== getCur().owner_id);
      const only = h('input', { type: 'checkbox' });
      only.checked = !!getCur().require_invite;
      only.onchange = async () => {
        try { await api('/api/lists/' + getCur().code, { method: 'PATCH', body: { require_invite: only.checked } }); getCur().require_invite = only.checked ? 1 : 0; }
        catch (e) { only.checked = !only.checked; say(e.message); }
      };
      box.replaceChildren(
        h('h3', {}, 'Gerenciar lista'),
        h('label', { class: 'chk' }, only, ' Só entra quem tiver convite'),
        h('p', {}, 'Cada convite vale para uma pessoa e vence em 24 horas.'),
        ...(others.length ? others.map(m => h('div', { class: 'mrow' }, h('span', {}, m.name),
          h('button', { class: 'cbtn', type: 'button', onclick: () => kick(m, false) }, 'Remover'),
          h('button', { class: 'cbtn', type: 'button', onclick: () => kick(m, true) }, 'Bloquear'))) : [h('p', {}, 'Ninguém além de você, por enquanto.')]),
        h('div', { class: 'actions' }, h('button', { class: 'cbtn', type: 'button', onclick: () => modal.close() }, 'Fechar')));
    };
    const kick = async (m, block) => {
      if (!confirm((block ? 'Bloquear ' : 'Remover ') + m.name + '?' + (block ? ' Esse aparelho não poderá voltar.' : ''))) return;
      try {
        await api('/api/lists/' + getCur().code + '/members/' + m.id, { method: 'DELETE', body: { block } });
        getCur().members = getCur().members.filter(x => x.id !== m.id); renderHead(); draw();
      } catch (e) { say(e.message); }
    };
    const modal = openModal(box);
    draw();
  }

  return { isOwner, shareList, manageList };
}

Object.assign(CC, { createManage });
})();
