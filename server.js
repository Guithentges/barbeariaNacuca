'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');

const store = require('./src/store');
const auth = require('./src/auth');
const { renderSite } = require('./src/render');

const PORT = Number(process.env.PORT) || 3000;
const PROD = process.env.NODE_ENV === 'production';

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

// ---------- Site público ----------

app.get('/', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.type('html').send(renderSite(store.load()));
});

app.use(express.static(path.join(__dirname, 'public'), { maxAge: PROD ? '1d' : 0, index: false }));
app.use('/uploads', express.static(store.UPLOAD_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));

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
    return res.status(401).json({ erro: 'Senha incorreta.' });
  }
  auth.setSession(res, req.secure);
  res.json({ ok: true });
});

api.post('/logout', (req, res) => {
  auth.clearSession(res);
  res.json({ ok: true });
});

api.get('/site', auth.requireAuth, (req, res) => res.json(store.load()));

api.put('/site', auth.requireAuth, (req, res) => {
  res.json(store.save(req.body));
});

const TIPOS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };

const upload = multer({
  storage: multer.diskStorage({
    destination: store.UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${TIPOS[file.mimetype]}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => cb(null, Boolean(TIPOS[file.mimetype])),
});

// Uploads are written into site.json right away, so an uploaded file is
// always referenced and never collected as an orphan.
api.post('/galeria', auth.requireAuth, upload.array('fotos', 20), (req, res) => {
  if (!req.files || !req.files.length) return res.status(400).json({ erro: 'Envie imagens JPG, PNG, WEBP ou AVIF.' });
  const site = store.load();
  const novas = req.files.map((f) => ({ id: '', src: `/uploads/${f.filename}`, legenda: '' }));
  res.json(store.save({ ...site, galeria: [...novas, ...site.galeria] }));
});

api.post('/capa', auth.requireAuth, upload.single('foto'), (req, res) => {
  if (!req.file) return res.status(400).json({ erro: 'Envie uma imagem JPG, PNG, WEBP ou AVIF.' });
  res.json(store.save({ ...store.load(), heroImagem: `/uploads/${req.file.filename}` }));
});

api.post('/capa/padrao', auth.requireAuth, (req, res) => {
  res.json(store.save({ ...store.load(), heroImagem: '/images/fachada.jpg' }));
});

app.use('/api', api);

// ---------- Erros ----------

app.use((req, res) => res.status(404).type('text').send('Página não encontrada'));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Cada foto pode ter no máximo 8 MB.' : 'Não foi possível enviar as fotos.';
    return res.status(400).json({ erro: msg });
  }
  if (err.status === 404) return res.status(404).type('text').send('Arquivo não encontrado');
  if (err.type === 'entity.too.large') return res.status(413).json({ erro: 'Dados grandes demais.' });
  console.error(err);
  res.status(500).json({ erro: 'Erro no servidor. Tente novamente.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Barbearia Nacuca rodando em http://localhost:${PORT}`);
    console.log(`Dados em ${store.DATA_DIR}`);
    if (!auth.passwordConfigured) console.warn('ATENÇÃO: defina ADMIN_PASSWORD para liberar o painel /admin.');
  });
}

module.exports = app;
