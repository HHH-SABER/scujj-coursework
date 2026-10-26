# 分析云接口契约（实测）

Base：`http://192.168.2.236:8080` · 产品：用友分析云 V7.5.0（React SPA）
统一返回体：`{ result: 0, mark: "00000", detail: null, data: ... , sharejsessionid }`

> 约定：`result === 0` 表示成功；`result !== 0` 时 `detail` 为错误文案。
> 部分接口返回 `{ success: false, code: 500, message }`。

---

## 鉴权

| 项 | 值 |
|---|---|
| 凭证 | Cookie `SHAREJSESSIONID`（httpOnly） |
| 未登录 | HTTP 401，body `未登录或登录超时` |
| 登录入口 | `POST /console/login/go`（multipart，字段加密 + 图片验证码，**不可脚本化**） |
| 会话来源 | 课程平台 SSO：`http://192.168.2.235:3000/xsuite_web/systemIndex/SYPT/fxy` |
| 会话自检 | `GET /bq_self/dt/login/userLoginInfo` |

**重要**：所有 POST 用 `Content-Type: text/plain;charset=UTF-8` 提交 JSON 字符串。
用 `application/json` 时 `/ds/story/save` 会抛 NPE。

---

## 目录 / 实体

### 目录树
```
GET /bq_self/dt/entitymgr/loadtree/{types}
```
`types` 逗号分隔：`1003,2003`（目录）、`1000,2000,2005,2004,2008,2090,1001`（数据集）。

返回 `data` 是以「请求的 type」为 key 的数组，元素：

```json
{ "uid": "...", "buid": "...", "name": "...", "puid": "...", "type": 60,
  "permission": 3, "writable": true, "root": false, "createTime": "2026-10-26 19:55:48.014",
  "objOrder": 1.79e12, "isPreset": false, "data": { "show_in_web": true } }
```

### 新建
```
POST /bq_self/dt/entitymgr/create/{type}
{ "name": "...", "puid": "<父uid>", "type": 2003 }
```

### 重命名
```
POST /bq_self/dt/entitymgr/rename/{type}
{ "type": 60, "uid": "...", "name": "新名称" }
```

### 删除
```
GET /bq_self/dt/entitymgr/delete/{type}/{uid}
```

### 移动 / 复制
```
GET /bq_self/dt/entitymgr/moveto/{type}/{uid}/{targetUid}
GET /bq_self/dt/entitymgr/copyto/{type}/{uid}/{targetUid}
```

### 排序
```
POST /bq_self/dt/entitymgr/reorder
```

### 显示控制
```
GET /bq_self/dt/entitymgr/updateshowinweb/{type}/{uid}/{0|1}
GET /bq_self/dt/entitymgr/updateshowinmobile/{uid}/{?}/{?}
```

---

## 故事板

### 读取
```
GET /bq_self/ds/story/get/{storyUid}
```
返回 `data`：

```jsonc
{
  "uid": "...", "buid": "...", "name": "...", "puid": "...", "type": 60, "version": 70500,
  "pageProperty": "<JSON 字符串>",   // pageSet/storyScreen/autoRefresh/page{uid:{background,compBorderStyle}}
  "dashboardObjs": [{
    "name": "页面1", "uid": "<pageUid>", "theme": { "id": "classic_blue", ... },
    "dataviewObjs": [ /* 图表，见下 */ ],
    "textDataViewObjs": [], "imageDataViewObjs": [], "iframeDataViewObjs": [],
    "tabDataViewObjs": [], "filterDataViewObjs": [], "threeDataviewObjs": []
  }],
  "filters": [], "titlePage": "<JSON>", "storyParams": "..."
}
```

### 图表对象

```jsonc
{
  "uid": "<uuid>", "type": "datavizComponent", "version": 0,
  "location": { "anaObjUid": "<同上>", "zIndex": 12, "x": 400, "y": 340,
                "width": 400, "height": 300, "isKeepRatio": false },
  "dataviewDsModel": {
    "dirType": 0, "achieveType": "RealTime",
    "bqcTable": { "id": "<datasetId>", "name": "...", "tableType": 30,
                  "fields": [{ "code": "yysr", "name": "营业收入",
                               "fieldType": "MEASURE", "dataType": "NUMBER" }] },
    "dateFields": { "bbrq": [{ "code": "bbrq_year", "name": "年_报表日期",
                               "expression": "datepart(bbrq,'YYYY')", "origin": "sys" }] }
  },
  "dataview": {
    "uid": "<同上>", "parentId": "<分组uid>", "name": "图表标题",
    "chartType": "bar",                       // bar / line / pie / ...
    "dimension": { "dimensionItems": [ { "fieldCode": "bbrq_year", "showName": "年度",
                    "isFunc": true, "dateType": "NONE", "orderBy": 0, "visible": 1 } ] },
    "measure": { "measureItems": [ { "fieldCode": "yysr", "alias": "yysr_1",
                    "showName": "营业收入", "aggType": "SUM", "axisType": "bar",
                    "ismain": true, "percent": null } ] },
    "filter": { "dataviewFilterItems": [] },
    "color": "<JSON 字符串 colorItems[]>",
    "display": "<JSON 字符串>", "axis": "<JSON 字符串>", "ext_info": "<JSON 字符串>"
  }
}
```

