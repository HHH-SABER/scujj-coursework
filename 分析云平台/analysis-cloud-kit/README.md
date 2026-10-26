# 用友分析云 · 故事板（分镜）Skill + MCP 套件

针对 `http://192.168.2.236:8080/web/workbench/storyboard`（分析云 V7.5.0「分析设计」）
的读写工具集。零第三方依赖，Node 18+ 直接运行。

```
analysis-cloud-kit/
├─ skills/analysis-cloud-storyboard/
│  ├─ SKILL.md                 # 技能说明、实体类型、限制、排错
│  └─ references/
│     ├─ api.md                # 接口契约（实测）
│     ├─ tools.md              # MCP 工具参数与返回
│     └─ charts.md             # 35 类图表 + 数据集字段 + 21 科目映射
└─ mcp-server/
   ├─ src/server.js            # MCP stdio 服务（13 个工具）
   ├─ src/client.js            # HTTP 客户端（鉴权/错误归一）
   ├─ src/story.js             # 故事板模型与图表构造
   ├─ templates/visual-bar.json# 真实图表模板
   └─ scripts/
      ├─ smoke.js              # 冒烟测试
      └─ build-boards.js       # 批量建看板
```

## 1. 安装

```bash
cd mcp-server
node --version    # 需 >= 18
node scripts/smoke.js   # 冒烟：需先设 AC_SESSION_ID
```

无需 `npm install`。

## 2. 配置

```bash
export AC_BASE_URL="http://192.168.2.236:8080"
export AC_SESSION_ID="<浏览器里的 SHAREJSESSIONID>"
```

**怎么拿 SHAREJSESSIONID**：它是 httpOnly Cookie，不能 `document.cookie` 读。
任选其一：
- 浏览器 开发者工具 → Application → Cookies → `http://192.168.2.236:8080`
- 从课程平台点「进入系统」跳转后，同一位置读取
- CDP：`Network.getAllCookies`

## 3. 接入 WorkBuddy / Claude Desktop

```json
{
  "mcpServers": {
    "analysis-cloud-storyboard": {
      "command": "node",
      "args": ["C:/Users/admin/Downloads/分析板 mcp/analysis-cloud-kit/mcp-server/src/server.js"],
      "env": {
        "AC_BASE_URL": "http://192.168.2.236:8080",
        "AC_SESSION_ID": "<SHAREJSESSIONID>"
      }
    }
  }
}
```

## 4. 快速验证

```bash
AC_SESSION_ID=xxx node mcp-server/scripts/smoke.js
```

期望输出：服务版本 `7.5.0`、当前用户、以及「北方稀土和中国稀土」节点。

## 能力矩阵（实测，非推测）

| 操作 | 接口 | 状态 |
|---|---|---|
| 会话校验 | `GET /bq_self/dt/login/userLoginInfo` | ✅ |
| 目录树 | `GET /bq_self/dt/entitymgr/loadtree/{types}` | ✅ |
| 新建文件夹 | `POST /bq_self/dt/entitymgr/create/2003` | ✅ |
| 新建故事板 | `POST /bq_self/ds/story/save`（uid=null） | ✅ |
| 重命名 / 删除 / 移动 / 复制 | `entitymgr/rename\|delete\|moveto\|copyto` | ✅ |
| 读故事板模型 | `GET /bq_self/ds/story/get/{uid}` | ✅ |
| 图表清单 | 解析 `dashboardObjs[].dataviewObjs` | ✅ |
| **新建图表（任意维度/度量）** | `POST /dashboard/dataview/save/{storyUid}` | ✅ |
| **改写图表维度/度量** | 同上 | ✅ |
| **换绑数据集** | `GET /dashboard/dataview/datasrc/{type}/{puid}/{id}` | ✅ |
| 上传数据集 | 数据准备 UI（无纯 API） | ⚠️ 需 CDP 注入文件 |
| 改标题 / 位置 | `POST /bq_self/ds/story/save` | ✅ |
| 克隆 / 删除图表 | `ds/story/insert`、`delDataviewUids` | ✅ |

## 工具（16 个）

`ac_health` `ac_list_nodes` `ac_create_folder` `ac_create_storyboard` `ac_rename_node`
`ac_delete_node` `ac_move_node` `ac_story_get` `ac_story_list_charts` `ac_dataset_model`
`ac_dataset_fields` `ac_chart_create` `ac_chart_update` `ac_chart_clone` `ac_chart_rename`
`ac_chart_delete`

## 已备好的数据集

`指标数据集_稀土双雄_指标数据集_亿元版`
`tableId = dc3a6331-d0f2-42a8-9f83-b97a71a60b21`（tableType=27, puid=proot）

12 行 × 27 列，金额已换算亿元、比率已换算百分数，覆盖课程 21 个科目。
用它建图示例：

```js
ac_chart_create({
  storyUid: "<看板 uid>",
  title: "营业收入分析",
  chartType: "barY",
  dimensions: [{ fieldCode: "nd", showName: "年度" }, { fieldCode: "gsmc", showName: "公司名称" }],
  measures: [{ fieldCode: "yysryy", showName: "营业收入(亿元)", aggType: "SUM" }],
  dataset: { tableId: "dc3a6331-d0f2-42a8-9f83-b97a71a60b21", tableType: 27, puid: "proot" }
})
```

> 关键坑：`ds/story/save` **不写**图表字段（返回成功但不落库）；
> 字段必须走 `dashboard/dataview/save`，且 `uid` 传 `dataview.parentId`、
> `dataviewObjs[]` 每项要把 `dataview` 的键摊平到顶层。详见 `references/api.md`。

## 已知限制

见 `skills/analysis-cloud-storyboard/SKILL.md` 的「已知限制」小节。核心两条：

1. `save` 对嵌套的 `dimension`/`measure` 不做持久化，接口却返回成功——**必须 GET 回读确认**。
2. 新增图表要走 `POST /ds/story/insert/{storyUid}`（前端复用可视化的通道），
   任意字段的数据驱动建图载荷尚未完全对齐。

## 与课程 SSO 的关系

分析云无法用账号密码脚本登录（`/console/login/go` 是加密表单 + 图片验证码）。
正确做法是复用课程平台 SSO 产生的会话：

```
runner_web(235:3000) → 课程/项目/任务 → 「进入系统」
  → POST /api/runner/class/teach/stu/task/enter  (返回 bizUrl = /xsuite_web/systemIndex/SYPT/fxy)
  → 自动打开 236:8080/web/workbench/homepage，落地即带 SHAREJSESSIONID
```

runner 侧接口鉴权为表单体携带
`userId / userName / userToken / userType / memberType / memberId / orgType / orgId / schoolId`。
