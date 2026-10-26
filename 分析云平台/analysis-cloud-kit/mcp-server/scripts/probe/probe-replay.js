const fs = require('fs');
const path = require('path');

const full = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', '.probe', 'out', 'real-save-full.json'), 'utf8'));
const SESSION = process.env.AC_SESSION_ID;
const BASE = 'http://192.168.2.236:8080';

async function replay(label, overrides = {}) {
  const url = BASE + '/bq_self/ds/story/save';
  const headers = {
    'Content-Type': 'text/plain;charset=UTF-8',
    'X-Requested-With': 'XMLHttpRequest',
    Accept: 'application/json, text/plain, */*',
    Cookie: 'SHAREJSESSIONID=' + SESSION,
    Referer: full.headers.Referer,
    ...overrides,
  };
  const res = await fetch(url, { method: 'POST', headers, body: full.postData });
  const t = await res.text();
  let code = null;
  try { const j = JSON.parse(t); code = j.result !== undefined ? j.result + ' / ' + j.detail : j.code + ' / ' + (j.message || '').slice(0, 60); } catch { code = t.slice(0, 120); }
  console.log(label.padEnd(42), res.status, '|', code);
}

(async () => {
  await replay('R1 逐字重放（含 Referer）');
  await replay('R2 去掉 Referer', { Referer: undefined });
  await replay('R3 Content-Type=application/json', { 'Content-Type': 'application/json' });
  process.exit(0);
})();
