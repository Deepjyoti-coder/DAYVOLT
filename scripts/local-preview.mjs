// Development server with local SQLite persistence matching Cloudflare D1 migrations.
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = resolve(import.meta.dirname, '..');
const build = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: root, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status || 1);

// Initialize local SQLite database using the exact D1 migration files.
const dataDir = resolve(root, '.data');
mkdirSync(dataDir, { recursive: true });
const dbPath = resolve(dataDir, 'dayvolt.sqlite');
const sqlite = new DatabaseSync(dbPath);
sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
sqlite.exec(readFileSync(resolve(root, 'drizzle/0000_accounts.sql'), 'utf8'));
sqlite.exec(readFileSync(resolve(root, 'drizzle/0001_auth.sql'), 'utf8'));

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

const { default: worker } = await import(pathToFileURL(resolve(root, 'dist/server/index.js')));
const port = Number(process.env.PORT || 3000);
const origin = `http://127.0.0.1:${port}`;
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

const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

const server = http.createServer(async (req, res) => {
  try {
    const reqHost = req.headers.host && allowedHosts.has(req.headers.host) ? req.headers.host : `127.0.0.1:${port}`;
    const reqOrigin = `http://${reqHost}`;
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (name.startsWith('oai-authenticated-') || value == null) continue;
      headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
    const method = (req.method || 'GET').toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const body = hasBody ? await readBody(req) : undefined;
    const response = await worker.fetch(new Request(new URL(req.url || '/', reqOrigin), {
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
