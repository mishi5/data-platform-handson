// npm test（node --test test/*.test.mjs）で動く。ネットワークにも GCP にも接続しない。

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';

import { SAMPLE_ROOT, diffTree, generate, readTree, writeBundle } from '../scripts/build-bundle.mjs';

const BUNDLE_DIR = path.join(SAMPLE_ROOT, 'bundle');
const config = JSON.parse(fs.readFileSync(path.join(SAMPLE_ROOT, 'context-set.config.json'), 'utf8'));
const CS = config.contextSet;

/** サンプルの素材を一時ディレクトリに写す（素材を書き換えるテスト用）。 */
function copySample() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'context-set-sync-'));
  for (const name of ['context-set.config.json', config.dataformDir]) {
    fs.cpSync(path.join(SAMPLE_ROOT, name), path.join(dir, name), { recursive: true });
  }
  return dir;
}

function parseFrontmatter(text) {
  if (!text.startsWith('---\n')) return null;
  const end = text.indexOf('\n---\n', 4);
  assert.notEqual(end, -1, 'frontmatter が閉じていない');
  return YAML.parse(text.slice(4, end));
}

/**
 * kcmd（0.2.5）の OKF レイアウトと同じ規則で、ファイルパスをエントリ ID に対応づける。
 * - bundle/agents.md → agents。agents.md があれば、型を持たない bundle/index.md は送られない
 * - bundle/<dir>/index.md → <dir>
 * - それ以外の bundle/<id>.md → <id>
 */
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
  const b = generate();
  assert.deepEqual([...a], [...b]);
  const copy = copySample();
  try {
    assert.deepEqual([...generate(copy)], [...a]);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('コミットされた bundle/ が素材から生成した結果と一致する', () => {
  assert.deepEqual(diffTree(generate(), readTree(BUNDLE_DIR)), [], '`npm run build` で bundle/ を作り直す');
});

test('素材から消した文書は bundle/ からも消える', () => {
  const copy = copySample();
  try {
    const out = path.join(copy, 'bundle');
    writeBundle(generate(copy), out);
    fs.rmSync(path.join(copy, 'dataform/docs/metrics/average-order-value.md'));
    writeBundle(generate(copy), out);
    const files = readTree(out);
    assert.ok(!files.has('documents/concepts/average-order-value.md'));
    assert.ok(!files.get('_links.yaml').includes('average-order-value'));
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('概念文書には必須の frontmatter があり、索引には frontmatter が無い', () => {
  const files = generate();
  for (const [p, text] of files) {
    if (!p.endsWith('.md')) continue;
    const fm = parseFrontmatter(text);
    if (p === 'index.md') {
      // bundle ルートの index.md に許されるのは okf_version だけ（OKF v0.2 §8, §12）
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
      for (const s of fm.sources) assert.ok(s.resource, `${p}: sources[].resource がない（OKF v0.2 §5.1）`);
    }
  }
});

test('文書の種類ごとの配置と type がそろっている', () => {
  const files = generate();
  const fm = (p) => parseFrontmatter(files.get(p));
  assert.equal(fm('agents.md').type, 'Context Set');
  assert.ok(fm('agents.md').description.length >= 50, 'ルートの description は検索に使われるので具体的に書く');
  for (const [p] of files) {
    if (p.startsWith('assets/') && !p.endsWith('index.md')) {
      const f = fm(p);
      assert.equal(f.type, 'Table Context', p);
      const [, project, dataset, table] = p.match(/^assets\/bigquery\/([^/]+)\/([^/]+)\/([^/]+)\.md$/);
      assert.equal(
        f.resource,
        `projects/${project}/locations/${CS.location}/entryGroups/@bigquery/entries/bigquery.googleapis.com/projects/${project}/datasets/${dataset}/tables/${table}`,
        `${p}: resource が BigQuery テーブルのエントリを指していない`,
      );
    }
    if (p.startsWith('documents/concepts/') && !p.endsWith('index.md')) assert.equal(fm(p).type, 'Concept', p);
    if (p.startsWith('documents/knowledge/') && !p.endsWith('index.md')) assert.equal(fm(p).type, 'Knowledge Base', p);
  }
});

test('_links.yaml のリンク先が存在する', () => {
  const files = generate();
  const ids = entryIds(files);
  const { links } = YAML.parse(files.get('_links.yaml'));
  assert.ok(links.length > 0);
  const bq = new RegExp(
    `^projects/[^/]+/locations/${CS.location}/entryGroups/@bigquery/entries/bigquery\\.googleapis\\.com/projects/[^/]+/datasets/[^/]+/tables/[^/]+$`,
  );
  for (const l of links) {
    if (l.type === 'reference') {
      assert.ok(ids.has(l.source), `reference の source ${l.source} に対応する文書がない`);
      assert.match(l.target, bq, 'reference の target は同じロケーションの BigQuery テーブル');
    } else {
      assert.equal(l.type, 'related');
      assert.equal(l.entries.length, 2);
      for (const e of l.entries) assert.ok(ids.has(e), `related の ${e} に対応する文書がない`);
    }
  }
  // すべての文書がどこかのリンクでつながっている（Knowledge Studio のグラフで孤立しない）
  const linked = new Set(links.flatMap((l) => (l.type === 'related' ? l.entries : [l.source])));
  for (const id of ids.keys()) assert.ok(linked.has(id), `${id} がどのリンクにも出てこない`);

});

test('本文の文書へのリンクはコンソールのエントリの画面を指す', () => {
  const files = generate();
  const ids = entryIds(files);
  // Knowledge Studio の画面は OKF のルートからのパス（/documents/...md）を console.cloud.google.com の
  // パスとして開くので切れる。エントリ ID の / は %2F にしないとコンソールで開けない。
  const prefix =
    `https://console.cloud.google.com/dataplex/dp-entries/projects/${CS.project}/locations/${CS.location}` +
    `/entryGroups/${CS.id}/entries/`;
  let count = 0;
  for (const [p, text] of files) {
    if (!p.endsWith('.md')) continue;
    const body = text.replace(/^---\n[\s\S]*?\n---\n/, '');
    assert.doesNotMatch(body, /\]\(\//, `${p}: ルートからのパスのリンクが残っている`);
    for (const m of body.matchAll(/\]\((https:\/\/console\.cloud\.google\.com\/[^)\s]+)\)/g)) {
      assert.ok(m[1].startsWith(prefix), `${p}: ${m[1]} がこの Context Set のエントリの画面ではない`);
      const [encoded, query] = m[1].slice(prefix.length).split('?');
      assert.doesNotMatch(encoded, /\//, `${p}: ${m[1]} のエントリ ID の / が %2F になっていない`);
      assert.equal(query, `project=${CS.project}`, `${p}: ${m[1]}`);
      assert.ok(ids.has(decodeURIComponent(encoded)), `${p}: リンク先 ${decodeURIComponent(encoded)} が bundle にない`);
      count++;
    }
  }
  assert.ok(count > 0);
});

test('素材の「> つまずき:」はすべてルートの Top traps に載る', () => {
  const files = generate();
  const agents = files.get('agents.md');
  const section = agents.split('## つまずきやすい点（Top traps）')[1].split('\n## ')[0];
  const docs = path.join(SAMPLE_ROOT, config.dataformDir, 'docs');
  let count = 0;
  for (const f of fs.readdirSync(docs, { recursive: true })) {
    if (!f.endsWith('.md')) continue;
    for (const m of fs.readFileSync(path.join(docs, f), 'utf8').matchAll(/^> つまずき: (.+)$/gm)) {
      count++;
      assert.ok(section.includes(m[1]), `Top traps に載っていない: ${m[1]}`);
    }
  }
  assert.ok(count > 0);
  assert.equal(files.get('index.md').split('---\n')[2], agents.split('---\n')[2], 'index.md と agents.md の本文は同じ');
});

test('変更履歴に「影響する期間」が無いとエラーにする', () => {
  const copy = copySample();
  try {
    const f = path.join(copy, 'dataform/docs/changelog/fct_orders.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('- 影響する期間: 全期間。過去分もすべて作り直した\n', ''));
    assert.throws(() => generate(copy), /2026-02-10 の変更に「- 影響する期間:」の行がない/);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('指標が存在しないテーブルを指すとエラーにする', () => {
  const copy = copySample();
  try {
    const f = path.join(copy, 'dataform/docs/metrics/net-sales.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('tables: [fct_orders, mv_daily_sales]', 'tables: [fct_orders, no_such_table]'));
    assert.throws(() => generate(copy), /no_such_table の sqlx がない/);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('変更履歴は元のファイルの並びによらず新しい順になる', () => {
  const copy = copySample();
  try {
    const f = path.join(copy, 'dataform/docs/changelog/fct_orders.md');
    const [head, ...sections] = fs.readFileSync(f, 'utf8').split(/^(?=## )/m);
    fs.writeFileSync(f, head + sections.reverse().map((s) => s.replace(/\n*$/, '\n\n')).join(''));
    assert.equal(
      generate(copy).get('assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders.md'),
      generate().get('assets/bigquery/data-platform-handson-1223/ec_mart/fct_orders.md'),
    );
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});
