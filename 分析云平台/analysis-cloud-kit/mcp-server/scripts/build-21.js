const { ACClient } = require('../src/client');
const { cloneChart, clearCharts, upsertChart } = require('../src/charts');

const DS_ID = 'dc3a6331-d0f2-42a8-9f83-b97a71a60b21';
const SRC_VIZ = '12dce045-dbaa-40b8-bd04-ac6b316ccf12';

const col = (i) => ({ x: 10 + (i % 2) * 672, y: 10 + Math.floor(i / 2) * 392, width: 660, height: 380 });

const BOARDS = [
  {
    uid: '36697a46-66db-40b9-8a72-b8e3d1ac0038',
    name: '盈利能力分析看板（双公司对比）',
    charts: [
      ['营业收入分析', 'bar', 'yysryy', '营业收入(亿元)'],
      ['净利润分析', 'bar', 'jlryy', '净利润(亿元)'],
      ['毛利率分析', 'line', 'mll', '毛利率(%)'],
      ['净资产收益率分析', 'line', 'jzcsylROE', 'ROE(%)'],
      ['营业利润率分析', 'line', 'yylrl', '营业利润率(%)'],
      ['总资产报酬率分析', 'line', 'zzcbclROA', 'ROA(%)'],
      ['营业净利率分析', 'line', 'yyjll', '营业净利率(%)'],
    ],
  },
  {
    uid: 'c4b167e5-f6ef-4bbf-9303-690ec50ad1fd',
    name: '偿债能力分析看板（双公司对比）',
    charts: [
      ['流动比率分析', 'line', 'ldbl', '流动比率'],
      ['速动比率分析', 'line', 'sdbl', '速动比率'],
      ['现金比率分析', 'line', 'xjbl', '现金比率'],
      ['资产负债率分析', 'line', 'zcfzl', '资产负债率(%)'],
    ],
  },
  {
    uid: 'c465b718-e7e7-48f1-8b37-2bebda080558',
    name: '营运能力分析看板（双公司对比）',
    charts: [
      ['总资产周转天数分析', 'line', 'zzczzts', '总资产周转天数'],
      ['固定资产周转天数分析', 'line', 'gdzczzts', '固定资产周转天数'],
      ['流动资产周转天数分析', 'line', 'ldzczzts', '流动资产周转天数'],
      ['应收账款周转天数分析', 'line', 'yszkzzts', '应收账款周转天数'],
    ],
  },
  {
    uid: '1f6a42ad-7566-4abd-83a2-42605f79f8db',
    name: '发展能力分析看板（双公司对比）',
    charts: [
      ['总资产增长率分析', 'line', 'zzczcl', '总资产增长率(%)'],
      ['销售收入增长率分析', 'line', 'xssrzcl', '销售收入增长率(%)'],
      ['净利润增长率分析', 'line', 'jlrzcl', '净利润增长率(%)'],
      ['总资产增长量分析', 'bar', 'zzczclyy', '总资产增长量(亿元)'],
      ['销售收入增长量分析', 'bar', 'xssrzclyy', '销售收入增长量(亿元)'],
      ['净利润增长量分析', 'bar', 'jlrzclyy', '净利润增长量(亿元)'],
    ],
  },
];

(async () => {
  const c = new ACClient();

  // 1) 取新数据集模型
  const dsResp = await c.get(`/bq_self/dashboard/dataview/datasrc/27/proot/${DS_ID}`);
  const dsModel = dsResp.data;
  console.log('数据集:', dsModel.bqcTable.name, '| 字段', dsModel.bqcTable.fields.length);

  let total = 0;
  for (const b of BOARDS) {
    console.log(`\n=== ${b.name}`);
    const cleared = await clearCharts(c, b.uid);
    if (cleared.removed) console.log(`  清空旧图表 ${cleared.removed} 张（旧数据集）`);

    for (let i = 0; i < b.charts.length; i++) {
      const [title, chartType, code, showName] = b.charts[i];
      const visual = await cloneChart(c, b.uid, SRC_VIZ);

      // 换绑到新数据集
      visual.dataviewDsModel = JSON.parse(JSON.stringify(dsModel));
      const dv = visual.dataview;
      dv.name = title;
      dv.chartType = chartType;
      dv.transferedData = null;
      dv.excVizResult = null;

      // 维度：年度 + 公司
      const tplDim = (dv.dimension && dv.dimension.dimensionItems[0]) || {};
      dv.dimension = {
        dimensionItems: [
          { ...tplDim, fieldCode: 'nd', showName: '年度', orderBy: 0, isFunc: false, dateType: 'NONE', alias: null, isCol: false },
          { ...tplDim, fieldCode: 'gsmc', showName: '公司名称', orderBy: 1, isFunc: false, dateType: 'NONE', alias: null, isCol: false },
        ],
      };

      // 度量
      const tplMes = (dv.measure && dv.measure.measureItems[0]) || {};
      dv.measure = {
        measureItems: [{
          ...tplMes,
          fieldCode: code,
          alias: `${code}_1`,
          showName,
          aggType: 'SUM',
          ismain: true,
          axisType: chartType === 'line' ? 'line' : 'bar',
          orderBy: 0,
          percent: null,
          dataFormat: null,
          advanceCalcType: 'NONE',
          advanceCalcVO: null,
        }],
      };

      if (visual.location) Object.assign(visual.location, col(i));
      else visual.location = { anaObjUid: visual.uid, zIndex: i + 1, ...col(i), isKeepRatio: false };

      await upsertChart(c, b.uid, visual, i);
      total++;
      console.log(`  ✓ ${title} → ${code}`);
    }
  }
  console.log(`\n完成，共 ${total} 张图表`);
  process.exit(0);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
