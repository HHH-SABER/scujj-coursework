const { ACClient } = require('../src/client');
const { cloneChart, renameChart } = require('../src/charts');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';
const SRC_VIZ = '12dce045-dbaa-40b8-bd04-ac6b316ccf12';

(async () => {
  const c = new ACClient();
  let m = await c.storyGet(STORY);
  if ((m.dashboardObjs[0].dataviewObjs || []).length === 0) {
    const v = await cloneChart(c, STORY, SRC_VIZ);
    await renameChart(c, STORY, v.uid, '营业收入对比（双公司）');
    console.log('已恢复图表:', v.uid);
    m = await c.storyGet(STORY);
  }

  const v = m.dashboardObjs[0].dataviewObjs[0];
  console.log('visual.uid      :', v.uid);
  console.log('visual.name     :', v.name);
  console.log('dataview.uid    :', v.dataview.uid);
  console.log('dataview.parentId:', v.dataview.parentId);
  console.log('dataview.vizIndex:', v.dataview.vizIndex);
  console.log('location.anaObjUid:', v.location.anaObjUid);
  console.log('page.uid        :', m.dashboardObjs[0].uid);
  console.log('story.uid       :', m.uid);
  console.log('measure         :', v.dataview.measure.measureItems.map(x => x.fieldCode).join(','));
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
