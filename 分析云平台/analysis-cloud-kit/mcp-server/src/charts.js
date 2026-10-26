'use strict';

/**
 * 图表写入（平台真实写通道）
 *
 * 关键契约（实测）：
 *   POST /bq_self/dashboard/dataview/save/{storyUid}
 *   Content-Type: application/json
 *   {
 *     uid: <dataview.parentId 即分组 id>,
 *     name: <图表名>,
 *     dataviewDsModel: <数据集字段元数据>,
 *     dataviewObjs: [ { ...visual的键, ...dataview的键摊平, name } ],   // ★ 必须摊平
 *     index: <序号>,
 *     storyUid
 *   }
 *
 * 注意：dataviewObjs 采用“整组替换”语义，漏传会清空该分组下的图表。
 */

async function cloneChart(client, targetStoryUid, sourceVizUid) {
  const res = await client.post(
    `/bq_self/ds/story/insert/${targetStoryUid}`,
    [{ dataviewSubUid: sourceVizUid, type: 'datavizComponent', cancel: false }],
  );
  const arr = res?.data?.dataview || [];
  if (!arr.length) throw new Error('insert 未返回图表对象');
  return arr[0];
}

/** 把 visual.dataview 的键摊平到 item 顶层（平台保存的真实形态） */
function flattenVisual(visual) {
  const dv = visual.dataview || {};
  const item = { ...visual, ...dv, name: dv.name || visual.name };
  item.dataview = dv;
  return item;
}

/** 写入单个图表；visual 需含完整 dataview */
async function upsertChart(client, storyUid, visual, index = 0) {
  const dv = visual.dataview || {};
  if (!dv.parentId) throw new Error('visual.dataview.parentId 缺失，无法定位分组');
  const body = {
    uid: dv.parentId,
    name: dv.name || visual.name || '未命名图表',
    dataviewDsModel: visual.dataviewDsModel,
    dataviewObjs: [flattenVisual(visual)],
    index,
    storyUid,
  };
  const r = await client.raw('POST', `/bq_self/dashboard/dataview/save/${storyUid}`, {
    body,
    headers: { 'Content-Type': 'application/json' },
  });
  if (r.result !== 0) throw new Error(`保存图表失败：${r.detail || JSON.stringify(r).slice(0, 200)}`);
  return r;
}

/** 清空故事板全部图表 */
async function clearCharts(client, storyUid) {
  const m = await client.storyGet(storyUid);
  const uids = (m.dashboardObjs || []).flatMap((p) => (p.dataviewObjs || []).map((v) => v.uid));
  if (!uids.length) return { removed: 0 };
  (m.dashboardObjs || []).forEach((p) => { p.dataviewObjs = []; });
  m.delDataviewUids = uids;
  m.delNoDataviewUids = [];
  await client.storySave(m);
  return { removed: uids.length, uids };
}

/** 仅改标题（走 story save） */
async function renameChart(client, storyUid, chartUid, title) {
  const m = await client.storyGet(storyUid);
  let hit = null;
  (m.dashboardObjs || []).forEach((p) => {
    (p.dataviewObjs || []).forEach((v) => { if (v.uid === chartUid) { v.dataview.name = title; hit = v; } });
  });
  if (!hit) throw new Error(`图表不存在：${chartUid}`);
  await client.storySave(m);
  return { chartUid, title };
}

/**
 * 就地改造一个图表：改标题/图表类型/维度/度量，然后落库。
 * @param {object} spec
 * @param {Array<{fieldCode:string,showName?:string}>} [spec.dimensions]
 * @param {Array<{fieldCode:string,showName?:string,aggType?:string,color?:string}>} [spec.measures]
 */
