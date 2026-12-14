'use strict';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// Cloudinary resizes and converts on the fly; local images pass through.
function img(url, largura) {
  const marca = '/image/upload/';
  if (!url.startsWith('https://res.cloudinary.com/') || !url.includes(marca)) return url;
  return url.replace(marca, `${marca}f_auto,q_auto,c_limit,w_${largura}/`);
}

function preco(valor) {
  if (!valor) return 'Consulte';
  const [inteiro, centavos] = String(valor).replace('.', ',').split(',');
  return centavos && Number(centavos) > 0 ? `R$ ${inteiro},${centavos.padEnd(2, '0').slice(0, 2)}` : `R$ ${inteiro}`;
}

function whatsappNumber(digits) {
  if (!digits) return '';
  return digits.length <= 11 ? `55${digits}` : digits;
}

function links(info) {
  const wa = whatsappNumber(info.whatsapp);
  const msg = encodeURIComponent(`Olá! Quero agendar um horário na ${info.nome}.`);
  const telDigits = info.telefone.replace(/\D/g, '');
  const instagram = info.instagram ? `https://instagram.com/${info.instagram}` : '';
  const agendar = wa
    ? `https://wa.me/${wa}?text=${msg}`
    : instagram
      ? `https://ig.me/m/${info.instagram}`
      : telDigits ? `tel:+55${telDigits}` : '#onde';
  return {
    agendar,
    agendarLabel: wa ? 'Agendar no WhatsApp' : instagram ? 'Agendar pelo Instagram' : 'Ligar e agendar',
    whatsapp: wa ? `https://wa.me/${wa}?text=${msg}` : '',
    instagram,
    tel: telDigits ? `tel:+55${telDigits}` : '',
    mapa: `https://www.google.com/maps?q=${encodeURIComponent(info.mapsQuery || `${info.endereco}, ${info.bairro}`)}&output=embed`,
    rota: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(info.mapsQuery || `${info.endereco}, ${info.bairro}`)}`,
  };
}

const ICON = {
  whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.47-2.4-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.59-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35zM12 0C5.37 0 0 5.37 0 12c0 2.12.55 4.12 1.53 5.85L0 24l6.3-1.5A11.95 11.95 0 0012 24c6.63 0 12-5.37 12-12S18.63 0 12 0zm0 21.82c-1.83 0-3.53-.5-5-1.37l-.36-.22-3.74.9.95-3.65-.23-.37A9.77 9.77 0 012.18 12c0-5.42 4.4-9.82 9.82-9.82 5.42 0 9.82 4.4 9.82 9.82 0 5.42-4.4 9.82-9.82 9.82z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.1-7-11.5A7 7 0 0112 2.5a7 7 0 017 7C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h3l2 5-2.5 1.5a11 11 0 005 5L14 13l5 2v3a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6L2.5 9.3l6.6-.8z"/></svg>',
};

function renderServicos(servicos) {
  return servicos
    .map(
      (s) => `
        <article class="servico${s.destaque ? ' servico--destaque' : ''} reveal">
          ${s.destaque ? '<span class="servico__selo">Mais pedido</span>' : ''}
          <div class="servico__topo">
            <h3>${esc(s.nome)}</h3>
            <span class="servico__linha" aria-hidden="true"></span>
            <strong class="servico__preco">${esc(preco(s.preco))}</strong>
          </div>
          ${s.descricao ? `<p>${esc(s.descricao)}</p>` : ''}
          ${s.duracao ? `<span class="servico__duracao">${ICON.clock}${esc(s.duracao)}</span>` : ''}
        </article>`
    )
    .join('');
}

function renderGaleria(galeria) {
  return galeria
    .map(
      (g, i) => `
        <figure class="foto reveal">
          <button type="button" class="foto__btn" data-index="${i}" aria-label="Ampliar foto${g.legenda ? `: ${esc(g.legenda)}` : ''}">
            <img src="${esc(img(g.src, 800))}" data-full="${esc(img(g.src, 1800))}" alt="${esc(g.legenda || 'Trabalho da Barbearia Nacuca')}" loading="lazy">
          </button>
          ${g.legenda ? `<figcaption>${esc(g.legenda)}</figcaption>` : ''}
        </figure>`
    )
    .join('');
}

function jsonLd(site, l) {
  const { info } = site;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BarberShop',
    name: info.nome,
    image: img(site.heroImagem, 1200),
    telephone: info.telefone || undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: info.endereco,
      addressLocality: 'Olinda',
      addressRegion: 'PE',
      addressCountry: 'BR',
    },
    sameAs: l.instagram ? [l.instagram] : undefined,
    makesOffer: site.servicos.map((s) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: s.nome },
      price: s.preco ? s.preco.replace(',', '.') : undefined,
      priceCurrency: 'BRL',
    })),
  };
  // Escape "<" so a value can never close the script tag.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function renderSite(site) {
  const { info } = site;
  const l = links(info);
  const temGaleria = site.galeria.length > 0;
  const temNota = Boolean(info.notaGoogle);
  const descricao = info.subtitulo || `${info.nome} em ${info.bairro}.`;
  const ticker = site.servicos.map((s) => `<span>${esc(s.nome)}</span>`).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR" class="no-js">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(info.nome)} · ${esc(info.bairro)}</title>
<meta name="description" content="${esc(descricao)}">
<meta name="theme-color" content="#0b0b0b">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(info.nome)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:image" content="${esc(img(site.heroImagem, 1200))}">
<link rel="icon" href="/images/logo.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,500..900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/site.css">
<script type="application/ld+json">${jsonLd(site, l)}</script>
</head>
<body>

<header class="topo" id="topo">
  <div class="topo__inner">
    <a href="#" class="topo__logo" aria-label="${esc(info.nome)}, início"><img src="/images/logo.jpg" alt="" width="64" height="47"></a>
    <nav class="topo__nav" id="menu" aria-label="Principal">
      <a href="#servicos">Serviços</a>
      ${temGaleria ? '<a href="#fotos">Fotos</a>' : ''}
      <a href="#sobre">A casa</a>
      <a href="#onde">Onde estamos</a>
    </nav>
    <a class="btn btn--primario btn--sm topo__cta" href="${esc(l.agendar)}" target="_blank" rel="noopener">Agendar</a>
    <button class="topo__menu" type="button" aria-expanded="false" aria-controls="menu" aria-label="Abrir menu"><span></span><span></span></button>
  </div>
</header>

<main>
  <section class="hero">
    <div class="hero__texto">
      <p class="eyebrow">${ICON.pin}${esc(info.bairro)}</p>
      <h1>${esc(info.slogan || info.nome)}</h1>
      ${info.subtitulo ? `<p class="hero__sub">${esc(info.subtitulo)}</p>` : ''}
      <div class="hero__acoes">
        <a class="btn btn--primario" href="${esc(l.agendar)}" target="_blank" rel="noopener">${l.whatsapp ? ICON.whatsapp : l.instagram ? ICON.instagram : ICON.phone}${esc(l.agendarLabel)}</a>
        <a class="btn btn--fantasma" href="#servicos">Ver preços ${ICON.arrow}</a>
      </div>
      <ul class="hero__fatos">
        ${site.horarios[0] ? `<li>${ICON.clock}<span><b>${esc(site.horarios[0].dias)}</b>${esc(site.horarios[0].horas)}</span></li>` : ''}
        <li>${ICON.pin}<span><b>${esc(info.endereco)}</b>${esc(info.bairro)}</span></li>
        ${temNota ? `<li class="hero__nota">${ICON.star}<span><b>${esc(info.notaGoogle)} no Google</b>${info.totalAvaliacoes ? `${esc(info.totalAvaliacoes)} avaliações` : 'avaliação dos clientes'}</span></li>` : ''}
      </ul>
    </div>
    <div class="hero__foto">
      <img src="${esc(img(site.heroImagem, 1200))}" alt="Fachada da ${esc(info.nome)}" fetchpriority="high">
      ${info.bairro ? `<div class="hero__selo"><span>Unidade</span><b>${esc(info.bairro.split(/[,-]/)[0].trim())}</b></div>` : ''}
    </div>
  </section>

  ${ticker ? `<div class="faixa" aria-hidden="true"><div class="faixa__trilho">${ticker}${ticker}${ticker}${ticker}</div></div>` : ''}

  <section class="secao" id="servicos">
    <div class="secao__cabeca">
      <p class="eyebrow">Tabela de preços</p>
      <h2>Serviços</h2>
      <p>Preço justo, sem surpresa na hora de pagar.</p>
    </div>
    <div class="servicos">${renderServicos(site.servicos)}</div>
    <div class="secao__rodape">
      <a class="btn btn--primario" href="${esc(l.agendar)}" target="_blank" rel="noopener">${esc(l.agendarLabel)}</a>
    </div>
  </section>

  ${temGaleria ? `
  <section class="secao" id="fotos">
    <div class="secao__cabeca">
      <p class="eyebrow">Na cadeira da Nacuca</p>
      <h2>Fotos</h2>
    </div>
    <div class="galeria">${renderGaleria(site.galeria)}</div>
    ${l.instagram ? `<div class="secao__rodape"><a class="btn btn--fantasma" href="${esc(l.instagram)}" target="_blank" rel="noopener">${ICON.instagram}Mais no @${esc(info.instagram)}</a></div>` : ''}
  </section>` : ''}

  <section class="secao sobre" id="sobre">
    <div class="sobre__texto reveal">
      <p class="eyebrow">A casa</p>
      <h2>Aqui o visual é levado a sério.</h2>
      ${info.sobre ? `<p>${esc(info.sobre)}</p>` : ''}
    </div>
    ${site.destaques.length ? `<ul class="sobre__lista reveal">${site.destaques.map((d) => `<li>${ICON.check}<span>${esc(d)}</span></li>`).join('')}</ul>` : ''}
  </section>

  <section class="secao onde" id="onde">
    <div class="onde__card reveal">
      <p class="eyebrow">Onde estamos</p>
      <h2>Vem pra Nacuca</h2>
      <address>${ICON.pin}<span>${esc(info.endereco)}<br>${esc(info.bairro)}</span></address>
      ${site.horarios.length ? `
      <table class="horarios">
        <caption>Horário de funcionamento</caption>
        <tbody>${site.horarios.map((h) => `<tr><th scope="row">${esc(h.dias)}</th><td>${esc(h.horas)}</td></tr>`).join('')}</tbody>
      </table>` : ''}
      <div class="onde__acoes">
        <a class="btn btn--primario" href="${esc(l.rota)}" target="_blank" rel="noopener">${ICON.pin}Como chegar</a>
        ${l.whatsapp ? `<a class="btn btn--fantasma" href="${esc(l.whatsapp)}" target="_blank" rel="noopener">${ICON.whatsapp}WhatsApp</a>` : ''}
        ${l.tel ? `<a class="btn btn--fantasma" href="${esc(l.tel)}">${ICON.phone}${esc(info.telefone)}</a>` : ''}
        ${l.instagram ? `<a class="btn btn--fantasma" href="${esc(l.instagram)}" target="_blank" rel="noopener">${ICON.instagram}@${esc(info.instagram)}</a>` : ''}
      </div>
    </div>
    <div class="onde__mapa reveal">
      <iframe src="${esc(l.mapa)}" title="Mapa: ${esc(info.endereco)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
    </div>
  </section>

  <section class="chamada">
    <h2>Bora dar um trato no visual?</h2>
    <p>Escolhe o horário e aparece. A gente cuida do resto.</p>
    <a class="btn btn--escuro" href="${esc(l.agendar)}" target="_blank" rel="noopener">${esc(l.agendarLabel)} ${ICON.arrow}</a>
  </section>
</main>

<footer class="rodape">
  <img src="/images/logo.jpg" alt="${esc(info.nome)}" width="96" height="70" loading="lazy">
  <p>${esc(info.endereco)} · ${esc(info.bairro)}</p>
  <p class="rodape__mini">© ${new Date().getFullYear()} ${esc(info.nome)}</p>
</footer>

<a class="flutuante" href="${esc(l.agendar)}" target="_blank" rel="noopener" aria-label="${esc(l.agendarLabel)}">${l.whatsapp ? ICON.whatsapp : l.instagram ? ICON.instagram : ICON.phone}<span>Agendar</span></a>

${temGaleria ? `
<dialog class="lightbox" id="lightbox" aria-label="Foto ampliada">
  <button type="button" class="lightbox__fechar" aria-label="Fechar">×</button>
  <button type="button" class="lightbox__nav lightbox__nav--ant" aria-label="Foto anterior">‹</button>
  <img alt="">
  <button type="button" class="lightbox__nav lightbox__nav--prox" aria-label="Próxima foto">›</button>
  <p class="lightbox__legenda"></p>
</dialog>` : ''}

<script src="/js/site.js" defer></script>
</body>
</html>`;
}

module.exports = { renderSite, esc, preco, img };
