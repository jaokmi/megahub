import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanNotes, formatManifestJs } from './scan-notes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = fs.realpathSync(path.resolve(__dirname, '..'));
const NOTES_DIR = path.join(ROOT_DIR, 'notes');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const ALLOWLIST_ROOT_FILES = new Set(['index.html', 'styles.css', 'app.js', 'note-theme.css', 'note-chrome.js']);

function parsePort() {
  const idx = process.argv.indexOf('--port');
  if (idx !== -1 && process.argv[idx + 1]) {
    const p = Number(process.argv[idx + 1]);
    if (Number.isInteger(p) && p > 0 && p < 65536) return p;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort < 65536) return envPort;
  return 4173;
}

function sendText(res, status, body, contentType = 'text/plain; charset=utf-8', isHead = false) {
  const buf = Buffer.from(body, 'utf8');
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': buf.length,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.end(isHead ? undefined : buf);
}

function isLocalHostHeader(hostHeader) {
  if (!hostHeader) return true;
  return /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(hostHeader.trim());
}

const server = http.createServer((req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return sendText(res, 405, 'Method Not Allowed', 'text/plain; charset=utf-8', false);
  }
  const isHead = method === 'HEAD';

  let urlPath;
  try {
    const parsed = new URL(req.url || '/', 'http://127.0.0.1');
    urlPath = decodeURIComponent(parsed.pathname);
  } catch {
    return sendText(res, 400, 'Bad Request', 'text/plain; charset=utf-8', isHead);
  }

  // Reject null bytes, backslashes, or dot-segments
  if (urlPath.includes('\0') || urlPath.includes('\\')) {
    return sendText(res, 400, 'Bad Request', 'text/plain; charset=utf-8', isHead);
  }

  const trimmed = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const segments = trimmed.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s.startsWith('.') || s === '..')) {
    return sendText(res, 403, 'Forbidden', 'text/plain; charset=utf-8', isHead);
  }

  // Live auto-scan on /notes-manifest.js (in-memory only, zero disk writes on GET)
  if (trimmed === 'notes-manifest.js') {
    if (!isLocalHostHeader(req.headers.host) || req.headers['sec-fetch-site'] === 'cross-site') {
      return sendText(res, 403, 'Forbidden', 'text/plain; charset=utf-8', isHead);
    }
    try {
      const manifest = scanNotes(NOTES_DIR);
      const jsBody = formatManifestJs(manifest);
      return sendText(res, 200, jsBody, 'text/javascript; charset=utf-8', isHead);
    } catch (err) {
      return sendText(res, 500, `Manifest scan failed: ${err.message}`, 'text/plain; charset=utf-8', isHead);
    }
  }

  // Strict route allowlist: only root hub assets or files inside notes/
  const isAllowedRoot = segments.length === 1 && ALLOWLIST_ROOT_FILES.has(segments[0]);
  const isAllowedNote = segments[0] === 'notes' && segments.length >= 2;
  if (!isAllowedRoot && !isAllowedNote) {
    return sendText(res, 404, 'Not Found', 'text/plain; charset=utf-8', isHead);
  }

  const candidate = path.resolve(ROOT_DIR, ...segments);
  let realTarget;
  try {
    realTarget = fs.realpathSync(candidate);
  } catch {
    return sendText(res, 404, 'Not Found', 'text/plain; charset=utf-8', isHead);
  }

  const rel = path.relative(ROOT_DIR, realTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return sendText(res, 403, 'Forbidden', 'text/plain; charset=utf-8', isHead);
  }

  let stat;
  try {
    stat = fs.statSync(realTarget);
  } catch {
    return sendText(res, 404, 'Not Found', 'text/plain; charset=utf-8', isHead);
  }
  if (!stat.isFile()) {
    return sendText(res, 404, 'Not Found', 'text/plain; charset=utf-8', isHead);
  }

  const ext = path.extname(realTarget).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
  });
  if (isHead) {
    return res.end();
  }

  const stream = fs.createReadStream(realTarget);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end();
  });
  stream.pipe(res);
});

const PORT = parsePort();
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[megahub] Live portfolio hub running at http://127.0.0.1:${PORT}`);
  console.log(`[megahub] Auto-scanning ${NOTES_DIR} on every reload.`);
});
