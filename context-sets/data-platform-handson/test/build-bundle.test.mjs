// npm test（node --test test/*.test.mjs）で動く。ネットワークにも GCP にも接続しない。

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';

import { CONTEXT_SET_ROOT, diffTree, generate, readTree, writeBundle } from '../scripts/build-bundle.mjs';
import { datasetFor, describeTests, parseModelSql } from '../scripts/lib/dbt.mjs';
import { readBqClient, readReadmeTable } from '../scripts/lib/news-pipeline.mjs';
import { NO_DESCRIPTION } from '../scripts/lib/render.mjs';
import { readConfig } from '../scripts/lib/sources.mjs';
import { resourceBlocks } from '../scripts/lib/terraform.mjs';

const BUNDLE_DIR = path.join(CONTEXT_SET_ROOT, 'bundle');
const config = readConfig(CONTEXT_SET_ROOT);
const CS = config.contextSet;
const REPO_ROOT = path.resolve(CONTEXT_SET_ROOT, config.repoRoot);
const P = CS.project;
const doc = (dataset, table) => `assets/bigquery/${P}/${dataset}/${table}.md`;

/** 素材を一時ディレクトリに、リポジトリと同じ相対パスで写す（素材を書き換えるテスト用）。返り値は写しの Context Set のディレクトリ。 */
function copySources() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'context-set-dph-'));
  const csRel = path.relative(REPO_ROOT, CONTEXT_SET_ROOT);
  const items = [
    path.join(csRel, 'context-set.config.json'),
    path.join(config.dbt.dir, 'dbt_project.yml'),
    path.join(config.dbt.dir, 'models'),
    path.join(config.dbt.dir, 'macros'),
    config.terraform.file,
    config.terraform.variablesFile,
    config.newsPipeline.readme,
    config.newsPipeline.bqClient,
  ];
  for (const rel of items) {
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.cpSync(path.join(REPO_ROOT, rel), path.join(tmp, rel), { recursive: true });
  }
  return { tmp, root: path.join(tmp, csRel) };
}

function withCopy(fn) {
  const c = copySources();
  try {
    return fn(c);
  } finally {
    fs.rmSync(c.tmp, { recursive: true, force: true });
  }
}

function edit(file, from, to) {
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes(from), `${file} に ${from} がない（テストの前提が崩れた）`);
  fs.writeFileSync(file, text.replace(from, to));
}

function parseFrontmatter(text) {
  if (!text.startsWith('---\n')) return null;
  const end = text.indexOf('\n---\n', 4);
  assert.notEqual(end, -1, 'frontmatter が閉じていない');
  return YAML.parse(text.slice(4, end));
}

/** kcmd（0.2.5）の OKF レイアウトと同じ規則で、ファイルパスをエントリ ID に対応づける。 */
function entryIds(files) {
  const ids = new Map();
  for (const p of files.keys()) {
    if (!p.endsWith('.md')) continue;
    if (p === 'index.md' && files.has('agents.md')) continue;
    const id = p === 'index.md' ? 'agents' : p.endsWith('/index.md') ? p.slice(0, -'/index.md'.length) : p.slice(0, -3);
    assert.ok(!ids.has(id), `エントリ ID ${id} が2つのファイルに対応している`);
    ids.set(id, p);
  }
  return ids;
}

test('同じ入力からは同じ出力になる（別の場所に写した素材からも同じ）', () => {
  const a = generate();
  assert.deepEqual([...generate()], [...a]);
  withCopy(({ root }) => assert.deepEqual([...generate(root)], [...a]));
});

test('コミットされた bundle/ が素材から生成した結果と一致する', () => {
  assert.deepEqual(diffTree(generate(), readTree(BUNDLE_DIR)), [], '`npm run build` で bundle/ を作り直す');
});

test('dbt と Terraform で定義されたテーブルがすべて文書になり、載せないテーブルは文書にならない', () => {
  const files = generate();
  const tables = [...files.keys()].filter((p) => p.startsWith('assets/') && !p.endsWith('index.md'));
  assert.deepEqual(tables.map((p) => p.split('/').slice(3).join('.').replace(/\.md$/, '')).sort(), [
    'logs_database.access',
    'logs_database.app',
    'logs_database_marts.mart_error_analysis',
    'logs_database_marts.mart_url_performance',
    'logs_database_marts.mart_url_performance_incremental',
    'logs_database_marts.mart_url_performance_v2',
    'logs_database_staging.stg_access_logs',
    'logs_database_staging.stg_app_logs',
    'tech_news.article_chunks',
    'tech_news.deepdives',
    'tech_news.favorites',
    'tech_news.notification_log',
    'tech_news.pipeline_logs',
    'tech_news.raw_articles',
    'tech_news.summaries',
  ]);
  const agents = files.get('agents.md');
  for (const n of config.notIncluded) {
    const [ds, t] = n.table.split('.');
    assert.ok(!files.has(doc(ds, t)), `${n.table} は載せない`);
    assert.ok(agents.includes(`\`${P}.${n.table}\`: ${n.reason}`), `${n.table} が agents.md の「載せていないテーブル」に無い`);
  }
});

