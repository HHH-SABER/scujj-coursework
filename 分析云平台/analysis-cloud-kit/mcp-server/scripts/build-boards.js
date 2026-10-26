#!/usr/bin/env node
'use strict';

/**
 * 生成「投资者角度财报分析」四张看板（双公司对比）。
 * 用法：AC_SESSION_ID=xxx node scripts/build-boards.js
 */

const { ACClient } = require('../src/client');
const { listCharts, addChart, autoLayout } = require('../src/story');

const PARENT = 'aba998e1-bfea-450d-8ddd-557b6185325e'; // 北方稀土和中国稀土（目录）

const YEAR = { fieldCode: 'bbrq_year', showName: '年度' };
const CO = { fieldCode: 'gsmc', showName: '公司' };

const BOARDS = [
  {
    name: '盈利能力分析看板（双公司对比）',
    charts: [
      { title: '营业收入对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }] },
      { title: '净利润对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'jlr', showName: '净利润', aggType: 'SUM' }] },
      { title: '营业利润对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'yylr', showName: '营业利润', aggType: 'SUM' }] },
      { title: '毛利率走势', chartType: 'line', dimensions: [YEAR, CO], measures: [{ fieldCode: 'mll', showName: '毛利率', aggType: 'AVG' }] },
      { title: '净利率走势', chartType: 'line', dimensions: [YEAR, CO], measures: [{ fieldCode: 'jll', showName: '净利率', aggType: 'AVG' }] },
      { title: '净资产收益率(ROE)对比', chartType: 'line', dimensions: [YEAR, CO], measures: [{ fieldCode: 'ROEqm', showName: 'ROE(期末)', aggType: 'AVG' }] },
    ],
  },
  {
    name: '偿债能力分析看板（双公司对比）',
    charts: [
      { title: '资产负债率走势', chartType: 'line', dimensions: [YEAR, CO], measures: [{ fieldCode: 'zcfzl', showName: '资产负债率', aggType: 'AVG' }] },
      { title: '资产总计对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'zczj', showName: '资产总计', aggType: 'SUM' }] },
      { title: '负债合计对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'fzhj', showName: '负债合计', aggType: 'SUM' }] },
      { title: '所有者权益合计对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'syzqyhj', showName: '所有者权益合计', aggType: 'SUM' }] },
    ],
  },
  {
    name: '营运能力分析看板（双公司对比）',
    charts: [
      { title: '营业收入对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }] },
      { title: '营业成本对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'yycb', showName: '营业成本', aggType: 'SUM' }] },
      { title: '毛利对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'ml', showName: '毛利', aggType: 'SUM' }] },
      { title: '经营现金流净额对比', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'jyxjlje', showName: '经营现金流净额', aggType: 'SUM' }] },
    ],
  },
  {
    name: '发展能力分析看板（双公司对比）',
    charts: [
      { title: '营业收入同比', chartType: 'line', dimensions: [YEAR, CO], measures: [{ fieldCode: 'ystb', showName: '营收同比', aggType: 'AVG' }] },
      { title: '归母净利润同比', chartType: 'line', dimensions: [YEAR, CO], measures: [{ fieldCode: 'gmjltb', showName: '归母净利同比', aggType: 'AVG' }] },
      { title: '营业收入趋势', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'yysr', showName: '营业收入', aggType: 'SUM' }] },
      { title: '归母净利润趋势', chartType: 'bar', dimensions: [YEAR, CO], measures: [{ fieldCode: 'gmjlr', showName: '归母净利润', aggType: 'SUM' }] },
      { title: '基本每股收益', chartType: 'line', dimensions: [YEAR, CO], measures: [{ fieldCode: 'jbmgsy', showName: '基本每股收益', aggType: 'AVG' }] },
    ],
  },
];

(async () => {
  const c = new ACClient();
  const me = await c.whoami();
  console.log(`登录用户：${me.userCaption}（${me.userName}）`);

  const existing = await c.flatTree();
  for (const b of BOARDS) {
    let node = existing.find((n) => n.name === b.name && n.type === 60);
    let uid;
    if (node) {
      uid = node.uid;
      console.log(`\n[复用] ${b.name} → ${uid}`);
      const m = await c.storyGet(uid);
      const all = listCharts(m).map((x) => x.uid);
      if (all.length) {
        const { removeCharts } = require('../src/story');
        removeCharts(m, all);
        m.delDataviewUids = all;
        await c.storySave(m);
        console.log(`  清空旧图表 ${all.length} 个`);
      }
    } else {
      uid = await c.storyCreate({ name: b.name, puid: PARENT, type: 60 });
      console.log(`\n[新建] ${b.name} → ${uid}`);
    }

    const model = await c.storyGet(uid);
    b.charts.forEach((ch, i) => addChart(model, { ...ch, layout: autoLayout(i) }));
    await c.storySave(model);
    console.log(`  写入图表 ${b.charts.length} 个`);
    console.log(`  URL: ${c.baseUrl}/web/story/${uid}/60/${encodeURIComponent(b.name)}`);
  }
  console.log('\n完成。');
})().catch((e) => {
  console.error('FAILED:', e.name, e.message, e.path || '');
  process.exit(1);
});
