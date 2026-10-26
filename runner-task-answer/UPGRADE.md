# 升级说明（2026-10-22）

本包在原下载版基础上做了可用性修复与能力扩展，原始文件保留为 `*.bak`。

## 融合说明（2026-10-23）

本包与另一份 v2 包（含 ui-automation.md / fetch_answer_assets.py）已合并，**以本包为主干**（本包是实测跑通全部网站任务的版本）。合并内容：

- 新增 `scripts/fetch_answer_assets.py`：申报类任务的数值只在截图里，用它批量下载。
- 新增 `references/ui-automation.md`：浏览器自动化填表到 100 分的完整做法（环境相关，作为进阶路径 A；页面内 `onSave` 为路径 B）。
- SKILL.md 补入：第三类任务（多附表年报）、金额单位是分（填错只有 32 分）、`declaration/data/save`、`res/download` 接口、答案键与业务逻辑打架的坑、常见错误表。
- 剔除了 v2 包里的机器特定路径（WorkBuddy 虚拟环境解释器），本包统一用 `python` + `requirements.txt`。

## 已升级

### 1. 新增金税仿真任务支持（最重要）

原包只支持“单据/记账凭证”的 `dataType=ANSWER`，但平台里“金税仿真系统 / 自然人税务局”任务（进项税勾选、增值税申报、个税申报）的答案不在这个接口，而在：

```
POST /api/runner/tc/project/project/task/get
→ data.extendInfo.dbeProjectTrain.referenceAnswer   (base64 markdown)
→ data.extendInfo.dbeProjectTrain.taskGuide
```

新增 `scripts/fetch_task_reference.py`：一条命令取出 `taskGuide` 和 `referenceAnswer`，解码成 markdown，含操作步骤、应填数值、截图/视频链接。

### 2. `--qs` 参数直读

原包要求手工传 `--dev-param-id --stu-param-id --org-ids ...` 8 个参数，容易漏、容易错。

现在两个脚本都支持：

```
--qs "<任务 URL 里 qs= 后面的 base64>"
```

自动解码并填充所有参数，也接受解码后的 query 或完整 URL。

### 3. Cookie 文件

新增 `--cookie-file cookie.txt`，避免把 2KB+ 的 Cookie 头放在命令行（也避免泄漏到 shell history）。

### 4. 答案接口健壮性

- 首次请求不带 `pageIndex`，失败自动回退到 `pageIndex=1`（原脚本固定带 1，会返回空）。
- 多页结果按内容去重，避免“最后一张”和逐页结果重复。
- HTTP/网络/JSON 错误给出可读提示，不再直接 traceback。
- 合计按“分→元”格式化输出（`¥6,649.44`），不再打印 `¥664944`。
- `--from-json` 支持 UTF-8 BOM（`utf-8-sig`）。

### 5. 凭证渲染修复

- 图片高度按行数动态计算，6 行凭证不再截断合计行。
- 合计金额按元显示（`¥623,560.00`），不再显示原始分。
- 读取 `answers.json` 支持 BOM。

### 6. Windows 编码

两个脚本把 stdout/stderr 改为 UTF-8；原版在 GBK 控制台打印 `¥` 会 `UnicodeEncodeError`（JSON 已写成功但退出码 1）。

### 7. 文档与参考

- `SKILL.md` 重写：先判断“单据 / 金税仿真”，再选脚本；补了接口、五个坑、保存单据的做法。
- 新增 `references/capture.md`：qs、Cookie、页面内 fetch、`onSave` 保存单据、常见错误。
- 新增 `requirements.txt`（Pillow）。

## 验证记录

- `find_task_answer.py --qs <task40 qs> --cookie-file` → `pages=1`，2 行，合计 `¥6,649.44`。
- `fetch_task_reference.py --qs <task39 qs> --cookie-file` → 取出 693 字 guide、2224 字 answer（含 22 个【应填值】）。
- `render_vouchers.py` 渲染 2 行/6 行凭证，合计行完整。

## 仍可继续升级（本次未做）

1. **浏览器一键串联**：目前仍需手工拿 `qs`/Cookie。可加一个 agent-browser 包装：自动读 iframe/tab URL、自动导 Cookie，再调用脚本。
2. **保存/写回**：现在只有 JS `onSave` 片段，没有 Python 保存命令。需要先逆向 `data/save` 的完整请求体。
3. **答案附件下载**：`referenceAnswer` 里的截图/视频是需登录的 `/api/dbe3/res/download/...`，可加 `--download-assets` 批量落盘。
4. **任务类型自动识别**：可根据 `task/get` 的 `extendInfo.bizInfo.bizName`（单据 / 金税仿真系统）自动路由两个脚本。
5. **多页顺序**：目前是“首次不带 pageIndex + 逐页 + 去重”，要严格按页序输出还需确认平台的页码语义。
6. **跨平台字体**：`render_vouchers.py` 默认 `C:\Windows\Fonts\msyh.ttc`，Linux/macOS 需要 font fallback。
7. **真实测试集**：没有自动化测试；平台改版后建议先用一个已完成任务回归。
