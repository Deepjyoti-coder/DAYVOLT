// Vercel Serverless Function entrypoint — mounts server/api.js at /api/*
// Connect cross-device cloud storage by setting TURSO_DATABASE_URL and TURSO_AUTH_TOKEN
// (or DATABASE_URL / DATABASE_AUTH_TOKEN) in your Vercel project environment variables.
import api from '../server/api.js';
import { getCloudDBFromEnv } from '../server/db-turso.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

const MAX_BODY_BYTES = 1_000_000;

let cachedDB = null;
let cachedUrl = '';

function resolveDB() {
  const url = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || '';
  if (!url) return null;
  if (!cachedDB || cachedUrl !== url) {
    cachedDB = getCloudDBFromEnv(process.env);
    cachedUrl = url;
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

export default async function handler(req, res) {
  try {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'https';
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
    const host = typeof hostHeader === 'string' ? hostHeader.split(',')[0].trim() : 'localhost';
    const reqUrl = new URL(req.url || '/api/session', `${proto}://${host}`);
    const method = (req.method || 'GET').toUpperCase();

    const DB = resolveDB();
    if (!DB) {
      res.statusCode = 503;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify({
        error: 'Cloud database is not configured yet. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel Environment Variables to enable cross-device sync.',
        code: 'DB_UNAVAILABLE',
      }));
      return;
    }

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v == null || k.startsWith('oai-authenticated-')) continue;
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
