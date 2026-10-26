# 抓包与参数获取

本文件替代原包里缺失的 `capture-recipes.md` / `playbook.md`，按实际平台（2024 版 runner_web）整理。

## 0. 先判断任务类型

| 特征 | 类型 | 用哪个脚本 |
|---|---|---|
| 任务详情页直接出现“记账凭证”表单，iframe 是 `/bus_bill_web/billPreviewCommon?qs=...` | 单据 | `find_task_answer.py` |
| 任务详情页有【进入系统】，打开 `/bus_social_platform_web/tax/login?qs=...`（金税仿真 / 自然人税务局） | 金税仿真 | `fetch_task_reference.py` |

金税仿真任务的答案不在 `dataType=ANSWER` 里，而在 `task/get` 的
`data.extendInfo.dbeProjectTrain.referenceAnswer`（base64 markdown，含步骤、应填数值、截图/视频）。

## 1. 取 `qs`（最省事的入口）

### 单据 iframe

任务详情页按 F12，Console：

```js
document.querySelector('iframe').src.split('qs=')[1]
```

或从 Elements 里复制 iframe 的 `src`，取 `qs=` 后面那串 base64。

### 金税仿真

点【进入系统】后，新标签页地址栏：

```
http://192.168.2.231:3000/bus_social_platform_web/tax/login?qs=<base64>
```

取 `qs=` 后面整段即可。它包含 `classId / projectVersionId / taskId / userId / userName / userToken / memberId / schoolId / orgId`，直接喂给脚本。

> `qs` 解码后就是普通 query 参数；脚本会自动 base64 → URL query 解析，也接受直接贴解码后的 query。

## 2. 取 Cookie

平台接口是 Cookie 鉴权。三种方式：

1. DevTools → Network → 任意 `/api/...` 请求 → 复制请求头里的 `Cookie:`。
2. 用已登录的 agent-browser 会话：

   ```powershell
   $ab = "$env:USERPROFILE\.dsh\tools\agent-browser\ab.cmd"
   $raw = & $ab --session runner cookies --json
   $j = $raw | ConvertFrom-Json
   (($j.data.cookies | Where-Object { $_.domain -eq '192.168.2.231' }) |
     ForEach-Object { "$($_.name)=$($_.value)" }) -join '; '
   ```

   把结果保存为 `cookie.txt`（一行），脚本用 `--cookie-file cookie.txt`，避免命令行过长/泄漏。
3. 完全在页面里 `fetch`（下一节），不需要导出 Cookie。

## 3. 页面内 fetch（推荐，自动带 Cookie）

在已登录的平台页面 Console 里执行。

### 单据标准答案

```js
(async () => {
  const p = Object.fromEntries(new URLSearchParams(atob(
    document.querySelector('iframe').src.split('qs=')[1])));
  p.dataType = 'ANSWER';                    // 不要带 pageIndex
  const r = await fetch('/api/busbill/invoice/excel/data/get', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams(p).toString()
  });
  const j = await r.json();
  console.log(j.data.answerData);
})()
```

拿到的是 JSON 字符串，可直接贴给 `render_vouchers.py`（先存文件，或包成 `{"data":{"answerData": ...}}` 用 `--from-json`）。

### 金税仿真参考答案

```js
(async () => {
  const body = new URLSearchParams({
    classId: '...', projectVersionId: '...', taskId: '...',
    userId: '...', userName: '...', userToken: '...',
    userType: 'PLATFORM', memberType: 'STUDENT', memberId: '...',
    orgType: 'SCHOOL', orgId: '...', schoolId: '...'
  }).toString();
  const r = await fetch('/api/runner/tc/project/project/task/get', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body
  });
  const j = await r.json();
  const t = j.data.extendInfo.dbeProjectTrain;
  const dec = b64 => new TextDecoder().decode(
    Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
  console.log(dec(t.taskGuide || ''));
  console.log(dec(t.referenceAnswer || ''));
})()
```

> 必须用 `TextDecoder` 解码 UTF-8；直接 `atob` + `JSON.parse` 会把中文变成 `ç¼´...` 乱码。

## 4. 保存/填写单据（进阶，慎用）

单据表单没有原生 `<input>` 的区域是 Ant Design 组件；但隐藏的 `input[name=...]` 与 `onSave` 都在 React fiber 上。

```js
// 1) 找到 iframe 内单据组件的 onSave
const d = document.querySelector('iframe').contentDocument;
const el = d.querySelector('.ant-select');
let f = el[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
let comp = null;
for (let i = 0; f && i < 20; i++, f = f.return) {
  if (f.memoizedProps && typeof f.memoizedProps.onSave === 'function') {
    comp = f.memoizedProps; break;
  }
}

// 2) 用 ANSWER 构造 {all}：每个字段 {data: value, ...jsonData}
const all = {};
for (const [k, v] of Object.entries(answerData)) {
  all[k] = Object.assign({data: v.value}, v.jsonData || {});
}

// 3) 保存（pageIndex 由组件 state 决定，默认当前页）
comp.onSave(null, JSON.stringify({all}));
```

注意事项：

- 金额字段是**分**（`664944`），不是 `6649.44`。
- 中文 base64 必须 `TextDecoder` 解码，否则摘要会乱码。
- 先备份 `dataType=STU`，保存后回读校验。
- `onSave` 是前端组件方法，不是公开 API；平台改版可能失效。

## 5. 常见错误

| 现象 | 原因/处理 |
|---|---|
| `data/get` 返回 `answerData: ""` | 首次请求不要带 `pageIndex`；或该任务不是单据任务 |
| `code=500 devParamId不能为空` | 参数没带全，用 `--qs` 一次性带上 |
| `HTTP 401/302` | Cookie 过期，重新登录后再导 |
| 中文乱码 `ç¼´...` | base64 按 Latin-1 解了，改用 `TextDecoder` |
| 渲染图合计被截断 | 用新版 `render_vouchers.py`（按行数动态算高度） |
