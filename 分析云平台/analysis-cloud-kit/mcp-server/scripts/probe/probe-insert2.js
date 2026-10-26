const SESSION = process.env.AC_SESSION_ID;
const TARGET = 'c465b718-e7e7-48f1-8b37-2bebda080558';
const SRC_VIZ = '12dce045-dbaa-40b8-bd04-ac6b316ccf12';

async function post(label, body) {
  const res = await fetch(`http://192.168.2.236:8080/bq_self/ds/story/insert/${TARGET}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Cookie: 'SHAREJSESSIONID=' + SESSION },
    body: JSON.stringify(body),
  });
  const t = await res.text();
  let brief;
  try {
    const j = JSON.parse(t);
    const n = j.data?.dataview?.length ?? -1;
    brief = `result=${j.result} detail=${j.detail || ''} dataview=${n}`;
    if (n > 0) brief += ' first=' + (j.data.dataview[0].dataview?.name || '?') + ' uid=' + j.data.dataview[0].uid;
  } catch { brief = t.slice(0, 150); }
  console.log(label.padEnd(44), brief);
}

(async () => {
  await post('P1 subUid + type', [{ dataviewSubUid: SRC_VIZ, type: 'datavizComponent', cancel: false }]);
  await post('P2 仅 subUid', [{ dataviewSubUid: SRC_VIZ }]);
  await post('P3 subUid + storyUid 提示', [{ dataviewSubUid: SRC_VIZ, type: 'datavizComponent', cancel: false, storyUid: 'a7677354-c27c-4f3c-ba76-72dcf647ff56' }]);
  process.exit(0);
})();
