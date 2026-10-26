'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TEMPLATE_PATH = path.join(__dirname, '..', 'templates', 'visual-bar.json');
const PALETTE = ['rgba(0,179,158,1)', 'rgba(254,112,106,1)', 'rgba(64,73,97,1)', 'rgba(74,144,226,1)', 'rgba(248,231,28,1)', 'rgba(155,89,182,1)'];

const uuid = () => crypto.randomUUID();
const clone = (o) => JSON.parse(JSON.stringify(o));

let _template = null;
function baseTemplate() {
  if (!_template) _template = JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8'));
  return clone(_template);
}

/**
 * 由模板生成一个图表对象
 * @param {object} spec
 * @param {string} spec.title
 * @param {string} spec.chartType  bar | line | pie | barStack | biaxial ...（见 references/charts.md）
 * @param {Array<{fieldCode:string, showName?:string}>} spec.dimensions
 * @param {Array<{fieldCode:string, showName:string, aggType?:string, color?:string}>} spec.measures
 * @param {object} [spec.layout] {x,y,width,height}
 * @param {string} spec.parentId 故事板 uid
 * @param {number} [spec.zIndex]
 */
function buildVisual(spec) {
  const v = baseTemplate();
  const uid = uuid();
  const layout = spec.layout || { x: 0, y: 0, width: 640, height: 360 };

  v.uid = uid;
  v.type = 'datavizComponent';
  v.location = {
    anaObjUid: uid,
    zIndex: spec.zIndex || 1,
    x: layout.x,
    y: layout.y,
    width: layout.width,
    height: layout.height,
    isKeepRatio: false,
  };
  v.resultTable = null;
  v.userStyle = null;

  const d = v.dataview;
  d.uid = uid;
  d.parentId = spec.parentId;
  d.name = spec.title || '图表';
  d.chartType = spec.chartType || 'bar';
  d.subType = null;

  d.dimension.dimensionItems = (spec.dimensions || []).map((dim, i) => ({
    fieldCode: dim.fieldCode,
    alias: null,
    sortType: dim.sortType || 'None',
    sortValues: null,
    sortByItem: null,
    isFunc: Boolean(dim.isFunc),
    showName: dim.showName || dim.fieldCode,
    visible: 1,
    orderBy: dim.orderBy !== undefined ? dim.orderBy : i,
    tablePosition: null,
    isCol: false,
    dateType: dim.dateType || 'NONE',
    levelCode: null,
    isMerge: false,
    mergeGroupVO: null,
    dataFormat: null,
  }));

  d.measure.measureItems = (spec.measures || []).map((m, i) => {
    const alias = `${m.fieldCode}_${i + 1}`;
    return {
      fieldCode: m.fieldCode,
      alias,
      sortType: 'None',
      sortValues: null,
      sortByItem: null,
      isFunc: false,
      showName: m.showName || m.fieldCode,
      visible: 1,
      orderBy: i,
      tablePosition: null,
      aggType: m.aggType || 'SUM',
      percent: m.percent || null,
      dataFormat: m.dataFormat || null,
      ismain: i === 0,
      axisType: m.axisType || 'bar',
      innerDimension: null,
      innerDisplay: 'number',
      advanceCalcType: m.advanceCalcType || 'NONE',
      advanceCalcVO: null,
    };
  });

  d.color = JSON.stringify({
    colorItems: d.measure.measureItems.map((m, i) => ({
      spectrumId: uuid(),
      alias: m.alias,
      fieldCode: m.fieldCode,
      type: 'existedMes',
      color: (spec.measures[i] && spec.measures[i].color) || PALETTE[i % PALETTE.length],
    })),
  });

  // 标题显示在图表内部（storyboard 无独立标题组件时）
  try {
    const disp = JSON.parse(d.display);
    disp.title = spec.title || '';
    d.display = JSON.stringify(disp);
  } catch { /* 保持模板原值 */ }

  return v;
}

/** 列出故事板中全部图表 */
function listCharts(model) {
  const out = [];
  (model.dashboardObjs || []).forEach((page, pi) => {
    (page.dataviewObjs || []).forEach((v) => {
      out.push({
        uid: v.uid,
        page: page.name,
        pageIndex: pi,
        title: v.dataview?.name,
        chartType: v.dataview?.chartType,
        dimensions: (v.dataview?.dimension?.dimensionItems || []).map((x) => x.fieldCode),
        measures: (v.dataview?.measure?.measureItems || []).map((x) => x.fieldCode),
        layout: v.location && { x: v.location.x, y: v.location.y, width: v.location.width, height: v.location.height },
      });
    });
  });
  return out;
}

/** 追加图表 */
function addChart(model, spec) {
  if (!model.dashboardObjs || !model.dashboardObjs.length) {
    model.dashboardObjs = [{ name: '页面1', dataviewObjs: [], uid: null }];
  }
  const page = model.dashboardObjs[0];
  page.dataviewObjs = page.dataviewObjs || [];
  const v = buildVisual({ ...spec, parentId: model.uid || spec.parentId });
  page.dataviewObjs.push(v);
  return v;
}

/** 删除图表，返回被删 uid 列表 */
function removeCharts(model, uids) {
  const set = new Set(uids);
  const removed = [];
  (model.dashboardObjs || []).forEach((page) => {
    page.dataviewObjs = (page.dataviewObjs || []).filter((v) => {
      if (set.has(v.uid)) {
        removed.push(v.uid);
        return false;
      }
      return true;
    });
  });
  return removed;
}

/** 自动网格排版：每行 2 个 */
function autoLayout(index, { width = 660, height = 380, gap = 12 } = {}) {
  const col = index % 2;
  const row = Math.floor(index / 2);
  return { x: 10 + col * (width + gap), y: 10 + row * (height + gap), width, height };
}

module.exports = { buildVisual, listCharts, addChart, removeCharts, autoLayout, PALETTE, uuid };
