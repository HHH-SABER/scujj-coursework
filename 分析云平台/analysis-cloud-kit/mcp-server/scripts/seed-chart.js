const { ACClient } = require('../src/client');
const { cloneChart, renameChart } = require('../src/charts');

const SRC_VIZ = '12dce045-dbaa-40b8-bd04-ac6b316ccf12'; // 营运能力分析·总资产周转天数分析（measure=yysr）
const BOARDS = [
  ['36697a46-66db-40b9-8a72-b8e3d1ac0038', '盈利能力分析看板（双公司对比）'],
  ['c4b167e5-f6ef-4bbf-9303-690ec50ad1fd', '偿债能力分析看板（双公司对比）'],
  ['c465b718-e7e7-48f1-8b37-2bebda080558', '营运能力分析看板（双公司对比）'],
  ['1f6a42ad-7566-4abd-83a2-42605f79f8db', '发展能力分析看板（双公司对比）'],
];

(async () => {
  const c = new ACClient();
  for (const [uid, name] of BOARDS) {
    const m = await c.storyGet(uid);
    const has = (m.dashboardObjs[0].dataviewObjs || []).length;
    if (has > 0) { console.log('已有图表，跳过', name); continue; }
    const v = await cloneChart(c, uid, SRC_VIZ);
    await renameChart(c, uid, v.uid, '营业收入对比（双公司）');
    console.log('已放入图表 →', name, '| chartUid:', v.uid);
  }
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