test('説明は素材の文だけを使い、無ければ「説明なし」にする', () => {
  const files = generate();
  const fm = (p) => parseFrontmatter(files.get(p));
  // dbt の YAML の説明（モデルと source）
  const yml = (rel) => YAML.parse(fs.readFileSync(path.join(REPO_ROOT, config.dbt.dir, rel), 'utf8'));
  const models = [...yml('models/staging/schema.yml').models, ...yml('models/marts/schema.yml').models];
  const described = new Map(models.map((m) => [m.name, m.description]));
  for (const [p] of files) {
    const m = p.match(/^assets\/bigquery\/[^/]+\/(logs_database_(?:staging|marts))\/([^/]+)\.md$/);
    if (!m || m[2] === 'index') continue;
    assert.equal(fm(p).description, described.get(m[2]) ?? NO_DESCRIPTION, p);
  }
  for (const t of yml('models/staging/sources.yml').sources[0].tables) {
    assert.equal(fm(doc('logs_database', t.name)).description, t.description);
  }
  // tech_news は README の「データ構造」の表。表に無いテーブルは「説明なし」
  const readme = readReadmeTable(fs.readFileSync(path.join(REPO_ROOT, config.newsPipeline.readme), 'utf8'), 'データ構造', 'README');
  for (const t of ['article_chunks', 'deepdives', 'favorites', 'notification_log', 'pipeline_logs', 'raw_articles', 'summaries']) {
    assert.equal(fm(doc('tech_news', t)).description, readme.get(`tech_news.${t}`) ?? NO_DESCRIPTION, t);
  }
  assert.equal(fm(doc('tech_news', 'deepdives')).description, NO_DESCRIPTION);
  // dbt の YAML に説明が無いモデルは「説明なし」、YAML に無い列は載せない（推測で補わない）
  withCopy(({ tmp, root }) => {
    const schema = path.join(tmp, config.dbt.dir, 'models/marts/schema.yml');
    edit(
      schema,
      '    description: "URL別・日別のレスポンスタイム統計（パーセンタイル付き）とエラー件数。実行時点から過去30日分のアクセスログを集計する"\n',
      '',
    );
    edit(path.join(tmp, config.dbt.dir, 'models/staging/schema.yml'), '      - name: http_method\n        description: "HTTPメソッド（大文字に揃えたもの）"\n', '');
    const copied = generate(root);
    assert.equal(parseFrontmatter(copied.get(doc('logs_database_marts', 'mart_url_performance_v2'))).description, NO_DESCRIPTION);
    assert.ok(!copied.get(doc('logs_database_staging', 'stg_access_logs')).includes('`http_method`'));
    assert.ok(files.get(doc('logs_database_staging', 'stg_access_logs')).includes('`http_method`'));
  });
});

test('dbt のモデルは dbt の既定の規則でデータセットに置かれる', () => {
  assert.equal(datasetFor('logs_database', 'staging'), 'logs_database_staging');
  assert.equal(datasetFor('logs_database', undefined), 'logs_database');
  const files = generate();
  assert.ok(files.has(doc('logs_database_staging', 'stg_app_logs')));
  assert.ok(files.has(doc('logs_database_marts', 'mart_error_analysis')));
});

