// Local development server: serves static assets from public/ and /api/* via server/api.js + SQLite.
import http from 'node:http';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, extname, normalize } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import api from '../server/api.js';

const root = resolve(import.meta.dirname, '..');
const publicDir = resolve(root, 'public');

// Initialize local SQLite database using server/schema.sql.
const dataDir = resolve(root, '.data');
mkdirSync(dataDir, { recursive: true });
const dbPath = resolve(dataDir, 'dayvolt.sqlite');
const sqlite = new DatabaseSync(dbPath);
sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
sqlite.exec(readFileSync(resolve(root, 'server/schema.sql'), 'utf8'));

const DB = {
  prepare(sql) {
    const stmt = sqlite.prepare(sql);
    return {
      bind(...params) {
        return {
          async first() { return stmt.get(...params) ?? null; },
          async all() { return { results: stmt.all(...params) }; },
          async run() {
            const info = stmt.run(...params);
            return { meta: { changes: Number(info.changes ?? 0) } };
          },
        };
      },
    };
  },
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const port = Number(process.env.PORT || 3000);
const origin = `http://127.0.0.1:${port}`;
const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
const MAX_BODY_BYTES = 1_000_000;

function readBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejectBody(Object.assign(new Error('Body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks)));
    req.on('error', rejectBody);
  });
}

function serveStatic(reqPath, method, res) {
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    res.end('Method not allowed');
    return;
  }
  const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const fullPath = normalize(resolve(publicDir, rel));
  if (!fullPath.startsWith(publicDir) || !existsSync(fullPath) || !statSync(fullPath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  const type = MIME[extname(fullPath).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  });
  res.end(method === 'HEAD' ? undefined : readFileSync(fullPath));
}

const server = http.createServer(async (req, res) => {
  try {
    const reqHost = req.headers.host && allowedHosts.has(req.headers.host) ? req.headers.host : `127.0.0.1:${port}`;
    const reqOrigin = `http://${reqHost}`;
    const url = new URL(req.url || '/', reqOrigin);
    const method = (req.method || 'GET').toUpperCase();

    if (!url.pathname.startsWith('/api/')) {
      serveStatic(url.pathname, method, res);
      return;
    }

    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (name.startsWith('oai-authenticated-') || value == null) continue;
      headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const body = hasBody ? await readBody(req) : undefined;
    const response = await api.fetch(new Request(url, {
      method,
      headers,
      body: hasBody && body.length ? body : undefined,
    }), { DB });

    const outHeaders = {};
    for (const [key, value] of response.headers.entries()) {
      if (key.toLowerCase() === 'set-cookie') continue;
      outHeaders[key] = value;
    }
    const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
    if (cookies.length) outHeaders['set-cookie'] = cookies;

    res.writeHead(response.status, outHeaders);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    if (err?.statusCode === 413) {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Request too large.' }));
      return;
    }
    console.error('Local server error:', err?.message || err);
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Local preview error.');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`DAYVOLT is running at ${origin}`);
  console.log(`Accounts & progress saved locally in ${dbPath}`);
});
