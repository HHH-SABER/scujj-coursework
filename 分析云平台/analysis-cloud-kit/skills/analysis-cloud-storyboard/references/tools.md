# MCP 工具清单

服务名：`analysis-cloud-storyboard` · 版本 1.0.0 · 传输 stdio（换行分隔 JSON-RPC 2.0）

所有工具返回 `content[0].text` 为 JSON 字符串；失败时 `isError:true`，结构：

```json
{ "error": "AUTH_REQUIRED | API_ERROR | INTERNAL", "message": "...", "path": "/bq_self/..." }
```

---

## ac_health

检查连通性与登录态。

**入参**：无

**出参**
```json
{
  "baseUrl": "http://192.168.2.236:8080",
  "version": "7.5.0",
  "user": {
    "uid": "<userUid>",
    "name": "<平台内部用户名>",
    "caption": "<登录账号>",
    "roles": ["designer", "navigator", "report-designer", "report-filler"]
  }
}
```

---

## ac_list_nodes

扁平列出目录树。

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| types | string | 否 | 默认 `1003,2003`；加 `60` 可一并列出故事板 |
| filter | string | 否 | 名称模糊过滤 |

**出参**
```json
{ "count": 1, "nodes": [
  { "uid": "aba998e1-...", "name": "北方稀土和中国稀土", "type": 2003, "puid": "root", "root": true, "createTime": "2026-10-26 19:31:54.295" }
]}
```

---

## ac_create_folder

新建故事板目录（type=2003）。

| 参数 | 类型 | 必填 |
|---|---|---|
| name | string | 是 |
| puid | string | 是 | 父目录 uid，根用 `proot` |

**出参** `{ "created": true, "uid": "...", "name": "..." }`

---

## ac_create_storyboard

新建故事板（type=60）。

| 参数 | 类型 | 必填 |
|---|---|---|
| name | string | 是 |
| puid | string | 是 |

**出参**
```json
{ "created": true, "storyUid": "dd4e929b-...", "name": "...", "url": "http://192.168.2.236:8080/web/story/dd4e929b-.../60/..." }
```

---

## ac_rename_node

| 参数 | 类型 | 必填 |
|---|---|---|
| type | string | 是 | 2003 或 60 |
| uid | string | 是 |
| name | string | 是 |

**出参** `{ "renamed": true, "uid": "...", "name": "..." }`

---

## ac_delete_node

不可恢复，调用前需用户确认。

| 参数 | 类型 | 必填 |
|---|---|---|
| type | string | 是 |
| uid | string | 是 |

**出参** `{ "deleted": true, "uid": "..." }`

---

## ac_move_node

| 参数 | 类型 | 必填 |
|---|---|---|
| type | string | 是 |
| uid | string | 是 |
| targetUid | string | 是 |
| mode | `move`\|`copy` | 否，默认 move |

**出参** `{ "done": true, "mode": "copy", "uid": "...", "targetUid": "..." }`

> `mode=copy` 复制的名称会带「- 副本」后缀。

---

## ac_story_get

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| storyUid | string | 是 |
| summaryOnly | boolean | 否 | 默认 true，返回摘要 |

**出参（summaryOnly=true）**
```json
{ "uid": "...", "name": "...", "type": 60, "puid": "...",
  "pages": [{ "index": 0, "name": "页面1", "visualCount": 1 }],
  "chartCount": 1, "url": "..." }
```
`summaryOnly=false` 返回完整模型（可能数百 KB，谨慎）。

---

## ac_story_list_charts

**出参**
```json
{ "storyUid": "...", "name": "...", "count": 1, "charts": [
  { "uid": "...", "page": "页面1", "pageIndex": 0,
    "title": "总资产周转天数分析", "chartType": "bar",
    "dimensions": ["gsmc", "bbrq_year"], "measures": ["yysr"],
    "layout": { "x": 0, "y": 0, "width": 400, "height": 300 } }
]}
```

---

## ac_dataset_fields

从故事板已有图表反查数据集元数据，用于取字段编码。

**出参**
```json
{ "tableId": "5f5eb569-...", "tableName": "北方稀土和中国稀土", "tableType": 30,
  "fields": [{ "code": "yysr", "name": "营业收入", "fieldType": "MEASURE", "dataType": "NUMBER" }],
  "dateDerivedFields": { "bbrq": [{ "code": "bbrq_year", "name": "年_报表日期" }] } }
```

---

## ac_chart_clone

把另一个故事板中已有图表克隆进目标故事板。**平台唯一已验证的建图通道，落库生效。**

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| storyUid | string | 是 | 目标故事板 |
| sourceVizUid | string | 是 | 源图表的 dataview uid |
| title | string | 否 | 克隆后改名 |

**出参**
```json
{ "cloned": true, "chartUid": "29c3300d-...", "title": "营业收入对比",
  "chartType": "bar", "measures": ["yysr"],
  "note": "维度/度量沿用源图表；平台 save 不持久化这两个字段，需在 UI 调整" }
```

> 源图表可以来自任意故事板（不限于本板），只要当前账号有读权限。

---

## ac_chart_rename

改图表标题。`save` 会持久化 `name`。

| 参数 | 类型 | 必填 |
|---|---|---|
| storyUid | string | 是 |
| chartUid | string | 是 |
| title | string | 是 |

**出参** `{ "chartUid": "...", "title": "新标题" }`

---

## ac_chart_delete

删除图表（写入 `delDataviewUids`，真正删库）。

| 参数 | 类型 | 必填 |
|---|---|---|
| storyUid | string | 是 |
| uids | string[] | 是 | 传 `["*"]` 清空全部 |

**出参** `{ "removed": 4, "uids": ["..."] }`

---

## 关于「按字段新建图表」

`POST /ds/story/save` 对嵌套的 `dataview.dimension` / `dataview.measure` **不做持久化**：
接口返回 `result:0`，但 GET 回读仍是旧值（已用同一图表改 yysr→jlr 反复验证）。
因此本服务**不提供** `ac_chart_add` 这类按字段建图的工具——避免给出“成功”的假象。

需要按任意科目出图时：
1. `ac_chart_clone` 克隆一个结构接近的图表；
2. `ac_chart_rename` 改名；
3. 在分析云 UI 里点开该图表，把维度/度量换成目标字段（2 次点击）。

字段编码见 `charts.md`。

---

## 错误码

| error | 触发 | 建议 |
|---|---|---|
| `AUTH_REQUIRED` | 401/403、未配置 AC_SESSION_ID | 重新取 SHAREJSESSIONID |
| `API_ERROR` | `result!=0` / `success:false` | 看 `message` 与 `path` |
| `INTERNAL` | 网络不可达、超时、非 JSON 响应 | 检查 baseUrl 与网络 |
