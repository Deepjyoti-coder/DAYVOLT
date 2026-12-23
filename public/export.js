// DAYVOLT Professional Data Export Center — zero external dependencies.
// Generates genuine multi-sheet .xlsx workbooks, branded vector .pdf progress reports,
// and sanitized/validated JSON backups with spreadsheet formula-injection protection.

const FORBIDDEN_KEYS = new Set([
  'password', 'passwordhash', 'password_hash', 'token', 'tokenhash', 'token_hash',
  'session', 'sessions', 'cookie', 'apikey', 'api_key', 'secret', 'secrets',
  '__proto__', 'constructor', 'prototype',
]);

const enc = new TextEncoder();

export function escapeSpreadsheetCell(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  let s = String(val ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

function xmlEsc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function pdfAscii(s) {
  return String(s ?? '')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u00b7]/g, ' | ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function sanitizeBackupForExport(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitizeBackupForExport);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_KEYS.has(k.toLowerCase())) continue;
    out[k] = sanitizeBackupForExport(v);
  }
  return out;
}

function hasForbiddenKeyDeep(obj, depth = 0) {
  if (depth > 8 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) return obj.some((item) => hasForbiddenKeyDeep(item, depth + 1));
  for (const k of Object.keys(obj)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
    if (hasForbiddenKeyDeep(obj[k], depth + 1)) return true;
  }
  return false;
}

const isDateKey = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export function validateBackupSchema(x) {
  if (!isObj(x) || hasForbiddenKeyDeep(x)) return false;
  if (!Array.isArray(x.tasks) || x.tasks.length > 3000) return false;
  if (!Array.isArray(x.notes) || x.notes.length > 2000) return false;
  if (!Array.isArray(x.goals) || x.goals.length > 1000) return false;
  if (!isObj(x.done) || !isObj(x.moods) || !isObj(x.timer)) return false;
  if (!Number.isFinite(x.timer.minutes) || !Number.isFinite(x.timer.remaining)) return false;
  if (!x.tasks.every((t) => isObj(t) && typeof t.id === 'string' && typeof t.title === 'string' && t.title.length <= 200 && isDateKey(t.start))) return false;
  if (!x.notes.every((n) => isObj(n) && typeof n.title === 'string' && typeof n.body === 'string' && isDateKey(n.date))) return false;
  if (!x.goals.every((g) => isObj(g) && typeof g.title === 'string' && Number.isFinite(g.target) && g.target > 0 && Number.isFinite(g.current))) return false;
  if (!Object.entries(x.done).every(([d, logs]) => isDateKey(d) && isObj(logs) && Object.values(logs).every((l) => isObj(l) && typeof l.title === 'string' && Number.isFinite(Number(l.minutes ?? 0))))) return false;
  if (x.systems != null && (!Array.isArray(x.systems) || x.systems.length > 30 || !x.systems.every((s) => isObj(s) && typeof s.id === 'string' && typeof s.name === 'string' && /^#[a-fA-F0-9]{6}$/.test(s.color || '')))) return false;
  if (x.profile != null && (!isObj(x.profile) || typeof x.profile.name !== 'string' || x.profile.name.length > 80)) return false;
  return true;
}

// ── Date & metrics helpers (self-contained so module also runs in Node tests) ──
function dateFrom(s) { return new Date(s + 'T12:00:00Z'); }
function shiftDate(s, n) {
  const d = dateFrom(s);
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function todayUTC() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function catName(state, id) {
  const found = (state.systems || []).find((c) => c.id === id);
  return found ? found.name : (id || 'Life');
}
function repeatLabel(t) {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  if (!t.repeat) return 'One time';
  if (!Array.isArray(t.days) || t.days.length === 7) return 'Daily';
  if (t.days.length === 5 && [1, 2, 3, 4, 5].every((d) => t.days.includes(d))) return 'Weekdays';
  if (t.days.length === 2 && [0, 6].every((d) => t.days.includes(d))) return 'Weekends';
  return t.days.map((d) => DAYS[d]).filter(Boolean).join(', ');
}
function computeStats(state, rangeDays = 30) {
  const today = todayUTC();
  const dates = Object.keys(state.done || {}).filter((d) => isDateKey(d) && Object.keys(state.done[d] || {}).length > 0).sort();
  const totalWins = dates.reduce((s, d) => s + Object.keys(state.done[d]).length, 0);
  const totalXP = totalWins * 20;
  const level = 1 + Math.floor(totalXP / 200);
  const totalMinutes = dates.reduce((s, d) => s + Object.values(state.done[d]).reduce((a, l) => a + (Number(l.minutes) || 0), 0), 0);

  let curStreak = 0;
  let dCursor = dates.includes(today) ? today : shiftDate(today, -1);
  while (dates.includes(dCursor)) { curStreak++; dCursor = shiftDate(dCursor, -1); }

  let bestStreak = 0, run = 0, prev = '';
  for (const d of dates) {
    run = prev && shiftDate(prev, 1) === d ? run + 1 : 1;
    if (run > bestStreak) bestStreak = run;
    prev = d;
  }

  const startRange = shiftDate(today, -(rangeDays - 1));
  const activeInRange = dates.filter((d) => d >= startRange && d <= today).length;

  const achievements = [];
  if (totalWins >= 1) achievements.push('First Win — Logged your first activity');
  if (totalWins >= 10) achievements.push('Momentum Builder — 10+ wins logged');
  if (totalWins >= 50) achievements.push('Consistency Pro — 50+ wins logged');
  if (bestStreak >= 3) achievements.push('3-Day Spark — Built a 3+ day streak');
  if (bestStreak >= 7) achievements.push('Week Warrior — 7+ day streak');
  if (bestStreak >= 30) achievements.push('Unstoppable — 30+ day streak');
  if (totalMinutes >= 300) achievements.push('Deep Focus — 5+ hours logged');
  if ((state.goals || []).some((g) => (Number(g.current) || 0) >= Number(g.target))) achievements.push('Goal Crusher — Completed a goal');

  return {
    today, startRange, dates, totalWins, totalXP, level, totalMinutes,
    curStreak, bestStreak, activeInRange, rangeDays, achievements,
  };
}

// ── Minimal CRC32 + pure-JS ZIP writer (STORE method 0) ───────────────────────
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}
function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function buildZip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const { name, content } of files) {
    const nameBytes = enc.encode(name);
    const dataBytes = typeof content === 'string' ? enc.encode(content) : content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    chunks.push(lfh, dataBytes);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);
    central.push(cdh);

    offset += lfh.length + dataBytes.length;
  }

  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + cdSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  for (const c of central) { out.set(c, pos); pos += c.length; }
  out.set(eocd, pos);
  return out;
}

