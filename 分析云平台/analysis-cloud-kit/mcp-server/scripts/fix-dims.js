const { ACClient } = require('../src/client');
const { upsertChart } = require('../src/charts');

const BOARDS = [
  '36697a46-66db-40b9-8a72-b8e3d1ac0038',
  'c4b167e5-f6ef-4bbf-9303-690ec50ad1fd',
  'c465b718-e7e7-48f1-8b37-2bebda080558',
  '1f6a42ad-7566-4abd-83a2-42605f79f8db',
];

// 原始可用顺序：gsmc 在前、bbrq_year 在后
async function fixDims(client, storyUid) {
  const m = await client.storyGet(storyUid);
  for (const v of m.dashboardObjs[0].dataviewObjs || []) {
    const dv = v.dataview;
    const items = dv.dimension.dimensionItems;
    const co = items.find((x) => x.fieldCode === 'gsmc');
    const yr = items.find((x) => x.fieldCode === 'bbrq_year');
    if (!co || !yr) continue;
    // 恢复 datepart 派生字段的原始描述
    yr.showName = '年_报表日期';
    yr.isFunc = true;
    yr.dateType = 'NONE';
    co.showName = '公司';
    co.isFunc = false;
    dv.dimension.dimensionItems = [
      { ...co, orderBy: 0 },
      { ...yr, orderBy: 1 },
    ];
    await upsertChart(client, storyUid, v);
    console.log('  dims ->', dv.name, '|', dv.dimension.dimensionItems.map((x) => x.fieldCode).join('>'));
  }
}

(async () => {
  const c = new ACClient();
  for (const uid of BOARDS) {
    console.log('==', uid.slice(0, 8));
    await fixDims(c, uid);
  }
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
