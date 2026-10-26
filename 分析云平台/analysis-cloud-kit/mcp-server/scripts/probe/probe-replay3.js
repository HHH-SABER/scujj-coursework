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
  try { const j = JSON.parse(t); info = j.result !== undefined ? `${j.result} ${j.detail || ''}` : `${j.code} ${j.message || ''}`; } catch { info = t.slice(0, 100); }
  console.log(label.padEnd(50), info);
}

function mk(p, fn) {
  const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
  const id = crypto.randomUUID();
  v.uid = id; v.dataview.uid = id; v.dataview.vizIndex = id; v.location.anaObjUid = id;
  v.dataview.name = '新图';
  if (fn) fn(v, p);
  p.dashboardObjs[0].dataviewObjs.push(v);
}

(async () => {
  await post('R8 新图 parentId=页面uid', (p) => mk(p, (v) => { v.dataview.parentId = p.dashboardObjs[0].uid; }));
  await post('R9 新图 parentId=故事板uid', (p) => mk(p, (v) => { v.dataview.parentId = p.uid; }));
  await post('R10 新图 清空运行时字段', (p) => mk(p, (v) => {
    for (const k of ['transferedData', 'excVizResult', 'curExcVizRequest', 'remember', 'filterValues', 'filterData', 'dimExt', 'dimMesNames', 'vizOptions']) v.dataview[k] = null;
  }));
  await post('R11 新图 parentId=页面uid + 清运行时', (p) => mk(p, (v) => {
    v.dataview.parentId = p.dashboardObjs[0].uid;
    for (const k of ['transferedData', 'excVizResult', 'curExcVizRequest', 'remember', 'filterValues', 'filterData', 'dimExt', 'dimMesNames', 'vizOptions']) v.dataview[k] = null;
  }));
  await post('R12 新图 parentId=存量图表parentId + 清运行时', (p) => mk(p, (v) => {
    for (const k of ['transferedData', 'excVizResult', 'curExcVizRequest', 'remember', 'filterValues', 'filterData', 'dimExt', 'dimMesNames', 'vizOptions']) v.dataview[k] = null;
  }));
  process.exit(0);
})();
