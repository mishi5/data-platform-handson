// Terraform（news_pipeline/infra/bigquery.tf）から BigQuery のデータセットとテーブルの定義を読む。
//
// terraform は実行しない。google_bigquery_dataset / google_bigquery_table の resource ブロックを
// 括弧の対応で切り出し、属性と schema = jsonencode([...]) の列を正規表現で読む。

import path from 'node:path';

import { SourceError, TABLE_NAME, cmp, readText, toPosix } from './common.mjs';

/** `resource "<type>" "<name>" { ... }` を { type, name, body, line } で返す。 */
export function resourceBlocks(hcl) {
  const out = [];
  const re = /^resource\s+"([^"]+)"\s+"([^"]+)"\s*\{/gm;
  for (const m of hcl.matchAll(re)) {
    const open = m.index + m[0].length - 1;
    let depth = 0;
    let end = -1;
    for (let i = open; i < hcl.length; i++) {
      if (hcl[i] === '{') depth++;
      if (hcl[i] === '}') depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
    if (end === -1) throw new SourceError(`resource "${m[1]}" "${m[2]}" の括弧が閉じていない`);
    out.push({ type: m[1], name: m[2], body: hcl.slice(open + 1, end), line: hcl.slice(0, m.index).split('\n').length });
  }
  return out;
}

/** `key = <値>` の右辺（1行）を返す。schema のような入れ子の中は呼ぶ側で取り除いておく。 */
function attr(body, key) {
  return body.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'm'))?.[1];
}

const unquote = (v) => (v && /^"(.*)"$/.test(v) ? JSON.parse(v) : undefined);

/** variables.tf の `variable "<name>" { default = "..." }` を読む。 */
function variableDefaults(hcl) {
  const out = new Map();
  for (const m of hcl.matchAll(/^variable\s+"([^"]+)"\s*\{([\s\S]*?)^\}/gm)) {
    const d = unquote(attr(m[2], 'default'));
    if (d !== undefined) out.set(m[1], d);
  }
  return out;
}

/** schema = jsonencode([ {...}, ... ]) の部分を取り出す（無ければ null）。 */
function schemaBlock(body) {
  const start = body.search(/^\s*schema\s*=\s*jsonencode\(\s*\[/m);
  if (start === -1) return null;
  const open = body.indexOf('[', start);
  let depth = 0;
  for (let i = open; i < body.length; i++) {
    if (body[i] === '[') depth++;
    if (body[i] === ']') depth--;
    if (depth === 0) {
      const close = body.indexOf(')', i);
      return { text: body.slice(open + 1, i), start, end: close + 1 };
    }
  }
  throw new SourceError('schema の括弧が閉じていない');
}

function readSchema(text, label) {
  const cols = [];
  for (const m of text.matchAll(/\{([^{}]*)\}/g)) {
    const field = (k) => m[1].match(new RegExp(`\\b${k}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*")`))?.[1];
    const name = unquote(field('name'));
    if (!name) throw new SourceError(`${label}: schema の列に name がない: {${m[1].trim()}}`);
    cols.push({
      name,
      type: unquote(field('type')) ?? '',
      mode: unquote(field('mode')) ?? 'NULLABLE',
      description: unquote(field('description')) ?? '',
    });
  }
  return cols;
}

/**
 * Terraform のファイルを読み、テーブルの一覧を返す。
 * @param opts { file, variablesFile, project } — パスはリポジトリのルートからの相対パス。
 *   project は var.project_id（既定値が無い）の代わりに設定から渡す。
 */
export function loadTerraform(repoRoot, opts) {
  const file = path.join(repoRoot, opts.file);
  const label = toPosix(opts.file);
  const hcl = readText(file);
  const vars = opts.variablesFile ? variableDefaults(readText(path.join(repoRoot, opts.variablesFile))) : new Map();
  const resolve = (v, where) => {
    const s = unquote(v);
    if (s !== undefined) return s;
    const m = v?.match(/^var\.(\w+)$/);
    if (m && vars.has(m[1])) return vars.get(m[1]);
    throw new SourceError(`${label}: ${where} の値 ${v ?? '(なし)'} を決められない`);
  };

  const blocks = resourceBlocks(hcl);
  const datasets = new Map();
  for (const b of blocks.filter((x) => x.type === 'google_bigquery_dataset')) {
    datasets.set(b.name, {
      dataset: resolve(attr(b.body, 'dataset_id'), `${b.name}.dataset_id`),
      location: resolve(attr(b.body, 'location'), `${b.name}.location`),
      description: unquote(attr(b.body, 'description')) ?? '',
      resource: `google_bigquery_dataset.${b.name}`,
    });
  }

  const tables = [];
  for (const b of blocks.filter((x) => x.type === 'google_bigquery_table')) {
    const where = `google_bigquery_table.${b.name}`;
    let schema;
    try {
      schema = schemaBlock(b.body);
    } catch (err) {
      throw new SourceError(`${label}: ${where}: ${err.message}`);
    }
    const top = schema ? b.body.slice(0, schema.start) + b.body.slice(schema.end) : b.body;
    const dsRef = attr(top, 'dataset_id');
    const ref = dsRef?.match(/^google_bigquery_dataset\.(\w+)\.dataset_id$/)?.[1];
    const ds = ref ? datasets.get(ref) : undefined;
    if (ref && !ds) throw new SourceError(`${label}: ${where} の dataset_id が指す ${dsRef} が無い`);
    const dataset = ds?.dataset ?? resolve(dsRef, `${where}.dataset_id`);
    const name = resolve(attr(top, 'table_id'), `${where}.table_id`);
    if (!TABLE_NAME.test(name)) throw new SourceError(`${label}: ${where}: テーブル名 ${name} が使えない文字を含む`);
    tables.push({
      key: `tf.${dataset}.${name}`,
      origin: 'terraform',
      kind: attr(top, 'view') || /^\s*view\s*\{/m.test(top) ? 'view' : 'table',
      name,
      project: opts.project,
      dataset,
      location: ds?.location ?? opts.location,
      description: unquote(attr(top, 'description')) ?? '',
      columns: schema ? readSchema(schema.text, `${label}: ${where}`) : [],
      tfPath: label,
      tfResource: where,
      tfLine: b.line,
      datasetDescription: ds?.description ?? '',
      datasetResource: ds?.resource,
    });
  }
  return tables.sort((a, b) => cmp(a.key, b.key));
}