async function applyChart(client, storyUid, visual, spec) {
  const dv = visual.dataview;

  if (spec.title) { dv.name = spec.title; }
  if (spec.chartType) { dv.chartType = spec.chartType; }
  if (spec.layout && visual.location) Object.assign(visual.location, spec.layout);

  if (spec.dimensions) {
    const base = (dv.dimension && dv.dimension.dimensionItems) || [];
    const tpl = base[0] || {};
    dv.dimension = {
      dimensionItems: spec.dimensions.map((d, i) => ({
        ...tpl,
        fieldCode: d.fieldCode,
        alias: null,
        showName: d.showName || d.fieldCode,
        orderBy: i,
        isFunc: Boolean(d.isFunc),
        dateType: d.dateType || 'NONE',
        sortType: d.sortType || 'None',
        visible: 1,
        isCol: false,
        levelCode: null,
        isMerge: false,
        mergeGroupVO: null,
        dataFormat: null,
        sortValues: null,
        sortByItem: null,
        tablePosition: null,
      })),
    };
  }

  if (spec.measures) {
    const base = (dv.measure && dv.measure.measureItems) || [];
    const tpl = base[0] || {};
    dv.measure = {
      measureItems: spec.measures.map((m, i) => ({
        ...tpl,
        fieldCode: m.fieldCode,
        alias: `${m.fieldCode}_${i + 1}`,
        showName: m.showName || m.fieldCode,
        aggType: m.aggType || tpl.aggType || 'SUM',
        ismain: i === 0,
        axisType: m.axisType || tpl.axisType || 'bar',
        orderBy: i,
        visible: 1,
        percent: null,
        dataFormat: null,
        advanceCalcType: 'NONE',
        advanceCalcVO: null,
        sortType: 'None',
        sortValues: null,
        sortByItem: null,
        tablePosition: null,
        innerDimension: null,
        innerDisplay: 'number',
        isFunc: false,
      })),
    };
  }

  if (spec.colors && dv.color) {
    try {
      const c = JSON.parse(dv.color);
      c.colorItems = dv.measure.measureItems.map((m, i) => ({
        spectrumId: c.colorItems?.[i]?.spectrumId || crypto.randomUUID(),
        alias: m.alias,
        fieldCode: m.fieldCode,
        type: 'existedMes',
        color: spec.colors[i % spec.colors.length],
      }));
      dv.color = JSON.stringify(c);
    } catch { /* 保留原色 */ }
  }

  await upsertChart(client, storyUid, visual);
  return { chartUid: visual.uid, title: dv.name, chartType: dv.chartType };
}

/**
 * 读取数据集模型（字段元数据），用于把图表绑定到指定数据集。
 * tableType: 27=上传数据集(数据准备) / 30=实时表 / 其他见平台
 */
async function getDatasetModel(client, { tableId, tableType = 27, puid = 'proot' }) {
  const r = await client.get(`/bq_self/dashboard/dataview/datasrc/${tableType}/${puid}/${tableId}`);
  if (!r.data || !r.data.bqcTable) throw new Error(`数据集模型为空：${tableId}`);
  return r.data;
}

/**
 * 在指定数据集上新建图表：克隆骨架 → 换绑数据集 → 写维度/度量。
 * @param {object} spec 同 applyChart，另需 dataset: { tableId, tableType, puid }
 */
async function createChartOnDataset(client, storyUid, spec) {
  const ds = spec.dataset || {};
  if (!ds.tableId) throw new Error('缺少 dataset.tableId');
  const model = await getDatasetModel(client, ds);

  const visual = await cloneChart(client, storyUid, spec.templateVizUid || spec.templateVizUidDefault);
  visual.dataviewDsModel = JSON.parse(JSON.stringify(model));
  if (visual.dataview) {
    visual.dataview.transferedData = null;
    visual.dataview.excVizResult = null;
  }
  await applyChart(client, storyUid, visual, spec);
  return { chartUid: visual.uid, dataset: model.bqcTable.name, fields: (model.bqcTable.fields || []).length };
}

module.exports = { cloneChart, upsertChart, applyChart, clearCharts, renameChart, flattenVisual, getDatasetModel, createChartOnDataset };
