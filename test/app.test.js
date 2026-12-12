'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nacuca-'));
process.env.DATA_DIR = dir;
process.env.ADMIN_PASSWORD = 'senha-teste';

const app = require('../server');
const store = require('../src/store');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function login() {
  const res = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senha: 'senha-teste' }),
  });
  assert.strictEqual(res.status, 200);
  return res.headers.get('set-cookie').split(';')[0];
}

test('página inicial renderiza serviços padrão', async () => {
  const html = await (await fetch(`${base}/`)).text();
  assert.match(html, /Corte \+ Barba/);
  assert.match(html, /R\$ 75/);
});

test('API exige login', async () => {
  assert.strictEqual((await fetch(`${base}/api/site`)).status, 401);
  const put = await fetch(`${base}/api/site`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.strictEqual(put.status, 401);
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
  const cookie = await login();
  const forged = cookie.replace(/=(\d+)\./, (m, n) => `=${Number(n) + 1}.`);
  assert.strictEqual((await fetch(`${base}/api/site`, { headers: { cookie: forged } })).status, 401);
});

test('salvar atualiza o site e escapa HTML', async () => {
  const cookie = await login();
  const site = await (await fetch(`${base}/api/site`, { headers: { cookie } })).json();
  site.servicos[0].preco = '52,5';
  site.servicos[0].nome = '<script>alert(1)</script>';
  site.heroImagem = 'javascript:alert(1)';
  const res = await fetch(`${base}/api/site`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(site),
  });
  assert.strictEqual(res.status, 200);
  const html = await (await fetch(`${base}/`)).text();
  assert.match(html, /R\$ 52,50/);
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.ok(!html.includes('javascript:alert'), 'imagem de capa inválida deve voltar ao padrão');
});

test('upload entra na galeria e foto removida é apagada do disco', async () => {
  const cookie = await login();
  const form = new FormData();
  const jpg = fs.readFileSync(path.join(__dirname, '..', 'public', 'images', 'logo.jpg'));
  form.append('fotos', new Blob([jpg], { type: 'image/jpeg' }), 'logo.jpg');
  const site = await (await fetch(`${base}/api/galeria`, { method: 'POST', headers: { cookie }, body: form })).json();
  assert.strictEqual(site.galeria.length, 1);
  const file = path.join(store.UPLOAD_DIR, path.basename(site.galeria[0].src));
  assert.ok(fs.existsSync(file));
  assert.strictEqual((await fetch(`${base}${site.galeria[0].src}`)).status, 200);

  site.galeria = [];
  await fetch(`${base}/api/site`, { method: 'PUT', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(site) });
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(!fs.existsSync(file));
});

test('arquivo que não é imagem é recusado', async () => {
  const cookie = await login();
  const form = new FormData();
  form.append('fotos', new Blob(['<html>'], { type: 'text/html' }), 'x.html');
  const res = await fetch(`${base}/api/galeria`, { method: 'POST', headers: { cookie }, body: form });
  assert.strictEqual(res.status, 400);
});
