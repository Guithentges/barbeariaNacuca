(() => {
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  let site = null; // estado em edição
  let salvo = ''; // JSON da última versão salva

  // ---------- API ----------
  async function api(url, opts = {}) {
    const res = await fetch(url, { credentials: 'same-origin', ...opts });
    let body = null;
    try { body = await res.json(); } catch { /* sem corpo */ }
    if (res.status === 401 && url !== '/api/login') {
      mostrarLogin('Sua sessão expirou. Entre novamente.');
      throw new Error('401');
    }
    if (!res.ok) throw new Error((body && body.erro) || 'Algo deu errado. Tente de novo.');
    return body;
  }
  const json = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

  // ---------- Aviso ----------
  let timerAviso;
  function aviso(msg, tipo = 'ok') {
    const el = $('#aviso');
    el.textContent = msg;
    el.dataset.tipo = tipo;
    el.classList.add('is-visivel');
    clearTimeout(timerAviso);
    timerAviso = setTimeout(() => el.classList.remove('is-visivel'), 3200);
  }

  // ---------- Login ----------
  function mostrarLogin(msg = '') {
    $('#tela-painel').hidden = true;
    $('#tela-login').hidden = false;
    $('#erro-login').textContent = msg;
    $('#form-login [name=senha]').focus();
  }

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = $('button[type=submit]', e.target);
    botao.disabled = true;
    $('#erro-login').textContent = '';
    try {
      await api('/api/login', json('POST', { senha: e.target.senha.value }));
      e.target.reset();
      await abrirPainel();
    } catch (err) {
      $('#erro-login').textContent = err.message;
    } finally {
      botao.disabled = false;
    }
  });

  $('#sair').addEventListener('click', async () => {
    if (temAlteracoes() && !confirm('Há alterações não salvas. Sair mesmo assim?')) return;
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    site = null;
    salvo = '';
    mostrarLogin();
  });

  async function abrirPainel() {
    carregar(await api('/api/site'));
    $('#tela-login').hidden = true;
    $('#tela-painel').hidden = false;
  }

  function carregar(dados) {
    site = dados;
    salvo = JSON.stringify(dados);
    renderTudo();
  }

  // ---------- Abas ----------
  $$('.abas [role=tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.abas [role=tab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      $$('.aba').forEach((a) => { a.hidden = a.id !== `aba-${tab.dataset.aba}`; });
      window.scrollTo({ top: 0 });
    });
  });

  // ---------- Estado de salvamento ----------
  const temAlteracoes = () => site && JSON.stringify(site) !== salvo;

  function atualizarBarra() {
    const sujo = temAlteracoes();
    const barra = $('#barra-salvar');
    if (barra.dataset.estado === 'salvando') return;
    barra.dataset.estado = sujo ? 'sujo' : 'limpo';
    $('#status-salvar').textContent = sujo ? 'Alterações não salvas' : 'Tudo salvo';
  }

  async function salvar() {
    const nomesVazios = site.servicos.filter((s) => !s.nome.trim()).length;
    if (nomesVazios) {
      aviso('Dê um nome a todos os serviços (ou remova os vazios).', 'erro');
      return;
    }
    const barra = $('#barra-salvar');
    barra.dataset.estado = 'salvando';
    $('#status-salvar').textContent = 'Salvando…';
    try {
      carregar(await api('/api/site', json('PUT', site)));
      aviso('Salvo! O site já está atualizado.');
    } catch (err) {
      if (err.message !== '401') aviso(err.message, 'erro');
    } finally {
      barra.dataset.estado = '';
      atualizarBarra();
    }
  }

  $('#salvar').addEventListener('click', salvar);
  $('#descartar').addEventListener('click', () => {
    if (!temAlteracoes() || !confirm('Desfazer todas as alterações não salvas?')) return;
    carregar(JSON.parse(salvo));
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && site) {
      e.preventDefault();
      if (temAlteracoes()) salvar();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (temAlteracoes()) { e.preventDefault(); e.returnValue = ''; }
  });

  // ---------- Helpers de lista ----------
  function mover(lista, i, delta) {
    const j = i + delta;
    if (j < 0 || j >= lista.length) return false;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    return true;
  }

  // ---------- Serviços ----------
  function renderServicos() {
    const box = $('#lista-servicos');
    box.replaceChildren();
    if (!site.servicos.length) {
      box.innerHTML = '<p class="vazio">Nenhum serviço ainda. Clique em “Novo serviço”.</p>';
    }
    site.servicos.forEach((s, i) => {
      const el = $('#tpl-servico').content.firstElementChild.cloneNode(true);
      el.dataset.i = i;
      $$('[data-k]', el).forEach((inp) => { inp.value = s[inp.dataset.k] || ''; });
      const estrela = $('[data-acao=destaque]', el);
      estrela.setAttribute('aria-pressed', String(s.destaque));
      el.classList.toggle('item--destaque', s.destaque);
      box.append(el);
    });
  }

  $('#lista-servicos').addEventListener('input', (e) => {
    const item = e.target.closest('.item');
    if (!item || !e.target.dataset.k) return;
    site.servicos[item.dataset.i][e.target.dataset.k] = e.target.value;
    atualizarBarra();
  });

  $('#lista-servicos').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-acao]');
    if (!btn) return;
    const i = Number(btn.closest('.item').dataset.i);
    const s = site.servicos[i];
    if (btn.dataset.acao === 'subir' && !mover(site.servicos, i, -1)) return;
    if (btn.dataset.acao === 'descer' && !mover(site.servicos, i, 1)) return;
    if (btn.dataset.acao === 'destaque') s.destaque = !s.destaque;
    if (btn.dataset.acao === 'remover' && !confirm(`Remover “${s.nome || 'serviço sem nome'}”?`)) return;
    if (btn.dataset.acao === 'remover') site.servicos.splice(i, 1);
    renderServicos();
    atualizarBarra();
  });

  $('#add-servico').addEventListener('click', () => {
    site.servicos.push({ id: '', nome: '', descricao: '', preco: '', duracao: '', destaque: false });
    renderServicos();
    atualizarBarra();
    const ultimo = $('#lista-servicos .item:last-child [data-k=nome]');
    ultimo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    ultimo.focus({ preventScroll: true });
  });

  // ---------- Fotos ----------
  // Pede ao Cloudinary uma versão pequena, para o painel não baixar a foto original.
  const miniatura = (url, w) =>
    url.startsWith('https://res.cloudinary.com/') ? url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_fill,w_${w},h_${w}/`) : url;
  function renderFotos() {
    const box = $('#lista-fotos');
    box.replaceChildren();
    if (!site.galeria.length) {
      box.innerHTML = '<p class="vazio">Nenhuma foto na galeria ainda.</p>';
    }
    site.galeria.forEach((g, i) => {
      const el = $('#tpl-foto').content.firstElementChild.cloneNode(true);
      el.dataset.i = i;
      $('img', el).src = miniatura(g.src, 500);
      $('[data-k=legenda]', el).value = g.legenda || '';
      box.append(el);
    });
    $('#capa-img').src = miniatura(site.heroImagem, 400);
  }

  $('#lista-fotos').addEventListener('input', (e) => {
    const item = e.target.closest('.foto');
    if (!item) return;
    site.galeria[item.dataset.i].legenda = e.target.value;
    atualizarBarra();
  });

  $('#lista-fotos').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-acao]');
    if (!btn) return;
    const i = Number(btn.closest('.foto').dataset.i);
    if (btn.dataset.acao === 'subir' && !mover(site.galeria, i, -1)) return;
    if (btn.dataset.acao === 'descer' && !mover(site.galeria, i, 1)) return;
    if (btn.dataset.acao === 'remover') {
      if (!confirm('Remover esta foto? Ela sai do site quando você salvar.')) return;
      site.galeria.splice(i, 1);
    }
    renderFotos();
    atualizarBarra();
  });

  // Envio de foto: o servidor já grava. Mantemos as edições pendentes de
  // serviços e informações e só trocamos as fotos, que o envio mudou.
  function fotosAlteradas() {
    const base = JSON.parse(salvo);
    return JSON.stringify([site.galeria, site.heroImagem]) !== JSON.stringify([base.galeria, base.heroImagem]);
  }

  function aplicarFotos(doServidor) {
    const pendente = { ...site, galeria: doServidor.galeria, heroImagem: doServidor.heroImagem };
    salvo = JSON.stringify(doServidor);
    site = pendente;
    renderFotos();
    atualizarBarra();
  }

  async function enviar(url, campo, arquivos) {
    if (fotosAlteradas()) {
      aviso('Salve as alterações das fotos antes de enviar novas.', 'erro');
      return;
    }
    if (arquivos.length > 10) {
      aviso('Envie no máximo 10 fotos por vez.', 'erro');
      return;
    }
    const grandes = arquivos.filter((f) => f.size > 8 * 1024 * 1024);
    if (grandes.length) {
      aviso('Cada foto pode ter no máximo 8 MB.', 'erro');
      return;
    }
    const form = new FormData();
    arquivos.forEach((f) => form.append(campo, f));
    aviso(arquivos.length > 1 ? `Enviando ${arquivos.length} fotos…` : 'Enviando foto…');
    try {
      aplicarFotos(await api(url, { method: 'POST', body: form }));
      aviso('Foto enviada e publicada no site!');
    } catch (err) {
      if (err.message !== '401') aviso(err.message, 'erro');
    }
  }

  const zona = $('#upload-galeria');
  const inputGaleria = $('input', zona);
  inputGaleria.addEventListener('change', () => {
    if (inputGaleria.files.length) enviar('/api/galeria', 'fotos', [...inputGaleria.files]);
    inputGaleria.value = '';
  });
  ['dragenter', 'dragover'].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add('is-arrastando'); }));
  ['dragleave', 'drop'].forEach((ev) => zona.addEventListener(ev, () => zona.classList.remove('is-arrastando')));
  zona.addEventListener('drop', (e) => {
    e.preventDefault();
    const arquivos = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (arquivos.length) enviar('/api/galeria', 'fotos', arquivos);
  });

  $('#capa-input').addEventListener('change', (e) => {
    if (e.target.files[0]) enviar('/api/capa', 'foto', [e.target.files[0]]);
    e.target.value = '';
  });
  $('#capa-padrao').addEventListener('click', async () => {
    if (fotosAlteradas()) return aviso('Salve as alterações das fotos antes.', 'erro');
    try {
      aplicarFotos(await api('/api/capa/padrao', { method: 'POST' }));
      aviso('Foto principal voltou para a fachada.');
    } catch (err) {
      if (err.message !== '401') aviso(err.message, 'erro');
    }
  });

  // ---------- Informações ----------
  function renderInfo() {
    $$('[data-campo]').forEach((inp) => {
      const [grupo, chave] = inp.dataset.campo.split('.');
      inp.value = site[grupo][chave] || '';
    });
    renderLinhas('#lista-horarios', site.horarios, [
      { k: 'dias', rotulo: 'Dias', ph: 'Segunda a sexta' },
      { k: 'horas', rotulo: 'Horário', ph: '9h às 20h' },
    ]);
    renderLinhas('#lista-destaques', site.destaques, [{ rotulo: 'Diferencial', ph: 'Ex.: Café cortesia' }]);
  }

  $('#aba-info').addEventListener('input', (e) => {
    const campo = e.target.dataset.campo;
    if (!campo) return;
    const [grupo, chave] = campo.split('.');
    site[grupo][chave] = e.target.value;
    atualizarBarra();
  });

  // Linhas simples (horários = objetos, destaques = strings).
  function renderLinhas(sel, lista, colunas) {
    const box = $(sel);
    box.replaceChildren();
    lista.forEach((valor, i) => {
      const linha = document.createElement('div');
      linha.className = 'linha';
      linha.dataset.i = i;
      colunas.forEach((c) => {
        const inp = document.createElement('input');
        inp.placeholder = c.ph;
        inp.setAttribute('aria-label', c.rotulo);
        inp.value = c.k ? valor[c.k] : valor;
        if (c.k) inp.dataset.k = c.k;
        linha.append(inp);
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'lixeira';
      del.textContent = '✕';
      del.setAttribute('aria-label', 'Remover linha');
      linha.append(del);
      box.append(linha);
    });
  }

  function ligarLinhas(sel, getLista, novo) {
    const box = $(sel);
    box.addEventListener('input', (e) => {
      const linha = e.target.closest('.linha');
      const lista = getLista();
      if (e.target.dataset.k) lista[linha.dataset.i][e.target.dataset.k] = e.target.value;
      else lista[linha.dataset.i] = e.target.value;
      atualizarBarra();
    });
    box.addEventListener('click', (e) => {
      if (!e.target.closest('.lixeira')) return;
      getLista().splice(Number(e.target.closest('.linha').dataset.i), 1);
      renderInfo();
      atualizarBarra();
    });
    return () => {
      getLista().push(novo());
      renderInfo();
      atualizarBarra();
      $(`${sel} .linha:last-child input`).focus();
    };
  }

  $('#add-horario').addEventListener('click', ligarLinhas('#lista-horarios', () => site.horarios, () => ({ dias: '', horas: '' })));
  $('#add-destaque').addEventListener('click', ligarLinhas('#lista-destaques', () => site.destaques, () => ''));

  function renderTudo() {
    renderServicos();
    renderFotos();
    renderInfo();
    atualizarBarra();
  }

  // ---------- Início ----------
  api('/api/sessao')
    .then((s) => {
      if (s.logado) return abrirPainel();
      mostrarLogin(s.senhaConfigurada ? '' : 'A senha do painel ainda não foi configurada no servidor (ADMIN_PASSWORD).');
    })
    .catch(() => mostrarLogin('Não foi possível conectar ao servidor.'));
})();
