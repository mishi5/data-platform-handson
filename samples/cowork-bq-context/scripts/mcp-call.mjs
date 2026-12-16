#!/usr/bin/env node
// Google 管理のリモート MCP サーバー（Knowledge Catalog / BigQuery）を、
// gcloud のユーザー認証のトークンで直接呼ぶ検証用スクリプト（依存パッケージなし）。
// plugin には入れない（Chat と Cowork の plugin にはスクリプトを置かない方針のため）。
//
//   node scripts/mcp-call.mjs --server dataplex --list
//       tools/list の結果（ツール名・readOnlyHint・destructiveHint）を出す
//   node scripts/mcp-call.mjs --server dataplex search_entries '<引数の JSON>'
//   node scripts/mcp-call.mjs --server bigquery execute_sql_readonly '<引数の JSON>'
//       initialize → tools/list → tools/call の順に呼び、結果の本文を出す
//
// リポジトリの最上位で実行する（上の `scripts/mcp-call.mjs` は
// `samples/cowork-bq-context/scripts/mcp-call.mjs` と読み替える）。
//
// 安全のための制限:
// - tools/list の annotations.readOnlyHint が true でないツール（execute_sql、upsert_entry など）は呼ばずに止める。
// - execute_sql_readonly を dryRun なしで呼ぶときは、先に同じ引数で dryRun を流し、
//   totalBytesProcessed が --max-bytes（既定 10 MB）を超えたら実行しない。
//   BigQuery の MCP には maximumBytesBilled の引数が無いため、ここで止める。
// - アクセストークンは実行時に `gcloud auth print-access-token` で取り、表示もファイルへの保存もしない。

import { execFileSync } from 'node:child_process';

const ENDPOINTS = {
  dataplex: 'https://dataplex.googleapis.com/mcp',
  bigquery: 'https://bigquery.googleapis.com/mcp',
};

function parseArgs(argv) {
  const args = { server: undefined, project: 'data-platform-handson-1223', list: false, maxBytes: 10 * 1024 * 1024, rest: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--server') args.server = argv[++i];
    else if (argv[i] === '--project') args.project = argv[++i];
    else if (argv[i] === '--max-bytes') args.maxBytes = Number(argv[++i]);
    else if (argv[i] === '--list') args.list = true;
    else args.rest.push(argv[i]);
  }
  return args;
}

function accessToken() {
  return execFileSync('gcloud', ['-q', 'auth', 'print-access-token'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

/** JSON-RPC を1回送り、result を返す。SSE（text/event-stream）で返ってきても読む。 */
async function rpc(endpoint, token, project, id, method, params) {
  const res = await fetch(endpoint, {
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

function print(result) {
  if (result.structuredContent) console.log(JSON.stringify(result.structuredContent, null, 2));
  else for (const c of result.content ?? []) console.log(c.type === 'text' ? c.text : JSON.stringify(c));
}

async function main(argv) {
  const args = parseArgs(argv);
  const endpoint = ENDPOINTS[args.server];
  if (!endpoint || (!args.list && args.rest.length < 1)) {
    console.error('使い方: node scripts/mcp-call.mjs --server (dataplex|bigquery) [--project P] [--max-bytes N] (--list | <ツール名> \'<引数の JSON>\')');
    return 2;
  }
  const token = accessToken();
  await rpc(endpoint, token, args.project, 1, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'cowork-bq-context-mcp-call', version: '0.1.0' },
  });
  const { tools } = await rpc(endpoint, token, args.project, 2, 'tools/list', {});
  if (args.list) {
    for (const t of tools) {
      const a = t.annotations ?? {};
      console.log(`${t.name}\treadOnlyHint=${a.readOnlyHint === true}\tdestructiveHint=${a.destructiveHint === true}`);
    }
    return 0;
  }
  const [name, json = '{}'] = args.rest;
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`ツール ${name} は tools/list に無い`);
  if (tool.annotations?.readOnlyHint !== true) {
    throw new Error(`ツール ${name} は読み取り専用ではない（readOnlyHint が true でない）ので呼ばない`);
  }
  const params = JSON.parse(json);

  if (name === 'execute_sql_readonly' && params.dryRun !== true) {
    const dry = await rpc(endpoint, token, args.project, 3, 'tools/call', { name, arguments: { ...params, dryRun: true } });
    if (dry.isError) {
      print(dry);
      return 1;
    }
    const bytes = Number(dry.structuredContent?.totalBytesProcessed ?? NaN);
    console.error(`dryRun: totalBytesProcessed=${bytes}`);
    if (!Number.isFinite(bytes) || bytes > args.maxBytes) {
      throw new Error(`処理バイト数 ${bytes} が上限 ${args.maxBytes} を超える（または読めない）ので実行しない`);
    }
  }

  const result = await rpc(endpoint, token, args.project, 4, 'tools/call', { name, arguments: params });
  print(result);
  return result.isError ? 1 : 0;
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (err) => { console.error(`エラー: ${err.message}`); process.exitCode = 1; },
);
