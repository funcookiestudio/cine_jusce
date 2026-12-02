// [F5] Sala — tema e cortina: setCurtain, theme, transMs, applyTheme e constantes de tema
// [F5] Script comum (sem módulo e sem função envoltória): trecho movido literalmente de index.html (Fase 5). Mantém os mesmos nomes globais.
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
