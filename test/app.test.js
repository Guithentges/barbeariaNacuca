'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.ADMIN_PASSWORD = 'senha-teste';
delete process.env.CLOUDINARY_URL;

const { createApp } = require('../server');
const { createStore } = require('../src/store');
const { localBackend, cloudinaryBackend } = require('../src/storage');

const JPG = fs.readFileSync(path.join(__dirname, '..', 'public', 'images', 'logo.jpg'));

async function startServer(store) {
  await store.init();
  const server = createApp(store).listen(0);
  await new Promise((r) => server.once('listening', r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function login(base) {
  const res = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senha: 'senha-teste' }),
  });
  assert.strictEqual(res.status, 200);
  return res.headers.get('set-cookie').split(';')[0];
}

function putSite(base, cookie, site) {
  return fetch(`${base}/api/site`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(site),
  });
}

function uploadForm(field, n = 1) {
  const form = new FormData();
  for (let i = 0; i < n; i++) form.append(field, new Blob([JPG], { type: 'image/jpeg' }), `foto${i}.jpg`);
  return form;
}

describe('disco local', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nacuca-'));
  const store = createStore(localBackend(dir));
  let server;
  let base;

  before(async () => ({ server, base } = await startServer(store)));
  after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('página inicial renderiza serviços padrão', async () => {
    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /Corte \+ Barba/);
    assert.match(html, /R\$ 75/);
  });

  test('rota de ping responde', async () => {
    const res = await fetch(`${base}/healthz`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(await res.text(), 'ok');
  });

  test('API exige login', async () => {
    assert.strictEqual((await fetch(`${base}/api/site`)).status, 401);
    assert.strictEqual((await putSite(base, '', {})).status, 401);
  });

  test('senha errada é recusada', async () => {
    const res = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senha: 'errada' }),
    });
    assert.strictEqual(res.status, 401);
  });

  test('cookie adulterado é recusado', async () => {
    const cookie = await login(base);
    const forged = cookie.replace(/=(\d+)\./, (m, n) => `=${Number(n) + 1}.`);
    assert.strictEqual((await fetch(`${base}/api/site`, { headers: { cookie: forged } })).status, 401);
  });

  test('salvar atualiza o site e escapa HTML', async () => {
    const cookie = await login(base);
    const site = await (await fetch(`${base}/api/site`, { headers: { cookie } })).json();
    site.servicos[0].preco = '52,5';
    site.servicos[0].nome = '<script>alert(1)</script>';
    site.heroImagem = 'javascript:alert(1)';
    assert.strictEqual((await putSite(base, cookie, site)).status, 200);
    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /R\$ 52,50/);
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.ok(!html.includes('javascript:alert'), 'imagem de capa inválida deve voltar ao padrão');
  });

  test('dados sobrevivem a um reinício', async () => {
    const outro = createStore(localBackend(dir));
    const site = await outro.init();
    assert.strictEqual(site.servicos[0].preco, '52,5');
  });

  test('upload entra na galeria e foto removida é apagada do disco', async () => {
    const cookie = await login(base);
    const res = await fetch(`${base}/api/galeria`, { method: 'POST', headers: { cookie }, body: uploadForm('fotos') });
    const site = await res.json();
    assert.strictEqual(site.galeria.length, 1);
    const file = path.join(dir, 'uploads', path.basename(site.galeria[0].src));
    assert.ok(fs.existsSync(file));
    assert.strictEqual((await fetch(`${base}${site.galeria[0].src}`)).status, 200);

    site.galeria = [];
    await putSite(base, cookie, site);
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(!fs.existsSync(file));
  });

  test('arquivo que não é imagem é recusado', async () => {
    const cookie = await login(base);
    const form = new FormData();
    form.append('fotos', new Blob(['<html>'], { type: 'text/html' }), 'x.html');
    const res = await fetch(`${base}/api/galeria`, { method: 'POST', headers: { cookie }, body: form });
    assert.strictEqual(res.status, 400);
  });

  test('mais de 10 fotos de uma vez é recusado', async () => {
    const cookie = await login(base);
    const res = await fetch(`${base}/api/galeria`, { method: 'POST', headers: { cookie }, body: uploadForm('fotos', 11) });
    assert.strictEqual(res.status, 400);
  });
});

// A fake of the parts of the Cloudinary SDK the backend uses, kept in memory.
function fakeCloudinary() {
  const raws = new Map();
  const images = new Map();
  const deleted = [];
  let version = 1;
  const host = 'https://res.cloudinary.com/demo';
  return {
    raws,
    images,
    deleted,
    config: () => ({ cloud_name: 'demo' }),
    uploader: {
      upload_stream(opts, cb) {
        const chunks = [];
        return {
          end(buf) {
            chunks.push(buf);
            const data = Buffer.concat(chunks);
            version += 1;
            if (opts.resource_type === 'raw') {
              raws.set(opts.public_id, { data, version });
              cb(null, { secure_url: `${host}/raw/upload/v${version}/${opts.public_id}` });
            } else {
              const id = `${opts.folder}/foto${version}`;
              images.set(id, data);
              cb(null, { public_id: id, secure_url: `${host}/image/upload/v${version}/${id}.jpg` });
            }
          },
        };
      },
    },
    api: {
      async resource(id) {
        const r = raws.get(id);
        if (!r) throw { error: { message: 'Resource not found', http_code: 404 } };
        return { secure_url: `${host}/raw/upload/v${r.version}/${id}`, version: r.version };
      },
      async delete_resources(ids) {
        ids.forEach((id) => {
          images.delete(id);
          deleted.push(id);
        });
      },
    },
  };
}

