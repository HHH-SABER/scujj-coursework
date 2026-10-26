const { ACClient } = require('../src/client');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';
const clone = (o) => JSON.parse(JSON.stringify(o));

async function attempt(c, label, build) {
  const m = await c.storyGet(STORY);
  const v = m.dashboardObjs[0].dataviewObjs[0];
  const dv = clone(v.dataview);
  dv.measure.measureItems = dv.measure.measureItems.map((x) => ({ ...x, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1' }));
  dv.name = '净利润对比（双公司）';
  const visual = clone(v);
  visual.dataview = dv;

  const body = build({ dv, visual, v, m });
  try {
    const r = await c.raw('POST', `/bq_self/dashboard/dataview/save/${STORY}`, { body, headers: { 'Content-Type': 'application/json' } });
    console.log('OK   ', label, '| result', r.result, '| keys', Object.keys(body).join(','));
    return true;
  } catch (e) {
    console.log('FAIL ', label, '|', e.message);
    return false;
  }
}

(async () => {
  const c = new ACClient();
  await attempt(c, 'A 顶层 name', ({ dv, visual }) => ({
    uid: dv.uid, name: dv.name, dataviewDsModel: undefined, dataviewObjs: [visual], index: 0, storyUid: STORY,
  }));
  await attempt(c, 'B 顶层 name + model', ({ dv, visual, v }) => ({
    uid: dv.uid, name: dv.name, dataviewDsModel: v.dataviewDsModel, dataviewObjs: [visual], index: 0, storyUid: STORY,
  }));
  await attempt(c, 'C visual 顶层加 name', ({ dv, visual, v }) => ({
    uid: dv.uid, name: dv.name, dataviewDsModel: v.dataviewDsModel,
    dataviewObjs: [{ ...visual, name: dv.name }], index: 0, storyUid: STORY,
  }));
  await attempt(c, 'D uid=parentId', ({ dv, visual, v }) => ({
    uid: dv.parentId, name: dv.name, dataviewDsModel: v.dataviewDsModel, dataviewObjs: [visual], index: 0, storyUid: STORY,
  }));

  const m2 = await c.storyGet(STORY);
  console.log('\n当前 measure:', m2.dashboardObjs[0].dataviewObjs[0].dataview.measure.measureItems.map((x) => x.fieldCode).join(','));
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
