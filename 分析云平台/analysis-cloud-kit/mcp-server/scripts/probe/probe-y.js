const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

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
  try { const j = JSON.parse(t); info = `${j.result} ${j.detail || ''}`; } catch { info = t.slice(0, 80); }
  console.log(label.padEnd(52), info);
}

function mk(p, fn) {
  const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
  v.dataview.name = 'Y';
  fn(v, p);
  p.dashboardObjs[0].dataviewObjs.push(v);
}

(async () => {
  await post('Y1 删除uid相关键（undefined）', (p) => mk(p, (v) => {
    delete v.uid; delete v.dataview.uid; delete v.dataview.vizIndex; delete v.location.anaObjUid;
    v.dataview.createTime = null; v.dataview.modifiedTime = null;
  }));
  await post('Y2 uid=null 且 parentId=null', (p) => mk(p, (v) => {
    v.uid = null; v.dataview.uid = null; v.dataview.vizIndex = null; v.location.anaObjUid = null;
    v.dataview.parentId = null; v.dataview.createTime = null;
  }));
  await post('Y3 新uid + parentId=null + createTime=null', (p) => mk(p, (v) => {
    const id = crypto.randomUUID();
    v.uid = id; v.dataview.uid = id; v.dataview.vizIndex = id; v.location.anaObjUid = id;
    v.dataview.parentId = null; v.dataview.createTime = null; v.dataview.modifiedTime = null;
  }));
  await post('Y4 新uid + 去掉compStyle', (p) => mk(p, (v) => {
    const id = crypto.randomUUID();
    v.uid = id; v.dataview.uid = id; v.dataview.vizIndex = id; v.location.anaObjUid = id;
    delete v.compStyle;
  }));
  process.exit(0);
})();
