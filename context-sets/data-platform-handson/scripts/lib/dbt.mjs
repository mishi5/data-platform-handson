// dbt のプロジェクト（dbt_project.yml、models/ の YAML と SQL）からテーブルの情報を読む。
//
// dbt は実行しない（profiles.yml も BigQuery も要らない）。YAML はそのまま読み、SQL は
// config・ref()・source()・先頭のコメントだけを正規表現で読む。Jinja は評価しない。

import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

import { SourceError, TABLE_NAME, cmp, listFiles, readText, toPosix } from './common.mjs';

function parseYaml(file, label) {
  try {
    return YAML.parse(readText(file)) ?? {};
  } catch (err) {
    throw new SourceError(`${label}: YAML として読めない: ${err.message}`);
  }
}

/** 列の tests / data_tests を「not_null」「accepted_values: a, b」のような文字列にする。 */
export function describeTests(tests) {
  if (!Array.isArray(tests)) return [];
  return tests.map((t) => {
    if (typeof t === 'string') return t;
    const [name, props] = Object.entries(t)[0] ?? [];
    if (!name) return '';
    // dbt 1.10 以降は引数を arguments: の下に書く。古い形（テストの直下）も読む。
    const args = props?.arguments ?? props;
    if (name === 'accepted_values' && Array.isArray(args?.values)) return `accepted_values: ${args.values.join(', ')}`;
    if (name === 'relationships' && args?.to) return `relationships: ${args.to}.${args.field ?? ''}`;
    return name;
  }).filter(Boolean);
}

function readColumns(columns) {
  return (Array.isArray(columns) ? columns : []).map((c) => ({
    name: String(c.name),
    description: c.description ? String(c.description).trim() : '',
    tests: describeTests(c.data_tests ?? c.tests),
  }));
}

