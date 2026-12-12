'use strict';

const crypto = require('crypto');

const COOKIE = 'nacuca_admin';
const MAX_AGE_MS = 1000 * 60 * 60 * 12; // 12 h

const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PASSWORD = process.env.ADMIN_PASSWORD || '';

function sign(payload) {
  return crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function checkPassword(attempt) {
  if (!PASSWORD) return false;
  // Compare hashes so the comparison time does not depend on length.
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(attempt), h(PASSWORD));
}

function readCookie(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return '';
}

function isLoggedIn(req) {
  const token = readCookie(req);
  const [expires, sig] = token.split('.');
  if (!expires || !sig) return false;
  if (!safeEqual(sign(expires), sig)) return false;
  return Number(expires) > Date.now();
}

function setSession(res, secure) {
  const expires = String(Date.now() + MAX_AGE_MS);
  const token = `${expires}.${sign(expires)}`;
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure, maxAge: MAX_AGE_MS, path: '/' });
}

function clearSession(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

function requireAuth(req, res, next) {
  if (isLoggedIn(req)) return next();
  res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
}

// Very small in-memory brute-force guard: 8 tries per IP every 15 minutes.
const attempts = new Map();
function loginRateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip;
  const entry = attempts.get(key) || { count: 0, reset: now + 15 * 60 * 1000 };
  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + 15 * 60 * 1000;
  }
  entry.count += 1;
  attempts.set(key, entry);
  if (entry.count > 8) {
    return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' });
  }
  next();
}

module.exports = {
  checkPassword,
  isLoggedIn,
  setSession,
  clearSession,
  requireAuth,
  loginRateLimit,
  passwordConfigured: Boolean(PASSWORD),
};
