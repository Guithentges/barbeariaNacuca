'use strict';

const path = require('path');
const crypto = require('crypto');

const DEFAULTS = require('./default-site.json');
const { createBackend } = require('./storage');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));

const LIMITS = { curto: 120, medio: 300, longo: 1200 };

function str(value, max) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/\s+$/g, '').slice(0, max);
}

function digits(value) {
  return str(value, 40).replace(/\D/g, '');
}

function list(value, max) {
  return Array.isArray(value) ? value.slice(0, max) : [];
}

function newId() {
  return crypto.randomBytes(6).toString('hex');
}

function createStore(backend = createBackend({ dataDir: DATA_DIR })) {
  // Only accept images the app ships with or that the backend stored itself.
  const imagePath = (value) => {
    const v = str(value, 400);
    return /^\/images\/[A-Za-z0-9._-]+$/.test(v) || backend.ownsImage(v) ? v : '';
  };

  // Normalise anything that comes from the admin panel (or from storage)
  // into the exact shape the templates expect. Unknown keys are dropped.
  function sanitize(input) {
    const src = input && typeof input === 'object' ? input : {};
    const info = src.info && typeof src.info === 'object' ? src.info : {};

    const seenIds = new Set();
    const uniqueId = (raw) => {
      let id = str(raw, 40).replace(/[^A-Za-z0-9_-]/g, '');
      if (!id || seenIds.has(id)) id = newId();
      seenIds.add(id);
      return id;
    };

    return {
      info: {
        nome: str(info.nome, LIMITS.curto) || DEFAULTS.info.nome,
        slogan: str(info.slogan, LIMITS.curto),
        subtitulo: str(info.subtitulo, LIMITS.medio),
        sobre: str(info.sobre, LIMITS.longo),
        endereco: str(info.endereco, LIMITS.medio),
        bairro: str(info.bairro, LIMITS.curto),
        mapsQuery: str(info.mapsQuery, LIMITS.medio),
        telefone: str(info.telefone, 40),
        whatsapp: digits(info.whatsapp),
        instagram: str(info.instagram, 60).replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, ''),
        notaGoogle: str(info.notaGoogle, 4).replace(/[^0-9.,]/g, ''),
        totalAvaliacoes: digits(info.totalAvaliacoes),
      },
      horarios: list(src.horarios, 10)
        .map((h) => ({ dias: str(h && h.dias, 60), horas: str(h && h.horas, 60) }))
        .filter((h) => h.dias || h.horas),
      destaques: list(src.destaques, 12).map((d) => str(d, LIMITS.curto)).filter(Boolean),
      servicos: list(src.servicos, 40)
        .map((s) => ({
          id: uniqueId(s && s.id),
          nome: str(s && s.nome, 80),
          descricao: str(s && s.descricao, LIMITS.medio),
          preco: str(s && s.preco, 20).replace(/[^0-9.,]/g, ''),
          duracao: str(s && s.duracao, 30),
          destaque: Boolean(s && s.destaque),
        }))
        .filter((s) => s.nome),
      heroImagem: imagePath(src.heroImagem) || DEFAULTS.heroImagem,
      galeria: list(src.galeria, 60)
        .map((g) => ({ id: uniqueId(g && g.id), src: imagePath(g && g.src), legenda: str(g && g.legenda, LIMITS.curto) }))
        .filter((g) => g.src),
    };
  }

  const images = (site) => [site.heroImagem, ...site.galeria.map((g) => g.src)];

  let current = null;
  let queue = Promise.resolve();

  // Writes run one at a time so two quick saves can't interleave.
  const serial = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  return {
    backend,
    sanitize,

    // Must finish before the server accepts requests. A read error stops the
    // app instead of starting with defaults, which a later save would use to
    // overwrite the real data.
    async init() {
      const saved = await backend.readSite();
      current = sanitize(saved || DEFAULTS);
      return current;
    },

    get() {
      if (!current) throw new Error('store.init() não foi chamado');
      return current;
    },

    // `change` receives the latest saved site and returns the new one.
    update(change) {
      return serial(async () => {
        const before = current;
        const next = sanitize(await change(before));
        await backend.writeSite(next);
        current = next;
        // Remove photos that are no longer used anywhere on the site.
        const kept = new Set(images(next));
        const removed = images(before).filter((u) => !kept.has(u));
        backend.deleteImages(removed).catch((err) => console.error('[store] falha ao apagar fotos antigas:', err.message));
        return next;
      });
    },

    putImage: (buffer, mime) => backend.putImage(buffer, mime),
    deleteImages: (urls) => backend.deleteImages(urls),
  };
}

module.exports = { createStore, DATA_DIR };