/** `{{ config(...) }}` の中身を取り出す（無ければ null）。括弧の対応を数えて閉じ括弧を探す。 */
function configBlock(sql) {
  const start = sql.search(/\{\{-?\s*config\s*\(/);
  if (start === -1) return null;
  const open = sql.indexOf('(', start);
  let depth = 0;
  for (let i = open; i < sql.length; i++) {
    if (sql[i] === '(') depth++;
    if (sql[i] === ')') depth--;
    if (depth === 0) {
      const close = sql.indexOf('}}', i);
      return { text: sql.slice(open + 1, i), end: close === -1 ? i + 1 : close + 2 };
    }
  }
  throw new SourceError('config( の括弧が閉じていない');
}

/**
 * モデルの SQL から、変換に要る値を読む。
 * - config: materialized / schema / alias / unique_key / partition_by / on_schema_change
 * - ref('x') と source('s', 't')
 * - 先頭のコメント（config の後の最初の `--` の連続行）。書き手の文をそのまま使う
 */
export function parseModelSql(sql, label) {
  let config = {};
  let rest = sql;
  let block;
  try {
    block = configBlock(sql);
  } catch (err) {
    throw new SourceError(`${label}: ${err.message}`);
  }
  if (block) {
    const pick = (key) => block.text.match(new RegExp(`\\b${key}\\s*=\\s*['"]([^'"]+)['"]`))?.[1];
    const raw = (key) => {
      const m = block.text.match(new RegExp(`\\b${key}\\s*=\\s*(\\[[^\\]]*\\]|\\{[^}]*\\}|'[^']*'|"[^"]*")`));
      return m ? m[1].replace(/\s+/g, ' ').trim() : undefined;
    };
    config = {
      materialized: pick('materialized'),
      schema: pick('schema'),
      alias: pick('alias'),
      unique_key: raw('unique_key'),
      partition_by: raw('partition_by'),
      on_schema_change: pick('on_schema_change'),
    };
    if (sql.slice(0, sql.search(/\{\{-?\s*config\s*\(/)).trim() === '') rest = sql.slice(block.end);
  }

  const header = [];
  const lines = rest.split('\n');
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i++;
  while (i < lines.length && /^\s*--/.test(lines[i])) {
    header.push(lines[i].replace(/^\s*--\s?/, '').trimEnd());
    i++;
  }

  const refs = new Set();
  for (const m of sql.matchAll(/\bref\(\s*['"]([^'"]+)['"]\s*(?:,\s*['"]([^'"]+)['"]\s*)?\)/g)) refs.add(m[2] ?? m[1]);
  const sources = new Set();
  for (const m of sql.matchAll(/\bsource\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]\s*\)/g)) sources.add(`${m[1]}.${m[2]}`);

  return {
    config: Object.fromEntries(Object.entries(config).filter(([, v]) => v !== undefined)),
    header,
    refs: [...refs].sort(cmp),
    sources: [...sources].sort(cmp),
  };
}

/** dbt_project.yml の models.<project>.<フォルダ>... から、モデルのフォルダに効く設定を集める。 */
function folderConfig(projectYml, modelRelDir) {
  let node = projectYml.models?.[projectYml.name] ?? {};
  const out = {};
  const take = (n) => {
    for (const key of ['materialized', 'schema', 'alias']) {
      const v = n?.[`+${key}`] ?? n?.[key];
      if (typeof v === 'string') out[key] = v;
    }
  };
  take(node);
  for (const part of modelRelDir.split('/').filter(Boolean)) {
    node = node?.[part];
    if (!node || typeof node !== 'object') break;
    take(node);
  }
  return out;
}

/**
 * dbt の既定の generate_schema_name と同じ規則で、モデルのデータセット名を決める。
 * カスタムスキーマがあれば `<target>_<custom>`、無ければ `<target>`。
 */
export function datasetFor(targetSchema, customSchema) {
  return customSchema ? `${targetSchema}_${customSchema.trim()}` : targetSchema;
}

/**
 * dbt のプロジェクトを読み、テーブルの一覧を返す。
 * @param repoRoot リポジトリのルート
 * @param opts { dir, targetSchema, project, location } — dir はリポジトリのルートからの相対パス。
 *   targetSchema は profiles.yml（リポジトリに無い）の dataset。project・location も同じ理由で設定から渡す。
 */
export function loadDbt(repoRoot, opts) {
  const dbtDir = path.join(repoRoot, opts.dir);
  const rel = (f) => toPosix(path.relative(repoRoot, f));
  const projectFile = path.join(dbtDir, 'dbt_project.yml');
  const projectYml = parseYaml(projectFile, rel(projectFile));
  if (!projectYml.name) throw new SourceError(`${rel(projectFile)}: name がない`);

  // generate_schema_name を上書きしていると、データセット名の規則が変わる。黙って違う名前にしないよう止める。
  for (const f of listFiles(path.join(dbtDir, 'macros'), '.sql')) {
    if (/macro\s+generate_schema_name\b/.test(readText(f))) {
      throw new SourceError(`${rel(f)}: generate_schema_name を上書きしている。データセット名の決め方を変換スクリプトに足す`);
    }
  }

  const modelsDir = path.join(dbtDir, 'models');
  const modelDocs = new Map(); // name -> { description, columns, config, ymlPath }
  const sourceTables = []; // { key, ... }
  const exposures = [];
  for (const f of [...listFiles(modelsDir, '.yml'), ...listFiles(modelsDir, '.yaml')].sort(cmp)) {
    const label = rel(f);
    const y = parseYaml(f, label);
    for (const m of y.models ?? []) {
      if (modelDocs.has(m.name)) throw new SourceError(`${label}: モデル ${m.name} の説明が2か所にある`);
      modelDocs.set(m.name, {
        description: m.description ? String(m.description).trim() : '',
        columns: readColumns(m.columns),
        config: m.config ?? {},
        ymlPath: label,
      });
    }
    for (const s of y.sources ?? []) {
      const project = s.database ?? s.project ?? opts.project;
      const dataset = s.schema ?? s.dataset ?? s.name;
      for (const t of s.tables ?? []) {
        const name = t.identifier ?? t.name;
        sourceTables.push({
          key: `${s.name}.${t.name}`,
          origin: 'dbt-source',
          kind: 'source',
          name,
          project,
          dataset,
          location: opts.location,
          description: t.description ? String(t.description).trim() : '',
          columns: readColumns(t.columns),
          group: { name: s.name, description: s.description ? String(s.description).trim() : '' },
          ymlPath: label,
        });
      }
    }
    for (const e of y.exposures ?? []) {
      const deps = (e.depends_on ?? [])
        .map((d) => String(d).match(/ref\(\s*['"]([^'"]+)['"]\s*\)/)?.[1])
        .filter(Boolean);
      exposures.push({
        name: String(e.name),
        type: e.type ? String(e.type) : '',
        maturity: e.maturity ? String(e.maturity) : '',
        description: e.description ? String(e.description).trim() : '',
        depends: deps,
        ymlPath: label,
      });
    }
  }

  const models = [];
  for (const f of listFiles(modelsDir, '.sql')) {
    const label = rel(f);
    const fileName = path.basename(f, '.sql');
    const sql = parseModelSql(readText(f), label);
    const doc = modelDocs.get(fileName);
    const folder = folderConfig(projectYml, toPosix(path.relative(modelsDir, path.dirname(f))));
    const cfg = { ...folder, ...(doc?.config ?? {}), ...sql.config };
    const kind = cfg.materialized ?? 'view'; // dbt の既定は view
    if (!['view', 'table', 'incremental', 'materialized_view'].includes(kind)) continue; // ephemeral などは BigQuery に無い
    const name = cfg.alias ?? fileName;
    if (!TABLE_NAME.test(name)) throw new SourceError(`${label}: テーブル名 ${name} が使えない文字を含む`);
    models.push({
      key: `model.${fileName}`,
      origin: 'dbt-model',
      kind,
      model: fileName,
      name,
      project: opts.project,
      dataset: datasetFor(opts.targetSchema, cfg.schema),
      location: opts.location,
      description: doc?.description ?? '',
      columns: doc?.columns ?? [],
      header: sql.header,
      incremental: kind === 'incremental'
        ? Object.fromEntries(['unique_key', 'partition_by', 'on_schema_change'].filter((k) => cfg[k]).map((k) => [k, cfg[k]]))
        : undefined,
      refs: sql.refs,
      sources: sql.sources,
      sqlPath: label,
      ymlPath: doc?.ymlPath,
      projectYmlPath: rel(projectFile),
    });
  }
  for (const name of modelDocs.keys()) {
    if (!models.some((m) => m.model === name)) throw new SourceError(`YAML のモデル ${name} に対応する SQL がない`);
  }

  // 依存関係をテーブルのキー（model.<名前> / <source>.<table>）にそろえる。
  const byKey = new Map([...sourceTables, ...models].map((t) => [t.key, t]));
  for (const m of models) {
    m.deps = [...m.refs.map((r) => `model.${r}`), ...m.sources].map((k) => {
      if (!byKey.has(k)) throw new SourceError(`${m.sqlPath}: ${k.replace(/^model\./, 'ref ')} の定義が dbt のプロジェクトに無い`);
      return k;
    });
  }
  for (const e of exposures) {
    for (const d of e.depends) {
      if (!byKey.has(`model.${d}`)) throw new SourceError(`${e.ymlPath}: exposure ${e.name} の ref ${d} がない`);
    }
  }
  for (const t of [...sourceTables, ...models]) {
    t.exposures = exposures.filter((e) => t.origin === 'dbt-model' && e.depends.includes(t.model));
  }
  return [...sourceTables, ...models];
}
