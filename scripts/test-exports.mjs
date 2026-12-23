import assert from 'node:assert/strict';
import {
  escapeSpreadsheetCell,
  sanitizeBackupForExport,
  validateBackupSchema,
  buildXlsxBytes,
  buildPdfBytes,
} from '../public/export.js';

// 1. Formula injection escaping
assert.equal(escapeSpreadsheetCell('=CMD("calc")'), "'=CMD(\"calc\")");
assert.equal(escapeSpreadsheetCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
assert.equal(escapeSpreadsheetCell('-10+20'), "'-10+20");
assert.equal(escapeSpreadsheetCell('@import("x")'), "'@import(\"x\")");
assert.equal(escapeSpreadsheetCell('Normal text'), 'Normal text');
assert.equal(escapeSpreadsheetCell(42), 42);

// 2. Secret stripping on backup export
const leaky = {
  profile: { name: 'Alice', password: 'secret', token: 'abc' },
  passwordHash: 'pbkdf2',
  apiKey: 'sk-123',
  tasks: [], notes: [], goals: [], done: {}, moods: {}, timer: { minutes: 25, remaining: 1500 },
};
const cleaned = sanitizeBackupForExport(leaky);
assert.equal(cleaned.passwordHash, undefined);
assert.equal(cleaned.apiKey, undefined);
assert.equal(cleaned.profile.password, undefined);
assert.equal(cleaned.profile.token, undefined);
assert.equal(cleaned.profile.name, 'Alice');

// 3. Backup schema validation & prototype pollution defense
const sampleState = {
  profile: { name: 'Deepjyoti', bio: 'Building DAYVOLT', avatarColor: '#c8fa68', onboarded: true },
  systems: [
    { id: 'study', name: 'Study', color: '#b7a3ff', icon: 'book' },
    { id: 'fitness', name: 'Fitness', color: '#c8fa68', icon: 'dumbbell' },
  ],
  tasks: [
    { id: 't1', title: '=EvilTask', category: 'study', minutes: 45, time: '09:00', start: '2026-12-20', repeat: true, days: [1, 2, 3, 4, 5] },
  ],
  done: {
    '2026-12-22': { t1: { title: 'Studied Python', category: 'study', minutes: 60 } },
    '2026-12-23': { t1: { title: 'Worked out', category: 'fitness', minutes: 45 } },
  },
  goals: [
    { id: 'g1', title: 'Complete Python Course', category: 'study', current: 7, target: 10, unit: 'modules', mode: 'manual' },
  ],
  focusSessions: [
    { id: 'f1', label: 'Deep focus', category: 'study', minutes: 50, date: '2026-12-23' },
  ],
  notes: [
    { id: 'n1', title: 'Reflection', body: 'Great focus day.', category: 'study', date: '2026-12-23' },
  ],
  moods: { '2026-12-23': 'high' },
  timer: { minutes: 25, remaining: 1500 },
};
assert.equal(validateBackupSchema(sampleState), true);
assert.equal(validateBackupSchema({}), false);
const polluted = JSON.parse('{"tasks":[],"notes":[],"goals":[],"done":{},"moods":{},"timer":{"minutes":25,"remaining":1500},"__proto__":{"polluted":true}}');
assert.equal(validateBackupSchema(polluted), false);
assert.equal(validateBackupSchema({ ...sampleState, done: { 'bad-date': {} } }), false);

// 4. Genuine .xlsx ZIP structure & all 8 worksheets
const xlsx = buildXlsxBytes(sampleState, { rangeDays: 30, userName: 'Deepjyoti' });
assert.ok(xlsx instanceof Uint8Array && xlsx.length > 1500, 'XLSX should be non-empty');
assert.equal(xlsx[0], 0x50); // 'P'
assert.equal(xlsx[1], 0x4B); // 'K'
const xlsxStr = new TextDecoder().decode(xlsx);
for (const sheetName of [
  'User Summary', 'Daily Tasks &amp; History', 'Habits &amp; Routines',
  'Goals &amp; Milestones', 'Focus Sessions', 'XP &amp; Level History',
  'Weekly &amp; Monthly Progress', 'Personal Notes',
]) {
  assert.ok(xlsxStr.includes(sheetName), `Missing worksheet: ${sheetName}`);
}
// Formula injection must be neutralized inside worksheet XML
assert.ok(xlsxStr.includes('&apos;=EvilTask') || xlsxStr.includes("'=EvilTask"), 'Formula cell must be escaped');

// 5. Genuine PDF 1.4 structure & branded DAYVOLT content
const pdf = buildPdfBytes(sampleState, { rangeDays: 30, userName: 'Deepjyoti' });
assert.ok(pdf instanceof Uint8Array && pdf.length > 1500, 'PDF should be non-empty');
const pdfStr = new TextDecoder().decode(pdf);
assert.ok(pdfStr.startsWith('%PDF-1.4\n'), 'Must start with PDF-1.4 header');
assert.ok(pdfStr.includes('%%EOF'), 'Must end with EOF marker');
assert.ok(pdfStr.includes('DAYVOLT.'), 'Must include DAYVOLT branding');
assert.ok(pdfStr.includes('Deepjyoti'), 'Must include user name');
assert.ok(pdfStr.includes('Complete Python Course'), 'Must include goal completion');
assert.ok(pdfStr.includes('self-reported'), 'Must include self-reported transparency note');

console.log('All export tests passed: formula escaping, secret stripping, schema/prototype validation, 8-sheet .xlsx, and branded .pdf report.');
