const { ACClient } = require('../src/client');
const { uuid } = require('../src/story');
const fs = require('fs');
const path = require('path');

const TPL = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'templates', 'visual-bar.json'), 'utf8'));
const STORY = '7c786ba9-1a37-4051-9f77-85680f2ce13c'; // 副本

const clone = (o) => JSON.parse(JSON.stringify(o));

async function attempt(c, label, mutate) {
  const m = await c.storyGet(STORY);
  const page = m.dashboardObjs[0];
  const v = clone(TPL);
  const id = uuid();
  v.uid = id;
  v.location = { anaObjUid: id, zIndex: 99, x: 10, y: 700, width: 600, height: 320, isKeepRatio: false };
  v.dataview.uid = id;
  if (mutate) mutate(v, m, page);
  page.dataviewObjs.push(v);
  try {
    await c.storySave(m);
    console.log('OK   ', label);
    return true;
  } catch (e) {
    console.log('FAIL ', label, '|', e.message);
    return false;
  }
}

(async () => {
  const c = new ACClient();

  // T1: 完全照抄模板（仅换 uid/位置）
  const t1 = await attempt(c, 'T1 原样克隆模板', (v) => { v.dataview.name = 'T1'; });

  // T2: 只改 chartType
  const t2 = await attempt(c, 'T2 仅改 chartType=line', (v) => { v.dataview.name = 'T2'; v.dataview.chartType = 'line'; });

  // T3: 只加一个维度（gsmc）
  const t3 = await attempt(c, 'T3 维度加 gsmc', (v) => {
    v.dataview.name = 'T3';
    v.dataview.dimension.dimensionItems.push({ ...v.dataview.dimension.dimensionItems[0], fieldCode: 'gsmc', showName: '公司' });
  });

  // T4: 只替换 dimensionItems 为新数组
  const t4 = await attempt(c, 'T4 替换 dimensionItems', (v) => {
    v.dataview.name = 'T4';
    const t = v.dataview.dimension.dimensionItems[0];
    v.dataview.dimension.dimensionItems = [{ ...t, fieldCode: 'bbrq_year', showName: '年度' }];
  });

  // T5: 只替换 measureItems 为新数组
  const t5 = await attempt(c, 'T5 替换 measureItems', (v) => {
    v.dataview.name = 'T5';
    const t = v.dataview.measure.measureItems[0];
    v.dataview.measure.measureItems = [{ ...t, fieldCode: 'jlr', showName: '净利润', alias: 'jlr_1' }];
  });

  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
