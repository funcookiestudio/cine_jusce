/* Catálogo · tela inicial: título que some, cartão da bilheteria que gira e os três cartões deslizantes. */
(function () {
'use strict';
const CC = window.CineCat = window.CineCat || {};
const { h, $id } = CC;

// O título (— APRESENTA — / Cine Jusce / frase) só aparece ao abrir o app e nas transições; depois some e libera espaço aos cards
let brandTimer = 0;
function showBrand(ms) {
  const b = document.querySelector('#home .brand'); if (!b) return;
  clearTimeout(brandTimer);
  b.classList.remove('gone'); void b.offsetWidth; b.classList.remove('fade');
  brandTimer = setTimeout(() => {
    b.classList.add('fade');
    brandTimer = setTimeout(() => b.classList.add('gone'), 500);
  }, ms || 3000);
}

// A bilheteria é um cartão que gira: o desenho da cabine na frente, os ingressos atrás
function setBox(open) {
  const flip = $id('flip'); if (!flip) return;
  flip.classList.toggle('open', open);
  flip.querySelector('.front').inert = open;   // o lado escondido não recebe toque nem foco
  flip.querySelector('.back').inert = !open;
}
function setupFlip() {
  const flip = $id('flip'); if (!flip) return;
  flip.querySelector('.front').onclick = () => setBox(true);
  // celular deitado: os ingressos já ficam à mostra, como nos outros cards (sem a cabine)
  const land = matchMedia('(orientation: landscape) and (max-height: 500px)');
  const sync = () => setBox(land.matches || location.hash.length > 1);
  land.addEventListener('change', sync);
  sync(); // quem chega por convite também já vê os ingressos
}

// Os três cartões: no celular deslizam de lado (os vizinhos aparecem 25%); no computador ficam lado a lado
function setupDeck() {
  const deck = $id('deck'), dots = $id('deckDots');
  if (!deck || !dots) return;
  const panels = [...deck.children];
  const names = ['Em cartaz', 'Bilheteria', 'Listas'];
  const mq = matchMedia('(min-width: 900px), (orientation: landscape) and (max-height: 500px)'); // PC e celular deitado: os três cards inteiros, sem carrossel
  let active = 1, raf = 0;
  const goTo = (i, smooth) => {
    const p = panels[i];
    deck.scrollTo({ left: p.offsetLeft + p.offsetWidth / 2 - deck.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  dots.replaceChildren(...panels.map((_, i) => h('button', { type: 'button', 'aria-label': names[i], onclick: () => goTo(i, true) })));
  panels.forEach((p, i) => { p.querySelector('.pcover').onclick = () => goTo(i, true); });
  deck.addEventListener('click', e => { if (e.target.closest('.boothbtn')) { goTo(1, true); setBox(true); } }); // a bilheteria leva aos ingressos
  const update = () => {
    if (mq.matches) { panels.forEach(p => { p.classList.remove('off'); p.firstElementChild.inert = false; }); return; }
    const mid = deck.scrollLeft + deck.clientWidth / 2;
    let best = 0, bd = Infinity;
    panels.forEach((p, i) => { const d = Math.abs(p.offsetLeft + p.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    if (active === 1 && best !== 1) setBox(false); // saiu da bilheteria: ela volta a mostrar a cabine
    active = best;
    panels.forEach((p, i) => { p.classList.toggle('off', i !== best); p.firstElementChild.inert = i !== best; }); // vizinho: só o toque na borda
    [...dots.children].forEach((d, i) => d.setAttribute('aria-current', String(i === best)));
  };
  deck.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
  const start = () => { if (!mq.matches) goTo(1, false); update(); };
  addEventListener('resize', () => { if (!mq.matches) goTo(active, false); update(); });
  requestAnimationFrame(start);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start);
}

Object.assign(CC, { showBrand, setupFlip, setupDeck });
})();
