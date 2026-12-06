// news_pipeline の資料から、tech_news のテーブルの説明と使われ方を読む。
//
// - README の「データ構造」の表: テーブルの用途（書き手の文をそのまま使う）
// - collector/bq_client.py: どの関数がどのテーブルを読み書きするか（関数の docstring の1行目を添える）

import path from 'node:path';

import { SourceError, cmp, readText, toPosix } from './common.mjs';

/**
 * README の `## <heading>` の節にある表から `| \`<dataset>.<table>\` | 説明 |` の行を読む。
 * 返り値は Map<"dataset.table", 説明>。
 */
export function readReadmeTable(text, heading, label) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start === -1) throw new SourceError(`${label}: 「## ${heading}」の節がない`);
  const out = new Map();
  for (let i = start + 1; i < lines.length && !/^## /.test(lines[i]); i++) {
    const m = lines[i].match(/^\|\s*`([A-Za-z0-9_]+\.[A-Za-z0-9_]+)`\s*\|\s*(.*?)\s*\|\s*$/);
    if (m) out.set(m[1], m[2]);
  }
  if (out.size === 0) throw new SourceError(`${label}: 「## ${heading}」の節に \`dataset.table\` の行がない`);
  return out;
}

/** 関数の docstring の1行目。シグネチャの直後の最初の文が `"""` で始まるときだけ読む（SQL の `f"""` を拾わない）。 */
export function docstring(funcSource) {
  const sig = funcSource.match(/\)\s*(?:->[^\n]*?)?:[ \t]*\n/);
  if (!sig) return '';
  const rest = funcSource.slice(sig.index + sig[0].length);
  return rest.match(/^\s*[rRuU]?"""[ \t]*([^\n]*?)[ \t]*(?:\n|""")/)?.[1] ?? '';
}

/**
 * Python のモジュールから、関数ごとに参照するテーブルを読む。
 * テーブルは f-string の `{<datasetConst>}.<table>` の形で書かれている前提。
 * 返り値は [{ name, doc, reads: [...], writes: [...] }]（ファイルでの出現順）。
 */
export function readBqClient(text, datasetConst, label) {
  const funcs = [];
  const re = /^( *)def (\w+)\(/gm;
  const starts = [...text.matchAll(re)];
  if (starts.length === 0) throw new SourceError(`${label}: 関数が見つからない`);
  starts.forEach((m, n) => {
    const end = n + 1 < starts.length ? starts[n + 1].index : text.length;
    const body = text.slice(m.index, end);
    const doc = docstring(body);
    const ref = new RegExp(`\\{${datasetConst}\\}\\.(\\w+)`, 'g');
    const all = new Set([...body.matchAll(ref)].map((x) => x[1]));
    if (all.size === 0) return;
    const writes = new Set();
    const dml = new RegExp(`(?:UPDATE|DELETE\\s+FROM|INSERT\\s+INTO|MERGE(?:\\s+INTO)?)\\s+\`[^\`]*\\{${datasetConst}\\}\\.(\\w+)\``, 'g');
    for (const x of body.matchAll(dml)) writes.add(x[1]);
    if (/insert_rows_json\(/.test(body)) {
      const tid = new RegExp(`table_id\\s*=\\s*f"[^"]*\\{${datasetConst}\\}\\.(\\w+)"`, 'g');
      for (const x of body.matchAll(tid)) writes.add(x[1]);
    }
    funcs.push({
      name: m[2],
      doc,
      writes: [...writes].sort(cmp),
      reads: [...all].filter((t) => !writes.has(t)).sort(cmp),
    });
  });
  return funcs;
}

/**
 * @param opts { readme, readmeHeading, bqClient, bqClientDataset, dataset } — パスはリポジトリのルートからの相対パス。
 * 返り値: { descriptions: Map<table, 説明>, usage: Map<table, [{ name, doc, op, others }]>, readmePath, bqClientPath }
 */
export function loadNewsPipeline(repoRoot, opts) {
  const readmePath = toPosix(opts.readme);
  const bqClientPath = toPosix(opts.bqClient);
  const table = readReadmeTable(readText(path.join(repoRoot, opts.readme)), opts.readmeHeading, readmePath);
  const descriptions = new Map();
  for (const [k, v] of table) {
    const [ds, t] = k.split('.');
    if (ds === opts.dataset) descriptions.set(t, v);
  }

  const src = readText(path.join(repoRoot, opts.bqClient));
  const constMatch = src.match(new RegExp(`^(\\w+)\\s*=\\s*"${opts.dataset}"\\s*$`, 'm'));
  if (!constMatch || constMatch[1] !== opts.bqClientDataset) {
    throw new SourceError(`${bqClientPath}: ${opts.bqClientDataset} = "${opts.dataset}" の定義が無い`);
  }
  const usage = new Map();
  for (const f of readBqClient(src, opts.bqClientDataset, bqClientPath)) {
    const touched = [...f.writes, ...f.reads];
    for (const t of touched) {
      if (!usage.has(t)) usage.set(t, []);
      usage.get(t).push({
        name: f.name,
        doc: f.doc,
        op: f.writes.includes(t) ? '書き込み' : '読み取り',
        others: touched.filter((o) => o !== t).sort(cmp),
      });
    }
  }
  return { descriptions, usage, readmePath, bqClientPath };
}
