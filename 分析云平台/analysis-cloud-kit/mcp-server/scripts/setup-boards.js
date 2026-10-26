const { ACClient } = require('../src/client');

const PARENT = 'aba998e1-bfea-450d-8ddd-557b6185325e';
const JUNK = [
  '7c786ba9-1a37-4051-9f77-85680f2ce13c', // 营运能力分析- 副本（测试）
  'dd4e929b-fde8-4323-b323-3b8577c242b8', // 空白测试看板
];
const BOARDS = [
  '盈利能力分析看板（双公司对比）',
  '偿债能力分析看板（双公司对比）',
  '营运能力分析看板（双公司对比）',
  '发展能力分析看板（双公司对比）',
];

(async () => {
  const c = new ACClient();

  for (const uid of JUNK) {
    try { await c.deleteNode(60, uid); console.log('已删除测试实体', uid); }
    catch (e) { console.log('删除失败', uid, e.message); }
  }

  const tree = await c.flatTree();
  for (const name of BOARDS) {
    const hit = tree.find((n) => n.name === name && n.type === 60);
    if (hit) { console.log('已存在', name, hit.uid); continue; }
    const uid = await c.storyCreate({ name, puid: PARENT, type: 60 });
    console.log('已创建', name, '→', uid);
    console.log('   ', `${c.baseUrl}/web/story/${uid}/60/${encodeURIComponent(name)}`);
  }
  process.exit(0);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
