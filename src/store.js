'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULTS = require('./default-site.json');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const SITE_FILE = path.join(DATA_DIR, 'site.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const LIMITS = { curto: 120, medio: 300, longo: 1200 };

function str(value, max) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/\s+$/g, '').slice(0, max);
}

function digits(value) {
  return str(value, 40).replace(/\D/g, '');
}

// Only accept image paths that this app serves itself.
function imagePath(value) {
  const v = str(value, 300);
  return /^\/(images|uploads)\/[A-Za-z0-9._-]+$/.test(v) ? v : '';
}

function list(value, max) {
  return Array.isArray(value) ? value.slice(0, max) : [];
}

function newId() {
  return crypto.randomBytes(6).toString('hex');
}

// Normalise anything that comes from the admin panel (or from disk) into the
// exact shape the templates expect. Unknown keys are dropped.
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

let cache = null;

function load() {
  if (cache) return cache;
  try {
    cache = sanitize(JSON.parse(fs.readFileSync(SITE_FILE, 'utf8')));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[store] site.json ilegível, usando padrão:', err.message);
    cache = sanitize(DEFAULTS);
  }
  return cache;
}

function save(data) {
  const clean = sanitize(data);
  const tmp = `${SITE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2));
  fs.renameSync(tmp, SITE_FILE);
  cache = clean;
  removeOrphanUploads(clean);
  return clean;
}

// Delete uploaded files no longer referenced by the site, so the disk does
// not fill up with replaced photos.
function removeOrphanUploads(site) {
  const used = new Set([site.heroImagem, ...site.galeria.map((g) => g.src)]);
  for (const file of fs.readdirSync(UPLOAD_DIR)) {
    if (!used.has(`/uploads/${file}`)) {
      fs.rm(path.join(UPLOAD_DIR, file), { force: true }, () => {});
    }
  }
}

module.exports = { load, save, sanitize, DATA_DIR, UPLOAD_DIR };