function colRef(idx) {
  let n = idx + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function sheetXml(rows, colWidths = []) {
  const colsXml = colWidths.length
    ? `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const body = rows.map((row, rIdx) => {
    const style = rIdx === 0 ? ' s="1"' : '';
    const cells = row.map((raw, cIdx) => {
      const ref = `${colRef(cIdx)}${rIdx + 1}`;
      const val = escapeSpreadsheetCell(raw);
      if (typeof val === 'number' && Number.isFinite(val)) {
        return `<c r="${ref}"${style}><v>${val}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + colsXml
    + `<sheetData>${body}</sheetData>`
    + `</worksheet>`;
}

export function buildXlsxBytes(state, meta = {}) {
  const stats = computeStats(state, Number(meta.rangeDays) || 30);
  const userName = state.profile?.name || meta.userName || 'DAYVOLT User';
  const exportedAt = new Date().toISOString();

  // 1. User Summary
  const summaryRows = [
    ['Field', 'Value'],
    ['Name', userName],
    ['Bio / Motto', state.profile?.bio || ''],
    ['Exported At (UTC)', exportedAt],
    ['Report Window', `${stats.startRange} to ${stats.today} (${stats.rangeDays} days)`],
    ['Level', stats.level],
    ['Total XP (self-reported)', stats.totalXP],
    ['Total Completed Wins', stats.totalWins],
    ['Total Minutes Logged', stats.totalMinutes],
    ['Current Streak (days)', stats.curStreak],
    ['Best Streak (days)', stats.bestStreak],
    ['Active Days in Window', `${stats.activeInRange} / ${stats.rangeDays}`],
    ['Active Goals', (state.goals || []).length],
    ['Saved Notes', (state.notes || []).length],
    ['Data Notice', 'Activity records are self-reported unless independently verified.'],
  ];

  // 2. Daily Tasks & Completion History
  const historyRows = [['Date', 'Task Title', 'Category', 'Minutes', 'XP Awarded', 'Source']];
  for (const d of stats.dates.slice().reverse()) {
    for (const l of Object.values(state.done[d] || {})) {
      historyRows.push([
        d,
        l.title || '',
        catName(state, l.category),
        Number(l.minutes) || 0,
        20,
        l.source || 'manual',
      ]);
    }
  }

  // 3. Habits & Routines
  const habitRows = [['Title', 'Category', 'Type', 'Schedule', 'Start Date', 'Time', 'Default Minutes']];
  for (const t of (state.tasks || [])) {
    habitRows.push([
      t.title || '',
      catName(state, t.category),
      t.repeat ? 'Recurring Habit' : 'One-Time Task',
      repeatLabel(t),
      t.start || '',
      t.time || 'Any time',
      Number(t.minutes) || 0,
    ]);
  }

  // 4. Goals & Milestones
  const goalRows = [['Goal Title', 'Category', 'Tracking Mode', 'Current', 'Target', 'Unit', 'Completion %', 'Deadline', 'Description']];
  for (const g of (state.goals || [])) {
    const pct = g.target > 0 ? Math.min(100, Math.round(((Number(g.current) || 0) / g.target) * 100)) : 0;
    goalRows.push([
      g.title || '',
      catName(state, g.category),
      g.mode || 'manual',
      Number(g.current) || 0,
      Number(g.target) || 0,
      g.mode === 'minutes' ? 'minutes' : g.mode === 'wins' ? 'wins' : (g.unit || ''),
      pct,
      g.deadline || '',
      g.description || '',
    ]);
  }

  // 5. Focus Sessions
  const focusRows = [['Date', 'Session Label', 'Category', 'Minutes']];
  for (const fs of (state.focusSessions || [])) {
    focusRows.push([fs.date || '', fs.label || 'Focus session', catName(state, fs.category), Number(fs.minutes) || 0]);
  }
  if (focusRows.length === 1) {
    focusRows.push(['', 'No standalone focus sessions logged yet', '', 0]);
  }

  // 6. XP & Level History
  const xpRows = [['Date', 'Wins Logged', 'Daily XP', 'Cumulative XP', 'Level']];
  let cum = 0;
  for (const d of stats.dates) {
    const cnt = Object.keys(state.done[d] || {}).length;
    const dxp = cnt * 20;
    cum += dxp;
    xpRows.push([d, cnt, dxp, cum, 1 + Math.floor(cum / 200)]);
  }

  // 7. Weekly & Monthly Progress
  const wmRows = [['Period', 'Active Days', 'Wins Logged', 'Minutes Logged', 'XP Earned']];
  const byMonth = new Map();
  for (const d of stats.dates) {
    const m = d.slice(0, 7);
    const cur = byMonth.get(m) || { days: 0, wins: 0, mins: 0 };
    const vals = Object.values(state.done[d] || {});
    cur.days += 1;
    cur.wins += vals.length;
    cur.mins += vals.reduce((a, l) => a + (Number(l.minutes) || 0), 0);
    byMonth.set(m, cur);
  }
  for (const [m, v] of [...byMonth.entries()].sort()) {
    wmRows.push([`Month ${m}`, v.days, v.wins, v.mins, v.wins * 20]);
  }
  if (wmRows.length === 1) wmRows.push(['No activity recorded yet', 0, 0, 0, 0]);

  // 8. Personal Notes
  const noteRows = [['Date', 'Category', 'Title', 'Body']];
  for (const n of (state.notes || [])) {
    noteRows.push([n.date || '', catName(state, n.category), n.title || '', n.body || '']);
  }

  const sheets = [
    { name: 'User Summary', rows: summaryRows, widths: [28, 48] },
    { name: 'Daily Tasks & History', rows: historyRows, widths: [14, 34, 16, 12, 14, 14] },
    { name: 'Habits & Routines', rows: habitRows, widths: [32, 16, 18, 18, 14, 12, 16] },
    { name: 'Goals & Milestones', rows: goalRows, widths: [30, 16, 14, 10, 10, 12, 14, 14, 36] },
    { name: 'Focus Sessions', rows: focusRows, widths: [14, 32, 16, 12] },
    { name: 'XP & Level History', rows: xpRows, widths: [14, 14, 12, 16, 10] },
    { name: 'Weekly & Monthly Progress', rows: wmRows, widths: [18, 14, 14, 16, 14] },
    { name: 'Personal Notes', rows: noteRows, widths: [14, 16, 30, 60] },
  ];

  const files = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
        + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
        + `<Default Extension="xml" ContentType="application/xml"/>`
        + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
        + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
        + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
        + `</Types>`,
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
        + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
        + `</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
        + `<sheets>${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>`
        + `</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
        + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
        + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
        + `</Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
        + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
        + `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFC8FA68"/><name val="Calibri"/></font></fonts>`
        + `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF19191F"/></patternFill></fill></fills>`
        + `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>`
        + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
        + `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>`
        + `</styleSheet>`,
    },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: sheetXml(s.rows, s.widths),
    })),
  ];

  return buildZip(files);
}

