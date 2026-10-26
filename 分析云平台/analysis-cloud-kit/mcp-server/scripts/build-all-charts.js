const { ACClient } = require('../src/client');
const { cloneChart, applyChart, clearCharts } = require('../src/charts');

const SRC_VIZ = '12dce045-dbaa-40b8-bd04-ac6b316ccf12'; // 原图表，提供 dataviewDsModel 与字段模板

const YEAR = { fieldCode: 'bbrq_year', showName: '年度', isFunc: true };
const CO = { fieldCode: 'gsmc', showName: '公司', isFunc: false };
const DIMS = [YEAR, CO];

const BOARDS = [
  {
    uid: '36697a46-66db-40b9-8a72-b8e3d1ac0038',
    name: '盈利能力分析看板（双公司对比）',
    charts: [
      { title: '营业收入对比', chartType: 'bar', measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }] },
      { title: '净利润对比', chartType: 'bar', measures: [{ fieldCode: 'jlr', showName: '净利润', aggType: 'SUM' }] },
      { title: '营业利润对比', chartType: 'bar', measures: [{ fieldCode: 'yylr', showName: '营业利润', aggType: 'SUM' }] },
      { title: '毛利率走势', chartType: 'line', measures: [{ fieldCode: 'mll', showName: '毛利率', aggType: 'AVG' }] },
      { title: '营业净利率走势', chartType: 'line', measures: [{ fieldCode: 'jll', showName: '营业净利率', aggType: 'AVG' }] },
      { title: '净资产收益率(ROE)走势', chartType: 'line', measures: [{ fieldCode: 'ROEqm', showName: 'ROE(期末)', aggType: 'AVG' }] },
    ],
  },
  {
    uid: 'c4b167e5-f6ef-4bbf-9303-690ec50ad1fd',
    name: '偿债能力分析看板（双公司对比）',
    charts: [
      { title: '资产负债率走势', chartType: 'line', measures: [{ fieldCode: 'zcfzl', showName: '资产负债率', aggType: 'AVG' }] },
      { title: '资产总计对比', chartType: 'bar', measures: [{ fieldCode: 'zczj', showName: '资产总计', aggType: 'SUM' }] },
      { title: '负债合计对比', chartType: 'bar', measures: [{ fieldCode: 'fzhj', showName: '负债合计', aggType: 'SUM' }] },
      { title: '所有者权益合计对比', chartType: 'bar', measures: [{ fieldCode: 'syzqyhj', showName: '所有者权益合计', aggType: 'SUM' }] },
    ],
  },
  {
    uid: 'c465b718-e7e7-48f1-8b37-2bebda080558',
    name: '营运能力分析看板（双公司对比）',
    charts: [
      { title: '营业收入对比', chartType: 'bar', measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }] },
      { title: '营业成本对比', chartType: 'bar', measures: [{ fieldCode: 'yycb', showName: '营业成本', aggType: 'SUM' }] },
      { title: '毛利对比', chartType: 'bar', measures: [{ fieldCode: 'ml', showName: '毛利', aggType: 'SUM' }] },
      { title: '经营现金流净额对比', chartType: 'bar', measures: [{ fieldCode: 'jyxjlje', showName: '经营现金流净额', aggType: 'SUM' }] },
    ],
  },
  {
    uid: '1f6a42ad-7566-4abd-83a2-42605f79f8db',
    name: '发展能力分析看板（双公司对比）',
    charts: [
      { title: '营业收入同比走势', chartType: 'line', measures: [{ fieldCode: 'ystb', showName: '营收同比', aggType: 'AVG' }] },
      { title: '归母净利润同比走势', chartType: 'line', measures: [{ fieldCode: 'gmjltb', showName: '归母净利同比', aggType: 'AVG' }] },
      { title: '营业收入趋势', chartType: 'bar', measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }] },
      { title: '归母净利润趋势', chartType: 'bar', measures: [{ fieldCode: 'gmjlr', showName: '归母净利润', aggType: 'SUM' }] },
      { title: '基本每股收益走势', chartType: 'line', measures: [{ fieldCode: 'jbmgsy', showName: '基本每股收益', aggType: 'AVG' }] },
    ],
  },
];

const col = (i) => ({ x: 10 + (i % 2) * 672, y: 10 + Math.floor(i / 2) * 392, width: 660, height: 380 });

(async () => {
  const c = new ACClient();
  let total = 0;

  for (const b of BOARDS) {
    console.log(`\n=== ${b.name}`);
    const cleared = await clearCharts(c, b.uid);
    if (cleared.removed) console.log(`  清空旧图表 ${cleared.removed}`);

    for (let i = 0; i < b.charts.length; i++) {
      const spec = b.charts[i];
      const visual = await cloneChart(c, b.uid, SRC_VIZ);
      await applyChart(c, b.uid, visual, {
        title: spec.title,
        chartType: spec.chartType,
        dimensions: DIMS,
        measures: spec.measures,
        layout: col(i),
      });
      total++;
      console.log(`  ✓ ${spec.title} (${spec.chartType})`);
    }
  }
  console.log(`\n共写入 ${total} 张图表`);
  process.exit(0);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
