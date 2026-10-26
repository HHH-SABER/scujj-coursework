const { ACClient } = require('../src/client');
const { upsertChart } = require('../src/charts');

const BOARDS = [
  '36697a46-66db-40b9-8a72-b8e3d1ac0038',
  'c4b167e5-f6ef-4bbf-9303-690ec50ad1fd',
  'c465b718-e7e7-48f1-8b37-2bebda080558',
  '1f6a42ad-7566-4abd-83a2-42605f79f8db',
];

(async () => {
  const c = new ACClient();
  for (const uid of BOARDS) {
    const m = await c.storyGet(uid);
    const vs = m.dashboardObjs[0].dataviewObjs || [];
    for (const v of vs) {
      const dv = v.dataview;
      dv.measure.measureItems = dv.measure.measureItems.map((x) => ({ ...x, aggType: 'AVG' }));
      await upsertChart(c, uid, v);
      console.log('AVG ->', dv.name);
    }
  }
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
