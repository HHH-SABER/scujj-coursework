#!/usr/bin/env node
'use strict';

/**
 * 冒烟测试：直接以子进程启动 MCP 服务，走 stdio 调用关键工具。
 * 用法：AC_SESSION_ID=xxx node scripts/smoke.js
 */

const { spawn } = require('child_process');
const path = require('path');

const SERVER = path.join(__dirname, '..', 'src', 'server.js');
const proc = spawn(process.execPath, [SERVER], { stdio: ['pipe', 'pipe', 'inherit'] });

let buf = '';
const pending = new Map();

proc.stdout.on('data', (d) => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  }
});

let seq = 0;
function rpc(method, params) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, resolve);
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); } }, 30000);
  });
}

async function tool(name, args) {
  const r = await rpc('tools/call', { name, arguments: args });
  const text = r.result?.content?.[0]?.text || '';
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { isError: r.result?.isError, data, raw: r.error };
}

(async () => {
  console.log('--- initialize ---');
  const init = await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } });
  console.log('server:', init.result?.serverInfo);

  const list = await rpc('tools/list', {});
  console.log('tools:', list.result.tools.map((t) => t.name).join(', '));

  console.log('\n--- ac_health ---');
  const h = await tool('ac_health', {});
  console.log(h.isError ? h.data : h.data);

  console.log('\n--- ac_list_nodes (filter 北方稀土) ---');
  const n = await tool('ac_list_nodes', { filter: '北方稀土' });
  console.log(JSON.stringify(n.data).slice(0, 800));

  proc.kill();
  process.exit(0);
})().catch((e) => { console.error('SMOKE FAIL', e.message); proc.kill(); process.exit(1); });
