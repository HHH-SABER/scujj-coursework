const { ACClient } = require('../src/client');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';

(async () => {
  const c = new ACClient();
  const m = await c.storyGet(STORY);
  const v = m.dashboardObjs[0].dataviewObjs[0];
  console.log('改前 measure:', v.dataview.measure.measureItems.map((x) => x.fieldCode).join(','));

  const dv = JSON.parse(JSON.stringify(v.dataview));
  dv.measure.measureItems = dv.measure.measureItems.map((x) => ({
    ...x, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1',
  }));
  dv.name = '净利润对比（双公司）';

  const visual = JSON.parse(JSON.stringify(v));
  visual.dataview = dv;

  const body = {
    uid: dv.uid,
    dataviewDsModel: v.dataviewDsModel,
    dataviewObjs: [visual],
    index: 0,
    name: dv.name,
    storyUid: STORY,
  };

  try {
    const r = await c.raw('POST', `/bq_self/dashboard/dataview/save/${STORY}`, {
      body,
      headers: { 'Content-Type': 'application/json' },
    });
    console.log('save result:', r.result, r.detail || '');
    console.log('resp data:', JSON.stringify(r.data || {}).slice(0, 300));
  } catch (e) {
    console.log('save FAIL:', e.message);
    console.log('raw:', String(e.raw || '').slice(0, 400));
    process.exit(0);
  }

  const m2 = await c.storyGet(STORY);
  const v2 = m2.dashboardObjs[0].dataviewObjs[0];
  console.log('改后 measure:', v2.dataview.measure.measureItems.map((x) => x.fieldCode).join(','));
  console.log('改后 name   :', v2.dataview.name);
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
