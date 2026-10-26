const fs = require('fs');
const path = require('path');

const SESSION = process.env.AC_SESSION_ID;
const STORY = process.argv[2] || '7c786ba9-1a37-4051-9f77-85680f2ce13c';
const TPL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'templates', 'visual-bar.json'), 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));

async function post(label, body) {
  const res = await fetch(`http://192.168.2.236:8080/bq_self/ds/story/insert/${STORY}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      Cookie: 'SHAREJSESSIONID=' + SESSION,
    },
    body: JSON.stringify(body),
  });
  const t = await res.text();
  let brief;
  try {
    const j = JSON.parse(t);
    brief = j.result !== undefined ? `${j.result} ${j.detail || ''} | data=${JSON.stringify(j.data).slice(0, 400)}` : `${j.code} ${(j.message || '').slice(0, 80)}`;
  } catch { brief = t.slice(0, 200); }
  console.log(label.padEnd(40), res.status, '|', brief);
  return t;
}

(async () => {
  const dv = clone(TPL.dataview);
  dv.name = '插入测试-营业收入';
  dv.uid = null;
  dv.parentId = null;
  dv.chartType = 'bar';

  const model = clone(TPL.dataviewDsModel);

  await post('I1 [{dataview,dataviewDsModel}]', [{ dataview: dv, dataviewDsModel: model, dataviewSubUid: null }]);
  await post('I2 仅 dataview', [dv]);
  process.exit(0);
})();