> 注意：`color` / `display` / `axis` / `ext_info` / `subline` 是 **JSON 字符串**；
> `dimension` / `measure` 是对象。

### 新建故事板
```
POST /bq_self/ds/story/save
{
  "version": 2, "name": "...", "puid": "<父目录uid>", "type": 60, "uid": null,
  "pageProperty": "{\"pageSet\":{\"type\":\"default\",\"width\":1366,\"height\":768,\"subType\":null,\"marginSpace\":0},\"storyScreen\":{\"width\":1366,\"height\":768},\"autoRefresh\":{\"enabled\":false,\"time\":5,\"unit\":0}}",
  "dashboardObjs": [{ "dataviewObjs": [], "textDataViewObjs": [], "name": "页面1", "uid": null }],
  "filters": [], "titlePage": "{\"coverType\":\"defCover\",...}"
}
→ data.uid
```

### 保存（整块覆盖）
```
POST /bq_self/ds/story/save
<完整模型> + { "delDataviewUids": [...], "delNoDataviewUids": [...] }
```

**实测行为**：
- ✅ 顶层字段（`name`、`location`）会持久化
- ❌ `dataview.dimension` / `dataview.measure` **不持久化**，接口仍返回 `result:0`
- ❌ 数组中新增一个全新 uid 的图表 → `result:1 本次操作发生异常！`（服务端 NPE）
- ✅ 删除必须把 uid 放进 `delDataviewUids`

### ★ 写入图表字段（真正的写通道）
```
POST /bq_self/dashboard/dataview/save/{storyUid}
Content-Type: application/json
{
  "uid": "<dataview.parentId，即分组 id>",
  "name": "<图表名>",
  "dataviewDsModel": { ...字段元数据... },
  "dataviewObjs": [
    { ...visual 的键,                 // uid/type/location/dataviewDsModel...
      ...dataview 的键摊平到顶层,      // chartType/dimension/measure/color...
      "name": "<图表名>" }
  ],
  "index": 0,
  "storyUid": "<storyUid>"
}
→ { result: 0 }
```

**三个必踩的坑**

| 坑 | 现象 | 正解 |
|---|---|---|
| `uid` 传成图表 uid | 该分组图表被清空 | 传 `dataview.parentId` |
| `dataviewObjs[]` 只传嵌套 `dataview` | 落库后字段全 null | 把 `dataview` 的键摊平到 item 顶层 |
| item 缺顶层 `name` | `名称不能为空!` | 每项补 `name` |

**整组替换语义**：该接口会用 `dataviewObjs` 覆盖 `uid` 对应分组下的全部图表，漏传即丢失。

### 插入可视化（克隆骨架）
```
POST /bq_self/ds/story/insert/{storyUid}
[ { "dataviewSubUid": "<源图表uid>", "type": "datavizComponent", "cancel": false } ]
→ { data: { dataview: [ <完整图表对象，已含 uid 与 parentId> ], threeDataview: [] } }
```
新建图表的推荐姿势：先用它克隆一个骨架（拿到合法 `dataviewDsModel` 与 `parentId`），
再用 `dataview/save` 覆盖维度/度量。

### 数据集模型（绑定图表用）
```
GET /bq_self/dashboard/dataview/datasrc/{tableType}/{puid}/{tableId}
→ { data: { dirType, bqcTable: { id, code, name, tableType, parentId, fields:[{code,name,fieldType,dataType}] },
            dateFields, drillLevels, funcField, groupFields, ... } }
```
`tableType`：`27` = 数据准备上传的数据集；`30` = 实时表。

这个 `data` 对象就是图表里 `dataviewDsModel` 所需的全部内容——把它整体塞进 visual 即可换绑数据集。

### 上传数据集（无纯 API，走 UI + CDP 注入文件）
```
1. 打开 /web/workbench/dataprepare，点「上 传」
2. 弹窗里出现 input[type=file]（accept=.xls,.xlsx,.csv）
3. CDP DOM.setFileInputFiles 注入本地文件
4. 选工作表 → 下一步 → 填名称/选目录 → 确定
5. 数据集出现在「我的数据」下，loadtree 里 type=27
```

### 图表取数
```
POST /bq_self/ds/story/getResultTables     # 前端渲染时调用，可用来核对聚合结果
```

---

## 数据集

| 用途 | 接口 |
|---|---|
| 数据连接列表 | `GET /bq_self/datasource/listAllDs` |
| 连接类型 | `GET /bq_self/datasource/getDsTypes` → `["NC","OTHER"]` |
| 数据集树 | `GET /bq_self/dt/entitymgr/loadtree/1000,2000,2005,2004,2008,2090,1001` |
| 图表取数 | `POST /bq_self/dashboard/dataview/exec` |

---

## 页面路由

| 路由 | 含义 |
|---|---|
| `/web/workbench/storyboard` | 分析设计（故事板列表） |
| `/web/story/{uid}/60/{name}` | 故事板编辑器 |
| `/web/workbench/dataprepare` | 数据准备（数据集） |
| `/web/workbench/datasource` | 数据连接 |
| `/web/login` | 登录页 |

---

## 服务版本

```
GET /bq_self/servermanager/version
→ { "version": "7.5.0", "dbType": "ORACLE11", "time": 2021122315411221 }
```