test('概念文書には必須の frontmatter があり、索引には frontmatter が無い', () => {
  const files = generate();
  for (const [p, text] of files) {
    if (!p.endsWith('.md')) continue;
    const fm = parseFrontmatter(text);
    if (p === 'index.md') {
      assert.deepEqual(fm, { okf_version: '0.2' }, p);
      continue;
    }
    if (p.endsWith('/index.md')) {
      assert.equal(fm, null, `${p}: 索引に frontmatter は書かない（OKF v0.2 §8）`);
      assert.match(text, /^# \S/, `${p}: 索引の先頭は見出し（kcmd が表示名に使う）`);
      continue;
    }
    assert.ok(fm, `${p}: frontmatter がない`);
    for (const key of ['type', 'title', 'description']) {
      assert.equal(typeof fm[key], 'string', `${p}: ${key} がない`);
      assert.ok(fm[key].length > 0, `${p}: ${key} が空`);
    }
    assert.ok(fm.generated?.by, `${p}: generated.by がない`);
    if (p !== 'agents.md') {
      assert.ok(Array.isArray(fm.sources) && fm.sources.length > 0, `${p}: sources がない`);
      for (const s of fm.sources) assert.match(s.resource, /^https:\/\/github\.com\//, `${p}: sources[].resource`);
    }
  }
  assert.equal(parseFrontmatter(files.get('agents.md')).type, 'Context Set');
  assert.equal(files.get('index.md').split('---\n')[2], files.get('agents.md').split('---\n')[2], 'index.md と agents.md の本文は同じ');
});

test('テーブル文書は Table Context で、resource: が同じロケーションの BigQuery テーブルのエントリを指す', () => {
  const files = generate();
  for (const [p, text] of files) {
    if (!p.startsWith('assets/') || p.endsWith('index.md')) continue;
    const f = parseFrontmatter(text);
    assert.equal(f.type, 'Table Context', p);
    const [, project, dataset, table] = p.match(/^assets\/bigquery\/([^/]+)\/([^/]+)\/([^/]+)\.md$/);
    assert.equal(f.title, `${project}.${dataset}.${table}`);
    assert.equal(
      f.resource,
      `projects/${project}/locations/${CS.location}/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/${project}/datasets/${dataset}/tables/${table}`,
      p,
    );
  }
});

test('_links.yaml と本文のリンク先が存在し、依存関係が related になっている', () => {
  const files = generate();
  const ids = entryIds(files);
  const { links } = YAML.parse(files.get('_links.yaml'));
  for (const l of links) {
    if (l.type === 'reference') {
      assert.ok(ids.has(l.source), `reference の source ${l.source} に対応する文書がない`);
      assert.equal(l.target, parseFrontmatter(files.get(`${l.source}.md`)).resource);
    } else {
      assert.equal(l.type, 'related');
      for (const e of l.entries) assert.ok(ids.has(e), `related の ${e} に対応する文書がない`);
    }
  }
  const linked = new Set(links.flatMap((l) => (l.type === 'related' ? l.entries : [l.source])));
  for (const id of ids.keys()) assert.ok(linked.has(id), `${id} がどのリンクにも出てこない`);
  for (const [p, text] of files) {
    if (!p.endsWith('.md')) continue;
    for (const m of text.matchAll(/\]\((\/[^)\s]+)\)/g)) assert.ok(files.has(m[1].slice(1)), `${p}: リンク先 ${m[1]} が bundle にない`);
  }
  const has = (a, b) => links.some((l) => l.type === 'related' && l.entries.join() === [a, b].sort().join());
  const id = (ds, t) => `assets/bigquery/${P}/${ds}/${t}`;
  // dbt の source() と ref()
  assert.ok(has(id('logs_database_staging', 'stg_access_logs'), id('logs_database', 'access')));
  assert.ok(has(id('logs_database_marts', 'mart_error_analysis'), id('logs_database_staging', 'stg_app_logs')));
  // bq_client.py の同じ関数で参照するテーブル
  assert.ok(has(id('tech_news', 'summaries'), id('tech_news', 'notification_log')));
  assert.ok(!has(id('tech_news', 'article_chunks'), id('tech_news', 'summaries')));
});

test('素材から消したテーブルは bundle/ と _links.yaml からも消える', () => {
  withCopy(({ tmp, root }) => {
    const out = path.join(root, 'bundle');
    writeBundle(generate(root), out);
    fs.rmSync(path.join(tmp, config.dbt.dir, 'models/marts/mart_url_performance_v2.sql'));
    edit(path.join(tmp, config.dbt.dir, 'models/marts/exposures.yml'), "      - ref('mart_url_performance_v2')\n", '');
    // schema.yml のモデルの節も消す（SQL の無いモデルが YAML に残るとエラーになる）
    const schema = path.join(tmp, config.dbt.dir, 'models/marts/schema.yml');
    const text = fs.readFileSync(schema, 'utf8');
    const block = text.match(/ {2}- name: mart_url_performance_v2\n[\s\S]*?(?=\n {2}- name: |$)/);
    assert.ok(block, `${schema} に mart_url_performance_v2 の節がない（テストの前提が崩れた）`);
    fs.writeFileSync(schema, text.replace(block[0], ''));
    writeBundle(generate(root), out);
    const files = readTree(out);
    assert.ok(!files.has(doc('logs_database_marts', 'mart_url_performance_v2')));
    assert.ok(!files.get('_links.yaml').includes('mart_url_performance_v2'));
  });
});

