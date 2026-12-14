'use strict';

const path = require('path');
const express = require('express');
const multer = require('multer');

const { createStore } = require('./src/store');
const { EXT } = require('./src/storage');
const auth = require('./src/auth');
const { renderSite } = require('./src/render');

const PORT = Number(process.env.PORT) || 3000;
const PROD = process.env.NODE_ENV === 'production';
const FACHADA = '/images/fachada.jpg';

function createApp(store) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
    });
    next();
  });

  // Rota leve para o serviço de "ping" que mantém o Render acordado.
  app.get('/healthz', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.type('text').send('ok');
  });

  // ---------- Site público ----------

  app.get('/', (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(renderSite(store.get()));
  });

  app.use(express.static(path.join(__dirname, 'public'), { maxAge: PROD ? '1d' : 0, index: false }));
  if (store.backend.uploadDir) {
    app.use('/uploads', express.static(store.backend.uploadDir, { maxAge: '30d', immutable: true, fallthrough: false }));
  }

  // ---------- Painel /admin ----------

  app.get(['/admin', '/admin/'], (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(__dirname, 'admin', 'index.html'));
  });
  app.use('/admin', express.static(path.join(__dirname, 'admin'), { index: false }));

  const api = express.Router();
  api.use(express.json({ limit: '200kb' }));
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  api.get('/sessao', (req, res) => {
    res.json({ logado: auth.isLoggedIn(req), senhaConfigurada: auth.passwordConfigured });
  });

  api.post('/login', auth.loginRateLimit, (req, res) => {
    if (!auth.passwordConfigured) {
      return res.status(503).json({ erro: 'Senha do painel não configurada no servidor (variável ADMIN_PASSWORD).' });
    }
    if (!auth.checkPassword((req.body && req.body.senha) || '')) {
      auth.registrarFalha(req);
      return res.status(401).json({ erro: 'Senha incorreta.' });
    }
    auth.limparFalhas(req);
    auth.setSession(res, req.secure);
    res.json({ ok: true });
  });

  api.post('/logout', (req, res) => {
    auth.clearSession(res);
    res.json({ ok: true });
  });

  api.get('/site', auth.requireAuth, (req, res) => res.json(store.get()));

  api.put('/site', auth.requireAuth, async (req, res, next) => {
    try {
      res.json(await store.update(() => req.body));
    } catch (err) {
      next(err);
    }
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, files: 10 },
    fileFilter: (req, file, cb) => cb(null, Boolean(EXT[file.mimetype])),
  });

  // Uploads are written into the site data right away, so an uploaded photo
  // is always referenced. If saving fails, the stored photos are removed.
  async function salvarFotos(files, change) {
    const urls = [];
    try {
      for (const f of files) urls.push(await store.putImage(f.buffer, f.mimetype));
      return await store.update((site) => change(site, urls));
    } catch (err) {
      store.deleteImages(urls).catch(() => {});
      throw err;
    }
  }

  api.post('/galeria', auth.requireAuth, upload.array('fotos', 10), async (req, res, next) => {
    if (!req.files || !req.files.length) return res.status(400).json({ erro: 'Envie imagens JPG, PNG, WEBP ou AVIF.' });
    try {
      res.json(
        await salvarFotos(req.files, (site, urls) => ({
          ...site,
          galeria: [...urls.map((src) => ({ id: '', src, legenda: '' })), ...site.galeria],
        }))
      );
    } catch (err) {
      next(err);
    }
  });

  api.post('/capa', auth.requireAuth, upload.single('foto'), async (req, res, next) => {
    if (!req.file) return res.status(400).json({ erro: 'Envie uma imagem JPG, PNG, WEBP ou AVIF.' });
    try {
      res.json(await salvarFotos([req.file], (site, [url]) => ({ ...site, heroImagem: url })));
    } catch (err) {
      next(err);
    }
  });

  api.post('/capa/padrao', auth.requireAuth, async (req, res, next) => {
    try {
      res.json(await store.update((site) => ({ ...site, heroImagem: FACHADA })));
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', api);

  // ---------- Erros ----------

  app.use((req, res) => res.status(404).type('text').send('Página não encontrada'));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Cada foto pode ter no máximo 8 MB.'
          : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'Envie no máximo 10 fotos por vez.'
            : 'Não foi possível enviar as fotos.';
      return res.status(400).json({ erro: msg });
    }
    if (err.status === 404) return res.status(404).type('text').send('Arquivo não encontrado');
    if (err.type === 'entity.too.large') return res.status(413).json({ erro: 'Dados grandes demais.' });
    console.error(err);
    res.status(500).json({ erro: 'Não foi possível salvar. Tente novamente em instantes.' });
  });

  return app;
}

async function main() {
  const store = createStore();
  await store.init();
  createApp(store).listen(PORT, () => {
    console.log(`Barbearia Nacuca rodando em http://localhost:${PORT}`);
    console.log(`Dados salvos em: ${store.backend.name}`);
    if (!auth.passwordConfigured) console.warn('ATENÇÃO: defina ADMIN_PASSWORD para liberar o painel /admin.');
  });
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Falha ao iniciar:', err.message);
    process.exit(1);
  });
}

module.exports = { createApp };
