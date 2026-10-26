const { ACClient } = require('../src/client');
const { addChart } = require('../src/story');
const fs = require('fs');

const NEW_UID = 'dd4e929b-fde8-4323-b323-3b8577c242b8';
const SRC_UID = 'a7677354-c27c-4f3c-ba76-72dcf647ff56';

(async () => {
  const c = new ACClient();
  const src = await c.storyGet(SRC_UID);
  const srcPage = src.dashboardObjs[0];

  const variants = [
    { label: 'A: parentId=pageUid, theme=src', parent: 'page', theme: true },
    { label: 'B: parentId=storyUid, theme=src', parent: 'story', theme: true },
    { label: 'C: parentId=src.template(8e8c), theme=src', parent: 'tpl', theme: true },
    { label: 'D: parentId=page, theme=null', parent: 'page', theme: false },
  ];

  for (const v of variants) {
    const m = await c.storyGet(NEW_UID);
    const page = m.dashboardObjs[0];
    if (v.theme) page.theme = JSON.parse(JSON.stringify(srcPage.theme));
    const visual = addChart(m, {
      title: 'T-' + v.label,
      chartType: 'bar',
      dimensions: [{ fieldCode: 'bbrq_year', showName: '年度' }],
      measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }],
      layout: { x: 10, y: 10, width: 640, height: 360 },
    });
    const pid = v.parent === 'page' ? page.uid : v.parent === 'story' ? m.uid : '8e8ce626-80b0-451f-94d8-ef7687705453';
    visual.dataview.parentId = pid;

    try {
      await c.storySave(m);
      console.log('OK   ->', v.label, '| parentId', pid.slice(0, 8));
      // 清理：删掉这个测试图表
      const m2 = await c.storyGet(NEW_UID);
      const page2 = m2.dashboardObjs[0];
      page2.dataviewObjs = [];
      m2.delDataviewUids = [visual.uid];
      await c.storySave(m2);
      break;
    } catch (e) {
      console.log('FAIL ->', v.label, '|', e.message);
    }
  }
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
