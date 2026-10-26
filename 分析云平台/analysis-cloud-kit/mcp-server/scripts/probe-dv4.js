const { ACClient } = require('../src/client');
const { cloneChart, clearCharts, renameChart } = require('../src/charts');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';
const SRC_VIZ = '12dce045-dbaa-40b8-bd04-ac6b316ccf12';
const clone = (o) => JSON.parse(JSON.stringify(o));

async function reset(c) {
  await clearCharts(c, STORY);
  const v = await cloneChart(c, STORY, SRC_VIZ);
  await renameChart(c, STORY, v.uid, '营业收入对比（双公司）');
  return (await c.storyGet(STORY)).dashboardObjs[0].dataviewObjs[0];
}

async function state(c) {
  const m = await c.storyGet(STORY);
  const v = (m.dashboardObjs[0].dataviewObjs || [])[0];
  if (!v) return '(none)';
  const dv = v.dataview || {};
  return `name=${dv.name} | measure=${dv.measure ? dv.measure.measureItems.map(x => x.fieldCode).join(',') : 'NULL'} | chartType=${dv.chartType}`;
}

(async () => {
  const c = new ACClient();

  // 变体 A：把 dataview 的键摊平到 item 顶层
  let v = await reset(c);
  console.log('baseline:', await state(c));
  const dv = clone(v.dataview);
  dv.measure.measureItems = dv.measure.measureItems.map((x) => ({ ...x, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1' }));
  dv.name = '净利润对比（双公司）';
  const flat = { ...clone(v), ...clone(dv), name: dv.name };
  delete flat.dataview;
  let body = { uid: v.dataview.parentId, name: dv.name, dataviewDsModel: v.dataviewDsModel, dataviewObjs: [flat], index: 0, storyUid: STORY };
  try {
    const r = await c.raw('POST', `/bq_self/dashboard/dataview/save/${STORY}`, { body, headers: { 'Content-Type': 'application/json' } });
    console.log('A save:', r.result, r.detail || '');
  } catch (e) { console.log('A FAIL:', e.message); }
  console.log('A result:', await state(c));

  // 变体 B：保留 dataview 对象，但同时摊平键
  v = await reset(c);
  const dv2 = clone(v.dataview);
  dv2.measure.measureItems = dv2.measure.measureItems.map((x) => ({ ...x, fieldCode: 'mll', showName: '毛利率', alias: 'mll_1', aggType: 'AVG' }));
  dv2.name = '毛利率对比（双公司）';
  const item = { ...clone(v), ...clone(dv2), name: dv2.name, dataview: dv2 };
  body = { uid: v.dataview.parentId, name: dv2.name, dataviewDsModel: v.dataviewDsModel, dataviewObjs: [item], index: 0, storyUid: STORY };
  try {
    const r = await c.raw('POST', `/bq_self/dashboard/dataview/save/${STORY}`, { body, headers: { 'Content-Type': 'application/json' } });
    console.log('B save:', r.result, r.detail || '');
  } catch (e) { console.log('B FAIL:', e.message); }
  console.log('B result:', await state(c));
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
