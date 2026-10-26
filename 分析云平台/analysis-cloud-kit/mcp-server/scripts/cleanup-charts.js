const { ACClient } = require('../src/client');
const TARGET = 'c465b718-e7e7-48f1-8b37-2bebda080558';

(async () => {
  const c = new ACClient();
  const m = await c.storyGet(TARGET);
  const uids = (m.dashboardObjs[0].dataviewObjs || []).map((v) => v.uid);
  console.log('待删除:', uids.length);

  m.dashboardObjs[0].dataviewObjs = [];
  m.delDataviewUids = uids;
  m.delNoDataviewUids = [];
  try {
    await c.storySave(m);
    console.log('save(del) OK');
  } catch (e) {
    console.log('save(del) FAIL', e.message);
  }

  const m2 = await c.storyGet(TARGET);
  console.log('剩余图表:', (m2.dashboardObjs[0].dataviewObjs || []).length);
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
