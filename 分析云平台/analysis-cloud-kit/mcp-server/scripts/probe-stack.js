const { ACClient } = require('../src/client');
const { upsertChart } = require('../src/charts');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';
const NAME = '营业收入分析';

(async () => {
  const c = new ACClient();
  const m = await c.storyGet(STORY);
  const v = m.dashboardObjs[0].dataviewObjs.find((x) => x.dataview.name === NAME);
  const dv = v.dataview;

  // 还原按度量着色
  dv.color = JSON.stringify({
    colorItems: [
      { spectrumId: crypto.randomUUID(), alias: `${dv.measure.measureItems[0].fieldCode}_1`, fieldCode: dv.measure.measureItems[0].fieldCode, type: 'existedMes', color: 'rgba(0,179,158,1)' },
    ],
  });

  const mode = process.argv[2] || 'barStack';
  dv.chartType = mode;
  await upsertChart(c, STORY, v);
  console.log('chartType ->', mode);

  const m2 = await c.storyGet(STORY);
  const v2 = m2.dashboardObjs[0].dataviewObjs.find((x) => x.dataview.name === NAME);
  console.log('回读:', v2.dataview.chartType);
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
