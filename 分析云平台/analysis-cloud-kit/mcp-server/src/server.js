#!/usr/bin/env node
'use strict';

/**
 * 用友分析云 · 故事板（分镜）MCP 服务
 * 传输：stdio，换行分隔 JSON-RPC 2.0，无第三方依赖。
 */

const readline = require('readline');
const { ACClient, ApiError, AuthError } = require('./client');
const { listCharts, autoLayout } = require('./story');
const { cloneChart, clearCharts, renameChart, applyChart, getDatasetModel, createChartOnDataset } = require('./charts');

/** 模板图表：取本板已有图表，或回退到已知的可复用图表 */
const FALLBACK_TEMPLATE = process.env.AC_TEMPLATE_VIZ || '12dce045-dbaa-40b8-bd04-ac6b316ccf12';
async function defaultTemplateUid(client, storyUid) {
  const m = await client.storyGet(storyUid);
  const first = (m.dashboardObjs?.[0]?.dataviewObjs || [])[0];
  return first ? first.uid : FALLBACK_TEMPLATE;
}

const NAME = 'analysis-cloud-storyboard';
const VERSION = '1.0.0';
const PROTOCOL = '2024-11-05';

const client = new ACClient();
const log = (...a) => process.stderr.write('[ac-mcp] ' + a.join(' ') + '\n');

// ---------------------------------------------------------------- 工具定义

const S = {
  types: { type: 'string', description: "实体类型，逗号分隔。1003=目录根, 2003=故事板目录(文件夹), 60=故事板本体。默认 '1003,2003'" },
  storyUid: { type: 'string', description: '故事板 uid（type=60 的实体）' },
  name: { type: 'string', description: '名称' },
  uid: { type: 'string', description: '实体 uid' },
};

