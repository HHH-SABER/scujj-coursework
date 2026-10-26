const { ACClient } = require('../src/client');
const { upsertChart } = require('../src/charts');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';

(async () => {
  const c = new ACClient();
  const m = await c.storyGet(STORY);
  const v = m.dashboardObjs[0].dataviewObjs.find((x) => x.dataview.name === '营业收入分析');
  const dv = v.dataview;

  console.log('原 color:', dv.color);

  // 尝试：按维度着色 -> 形成系列
  dv.color = JSON.stringify({
    colorItems: [
      { spectrumId: 'gsmc-split', fieldCode: 'gsmc', alias: 'gsmc', type: 'dimension', color: '' },
    ],
  });

  await upsertChart(c, STORY, v);
  console.log('已写入 dimension 染色配置');

  const m2 = await c.storyGet(STORY);
  const v2 = m2.dashboardObjs[0].dataviewObjs.find((x) => x.dataview.name === '营业收入分析');
  console.log('回读 color:', v2.dataview.color);
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
