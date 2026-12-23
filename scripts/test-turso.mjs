import assert from 'node:assert/strict';
import { createTursoDB, encodeArg, decodeCell, resetSchemaCacheForTests } from '../server/db-turso.js';

// 1. Arg encoding & cell decoding
assert.deepEqual(encodeArg(null), { type: 'null' });
assert.deepEqual(encodeArg(true), { type: 'integer', value: '1' });
assert.deepEqual(encodeArg(42), { type: 'integer', value: '42' });
assert.deepEqual(encodeArg(3.5), { type: 'float', value: 3.5 });
assert.deepEqual(encodeArg('hello'), { type: 'text', value: 'hello' });

assert.equal(decodeCell({ type: 'null' }), null);
assert.equal(decodeCell({ type: 'integer', value: '99' }), 99);
assert.equal(decodeCell({ type: 'float', value: 1.25 }), 1.25);
assert.equal(decodeCell({ type: 'text', value: 'abc' }), 'abc');

// 2. Mock Turso Hrana HTTP v2 pipeline
resetSchemaCacheForTests();
const calls = [];
const mockFetch = async (url, init) => {
  calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
  const reqs = JSON.parse(init.body).requests;
  const results = reqs.map((r) => {
    if (r.type === 'close') return { type: 'ok', response: { type: 'close' } };
    const sql = r.stmt.sql || '';
    if (sql.startsWith('SELECT id, name')) {
      return {
        type: 'ok',
        response: {
          type: 'execute',
          result: {
            cols: [{ name: 'id' }, { name: 'name' }],
            rows: [[{ type: 'text', value: 'u1' }, { type: 'text', value: 'Deep' }]],
            affected_row_count: 0,
          },
        },
      };
    }
    return {
      type: 'ok',
      response: {
        type: 'execute',
        result: { cols: [], rows: [], affected_row_count: 1 },
      },
    };
  });
  return new Response(JSON.stringify({ results }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
};

const db = createTursoDB({
  url: 'libsql://dayvolt-test.turso.io',
  authToken: 'test-token',
  fetchImpl: mockFetch,
});

// First query initializes schema automatically, then executes query
const row = await db.prepare('SELECT id, name FROM users WHERE id = ?').bind('u1').first();
assert.deepEqual(row, { id: 'u1', name: 'Deep' });
assert.equal(calls[0].url, 'https://dayvolt-test.turso.io/v2/pipeline');
assert.equal(calls[0].headers.authorization, 'Bearer test-token');
assert.ok(calls[0].body.requests.length > 5, 'Should auto-run idempotent schema statements');

// Second query reuses cached schema (1 CREATE batch + 2 ALTER migrations + 2 queries = 5)
const res = await db.prepare('UPDATE users SET name = ? WHERE id = ?').bind('Deepjyoti', 'u1').run();
assert.equal(res.meta.changes, 1);
assert.equal(calls.length, 5, 'Schema batch and migrations should only run once');

// Duplicate column error during ALTER TABLE migration is safely ignored
resetSchemaCacheForTests();
const dupDb = createTursoDB({
  url: 'libsql://dayvolt-dup.turso.io',
  authToken: 'tok',
  fetchImpl: async (url, init) => {
    const reqs = JSON.parse(init.body).requests;
    const results = reqs.map((r) => {
      if (r.type === 'close') return { type: 'ok', response: { type: 'close' } };
      if ((r.stmt.sql || '').startsWith('ALTER TABLE')) {
        return { type: 'error', error: { message: 'duplicate column name: rest_days' } };
      }
      return { type: 'ok', response: { type: 'execute', result: { cols: [], rows: [], affected_row_count: 0 } } };
    });
    return new Response(JSON.stringify({ results }), { status: 200, headers: { 'content-type': 'application/json' } });
  },
});
await dupDb.prepare('SELECT 1').first();

// Error propagation test
const errDb = createTursoDB({
  url: 'https://dayvolt-err.turso.io',
  authToken: 'tok',
  fetchImpl: async () => new Response(JSON.stringify({
    results: [{ type: 'error', error: { message: 'UNIQUE constraint failed' } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } }),
});
resetSchemaCacheForTests();
await assert.rejects(() => errDb.prepare('INSERT INTO users VALUES (1)').run(), /UNIQUE constraint/);

console.log('All Turso adapter tests passed: libsql URL normalization, arg/cell encoding, auto-schema init, caching, first/run, and error handling.');
