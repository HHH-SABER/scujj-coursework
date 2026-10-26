const { ACClient } = require('../src/client');

const STORY = '36697a46-66db-40b9-8a72-b8e3d1ac0038';

(async () => {
  const c = new ACClient();
  const m = await c.storyGet(STORY);
  const v = m.dashboardObjs[0].dataviewObjs[0];
  const dv = v.dataview;

  const payload = {
    dataview: dv,
    dataviewDsModel: v.dataviewDsModel,
  };
  try {
    const r = await c.dataviewExec(payload);
    console.log('exec result:', r.result, r.detail || '');
    const d = r.data || {};
    console.log('data keys:', Object.keys(d));
    const t = d.transferedData || d;
    console.log(JSON.stringify(t).slice(0, 1500));
  } catch (e) {
    console.log('exec FAIL:', e.message);
    console.log('raw:', String(e.raw || '').slice(0, 400));
  }
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
