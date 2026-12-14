'use strict';

// Where the site data (site.json) and uploaded photos live.
//
// - Cloudinary, when CLOUDINARY_URL is set (production on Render: the
//   free plan has no persistent disk, so nothing can be kept locally).
// - Local disk otherwise (development, or a host with a persistent disk).
//
// Both backends expose the same async interface:
//   readSite()              -> object | null (null = nothing saved yet)
//   writeSite(obj)
//   putImage(buffer, mime)  -> public URL to store in site.json
//   deleteImages(urls)      -> removes images this backend owns
//   ownsImage(url)          -> true if the URL is one of this backend's images

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };

function localBackend(dataDir) {
  const uploadDir = path.join(dataDir, 'uploads');
  const siteFile = path.join(dataDir, 'site.json');
  fs.mkdirSync(uploadDir, { recursive: true });

  const ownsImage = (url) => /^\/uploads\/[A-Za-z0-9._-]+$/.test(url);

  return {
    name: 'disco local',
    uploadDir,
    ownsImage,
    async readSite() {
      try {
        return JSON.parse(await fs.promises.readFile(siteFile, 'utf8'));
      } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
      }
    },
    async writeSite(obj) {
      const tmp = `${siteFile}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, JSON.stringify(obj, null, 2));
      await fs.promises.rename(tmp, siteFile);
    },
    async putImage(buffer, mime) {
      const name = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${EXT[mime]}`;
      await fs.promises.writeFile(path.join(uploadDir, name), buffer);
      return `/uploads/${name}`;
    },
    async deleteImages(urls) {
      await Promise.all(
        urls.filter(ownsImage).map((u) => fs.promises.rm(path.join(uploadDir, path.basename(u)), { force: true }))
      );
    },
  };
}

function cloudinaryBackend(cloudinary, folder = 'nacuca') {
  const { cloud_name: cloudName } = cloudinary.config();
  if (!cloudName) throw new Error('CLOUDINARY_URL inválida: cloud name ausente.');

  const SITE_ID = `${folder}/site.json`;
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  const ownsImage = (url) => typeof url === 'string' && url.startsWith(prefix) && /^[A-Za-z0-9/_.,:-]+$/.test(url.slice(8));

  const publicId = (url) =>
    decodeURIComponent(url.slice(prefix.length))
      .replace(/^v\d+\//, '')
      .replace(/\.[^./]+$/, '');

  const upload = (buffer, options) =>
    new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(options, (err, res) => (err ? reject(err) : resolve(res))).end(buffer);
    });

  return {
    name: `Cloudinary (${cloudName})`,
    ownsImage,
    async readSite() {
      let meta;
      try {
        meta = await cloudinary.api.resource(SITE_ID, { resource_type: 'raw' });
      } catch (err) {
        const status = err.http_code || (err.error && err.error.http_code);
        if (status === 404) return null;
        throw new Error(`Não foi possível ler os dados no Cloudinary: ${err.message || (err.error && err.error.message)}`);
      }
      // The versioned URL always points at the latest upload (no stale CDN copy).
      const res = await fetch(meta.secure_url);
      if (!res.ok) throw new Error(`Não foi possível baixar ${SITE_ID} do Cloudinary (HTTP ${res.status}).`);
      return res.json();
    },
    async writeSite(obj) {
      await upload(Buffer.from(JSON.stringify(obj)), {
        resource_type: 'raw',
        public_id: SITE_ID,
        overwrite: true,
        invalidate: true,
      });
    },
    async putImage(buffer) {
      const res = await upload(buffer, { resource_type: 'image', folder: `${folder}/fotos` });
      return res.secure_url;
    },
    async deleteImages(urls) {
      const ids = urls.filter(ownsImage).map(publicId);
      if (ids.length) await cloudinary.api.delete_resources(ids, { resource_type: 'image', invalidate: true });
    },
  };
}

function createBackend({ dataDir }) {
  if (process.env.CLOUDINARY_URL) {
    // The SDK reads CLOUDINARY_URL from the environment by itself.
    const cloudinary = require('cloudinary').v2;
    cloudinary.config({ secure: true });
    return cloudinaryBackend(cloudinary);
  }
  return localBackend(dataDir);
}

module.exports = { createBackend, localBackend, cloudinaryBackend, EXT };
