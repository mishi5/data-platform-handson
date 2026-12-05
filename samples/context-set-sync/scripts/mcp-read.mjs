#!/usr/bin/env node
// Knowledge Catalog のリモート MCP サーバー（Streamable HTTP）を、読み取り専用のツールだけで呼ぶ。
// Context Set を MCP から読めるかを手元で確かめるためのもの（依存パッケージなし）。
//
//   node scripts/mcp-read.mjs --project PROJECT_ID --list
//       tools/list の結果（ツール名と readOnlyHint）を出す
//   node scripts/mcp-read.mjs --project PROJECT_ID <ツール名> '<引数の JSON>'
//       tools/call を呼び、結果の本文を出す
//
// 例:
//   node scripts/mcp-read.mjs --project my-proj search_entries \
//     '{"projectId":"my-proj","query":"parent_entrygroup_type=context-set 売上","pageSize":5}'
//   node scripts/mcp-read.mjs --project my-proj lookup_context \
//     '{"projectId":"my-proj","location":"asia-northeast1","resources":["projects/my-proj/locations/asia-northeast1/entryGroups/ec-analytics/entries/agents"]}'
//
// - アクセストークンは実行時に `gcloud auth application-default print-access-token` で取り、
//   表示もファイルへの保存もしない。
// - 呼ぶ前に tools/list を読み、annotations.readOnlyHint が true でないツールは呼ばずに止める。
//   書き込み系のツール（upsert_entry など）をこのスクリプトから呼ぶことはできない。

import { execFileSync } from 'node:child_process';

const ENDPOINT = process.env.KC_MCP_ENDPOINT || 'https://dataplex.googleapis.com/mcp';

function parseArgs(argv) {
  const args = { project: undefined, list: false, rest: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--project') args.project = argv[++i];
    else if (argv[i] === '--list') args.list = true;
    else args.rest.push(argv[i]);
  }
  return args;
}

function accessToken() {
  return execFileSync('gcloud', ['-q', 'auth', 'application-default', 'print-access-token'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

/** JSON-RPC を1回送り、result を返す。SSE（text/event-stream）で返ってきても読む。 */
async function rpc(token, project, id, method, params) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-goog-user-project': project,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method}: HTTP ${res.status}\n${text}`);
  const body = (res.headers.get('content-type') || '').includes('text/event-stream')
    ? text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('')
    : text;
  const msg = JSON.parse(body);
  if (msg.error) throw new Error(`${method}: ${JSON.stringify(msg.error)}`);
  return msg.result;
}

async function main(argv) {
  const args = parseArgs(argv);
  if (!args.project || (!args.list && args.rest.length < 1)) {
    console.error('使い方: node scripts/mcp-read.mjs --project PROJECT_ID (--list | <ツール名> \'<引数の JSON>\')');
    return 2;
  }
  const token = accessToken();
  await rpc(token, args.project, 1, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'context-set-sync-mcp-read', version: '0.1.0' },
  });
  const { tools } = await rpc(token, args.project, 2, 'tools/list', {});
  if (args.list) {
    for (const t of tools) console.log(`${t.name}\treadOnlyHint=${t.annotations?.readOnlyHint === true}`);
    return 0;
  }
  const [name, json = '{}'] = args.rest;
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`ツール ${name} は tools/list に無い`);
  if (tool.annotations?.readOnlyHint !== true) {
    throw new Error(`ツール ${name} は読み取り専用ではない（readOnlyHint が true でない）ので呼ばない`);
  }
  const result = await rpc(token, args.project, 3, 'tools/call', { name, arguments: JSON.parse(json) });
  if (result.isError) process.exitCode = 1;
  if (result.structuredContent) console.log(JSON.stringify(result.structuredContent, null, 2));
  else for (const c of result.content ?? []) console.log(c.type === 'text' ? c.text : JSON.stringify(c));
  return process.exitCode ?? 0;
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (err) => { console.error(`エラー: ${err.message}`); process.exitCode = 1; },
);