test('素材の食い違いはエラーにする', () => {
  withCopy(({ tmp, root }) => {
    edit(path.join(tmp, config.dbt.dir, 'models/marts/mart_error_analysis.sql'), "ref('stg_app_logs')", "ref('no_such_model')");
    assert.throws(() => generate(root), /ref no_such_model の定義が dbt のプロジェクトに無い/);
  });
  withCopy(({ tmp, root }) => {
    edit(path.join(tmp, config.newsPipeline.readme), '| `tech_news.article_chunks` |', '| `tech_news.no_such_table` |');
    assert.throws(() => generate(root), /tech_news\.no_such_table が news_pipeline\/infra\/bigquery\.tf に無い/);
  });
  withCopy(({ root }) => {
    edit(path.join(root, 'context-set.config.json'), '"table": "logs_database.access_backup"', '"table": "logs_database.access"');
    assert.throws(() => generate(root), /notIncluded の logs_database\.access は素材に定義がある/);
  });
  withCopy(({ tmp, root }) => {
    edit(path.join(tmp, config.terraform.variablesFile), 'default     = "asia-northeast1"', 'default     = "US"');
    assert.throws(() => generate(root), /ロケーション US が Context Set のロケーション asia-northeast1 と違う/);
  });
});

test('汎用テストの引数は arguments: の下（dbt 1.10 以降の形）からも直下（古い形）からも読む', () => {
  const tests = [
    'not_null',
    { accepted_values: { arguments: { values: [200, 404], quote: false } } },
    { accepted_values: { values: ['a', 'b'] } },
    { relationships: { arguments: { to: "ref('dim')", field: 'id' } } },
    { relationships: { to: "ref('fct')", field: 'key' } },
    { unique: { config: { severity: 'warn' } } },
  ];
  assert.deepEqual(describeTests(tests), [
    'not_null',
    'accepted_values: 200, 404',
    'accepted_values: a, b',
    "relationships: ref('dim').id",
    "relationships: ref('fct').key",
    'unique',
  ]);
});

test('dbt の SQL から config・依存・先頭のコメントを読む', () => {
  const sql = [
    '{{',
    '  config(',
    "    materialized='incremental',",
    "    unique_key=['url_path', 'date'],",
    "    partition_by={'field': 'date', 'data_type': 'date'}",
    '  )',
    '}}',
    '',
    '-- 1行目',
    '-- 2行目',
    '',
    '-- 本文の中のコメントは読まない',
    "SELECT * FROM {{ ref('a') }} JOIN {{ source('raw', 'b') }} USING (id) JOIN {{ ref('a') }} USING (id)",
  ].join('\n');
  const r = parseModelSql(sql, 'x.sql');
  assert.deepEqual(r.config, { materialized: 'incremental', unique_key: "['url_path', 'date']", partition_by: "{'field': 'date', 'data_type': 'date'}" });
  assert.deepEqual(r.header, ['1行目', '2行目']);
  assert.deepEqual(r.refs, ['a']);
  assert.deepEqual(r.sources, ['raw.b']);
  assert.deepEqual(parseModelSql('SELECT 1', 'y.sql'), { config: {}, header: [], refs: [], sources: [] });
});

test('bq_client.py から関数ごとの読み書きを読む', () => {
  const py = [
    'DATASET = "ds"',
    'class C:',
    '    def read_a(self):',
    '        """a を読む。',
    '',
    '        詳しい説明。',
    '        """',
    '        q = f"SELECT * FROM `{self.project}.{DATASET}.a` JOIN `{self.project}.{DATASET}.b` USING (id)"',
    '    def write_b(self):',
    '        """b に入れる。"""',
    '        table_id = f"{self.project}.{DATASET}.b"',
    '        self.client.insert_rows_json(table_id, [])',
    '    def update_a(self) -> None:',
    '        q = (f"UPDATE `{self.project}.{DATASET}.a` SET x = 1"',
    '             f" WHERE id IN (SELECT id FROM `{self.project}.{DATASET}.c`)")',
    '    def no_doc(',
    '        self, x: int',
    '    ) -> list[dict]:',
    '        q = f"""SELECT * FROM `{self.project}.{DATASET}.c`"""',
    '    def nothing(self):',
    '        return 1',
  ].join('\n');
  assert.deepEqual(readBqClient(py, 'DATASET', 'x.py'), [
    { name: 'read_a', doc: 'a を読む。', writes: [], reads: ['a', 'b'] },
    { name: 'write_b', doc: 'b に入れる。', writes: ['b'], reads: [] },
    { name: 'update_a', doc: '', writes: ['a'], reads: ['c'] },
    { name: 'no_doc', doc: '', writes: [], reads: ['c'] },
  ]);
});

test('Terraform の resource ブロックを括弧の対応で切り出す', () => {
  const hcl = 'resource "a" "x" {\n  k = { y = 1 }\n}\n\nresource "b" "y" {\n  z = 2\n}\n';
  assert.deepEqual(
    resourceBlocks(hcl).map((b) => [b.type, b.name, b.line, b.body.trim()]),
    [
      ['a', 'x', 1, 'k = { y = 1 }'],
      ['b', 'y', 5, 'z = 2'],
    ],
  );
});
