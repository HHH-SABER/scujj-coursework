---
name: analysis-cloud-storyboard
description: 用友分析云「分析设计/故事板」的读写操作。当需要在 192.168.2.236:8080 的分析云里查看目录树、新建/重命名/删除/移动故事板与文件夹、读取故事板模型、列出图表清单时使用。涉及分镜、故事板、看板、stoyboard 等词时触发。
---

# 用友分析云 · 故事板（分镜）操作

## 这个 Skill 能做什么

面向**用友分析云 V7.5.0** 的 `/web/workbench/storyboard`（菜单名「分析设计」）：

| 能力 | 状态 | 说明 |
|---|---|---|
| 会话校验 | ✅ 已验证 | `/bq_self/dt/login/userLoginInfo` |
| 目录树读取 | ✅ 已验证 | `loadtree/1003,2003` |
| 新建文件夹 / 故事板 | ✅ 已验证 | `entitymgr/create`、`ds/story/save`(uid=null) |
| 重命名 / 删除 / 移动 / 复制 | ✅ 已验证 | `entitymgr/rename|delete|moveto|copyto` |
| 读取故事板模型 | ✅ 已验证 | `ds/story/get/{uid}` |
| 列出图表清单 | ✅ 已验证 | 从模型里解析 dataviewObjs |
| **新建图表（任意维度/度量）** | ✅ 已验证 | `dashboard/dataview/save/{storyUid}` |
| **改写图表维度/度量** | ✅ 已验证 | 同上 |
| 改图表标题 / 位置 | ✅ 已验证 | `ds/story/save` |
| 克隆 / 删除图表 | ✅ 已验证 | `ds/story/insert`、`delDataviewUids` |

## 先决条件：拿到会话

分析云**没有可编程登录**（登录接口 `/console/login/go` 走加密表单 + 图片验证码）。会话只能来自：

1. **课程平台 SSO（推荐）**
   `数智实践教学平台 192.168.2.235:3000/runner_web` → 课程「财务大数据分析与决策」→ 项目 → 任务 →「进入系统」→ 自动落到分析云并写入 `SHAREJSESSIONID`。
2. **浏览器手动登录** `http://192.168.2.236:8080/web/login`。

拿到后从浏览器 Cookie 取 `SHAREJSESSIONID`，配置到环境变量：

```bash
export AC_BASE_URL="http://192.168.2.236:8080"
export AC_SESSION_ID="<SHAREJSESSIONID 的值>"
```

> Cookie 是 httpOnly，只能从浏览器的「应用 → Cookie」或 CDP `Network.getAllCookies` 取。

## 实体类型对照（容易搞错）

| type | 含义 |
|---|---|
| `1003` | 故事板目录根（如「我的故事板」`proot`） |
| `2003` | **文件夹/目录**（如「北方稀土和中国稀土」） |
| `60` | **故事板本体**（如「营运能力分析」） |

> 注意：`2003` 是目录不是故事板。`ds/story/get` 只对 `60` 有效，传 `2003` 会返回
> `Property or field 'buid' cannot be found on null`。

## 使用 MCP

```json
{
  "mcpServers": {
    "analysis-cloud-storyboard": {
      "command": "node",
      "args": ["<绝对路径>/analysis-cloud-kit/mcp-server/src/server.js"],
      "env": {
        "AC_BASE_URL": "http://192.168.2.236:8080",
        "AC_SESSION_ID": "<SHAREJSESSIONID>"
      }
    }
  }
}
```

工具清单见 `references/tools.md`，接口契约见 `references/api.md`。

## 典型流程

**1. 定位目标目录**

```
ac_list_nodes { filter: "北方稀土" }
→ { uid: "aba998e1-...", name: "北方稀土和中国稀土", type: 2003 }
```

**2. 在该目录下建看板**

```
ac_create_storyboard { name: "盈利能力分析看板", puid: "aba998e1-..." }
→ { storyUid: "dd4e929b-...", url: ".../web/story/dd4e929b-.../60/..." }
```

**3. 查该看板现有图表**

```
ac_story_list_charts { storyUid: "dd4e929b-..." }
```

**4. 取数据集字段（构造图表前必查）**

