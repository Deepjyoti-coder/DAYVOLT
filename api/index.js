// Vercel Serverless Function entrypoint — mounts server/api.js at /api/*
// Connect cross-device cloud storage by setting TURSO_DATABASE_URL and TURSO_AUTH_TOKEN
// (or DATABASE_URL / DATABASE_AUTH_TOKEN) in Vercel -> Project Settings -> Environment Variables,
// then redeploying.
import api from '../server/api.js';
import { getCloudDBFromEnv } from '../server/db-turso.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

const MAX_BODY_BYTES = 1_000_000;

let cachedDB = null;
let cachedKey = '';

function getEnvConfig() {
  const url = (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || process.env.LIBSQL_URL || process.env.TURSO_URL || '').trim();
  const token = (process.env.TURSO_AUTH_TOKEN || process.env.DATABASE_AUTH_TOKEN || process.env.LIBSQL_AUTH_TOKEN || '').trim();
  return { url, token };
}

function resolveDB() {
  const { url, token } = getEnvConfig();
  if (!url) return null;
  const key = `${url}|${token.length}`;
  if (!cachedDB || cachedKey !== key) {
    cachedDB = getCloudDBFromEnv(process.env);
    cachedKey = key;
  }
  return cachedDB;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function resolveRequestUrl(req, proto, host) {
  let pathAndQuery = req.url || '/api/session';
  if (pathAndQuery.startsWith('/api/index.js')) {
    const parsed = new URL(pathAndQuery, `${proto}://${host}`);
    const rewritten = parsed.searchParams.get('__path');
    if (rewritten !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      pathAndQuery = `/api/${rewritten}${qs ? '?' + qs : ''}`;
    } else if (req.headers['x-matched-path'] && String(req.headers['x-matched-path']).startsWith('/api/')) {
      pathAndQuery = String(req.headers['x-matched-path']);
    }
  }
  return new URL(pathAndQuery, `${proto}://${host}`);
}

export default async function handler(req, res) {
  try {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'https';
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
    const host = typeof hostHeader === 'string' ? hostHeader.split(',')[0].trim() : 'localhost';
    const reqUrl = resolveRequestUrl(req, proto, host);
    const method = (req.method || 'GET').toUpperCase();

    // Non-secret diagnostic health check: confirms env vars & DB reachability without leaking secrets.
    if (reqUrl.pathname === '/api/health' && method === 'GET') {
      const { url, token } = getEnvConfig();
      const info = {
        ok: false,
        dbConfigured: Boolean(url),
        hasUrl: Boolean(url),
        hasToken: Boolean(token),
        connected: false,
      };
      if (!url) {
        res.statusCode = 503;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
        res.end(JSON.stringify({
          ...info,
          message: 'Missing TURSO_DATABASE_URL (or DATABASE_URL) in Vercel Environment Variables. Add it for Production and Redeploy.',
        }));
        return;
      }
      try {
        const DB = resolveDB();
        await DB.prepare('SELECT 1 AS ok').first();
        info.ok = true;
        info.connected = true;
        res.statusCode = 200;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
        res.end(JSON.stringify(info));
      } catch (dbErr) {
        res.statusCode = 503;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
        res.end(JSON.stringify({
          ...info,
          message: String(dbErr?.message || 'Could not connect to database').slice(0, 160),
        }));
      }
      return;
    }

    const DB = resolveDB();
    if (!DB) {
      res.statusCode = 503;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify({
        error: 'Cloud database is not configured yet. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel Environment Variables and redeploy.',
        code: 'DB_UNAVAILABLE',
      }));
      return;
    }

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      const lower = k.toLowerCase();
      if (v == null || lower.startsWith('oai-authenticated-') || lower === 'transfer-encoding' || lower === 'connection' || lower === 'content-length') continue;
      headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }

    const hasBody = method !== 'GET' && method !== 'HEAD';
    let bodyBuf;
    if (hasBody) {
      if (req.body && Buffer.isBuffer(req.body)) {
        bodyBuf = req.body;
      } else if (req.body && typeof req.body === 'object') {
        bodyBuf = Buffer.from(JSON.stringify(req.body));
      } else if (typeof req.body === 'string') {
        bodyBuf = Buffer.from(req.body);
      } else {
        bodyBuf = await readRawBody(req);
      }
    }

    const request = new Request(reqUrl, {
      method,
      headers,
      body: hasBody && bodyBuf?.length ? bodyBuf : undefined,
    });

    const response = await api.fetch(request, { DB });
    res.statusCode = response.status;
    for (const [key, value] of response.headers.entries()) {
      if (key.toLowerCase() === 'set-cookie') continue;
      res.setHeader(key, value);
    }
    const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
    if (cookies.length) res.setHeader('set-cookie', cookies);

    const buf = Buffer.from(await response.arrayBuffer());
    res.end(buf);
  } catch (err) {
    if (err?.statusCode === 413) {
      res.statusCode = 413;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Request too large.' }));
      return;
    }
    console.error('Vercel API handler error:', err?.message || err);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Internal server error.' }));
  }
}