const TOOLS = [
  {
    name: 'ac_health',
    description: '检查分析云连通性与登录态。返回服务版本、当前用户与角色。会话失效时抛 AUTH_REQUIRED。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'ac_list_nodes',
    description: '列出故事板目录树（扁平化）。用于定位目标目录 uid、查找故事板。',
    inputSchema: {
      type: 'object',
      properties: { types: S.types, filter: { type: 'string', description: '按名称模糊过滤（可选）' } },
      additionalProperties: false,
    },
  },
  {
    name: 'ac_create_folder',
    description: '在指定父目录下新建故事板目录（文件夹，type=2003）。',
    inputSchema: {
      type: 'object',
      properties: { name: S.name, puid: { type: 'string', description: '父目录 uid；根目录用 proot' } },
      required: ['name', 'puid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_create_storyboard',
    description: '新建故事板（type=60），返回 uid 与新故事板 URL。可指定 puid 挂到某个目录下。',
    inputSchema: {
      type: 'object',
      properties: { name: S.name, puid: { type: 'string', description: '父目录 uid；根目录用 proot' } },
      required: ['name', 'puid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_rename_node',
    description: '重命名目录或故事板。',
    inputSchema: {
      type: 'object',
      properties: { type: { type: 'string', description: '实体类型：2003 或 60' }, uid: S.uid, name: S.name },
      required: ['type', 'uid', 'name'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_delete_node',
    description: '删除目录或故事板。不可恢复，调用前需确认。',
    inputSchema: {
      type: 'object',
      properties: { type: { type: 'string' }, uid: S.uid },
      required: ['type', 'uid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_move_node',
    description: '移动实体到目标目录。mode=move 移动，mode=copy 复制。',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['move', 'copy'], description: '默认 move' },
        type: { type: 'string' },
        uid: S.uid,
        targetUid: { type: 'string', description: '目标父目录 uid' },
      },
      required: ['type', 'uid', 'targetUid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_story_get',
    description: '读取故事板完整模型（页面、图表、筛选器）。大对象，除非需要排查结构，否则优先用 ac_story_list_charts。',
    inputSchema: {
      type: 'object',
      properties: { storyUid: S.storyUid, summaryOnly: { type: 'boolean', description: '仅返回摘要（默认 true）' } },
      required: ['storyUid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_story_list_charts',
    description: '列出故事板内所有图表：标题、图表类型、维度、度量、位置。',
    inputSchema: {
      type: 'object',
      properties: { storyUid: S.storyUid },
      required: ['storyUid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_dataset_model',
    description: '读取数据集模型（字段 code/name/类型），用于构造图表。上传的数据集 tableType=27、puid=proot。',
    inputSchema: {
      type: 'object',
      properties: {
        tableId: { type: 'string', description: '数据集实体 uid（loadtree 里 type=27 的节点）' },
        tableType: { type: 'number', description: '默认 27（数据准备上传的数据集）', default: 27 },
        puid: { type: 'string', description: '默认 proot', default: 'proot' },
      },
      required: ['tableId'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_chart_create',
    description:
      '在故事板中新建图表（真实写库）。维度/度量可任意指定，字段编码用 ac_dataset_fields 查。平台内部做法：先 insert 克隆一个骨架，再用 dataview/save 覆盖字段。',
    inputSchema: {
      type: 'object',
      properties: {
        storyUid: S.storyUid,
        title: { type: 'string', description: '图表标题' },
        chartType: { type: 'string', description: 'bar/line/pie/barStack/biaxial/... 默认 bar', default: 'bar' },
        dimensions: {
          type: 'array',
          description: '维度，顺序即横轴先后。如 [{"fieldCode":"bbrq_year","showName":"年度"},{"fieldCode":"gsmc","showName":"公司"}]',
          items: { type: 'object', properties: { fieldCode: { type: 'string' }, showName: { type: 'string' }, isFunc: { type: 'boolean' } }, required: ['fieldCode'] },
        },
        measures: {
          type: 'array',
          description: '度量。金额用 SUM，比率用 AVG（本数据集为长表，SUM 会重复累加）',
          items: { type: 'object', properties: { fieldCode: { type: 'string' }, showName: { type: 'string' }, aggType: { type: 'string' } }, required: ['fieldCode'] },
        },
        layout: { type: 'object', description: '{x,y,width,height}，省略自动两列排版', properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } } },
        templateVizUid: { type: 'string', description: '骨架来源图表 uid（提供数据集绑定），默认用内置' },
        dataset: {
          type: 'object',
          description: '绑定到指定数据集；省略则沿骨架图表的原数据集',
          properties: {
            tableId: { type: 'string' },
            tableType: { type: 'number', description: '默认 27' },
            puid: { type: 'string', description: '默认 proot' },
          },
          required: ['tableId'],
        },
      },
      required: ['storyUid', 'title', 'dimensions', 'measures'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_chart_update',
    description: '就地改造已有图表的标题/类型/维度/度量并落库。',
    inputSchema: {
      type: 'object',
      properties: {
        storyUid: S.storyUid,
        chartUid: { type: 'string', description: '图表 uid' },
        title: { type: 'string' },
        chartType: { type: 'string' },
        dimensions: { type: 'array', items: { type: 'object' } },
        measures: { type: 'array', items: { type: 'object' } },
      },
      required: ['storyUid', 'chartUid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_chart_clone',
    description:
      '把另一个故事板中已有图表克隆进目标故事板（平台唯一已验证的建图通道，落库生效）。源图表可在任意故事板，需其 dataview uid。',
    inputSchema: {
      type: 'object',
      properties: {
        storyUid: S.storyUid,
        sourceVizUid: { type: 'string', description: '源图表的 dataview uid（用 ac_story_list_charts 获取）' },
        title: { type: 'string', description: '克隆后改名（可选）' },
      },
      required: ['storyUid', 'sourceVizUid'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_chart_rename',
    description: '修改图表标题（save 会持久化 name 字段）。',
    inputSchema: {
      type: 'object',
      properties: {
        storyUid: S.storyUid,
        chartUid: { type: 'string', description: '图表 uid' },
        title: { type: 'string' },
      },
      required: ['storyUid', 'chartUid', 'title'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_chart_delete',
    description: '删除故事板中的图表（写入 delDataviewUids，真正删库）。uids 传 ["*"] 表示清空全部。',
    inputSchema: {
      type: 'object',
      properties: {
        storyUid: S.storyUid,
        uids: { type: 'array', items: { type: 'string' }, description: '要删除的图表 uid；["*"] 清空全部' },
      },
      required: ['storyUid', 'uids'],
      additionalProperties: false,
    },
  },
  {
    name: 'ac_dataset_fields',
    description: '从故事板已有图表反查数据集字段清单（编码、名称、类型），用于构造图表时选字段。',
    inputSchema: {
      type: 'object',
      properties: { storyUid: S.storyUid },
      required: ['storyUid'],
      additionalProperties: false,
    },
  },
];

// ---------------------------------------------------------------- 工具实现

function pageUrl(storyUid, name = '') {
  return `${client.baseUrl}/web/story/${storyUid}/60/${encodeURIComponent(name)}`;
}

async function callTool(name, args = {}) {
  switch (name) {
    case 'ac_health': {
      const h = await client.health();
      return h;
    }

    case 'ac_list_nodes': {
      const rows = await client.flatTree(args.types || '1003,2003');
      const kw = args.filter ? String(args.filter).toLowerCase() : '';
      const list = rows
        .filter((n) => !kw || String(n.name).toLowerCase().includes(kw))
        .map((n) => ({ uid: n.uid, name: n.name, type: n.type, puid: n.puid, root: n.root, createTime: n.createTime }));
      return { count: list.length, nodes: list };
    }

    case 'ac_create_folder': {
      const j = await client.createNode(2003, { name: args.name, puid: args.puid, type: 2003 });
      return { created: true, uid: j?.data?.uid || j?.data || null, name: args.name };
    }

    case 'ac_create_storyboard': {
      const uid = await client.storyCreate({ name: args.name, puid: args.puid, type: 60 });
      return { created: true, storyUid: uid, name: args.name, url: pageUrl(uid, args.name) };
    }

    case 'ac_rename_node': {
      await client.renameNode(args.type, args.uid, args.name);
      return { renamed: true, uid: args.uid, name: args.name };
    }

    case 'ac_delete_node': {
      await client.deleteNode(args.type, args.uid);
      return { deleted: true, uid: args.uid };
    }

    case 'ac_move_node': {
      await client.transferNode(args.mode || 'move', args.type, args.uid, args.targetUid);
      return { done: true, mode: args.mode || 'move', uid: args.uid, targetUid: args.targetUid };
    }

    case 'ac_story_get': {
      const m = await client.storyGet(args.storyUid);
      if (args.summaryOnly === false) return m;
      return {
        uid: m.uid,
        name: m.name,
        type: m.type,
        puid: m.puid,
        pages: (m.dashboardObjs || []).map((p, i) => ({
          index: i,
          name: p.name,
          visualCount: (p.dataviewObjs || []).length,
        })),
        chartCount: listCharts(m).length,
        url: pageUrl(m.uid, m.name),
      };
    }

    case 'ac_story_list_charts': {
      const m = await client.storyGet(args.storyUid);
      const charts = listCharts(m);
      return { storyUid: args.storyUid, name: m.name, count: charts.length, charts };
    }

    case 'ac_dataset_model': {
      const model = await getDatasetModel(client, {
        tableId: args.tableId,
        tableType: args.tableType || 27,
        puid: args.puid || 'proot',
      });
      return {
        tableId: model.bqcTable.id,
        code: model.bqcTable.code,
        name: model.bqcTable.name,
        tableType: model.bqcTable.tableType,
        fields: (model.bqcTable.fields || []).map((f) => ({ code: f.code, name: f.name, fieldType: f.fieldType, dataType: f.dataType })),
      };
    }

    case 'ac_chart_create': {
      const tplUid = args.templateVizUid || (await defaultTemplateUid(client, args.storyUid));
      const idx = listCharts(await client.storyGet(args.storyUid)).length;
      const layout = args.layout || autoLayout(idx);

      if (args.dataset && args.dataset.tableId) {
        const r = await createChartOnDataset(client, args.storyUid, {
          title: args.title,
          chartType: args.chartType || 'bar',
          dimensions: args.dimensions,
          measures: args.measures,
          layout,
          dataset: { tableId: args.dataset.tableId, tableType: args.dataset.tableType || 27, puid: args.dataset.puid || 'proot' },
          templateVizUid: tplUid,
        });
        return { created: true, ...r, verifiedTable: true };
      }

      const visual = await cloneChart(client, args.storyUid, tplUid);
      await applyChart(client, args.storyUid, visual, {
        title: args.title,
        chartType: args.chartType || 'bar',
        dimensions: args.dimensions,
        measures: args.measures,
        layout,
      });
      const check = await client.storyGet(args.storyUid);
      const saved = (check.dashboardObjs[0].dataviewObjs || []).find((v) => v.uid === visual.uid);
      return {
        created: true,
        chartUid: visual.uid,
        title: saved?.dataview?.name,
        chartType: saved?.dataview?.chartType,
        dimensions: (saved?.dataview?.dimension?.dimensionItems || []).map((x) => x.fieldCode),
        measures: (saved?.dataview?.measure?.measureItems || []).map((x) => `${x.fieldCode}:${x.aggType}`),
        verified: Boolean(saved),
      };
    }

    case 'ac_chart_update': {
      const m = await client.storyGet(args.storyUid);
      let target = null;
      (m.dashboardObjs || []).forEach((p) => (p.dataviewObjs || []).forEach((v) => { if (v.uid === args.chartUid) target = v; }));
      if (!target) throw new Error(`图表不存在：${args.chartUid}`);
      const r = await applyChart(client, args.storyUid, target, {
        title: args.title,
        chartType: args.chartType,
        dimensions: args.dimensions,
        measures: args.measures,
      });
      return { updated: true, ...r };
    }

    case 'ac_chart_clone': {
      const v = await cloneChart(client, args.storyUid, args.sourceVizUid);
      if (args.title) {
        await renameChart(client, args.storyUid, v.uid, args.title);
        v.dataview.name = args.title;
      }
      return {
        cloned: true,
        chartUid: v.uid,
        title: v.dataview?.name,
        chartType: v.dataview?.chartType,
        measures: (v.dataview?.measure?.measureItems || []).map((x) => x.fieldCode),
        note: '维度/度量沿用源图表；平台 save 不持久化这两个字段，需在 UI 调整',
      };
    }

    case 'ac_chart_rename': {
      return renameChart(client, args.storyUid, args.chartUid, args.title);
    }

    case 'ac_chart_delete': {
      if ((args.uids || []).includes('*')) return clearCharts(client, args.storyUid);
      const m = await client.storyGet(args.storyUid);
      const uids = args.uids || [];
      (m.dashboardObjs || []).forEach((p) => {
        p.dataviewObjs = (p.dataviewObjs || []).filter((v) => !uids.includes(v.uid));
      });
      m.delDataviewUids = uids;
      m.delNoDataviewUids = [];
      await client.storySave(m);
      return { removed: uids.length, uids };
    }

    case 'ac_dataset_fields': {
      const m = await client.storyGet(args.storyUid);
      const page = (m.dashboardObjs || [])[0] || {};
      const first = (page.dataviewObjs || [])[0];
      const t = first?.dataviewDsModel?.bqcTable;
      if (!t) return { error: '该故事板尚无图表，无法反查数据集字段；请先用 ac_chart_add 建一个图表' };
      return {
        tableId: t.id,
        tableName: t.name,
        tableType: t.tableType,
        fields: (t.fields || []).map((f) => ({ code: f.code, name: f.name, fieldType: f.fieldType, dataType: f.dataType })),
        dateDerivedFields: first.dataviewDsModel.dateFields || {},
      };
    }

    default:
      throw new ApiError(`未知工具：${name}`);
  }
}

// ---------------------------------------------------------------- JSON-RPC

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}
function ok(id, result) {
  send({ jsonrpc: '2.0', id, result });
}
function fail(id, code, message, data) {
  send({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } });
}

async function handle(msg) {
  const { id, method, params } = msg || {};

  if (method === 'initialize') {
    return ok(id, {
      protocolVersion: PROTOCOL,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: NAME, version: VERSION },
    });
  }
  if (method === 'notifications/initialized' || method === 'initialized') return; // 通知无需响应
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') return ok(id, { tools: TOOLS });

  if (method === 'tools/call') {
    const tool = params?.name;
    const args = params?.arguments || {};
    try {
      const data = await callTool(tool, args);
      return ok(id, { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], isError: false });
    } catch (e) {
      const isAuth = e instanceof AuthError;
      const code = isAuth ? 'AUTH_REQUIRED' : e.name === 'ApiError' ? 'API_ERROR' : 'INTERNAL';
      log(`tool ${tool} failed:`, e.message);
      return ok(id, {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: code, message: e.message, path: e.path, detail: e.detail, hint: isAuth ? '请重新获取 SHAREJSESSIONID（从已登录浏览器的 Cookie 中读取）并设置环境变量 AC_SESSION_ID' : undefined }, null, 2),
          },
        ],
        isError: true,
      });
    }
  }

  if (id !== undefined) fail(id, -32601, `Method not found: ${method}`);
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  const t = line.trim();
  if (!t) return;
  let msg;
  try {
    msg = JSON.parse(t);
  } catch {
    return fail(null, -32700, 'Parse error');
  }
  if (Array.isArray(msg)) {
    msg.forEach(handle);
  } else {
    handle(msg).catch((e) => {
      log('unhandled', e);
      if (msg.id !== undefined) fail(msg.id, -32603, e.message);
    });
  }
});

log(`started v${VERSION}, base=${client.baseUrl}, session=${client.configured ? 'set' : 'MISSING'}`);
