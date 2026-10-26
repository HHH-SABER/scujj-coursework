const { ACClient } = require('../src/client');
const { addChart, listCharts } = require('../src/story');

const SRC = 'a7677354-c27c-4f3c-ba76-72dcf647ff56'; // 营运能力分析（可用，含1图表）
const PARENT = 'aba998e1-bfea-450d-8ddd-557b6185325e';

(async () => {
  const c = new ACClient();

  // 1) 复制实体
  console.log('copying...');
  const r = await c.transferNode('copy', 60, SRC, PARENT);
  console.log('copy resp:', JSON.stringify(r).slice(0, 300));

  // 2) 找到新副本
  const tree = await c.flatTree();
  const dup = tree.filter((n) => n.name && n.name.includes('营运能力分析') && n.uid !== SRC);
  console.log('candidates:', dup.map((n) => `${n.uid} ${n.name} puid=${String(n.puid).slice(0, 8)}`));

  const target = dup.find((n) => String(n.puid) === PARENT) || dup[0];
  if (!target) { console.log('no copy found'); process.exit(1); }
  console.log('picked:', target.uid, target.name);

  // 3) 在原副本上追加一个图表并保存
  const m = await c.storyGet(target.uid);
  console.log('copy charts:', listCharts(m).length);
  const v = addChart(m, {
    title: '克隆测试图表',
    chartType: 'bar',
    dimensions: [{ fieldCode: 'bbrq_year', showName: '年度' }, { fieldCode: 'gsmc', showName: '公司' }],
    measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }],
    layout: { x: 10, y: 400, width: 640, height: 360 },
  });
  console.log('new visual parentId set to model.uid?', v.dataview.parentId);
  try {
    await c.storySave(m);
    console.log('SAVE OK on cloned storyboard');
  } catch (e) {
    console.log('SAVE FAIL:', e.message);
  }
  console.log('uid:', target.uid);
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
