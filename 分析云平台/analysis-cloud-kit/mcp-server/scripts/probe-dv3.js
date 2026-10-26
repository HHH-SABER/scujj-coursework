const { ACClient } = require('../src/client');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';
const clone = (o) => JSON.parse(JSON.stringify(o));

(async () => {
  const c = new ACClient();
  const m = await c.storyGet(STORY);
  const v = m.dashboardObjs[0].dataviewObjs[0];
  console.log('before:', v.dataview.name, '|', v.dataview.measure.measureItems.map((x) => x.fieldCode).join(','));

  const visual = clone(v);
  visual.name = '净利润对比（双公司）';
  visual.dataview.name = '净利润对比（双公司）';
  visual.dataview.measure.measureItems = visual.dataview.measure.measureItems.map((x) => ({
    ...x, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1',
  }));

  const body = {
    uid: v.dataview.parentId,          // 分组 id
    name: visual.dataview.name,
    dataviewDsModel: v.dataviewDsModel,
    dataviewObjs: [visual],
    index: 0,
    storyUid: STORY,
  };

  const r = await c.raw('POST', `/bq_self/dashboard/dataview/save/${STORY}`, { body, headers: { 'Content-Type': 'application/json' } });
  console.log('save result:', r.result, r.detail || '');
  console.log('resp:', JSON.stringify(r.data || {}).slice(0, 200));

  const m2 = await c.storyGet(STORY);
  const list = m2.dashboardObjs[0].dataviewObjs || [];
  console.log('\n图表数:', list.length);
  list.forEach((x) => console.log(' -', x.name, '|', x.dataview.name, '|', x.dataview.measure.measureItems.map((y) => y.fieldCode).join(',')));
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); console.log('raw:', String(e.raw || '').slice(0, 300)); process.exit(1); });
