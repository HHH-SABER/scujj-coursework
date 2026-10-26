const fs = require('fs');
const path = require('path');
const { ACClient } = require('../src/client');

const STORY = '7c786ba9-1a37-4051-9f77-85680f2ce13c';

(async () => {
  const c = new ACClient();
  const m = await c.storyGet(STORY);
  const v = m.dashboardObjs[0].dataviewObjs[0];
  console.log('before measure:', v.dataview.measure.measureItems.map(x => x.fieldCode).join(','));
  console.log('before dims   :', v.dataview.dimension.dimensionItems.map(x => x.fieldCode).join(','));

  // 1) 改度量
  v.dataview.measure.measureItems = v.dataview.measure.measureItems.map((x) => ({
    ...x, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1',
  }));
  try {
    await c.storySave(m);
    console.log('UPDATE measure -> OK');
  } catch (e) {
    console.log('UPDATE measure -> FAIL', e.message);
    process.exit(0);
  }

  // 2) 加维度 gsmc
  const m2 = await c.storyGet(STORY);
  const v2 = m2.dashboardObjs[0].dataviewObjs[0];
  console.log('now measure:', v2.dataview.measure.measureItems.map(x => x.fieldCode).join(','));
  const dim = v2.dataview.dimension.dimensionItems[0];
  v2.dataview.dimension.dimensionItems = [
    { ...dim, fieldCode: 'bbrq_year', showName: '年度', orderBy: 0 },
    { ...dim, fieldCode: 'gsmc', showName: '公司', orderBy: 1, isFunc: false, dateType: 'NONE' },
  ];
  v2.dataview.name = '净利润对比（双公司）';
  try {
    await c.storySave(m2);
    console.log('UPDATE dims -> OK');
  } catch (e) {
    console.log('UPDATE dims -> FAIL', e.message);
  }
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
