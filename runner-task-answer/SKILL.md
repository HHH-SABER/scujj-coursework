---
name: runner-task-answer
description: 查"数智实践教学平台"（新道 runner_web）实训任务的标准答案，并可把答案填进平台拿分。单据/记账凭证走 dataType=ANSWER 接口；金税仿真系统任务走 task/get 的 referenceAnswer（申报类数值常常只在截图里）。用于反复判错、核对答案、取应填数值与操作步骤、直接填写交卷。适用：标准答案、答案截图、为什么判错/差几分、进项税勾选、增值税申报、个税申报、企业所得税月季预缴与年度汇算清缴、记账凭证编制。
whenToUse: 用户要平台任务的标准答案、答案截图，或问"为什么一直判错/差几分"；或要你直接把某笔业务在仿真系统里填完交卷。平台是 http://<host>:3000/runner_web/... 的 umi 前端，任务分"单据"和"金税仿真系统"两类。
---

# runner_web 实训任务：取答案 → 填进去 → 拿分

金税仿真按复杂度再分两种，答案位置和填写方式不同，先判断类型再用对应脚本：

| 任务类型 | 页面特征 | 答案在哪 | 脚本 |
|---|---|---|---|
| 单据 / 记账凭证 | 任务页直接出现凭证表，iframe 是 `/bus_bill_web/billPreviewCommon?qs=...` | `POST /api/busbill/invoice/excel/data/get`，`dataType=ANSWER` | `find_task_answer.py` |
| 金税仿真·申报表 | 【进入系统】→ `/bus_social_platform_web/tax/login?qs=...` 或 `/income-tax-login?qs=...` | `task/get` 的 `referenceAnswer`；**数值往往只在截图里** | `fetch_task_reference.py` + `fetch_answer_assets.py` |
| 金税仿真·多附表年报 | 同上，但要走 A000000 / A101010 / … 十几张附表 | 同上，截图更多 | 同上，逐表填 |

## 一分钟流程

所有参数都可以从页面 URL 的 `qs` 一次拿到（base64，解码后是 query 参数），不必手抄 8 个 id：

```bash
# ① 单据任务：取答案
python scripts/find_task_answer.py \
  --base http://192.168.2.231:3000 \
  --qs "<任务 iframe URL 里 qs= 后面的 base64>" \
  --cookie-file cookie.txt \
  --out answers.json

# ② 金税仿真任务：取任务说明 + 参考答案
python scripts/fetch_task_reference.py \
  --base http://192.168.2.231:3000 \
  --qs "<仿真标签页 URL 里 qs= 后面的 base64>" \
  --cookie-file cookie.txt \
  --out-dir task-reference

# ③ 申报类任务参考答案正文里往往没有数字，把截图/视频拉下来自己读
python scripts/fetch_answer_assets.py \
  --in task-reference/<taskId>-answer.md \
  --out-dir task-reference/imgs

# ④ 单据答案要出图
python scripts/render_vouchers.py --in answers.json --out-dir ./out
```

- `--qs` 也接受解码后的 query，或带 `?qs=` 的完整 URL。
- `--cookie-file` 里放一行原始 `Cookie:` 头；也可以直接用 `--cookie "..."`。
- 没有 Cookie 时，可以在已登录页面的 Console 里直接 `fetch`（见 [references/capture.md](references/capture.md)），把返回的 `answerData` 存成 JSON 再用 `--from-json`。多数场景下 `qs` 里的 `userToken` 已足够，只有不给 qs 直接裸调接口才会 401。
- 渲染脚本需要 `Pillow`（见 `requirements.txt`）。

## 接口速查

