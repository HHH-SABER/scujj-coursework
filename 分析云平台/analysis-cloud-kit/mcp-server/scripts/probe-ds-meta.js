const { ACClient } = require('../src/client');

const UID = 'dc3a6331-d0f2-42a8-9f83-b97a71a60b21';
const CANDS = [
  `/bq_self/ds/web/dataset/design/model/${UID}`,
  `/bq_self/ds/web/dataset/model/${UID}`,
  `/bq_self/ds/web/dataset/design/table/${UID}`,
  `/bq_self/ds/web/dataset/${UID}`,
  `/bq_self/dt/entitymgr/get/${UID}`,
  `/bq_self/ds/web/dataprep/dataset/${UID}`,
  `/bq_self/ds/web/dataset/snapshot/${UID}`,
  `/bq_self/dashboard/dataview/datasrc/${UID}`,
];

(async () => {
  const c = new ACClient();
  for (const p of CANDS) {
    try {
      const r = await c.get(p);
      const s = JSON.stringify(r);
      console.log('200', p.replace('/bq_self', ''), '|', s.slice(0, 160));
    } catch (e) {
      console.log(e.status || 'ERR', p.replace('/bq_self', ''), '|', String(e.message).slice(0, 60));
    }
  }
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
