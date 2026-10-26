const fs = require('fs');
const path = require('path');
const { ACClient } = require('../src/client');
const { uuid } = require('../src/story');

const REAL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', '.probe', 'out', 'real-save.json'), 'utf8'));
const STORY = '7c786ba9-1a37-4051-9f77-85680f2ce13c';
const clone = (o) => JSON.parse(JSON.stringify(o));

async function save(c, label, mutate) {
  const m = await c.storyGet(STORY);
  // 用真实载荷的形状重建（保留 scenarioVersionPk / uid / del* 等）
  const payload = clone(REAL);
  payload.uid = STORY;
  payload.buid = STORY;

  const srcPage = m.dashboardObjs[0];
  payload.dashboardObjs[0].uid = srcPage.uid;
  // 只保留服务端已有的页面数组内容，加上新图表
  const v = clone(REAL.dashboardObjs[0].dataviewObjs[0]);
  const id = uuid();
  v.uid = id;
  v.dataview.uid = id;
  v.dataview.parentId = clone(REAL).dashboardObjs[0].dataviewObjs[0].dataview.parentId;
  v.location = { width: 600, height: 320, x: 10, y: 720, zIndex: 50, anaObjUid: id };
  v.dataview.vizIndex = id;
  if (mutate) mutate(v);
  payload.dashboardObjs[0].dataviewObjs.push(v);
  try {
    await c.raw('POST', '/bq_self/ds/story/save', { body: payload });
    console.log('OK   ', label);
    return true;
  } catch (e) {
    console.log('FAIL ', label, '|', e.message);
    return false;
  }
}

(async () => {
  const c = new ACClient();
  await save(c, 'D1 完全复制真实图表', (v) => { v.dataview.name = 'D1 复制'; });
  await save(c, 'D2 改名称+位置', (v) => { v.dataview.name = 'D2 改名'; });
  await save(c, 'D3 改度量字段 jlr', (v) => {
    v.dataview.name = 'D3 净利润';
    const t = v.dataview.measure.measureItems[0];
    v.dataview.measure.measureItems = [{ ...t, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1' }];
  });
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message, e.raw || ''); process.exit(1); });