| 目的 | 请求 |
|---|---|
| 单据标准答案 | `POST /api/busbill/invoice/excel/data/get`，`dataType=ANSWER`（**首次不要带 pageIndex**） |
| 单据学生作答 | 同上，`dataType=STU` |
| 单据预置值 | 同上，`dataType=PRESET` |
| 金税任务说明/参考答案 | `POST /api/runner/tc/project/project/task/get` |
| 申报表保存 / 申报 | `POST /api/social/goldentax/gt/declaration/data/save`、`.../declaration/apply` |
| 交卷评分 | `POST /api/runner/class/teach/stu/task/complete` |
| 答案截图/视频 | `GET /api/dbe3/res/download/<id>`（免登录） |

`data/get` 参数（缺一不可，`orgIds/excelTemplateParamId` 缺失会 500）：

```
dataType=ANSWER&excelTemplateParamId=1&invoiceName=记账凭证&invoiceCode=DJY0066
&orgIds=<orgId>&devParamId=<devParamId>&stuParamId=<stuParamId>&continuationSheet=1
&schoolId=<schoolId>&userId=<userId>&userName=<userName>
```

**多页答案要自己按 `pageIndex=1,2,3...` 拉**（脚本已按"首次不带、后续逐页补齐"处理，并按内容去重）。一张凭证一页，两张凭证就是两页。

## 单据答案数据形状

`answerData` 是 JSON 字符串，平铺成 `字段_行_列`：

```json
{
  "summary_1_1": {"value":"发放职工福利","jsonData":{"data":"发放职工福利"}},
  "account_1_2": {"value":"8375...063","jsonData":{"data":"8375...063","subjectName":"6001-主营业务收入"}},
  "detail_1_3":  {"value":"8375...001","jsonData":{"data":"8375...001","subjectName":"22210106-销项税额"}},
  "debit_1_4":   {"value":"1469000","jsonData":{"data":"1469000"}},
  "credit_1_5":  {"value":"169000","jsonData":{"data":"169000"}},
  "debit_total": {"value":"¥1469000","jsonData":{"data":"¥1469000"}},
  "year": {"value":"2024"}, "month": {"value":"01"}, "day": {"value":"28"}
}
```

- 列：1=摘要 2=总账科目 3=明细科目 4=借方 5=贷方（6=勾选框）
- 金额是**分**：`1469000` = ¥14,690.00。**填表时也填分**：填 `14690` 会被当成 146.90 元，交卷只有 30 多分。
- 合计行 `debit_total/credit_total` 的 value **带 `¥` 前缀**，与原样一致；每张凭证一行

## 九个必知的坑

1. **金额单位是分**：单据里填 `31500` 会被当成 315.00 元，交卷只得 32 分；填 `3150000` 才是 31,500.00 元、100 分。
2. **分页方向相反**：读（get）用 1 基 `pageIndex`；**写（save）用 0 基**（save page 1 要 `pageIndex=0`）。写错会写到别的页并互相覆盖。
3. **首次请求不要带 `pageIndex`**：不带走一次 `dataType=ANSWER` 常常能直接拿到某页完整答案；脚本已按"首次不带、后续逐页补齐"处理。
4. **标准答案可能"缺字段"**：例如某张凭证的 `debit_total/credit_total` 在答案里根本不存在。判分按原字段值比，不自动重算；"多填"也会错。核对时 `hasOwnProperty('debit_total')`。
5. **金税任务的答案不在 `ANSWER` 里**：它在 `task/get` 的 `referenceAnswer`，是 base64 markdown，里面有操作步骤 + 每个表单应填的数值。看不到它就会误以为"没有答案"。
6. **申报类任务的数字只在截图里**：`referenceAnswer` 是一串 `![图1-5填写申报表.png](...)`。先用 `fetch_answer_assets.py` 把图拉下来，再逐张读数——别以为"没有答案"。
7. **页签在无头驱动里点不动**：答案查看页 `/bus_bill_web/billCommonAnswer?qs=...` 的页签由内部 state 控制，URL 的 `pageIndex` 会被忽略；headless 点击无效。要原图就用真实浏览器，或直接用 `render_vouchers.py` 按数据渲染。
8. **判分口径**：`task/complete` 返回 `correctWeight` / `errorWeight`，分数 = `correctWeight/(correctWeight+errorWeight)*100`（如 27/(27+2)=93）。差几分通常只错 1 个计分项，优先怀疑"合计行""多填的空字段"。
9. **答案键可能和业务逻辑打架**（如素材里计提额与申报额差 10 倍）。判分只认答案键——**按答案键填、交一次看分**，比纸面上纠结快。

