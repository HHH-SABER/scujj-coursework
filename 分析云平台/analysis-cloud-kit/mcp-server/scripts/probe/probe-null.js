const fs = require('fs');
const path = require('path');

const full = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', '.probe', 'out', 'real-save-full.json'), 'utf8'));
const SESSION = process.env.AC_SESSION_ID;
const clone = (o) => JSON.parse(JSON.stringify(o));

async function post(label, mutate) {
  const p = JSON.parse(full.postData);
  mutate(p);
  const res = await fetch('http://192.168.2.236:8080/bq_self/ds/story/save', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Cookie: 'SHAREJSESSIONID=' + SESSION, Referer: full.headers.Referer },
    body: JSON.stringify(p),
  });
  const t = await res.text();
  let info;
  try { const j = JSON.parse(t); info = j.result !== undefined ? `${j.result} ${j.detail || ''}` : `${j.code} ${j.message || ''}`; } catch { info = t.slice(0, 100); }
  console.log(label.padEnd(48), info);
}

function dup(p, patch) {
  const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
  v.dataview.name = '新图';
  Object.assign(v, patch || {});
  p.dashboardObjs[0].dataviewObjs.push(v);
}

(async () => {
  await post('X1 复制 + createTime=null', (p) => dup(p, {}) || null);
  await post('X1b 复制 并清 createTime', (p) => {
    const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
    v.uid = require('crypto').randomUUID();
    v.dataview.uid = v.uid;
    v.dataview.vizIndex = v.uid;
    v.location.anaObjUid = v.uid;
    v.dataview.createTime = null;
    v.dataview.modifiedTime = null;
    v.dataview.name = 'X1b';
    p.dashboardObjs[0].dataviewObjs.push(v);
  });
  await post('X2 复制 uid=null', (p) => {
    const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
    v.uid = null;
    v.dataview.uid = null;
    v.dataview.vizIndex = null;
    v.location.anaObjUid = null;
    v.dataview.createTime = null;
    v.dataview.modifiedTime = null;
    v.dataview.name = 'X2';
    p.dashboardObjs[0].dataviewObjs.push(v);
  });
  process.exit(0);
})();
