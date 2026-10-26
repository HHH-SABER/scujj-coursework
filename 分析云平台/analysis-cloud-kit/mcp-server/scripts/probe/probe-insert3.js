const { ACClient } = require('../src/client');

const SESSION = process.env.AC_SESSION_ID;
const TARGET = 'c465b718-e7e7-48f1-8b37-2bebda080558';
const SRC_VIZ = '12dce045-dbaa-40b8-bd04-ac6b316ccf12';

async function insertClone() {
  const res = await fetch(`http://192.168.2.236:8080/bq_self/ds/story/insert/${TARGET}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Cookie: 'SHAREJSESSIONID=' + SESSION },
    body: JSON.stringify([{ dataviewSubUid: SRC_VIZ, type: 'datavizComponent', cancel: false }]),
  });
  const j = await res.json();
  return j.data.dataview[0];
}

(async () => {
  const c = new ACClient();

  console.log('1) 先看插入是否已落库');
  let m = await c.storyGet(TARGET);
  console.log('   当前图表数:', (m.dashboardObjs[0].dataviewObjs || []).length);

  console.log('2) 再插入一个克隆，拿到完整对象');
  const v = await insertClone();
  console.log('   克隆 uid:', v.uid, '| name:', v.dataview.name, '| keys:', Object.keys(v).join(','));
  console.log('   measure:', v.dataview.measure.measureItems.map(x => x.fieldCode).join(','));

  console.log('3) 改度量 yysr -> jlr，用完整对象 save');
  v.dataview.measure.measureItems = v.dataview.measure.measureItems.map((x) => ({
    ...x, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1',
  }));
  v.dataview.name = '净利润对比（双公司）';

  m = await c.storyGet(TARGET);
  m.dashboardObjs[0].dataviewObjs = [v];
  m.delDataviewUids = [];
  try {
    await c.storySave(m);
    console.log('   save OK');
  } catch (e) {
    console.log('   save FAIL:', e.message);
  }

  console.log('4) 回读验证');
  const m2 = await c.storyGet(TARGET);
  (m2.dashboardObjs[0].dataviewObjs || []).forEach((x) => {
    console.log('   -', x.dataview.name, '| measure:', x.dataview.measure.measureItems.map(y => y.fieldCode).join(','));
  });
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