// ── Branded pure-JS PDF 1.4 Report Generator ──────────────────────────────────
export function buildPdfBytes(state, meta = {}) {
  const stats = computeStats(state, Number(meta.rangeDays) || 30);
  const userName = state.profile?.name || meta.userName || 'DAYVOLT User';
  const W = 595, H = 842; // A4 pt
  const pages = [];
  let cmds = [];

  const pushPage = () => { pages.push(cmds.join('\n')); cmds = []; };
  const rgb = (hex) => {
    const h = hex.replace('#', '');
    return `${(parseInt(h.slice(0, 2), 16) / 255).toFixed(3)} ${(parseInt(h.slice(2, 4), 16) / 255).toFixed(3)} ${(parseInt(h.slice(4, 6), 16) / 255).toFixed(3)}`;
  };
  const rect = (x, y, w, h, fillHex, strokeHex = null) => {
    cmds.push(`q ${rgb(fillHex)} rg ${x} ${H - y - h} ${w} ${h} re ${strokeHex ? `${rgb(strokeHex)} RG 0.8 w B` : 'f'} Q`);
  };
  const text = (x, y, str, size = 10, colorHex = '#19191f', bold = false) => {
    const f = bold ? 'F2' : 'F1';
    cmds.push(`BT /${f} ${size} Tf ${rgb(colorHex)} rg 1 0 0 1 ${x} ${H - y} Tm (${pdfAscii(str)}) Tj ET`);
  };

  // Page 1: Branded dark header banner
  rect(0, 0, W, 118, '#141419');
  rect(0, 114, W, 4, '#c8fa68');
  text(40, 44, 'DAYVOLT.', 26, '#c8fa68', true);
  text(40, 62, 'PERSONAL GROWTH OS  |  PROGRESS REPORT', 8.5, '#b7a3ff', true);
  text(40, 88, userName, 17, '#f7f6fb', true);
  text(40, 104, `Date range: ${stats.startRange} to ${stats.today} (${stats.rangeDays} days)`, 9.5, '#a1a0ad');
  text(W - 180, 44, `LEVEL ${stats.level}`, 12, '#c8fa68', true);
  text(W - 180, 60, `${stats.totalXP} TOTAL XP`, 10, '#f7f6fb', false);

  // KPI cards
  let y = 142;
  text(40, y, 'PROGRESS SNAPSHOT', 9, '#5e5d6b', true);
  y += 14;
  const kpis = [
    ['TOTAL WINS', String(stats.totalWins), 'Completed actions', '#c8fa68'],
    ['ACTIVE DAYS', `${stats.activeInRange}/${stats.rangeDays}`, 'In report window', '#b7a3ff'],
    ['DAY STREAK', `${stats.curStreak}d`, `Best: ${stats.bestStreak}d`, '#ffc391'],
    ['TIME LOGGED', `${Math.floor(stats.totalMinutes / 60)}h ${stats.totalMinutes % 60}m`, 'All recorded effort', '#8dcaff'],
  ];
  const cw = (W - 80 - 27) / 4;
  kpis.forEach(([label, val, sub, accent], i) => {
    const cx = 40 + i * (cw + 9);
    rect(cx, y, cw, 68, '#19191f', '#303037');
    rect(cx, y, cw, 3, accent);
    text(cx + 12, y + 20, label, 7.5, '#a1a0ad', true);
    text(cx + 12, y + 43, val, 18, '#f7f6fb', true);
    text(cx + 12, y + 58, sub, 7.5, '#a1a0ad');
  });

  // 14-day bar chart
  y += 94;
  text(40, y, '14-DAY ACTIVITY TREND', 9, '#5e5d6b', true);
  y += 10;
  rect(40, y, W - 80, 128, '#19191f', '#303037');
  const chartDates = Array.from({ length: 14 }, (_, i) => shiftDate(stats.today, i - 13));
  const counts = chartDates.map((d) => Object.keys(state.done?.[d] || {}).length);
  const maxC = Math.max(1, ...counts);
  const slotW = (W - 120) / 14;
  chartDates.forEach((d, i) => {
    const c = counts[i];
    const barH = Math.max(3, Math.round((c / maxC) * 76));
    const bx = 60 + i * slotW + 5;
    const by = y + 96 - barH;
    rect(bx, by, Math.max(8, slotW - 12), barH, c ? '#c8fa68' : '#303037');
    if (c > 0) text(bx + 2, by - 4, String(c), 7.5, '#f7f6fb', true);
    text(bx, y + 112, d.slice(8), 7, '#a1a0ad');
  });

  // 28-day consistency heatmap
  y += 152;
  text(40, y, '28-DAY CONSISTENCY HEATMAP', 9, '#5e5d6b', true);
  y += 10;
  rect(40, y, W - 80, 68, '#19191f', '#303037');
  for (let i = 0; i < 28; i++) {
    const d = shiftDate(stats.today, i - 27);
    const c = Object.keys(state.done?.[d] || {}).length;
    const col = i % 14;
    const row = Math.floor(i / 14);
    const hx = 56 + col * 34.5;
    const hy = y + 13 + row * 23;
    const fill = c === 0 ? '#303037' : c === 1 ? '#5e7a2b' : c === 2 ? '#8eb83d' : '#c8fa68';
    rect(hx, hy, 26, 18, fill);
    text(hx + 7, hy + 12, d.slice(8), 7.5, c >= 2 ? '#141419' : '#f7f6fb', true);
  }

  // Goal completion bars
  y += 94;
  text(40, y, 'GOALS & MILESTONES', 9, '#5e5d6b', true);
  y += 14;
  const goals = (state.goals || []).slice(0, 6);
  if (!goals.length) {
    rect(40, y, W - 80, 40, '#f4f3f7', '#d8d6e0');
    text(54, y + 24, 'No active goals recorded yet.', 9.5, '#5e5d6b');
    y += 52;
  } else {
    for (const g of goals) {
      if (y > H - 120) {
        pushPage();
        y = 54;
        text(40, y, 'GOALS & MILESTONES (CONTINUED)', 9, '#5e5d6b', true);
        y += 14;
      }
      const cur = Number(g.current) || 0;
      const pct = Math.min(100, Math.round((cur / g.target) * 100));
      text(40, y + 10, g.title.slice(0, 55), 10, '#19191f', true);
      text(W - 140, y + 10, `${cur}/${g.target} ${g.unit || ''} (${pct}%)`, 8.5, '#5e5d6b', true);
      rect(40, y + 16, W - 80, 8, '#e3e1ea');
      if (pct > 0) rect(40, y + 16, Math.round(((W - 80) * pct) / 100), 8, '#6e4fd6');
      y += 34;
    }
  }

  // Achievements
  if (y > H - 150) {
    pushPage();
    y = 54;
  } else {
    y += 14;
  }
  text(40, y, 'ACHIEVEMENTS & MILESTONES', 9, '#5e5d6b', true);
  y += 12;
  if (!stats.achievements.length) {
    text(40, y + 12, 'Complete quests and build streaks to unlock DAYVOLT achievements.', 9.5, '#5e5d6b');
  } else {
    for (const ach of stats.achievements) {
      rect(40, y, W - 80, 24, '#242038');
      rect(40, y, 4, 24, '#c8fa68');
      text(52, y + 15, ach, 9.5, '#f7f6fb', false);
      y += 30;
    }
  }

  pushPage();

  // Add footer to every page
  const totalPages = pages.length;
  const finalPages = pages.map((body, idx) => {
    const fy = H - 24;
    const footer = [
      `q ${rgb('#d8d6e0')} RG 0.6 w 40 ${H - (H - 36)} m ${W - 40} ${H - (H - 36)} l S Q`,
      `BT /F1 7.5 Tf ${rgb('#777681')} rg 1 0 0 1 40 ${H - fy} Tm (${pdfAscii('DAYVOLT Progress Report  |  Activity records are self-reported unless independently verified.')}) Tj ET`,
      `BT /F1 7.5 Tf ${rgb('#777681')} rg 1 0 0 1 ${W - 88} ${H - fy} Tm (Page ${idx + 1} of ${totalPages}) Tj ET`,
    ].join('\n');
    return body + '\n' + footer;
  });

  // Assemble PDF objects
  const objects = [];
  const addObj = (content) => { objects.push(content); return objects.length; };
  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj('');   // placeholder 2
  const fontRegId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds = [];
  for (const stream of finalPages) {
    const streamBytes = enc.encode(stream);
    const contentId = addObj(`<< /Length ${streamBytes.length} >>\nstream\n${stream}\nendstream`);
    const pId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] `
      + `/Resources << /Font << /F1 ${fontRegId} 0 R /F2 ${fontBoldId} 0 R >> >> `
      + `/Contents ${contentId} 0 R >>`
    );
    pageIds.push(pId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(enc.encode(pdf).length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = enc.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return enc.encode(pdf);
}

export function triggerDownload(data, filename, mimeType) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