```
ac_dataset_fields { storyUid: "<已有图表的故事板 uid>" }
→ 返回字段编码（yysr/jlr/mll/...），以及派生日期字段 bbrq_year
```

## 关键契约（必读，全是实测踩出来的）

1. **`/ds/story/save` 不写图表字段。** 它只持久化 `name`、`location` 等顶层字段；
   改 `dataview.dimension` / `dataview.measure` 接口返回 `result:0` 但**不落库**
   （yysr→jlr 反复验证，回读始终是 yysr）。不要用它改字段。

2. **图表字段写在 `POST /bq_self/dashboard/dataview/save/{storyUid}`。** 三个要点：
   - `uid` 传 **`dataview.parentId`（分组 id）**，不是图表 uid
   - `dataviewObjs[]` 每项把 `dataview` 的键**摊平到顶层**（只传嵌套对象会被存成 null）
   - 每项要有顶层 `name`
   - 该接口是**整组替换**语义，漏传会清空该分组下的图表

3. **新建图表 = insert 克隆骨架 + dataview/save 覆盖字段。**
   直接在 save 里塞全新 uid 会触发服务端 NPE。

4. **Content-Type 不同**：`ds/story/save` 用 `text/plain;charset=UTF-8`，
   `dashboard/dataview/save` 用 `application/json`。

5. **长表数据集用 AVG，不要 SUM。** 本数据集一行一个科目、宽表指标在每行重复，
   `SUM` 会把营收放大几十倍（曾出现 30T 的量级）。

6. **删除要显式声明。** 删图表必须把 uid 放进 `delDataviewUids`，否则只是从数组移除、
   库里仍在。

7. **实体类型别搞错。** `1003`=目录根，`2003`=文件夹，`60`=故事板。把 2003 当 60 读会报
   `Property or field 'buid' cannot be found on null`。

8. **写操作前先备份。** 改动前用 `ac_story_get {summaryOnly:false}` 存一份 JSON。

9. **数据集模型用 `datasrc` 接口取，别自己拼。**
   `GET /bq_self/dashboard/dataview/datasrc/{tableType}/{puid}/{tableId}` 返回的 `data`
   就是 `dataviewDsModel` 的完整内容（含 `bqcTable.fields`）。`tableType=27` 为上传数据集。

10. **长表数据集的时间维度可能失效。**
    实测某数据集同一公司各年度返回同一个值（年度没进 group by），任何"按年"图都会错。
    判断方法：抓 `getResultTables` 的响应，看同公司不同年度数值是否相同。若相同，换数据集。

11. **新建图表前先确认字段编码。** 用 `ac_dataset_model` 拿 `code`，不要用中文名猜。

## 本项目已备好的数据集

`指标数据集_稀土双雄_指标数据集_亿元版`（`tableId=dc3a6331-d0f2-42a8-9f83-b97a71a60b21`，type=27）

- 12 行（北方稀土 600111 / 中国稀土 000831 × 2020–2025），27 列
- 金额列**已按亿元存储**（`yysryy`=425.6317 即 425.63 亿），比率列是百分数（16.9 即 16.9%）
- 维度：`gsmc`(公司名称)、`nd`(年度)
- 覆盖课程 21 个科目：`yysryy` `jlryy` `mll` `jzcsylROE` `yylrl` `zzcbclROA` `yyjll`
  `ldbl` `sdbl` `xjbl` `zcfzl` `zzczzts` `gdzczzts` `ldzczzts` `yszkzzts`
  `zzczcl` `xssrzcl` `jlrzcl` `zzczclyy` `xssrzclyy` `jlrzclyy`

## 排错

| 现象 | 原因 | 处理 |
|---|---|---|
| `未登录或登录超时` / 401 | 会话过期 | 重新走 SSO，换新的 SHAREJSESSIONID |
| `您没有权限查看！` | 该故事板不属于当前用户 | 换 uid |
| `Property or field 'buid' ...` | 把文件夹(2003)当故事板(60)读了 | 换正确 uid |
| `本次操作发生异常！` + NPE | 试图新增图表 / 缺字段 | 改用 insert 通道 |
| 改完图表没变化 | 嵌套字段未持久化 | GET 回读确认，必要时走 UI |