describe('Cloudinary', () => {
  const cloud = fakeCloudinary();
  const realFetch = global.fetch;
  let server;
  let base;

  before(async () => {
    // Downloads of the raw site.json go to the fake; everything else is real.
    global.fetch = async (url, opts) => {
      const m = String(url).match(/^https:\/\/res\.cloudinary\.com\/demo\/raw\/upload\/v\d+\/(.+)$/);
      if (!m) return realFetch(url, opts);
      const r = cloud.raws.get(m[1]);
      return new Response(r ? r.data : 'not found', { status: r ? 200 : 404 });
    };
    ({ server, base } = await startServer(createStore(cloudinaryBackend(cloud))));
  });
  after(() => {
    server.close();
    global.fetch = realFetch;
  });

  test('sem dados salvos, começa com o conteúdo padrão', async () => {
    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /Corte \+ Barba/);
  });

  test('salvar grava site.json no Cloudinary e sobrevive a reinício', async () => {
    const cookie = await login(base);
    const site = await (await fetch(`${base}/api/site`, { headers: { cookie } })).json();
    site.servicos[0].preco = '60';
    assert.strictEqual((await putSite(base, cookie, site)).status, 200);
    assert.ok(cloud.raws.has('nacuca/site.json'));

    const reiniciado = createStore(cloudinaryBackend(cloud));
    assert.strictEqual((await reiniciado.init()).servicos[0].preco, '60');
  });

  test('fotos vão para o Cloudinary, saem otimizadas e são apagadas ao remover', async () => {
    const cookie = await login(base);
    const site = await (await fetch(`${base}/api/galeria`, { method: 'POST', headers: { cookie }, body: uploadForm('fotos', 2) })).json();
    assert.strictEqual(site.galeria.length, 2);
    assert.match(site.galeria[0].src, /^https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/v\d+\/nacuca\/fotos\//);
    assert.strictEqual(cloud.images.size, 2);

    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /\/image\/upload\/f_auto,q_auto,c_limit,w_800\/v\d+\/nacuca\/fotos\//);

    const removida = site.galeria.pop();
    await putSite(base, cookie, site);
    await new Promise((r) => setTimeout(r, 50));
    assert.strictEqual(cloud.images.size, 1);
    assert.ok(cloud.deleted.some((id) => removida.src.includes(id)));
  });

  test('trocar a capa apaga a capa antiga do Cloudinary', async () => {
    const cookie = await login(base);
    const form = new FormData();
    form.append('foto', new Blob([JPG], { type: 'image/jpeg' }), 'capa.jpg');
    const comCapa = await (await fetch(`${base}/api/capa`, { method: 'POST', headers: { cookie }, body: form })).json();
    assert.match(comCapa.heroImagem, /res\.cloudinary\.com/);

    await fetch(`${base}/api/capa/padrao`, { method: 'POST', headers: { cookie } });
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(cloud.deleted.some((id) => comCapa.heroImagem.includes(id)));
  });

  test('URL de imagem de outra conta é recusada', async () => {
    const cookie = await login(base);
    const site = await (await fetch(`${base}/api/site`, { headers: { cookie } })).json();
    site.heroImagem = 'https://res.cloudinary.com/outra-conta/image/upload/v1/x.jpg';
    const salvo = await (await putSite(base, cookie, site)).json();
    assert.strictEqual(salvo.heroImagem, '/images/fachada.jpg');
  });

  test('erro ao ler o Cloudinary impede o servidor de subir com dados padrão', async () => {
    const quebrado = fakeCloudinary();
    quebrado.api.resource = async () => {
      throw { error: { message: 'Invalid api_key', http_code: 401 } };
    };
    await assert.rejects(createStore(cloudinaryBackend(quebrado)).init(), /Invalid api_key/);
  });
});

// Fica por último: o bloqueio vale para o IP 127.0.0.1 em todo o processo.
describe('limite de tentativas de login', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nacuca-'));
  let server;
  let base;
  before(async () => ({ server, base } = await startServer(createStore(localBackend(dir)))));
  after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const tentar = (senha) =>
    fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha }) });

  test('logins certos não contam para o bloqueio', async () => {
    for (let i = 0; i < 12; i++) assert.strictEqual((await tentar('senha-teste')).status, 200);
  });

  test('bloqueia depois de 8 senhas erradas, mesmo com a senha certa', async () => {
    for (let i = 0; i < 8; i++) assert.strictEqual((await tentar('errada')).status, 401);
    assert.strictEqual((await tentar('errada')).status, 429);
    assert.strictEqual((await tentar('senha-teste')).status, 429);
  });
});
