const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const full = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', '.probe', 'out', 'real-save-full.json'), 'utf8'));
const SESSION = process.env.AC_SESSION_ID;
const clone = (o) => JSON.parse(JSON.stringify(o));

async function post(label, mutate) {
  const payload = JSON.parse(full.postData);
  if (mutate) mutate(payload);
  const res = await fetch('http://192.168.2.236:8080/bq_self/ds/story/save', {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      Cookie: 'SHAREJSESSIONID=' + SESSION,
      Referer: full.headers.Referer,
    },
    body: JSON.stringify(payload),
  });
  const t = await res.text();
  let info;
  try { const j = JSON.parse(t); info = j.result !== undefined ? `${j.result} ${j.detail || ''}` : `${j.code} ${j.message || ''}`; } catch { info = t.slice(0, 100); }
  console.log(label.padEnd(46), info);
  return t;
}

(async () => {
  await post('R4 只改名（单图表）', (p) => { p.dashboardObjs[0].dataviewObjs[0].dataview.name = '改名测试'; });

  await post('R5 复制一份（parentId 相同）', (p) => {
    const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
    const id = crypto.randomUUID();
    v.uid = id; v.dataview.uid = id; v.dataview.vizIndex = id;
    v.location.anaObjUid = id;
    v.dataview.name = '副本图表';
    p.dashboardObjs[0].dataviewObjs.push(v);
  });

  await post('R6 复制一份（parentId 全新）', (p) => {
    const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
    const id = crypto.randomUUID();
    v.uid = id; v.dataview.uid = id; v.dataview.vizIndex = id;
    v.location.anaObjUid = id;
    v.dataview.parentId = crypto.randomUUID();
    v.dataview.name = '副本图表2';
    p.dashboardObjs[0].dataviewObjs.push(v);
  });

  await post('R7 复制并改度量 jlr', (p) => {
    const v = clone(p.dashboardObjs[0].dataviewObjs[0]);
    const id = crypto.randomUUID();
    v.uid = id; v.dataview.uid = id; v.dataview.vizIndex = id;
    v.location.anaObjUid = id;
    v.dataview.name = '净利润对比';
    v.dataview.measure.measureItems = [{ ...v.dataview.measure.measureItems[0], fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1' }];
    p.dashboardObjs[0].dataviewObjs.push(v);
  });
  process.exit(0);
})();
