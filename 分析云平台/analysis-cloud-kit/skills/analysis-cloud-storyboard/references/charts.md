# 图表类型与字段映射

## 平台内置图表类型（35 类）

来源：分析云前端 webpack chunk 清单（`b.e` 映射）。

| 类别 | chartType |
|---|---|
| 柱状 | `barY`、`barYStack`、`barStack`、`barYProgress`、`barWaterfall` |
| 条形 | `bar`（水平条） |
| 折线/面积 | `line`、`areaStack` |
| 组合 | `biaxial`（双轴） |
| 饼/环 | `ring`（饼）、`ringProgress`、`rose`（玫瑰） |
| 雷达/仪表 | `radar`、`gauge`、`solidGauge`、`bullet` |
| 分布 | `scatter`、`bubble`、`heatmap`、`histogram` |
| 关系/层次 | `sankey`、`treemap`、`circularRelation` |
| 漏斗/其他 | `funnel`、`pictorialBar`、`liquidfillProgress`、`wordCloud`、`regression` |
| 地图 | `chinaMap`、`scatterChinaMap`、`provinceVectorMap`、`worldMap` |
| 特殊 | `3d`、`custom`、`customHighchart`、`table`、`text` |

---

## 本项目数据集字段（北方稀土和中国稀土）

`tableId = 5f5eb569-a860-40f0-bbc3-7a7484144817`，`tableType = 30`（实时）

### 维度

| code | 名称 |
|---|---|
| `zqdm` | 证券代码 |
| `gsmc` | 公司名称 |
| `bblx` | 报表类型 |
| `xmfl` | 项目分类 |
| `kmmc` | 科目名称 |
| `bbrq` | 报表日期（DATETIME） |
| `dw` | 单位 |
| `sjly` | 数据来源 |

### 派生日期维度

`bbrq_year`（年）、`bbrq_quarter`（季）、`bbrq_month`（月）、`bbrq_week`（周）

### 度量

| code | 名称 | 单位 |
|---|---|---|
| `yysr` | 营业收入 | 元 |
| `yycb` | 营业成本 | 元 |
| `ml` | 毛利 | 元 |
| `mll` | 毛利率 | 小数 |
| `yffy` / `yffyl` | 研发费用 / 研发费用率 | 元 / 小数 |
| `xsfy` / `glfy` / `cwfy` | 销售 / 管理 / 财务费用 | 元 |
| `yylr` | 营业利润 | 元 |
| `lrze` | 利润总额 | 元 |
| `jlr` | 净利润 | 元 |
| `gmjlr` | 归母净利润 | 元 |
| `ssgdsy` | 少数股东损益 | 元 |
| `jll` / `gmjll` | 净利率 / 归母净利率 | 小数 |
| `zczj` | 资产总计 | 元 |
| `fzhj` | 负债合计 | 元 |
| `syzqyhj` | 所有者权益合计 | 元 |
| `gmsyzqy` | 归母所有者权益 | 元 |
| `zcfzl` | 资产负债率 | 小数 |
| `ROEqm` | ROE(期末) | 小数 |
| `jyxjlje` | 经营现金流净额 | 元 |
| `tzxjlje` | 投资现金流净额 | 元 |
| `czxjlje` | 筹资现金流净额 | 元 |
| `xjjzje` | 现金净增加额 | 元 |
| `qmxjye` | 期末现金余额 | 元 |
| `jbmgsy` | 基本每股收益 | 元/股 |
| `ystb` | 营收同比 | 小数 |
| `gmjltb` | 归母净利同比 | 小数 |
| `jyxjljlr` | 经营现金流/净利润 | 小数 |

---

## 课程 21 个科目 → 字段映射

课程标准任务（第四章·投资者角度财报分析）要求的科目，与数据集实际字段对照：

### 盈利能力（7）

| 科目 | 可用字段 | 说明 |
|---|---|---|
| 营业收入分析 | `yysr` | ✅ 直接可用 |
| 净利润分析 | `jlr`、`gmjlr` | ✅ |
| 毛利率分析 | `mll` | ✅ |
| 净资产收益率分析 | `ROEqm` | ✅ |
| 营业利润率分析 | `yylr` / `yysr` | ⚠️ 无现成比率，用双轴图呈现分子分母 |
| 总资产报酬率分析 | — | ❌ 缺 EBIT，建议用 `yylr`+`zczj` 双轴替代或补计算字段 |
| 营业净利率分析 | `jll` | ✅ |

### 偿债能力（4）

| 科目 | 可用字段 | 说明 |
|---|---|---|
| 流动比率 | — | ❌ 宽表无流动资产/流动负债 |
| 速动比率 | — | ❌ 缺存货 |
| 现金比率 | `qmxjye` / `fzhj` | ⚠️ 近似（非流动负债口径） |
| 资产负债率 | `zcfzl` | ✅ |

### 营运能力（4）

| 科目 | 可用字段 | 说明 |
|---|---|---|
| 总资产周转天数 | `yysr` + `zczj` | ⚠️ 需计算 365×平均总资产/营业收入 |
| 固定资产周转天数 | — | ❌ 缺固定资产科目（长表有 `固定资产`，需按 `kmmc` 过滤） |
| 流动资产周转天数 | — | ⚠️ 长表可按 `kmmc='流动资产合计'` 取 |
| 应收账款周转天数 | — | ⚠️ 长表有 `应收账款` |

### 发展能力（6）

| 科目 | 可用字段 | 说明 |
|---|---|---|
| 总资产增长率 | `zczj` | ⚠️ 需用同比计算 |
| 销售收入增长率 | `ystb` | ✅ 已有同比 |
| 净利润增长率 | `gmjltb` | ✅ 归母净利同比近似 |
| 总资产增长量 / 销售收入增长量 / 净利润增长量 | `zczj`/`yysr`/`jlr` | ⚠️ 需差分计算 |

> **结论**：21 个科目中，**9 个可直接出图**（yysr、jlr、mll、ROEqm、jll、zcfzl、ystb、gmjltb、gmjlr），
> 其余需在分析云「数据准备」里补计算字段，或改用分子分母双轴图近似表达。
> 若要严格对齐全部 21 个科目，建议先在宽表补列：流动资产、流动负债、存货、固定资产、EBIT。

---

## 双公司对比的画法

维度顺序决定分组方式：

```json
"dimension": { "dimensionItems": [
  { "fieldCode": "bbrq_year", "showName": "年度", "orderBy": 0, "isFunc": true },
  { "fieldCode": "gsmc",      "showName": "公司", "orderBy": 1 }
]}
```

- 第一个维度 → 横轴（年度）
- 第二个维度 → 图例/系列（公司），自动形成两公司并列
- 单个维度 + 两个度量 → 同轴不同柱，适合「资产 vs 负债」

比率类字段用 `aggType: "AVG"`，金额类用 `"SUM"`。
