(() => {
  document.documentElement.classList.remove('no-js');
  const topo = document.getElementById('topo');
  const menu = document.getElementById('menu');
  const botaoMenu = document.querySelector('.topo__menu');
  const flutuante = document.querySelector('.flutuante');
  const hero = document.querySelector('.hero');

  // Header background + floating button once the hero scrolls away.
  const aoRolar = () => {
    const y = window.scrollY;
    topo.classList.toggle('is-scrolled', y > 20);
    if (flutuante && hero) flutuante.classList.toggle('is-visible', y > hero.offsetHeight * 0.6);
  };
  aoRolar();
  window.addEventListener('scroll', aoRolar, { passive: true });

  // Mobile menu.
  const fecharMenu = () => {
    menu.classList.remove('is-open');
    topo.classList.remove('menu-aberto');
    botaoMenu.setAttribute('aria-expanded', 'false');
  };
  botaoMenu.addEventListener('click', () => {
    const aberto = menu.classList.toggle('is-open');
    topo.classList.toggle('menu-aberto', aberto);
    botaoMenu.setAttribute('aria-expanded', String(aberto));
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) fecharMenu(); });

  // Reveal on scroll.
  const itens = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e, i) => {
        if (!e.isIntersecting) return;
        setTimeout(() => e.target.classList.add('is-visible'), (i % 4) * 80);
        obs.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    itens.forEach((el) => obs.observe(el));
  } else {
    itens.forEach((el) => el.classList.add('is-visible'));
  }

  // Gallery lightbox.
  const box = document.getElementById('lightbox');
  if (!box) return;
  const fotos = [...document.querySelectorAll('.foto img')];
  const img = box.querySelector('img');
  const legenda = box.querySelector('.lightbox__legenda');
  let atual = 0;

  const mostrar = (i) => {
    atual = (i + fotos.length) % fotos.length;
    img.src = fotos[atual].dataset.full || fotos[atual].src;
    img.alt = fotos[atual].alt;
    const cap = fotos[atual].closest('figure').querySelector('figcaption');
    legenda.textContent = cap ? cap.textContent : '';
  };

  document.querySelectorAll('.foto__btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      mostrar(Number(btn.dataset.index));
      box.showModal();
    });
  });
  box.querySelector('.lightbox__fechar').addEventListener('click', () => box.close());
  box.querySelector('.lightbox__nav--ant').addEventListener('click', () => mostrar(atual - 1));
  box.querySelector('.lightbox__nav--prox').addEventListener('click', () => mostrar(atual + 1));
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') mostrar(atual - 1);
    if (e.key === 'ArrowRight') mostrar(atual + 1);
  });
})();