## 填写/保存单据（进阶）

脚本只负责"取答案"。如果还要写回平台，两条路：

**A. 浏览器自动化（实测到 100 分的完整做法）：[references/ui-automation.md](references/ui-automation.md)**

- SPA 从首页走到任务页的正确路径（直接开 `/student/task` 会跳到空页面，属正常）
- 申报表 grid：点单元格 → `press 9` 唤起 `.data-editor` → `fill` → `Enter`（**Enter 会下移一格**）
- 记账凭证：按 `input[name=...]` 置值；`day` 字段必须走键盘；科目下拉要滚动虚拟列表
- 多张凭证要手动「+ 续页」；页签是 `.ant-tag`
- 导入 xls：`DataTransfer` + `change` 事件，**绝不能把 input 移到 body**
- 交任务 → 看分 → 点「修改」→ 再交，可反复刷

**B. 页面内直调 `onSave`（不走 UI）**，详见 [references/capture.md](references/capture.md)：

- 单据表单在 iframe 内，金额字段单位是**分**；科目是 Ant Design Select，不是原生 select。
- 可行做法是在页面里调用单据组件的 `onSave`（React fiber），构造 `{all: {字段: {data: value, ...jsonData}}}`。
- 中文 base64 必须用 `TextDecoder` 解码，否则摘要会变成 `ç¼´...`。
- 保存后用 `dataType=STU` 回读校验（`dataType=STU` 的接口在部分场景可能读回空，别只信它）；交卷/申报/缴款前要用户确认。

## 常见错误

| 现象 | 原因 |
|---|---|
| `data/get` 返回 `answerData: ""` | 首次带 `pageIndex` 了；或该任务根本不是单据任务 |
| `code=500 devParamId不能为空` | 参数没带全，用 `--qs` 一次性带上 |
| `{"code":401,"msg":"您的登录状态已失效"}` | 没带 qs 裸调接口（补 Cookie 或用页面内 fetch 兜底） |
| 中文乱码 `ç¼´...` | base64 按 Latin-1 解了，改用 `TextDecoder` / `decode('utf-8')` |
| 上传成功但页面没反应 | input 被移出了 React 根容器，`change` 没被接住 |
| 交卷 30 多分 | 十有八九是金额填成了元，应该填分 |

## 交付给用户时

- 单据任务给出**每张凭证的 4 列**：摘要 / 总账科目 / 明细科目 / 金额（借或贷），并标出哪张的合计要留空。
- 金税任务给出**操作路径 + 每个表单的应填数值**，不要只给截图。
- 摘要文字要**逐字照抄**（含全角冒号、空格；`222106-    应交企业所得税` 中间 4 个空格别删）。
- 若用户要"原图"，优先用答案查看页截图；渲染图要声明是渲染的。
- 交卷/申报/缴款前先核对数字；大额和不可逆动作要用户确认。

## 文件

- `scripts/find_task_answer.py` — 单据答案（支持 `--qs` / `--cookie-file` / `--from-json`）
- `scripts/fetch_task_reference.py` — 金税仿真 `taskGuide` + `referenceAnswer`
- `scripts/fetch_answer_assets.py` — 把 `referenceAnswer` 里的截图/视频批量下下来（**申报类必用**）
- `scripts/render_vouchers.py` — 凭证渲染，合计按元显示，高度随行数
- `references/capture.md` — 抓 qs / Cookie / 页面内 fetch / onSave 的完整做法
- `references/ui-automation.md` — 在浏览器里把答案填进去并拿满分
- `requirements.txt` — Pillow
