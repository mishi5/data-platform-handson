// Dataform 風の素材（sqlx・includes の JS・docs の md）を読み、変換に使う形にそろえる。
//
// ここで読んだ値だけから bundle/ を作るので、実行時刻や環境に依存する値は持ち込まない。
// ファイルの一覧は必ず名前順に並べる（readdir の順序は OS やファイルシステムで変わる）。

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import YAML from 'yaml';

// ロケールに依存しない比較（localeCompare は実行環境の ICU で順序が変わりうる）。
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const require = createRequire(import.meta.url);

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const TABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const TRAP_PREFIX = 'つまずき:';

export class SourceError extends Error {}

function listFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return listFiles(p, ext);
      return e.name.endsWith(ext) ? [p] : [];
    })
    .sort();
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

/** `---` で始まる md を frontmatter と本文に分ける。frontmatter が無ければ空の object。 */
export function splitFrontmatter(text, label) {
  const normalized = text.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) return { data: {}, body: normalized };
  const end = normalized.indexOf('\n---\n', 4);
  if (end === -1) throw new SourceError(`${label}: frontmatter の閉じる --- がない`);
  let data;
  try {
    data = YAML.parse(normalized.slice(4, end)) ?? {};
  } catch (err) {
    throw new SourceError(`${label}: frontmatter を YAML として読めない: ${err.message}`);
  }
  if (typeof data !== 'object' || Array.isArray(data)) {
    throw new SourceError(`${label}: frontmatter は key: value の形で書く`);
  }
  return { data, body: normalized.slice(end + 5) };
}

/**
 * 本文から `> つまずき: ...` の行を集める。続く `>` の行は同じ項目として連結する。
 * Top traps（ルートの索引）に載せる文言になる。
 */
export function extractTraps(body) {
  const traps = [];
  const lines = body.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^>\s*(.*)$/);
    if (!m || !m[1].startsWith(TRAP_PREFIX)) continue;
    const parts = [m[1].slice(TRAP_PREFIX.length).trim()];
    while (i + 1 < lines.length && /^>\s*\S/.test(lines[i + 1])) {
      i++;
      parts.push(lines[i].replace(/^>\s*/, '').trim());
    }
    traps.push(parts.join(''));
  }
  return traps;
}

function readDataformSettings(dataformDir) {
  const file = path.join(dataformDir, 'workflow_settings.yaml');
  const settings = YAML.parse(fs.readFileSync(file, 'utf8'));
  for (const key of ['defaultProject', 'defaultLocation', 'defaultDataset']) {
    if (!settings?.[key]) throw new SourceError(`workflow_settings.yaml: ${key} がない`);
  }
  return settings;
}

/**
 * sqlx の config ブロックから変換に要る値だけを取り出す。
 * config は JS のオブジェクトリテラル（includes の変数を参照する）なので評価はせず、
 * type / schema / name / materialized を正規表現で読む。
 */
export function parseSqlx(text, label) {
  const start = text.search(/config\s*\{/);
  if (start === -1) throw new SourceError(`${label}: config ブロックがない`);
  let depth = 0;
  let end = -1;
  for (let i = text.indexOf('{', start); i < text.length; i++) {
    if (text[i] === '{') depth++;
    if (text[i] === '}') depth--;
    if (depth === 0) {
      end = i;
      break;
    }
  }
  if (end === -1) throw new SourceError(`${label}: config ブロックの括弧が閉じていない`);
  const config = text.slice(start, end + 1);
  const pick = (key) => config.match(new RegExp(`\\b${key}\\s*:\\s*["']([^"']+)["']`))?.[1];
  const type = pick('type');
  if (!type) throw new SourceError(`${label}: config に type がない`);
  const refs = new Set();
  for (const m of text.matchAll(/\bref\(\s*["']([^"']+)["']\s*(?:,\s*["']([^"']+)["']\s*)?\)/g)) {
    // ref("name") と ref("schema", "name") の両方を受ける。テーブル名だけを使う。
    refs.add(m[2] ?? m[1]);
  }
  return {
    type,
    schema: pick('schema'),
    name: pick('name'),
    materialized: /\bmaterialized\s*:\s*true\b/.test(config),
    refs: [...refs].sort(),
  };
}

function readTables(dataformDir, settings, repoRoot) {
  const docsFile = path.join(dataformDir, 'includes', 'table_docs.js');
  // includes の JS は CommonJS（module.exports）。変換のたびに読み直すため require のキャッシュを消す。
  delete require.cache[require.resolve(docsFile)];
  const tableDocs = require(docsFile);

  const tables = [];
  for (const file of listFiles(path.join(dataformDir, 'definitions'), '.sqlx')) {
    const rel = toPosix(path.relative(repoRoot, file));
    const sqlx = parseSqlx(fs.readFileSync(file, 'utf8'), rel);
    if (!['table', 'incremental', 'view'].includes(sqlx.type)) continue; // assertion / operations は対象外
    const name = sqlx.name ?? path.basename(file, '.sqlx');
    if (!TABLE_NAME.test(name)) throw new SourceError(`${rel}: テーブル名 ${name} が使えない文字を含む`);
    const doc = tableDocs[name] ?? {};
    const columns = Object.entries(doc.columns ?? {}).map(([column, value]) => ({
      name: column,
      // Dataform の columns は文字列か { description } の両方を受ける。
      description: typeof value === 'string' ? value : value?.description ?? '',
    }));
    tables.push({
      name,
      project: settings.defaultProject,
      dataset: sqlx.schema ?? settings.defaultDataset,
      location: settings.defaultLocation,
      kind: sqlx.type === 'view' && sqlx.materialized ? 'materialized_view' : sqlx.type,
      description: doc.description ?? '',
      columns,
      refs: sqlx.refs,
      sqlxPath: rel,
      docsPath: toPosix(path.relative(repoRoot, docsFile)),
    });
  }
  const seen = new Set();
  for (const t of tables) {
    if (seen.has(t.name)) throw new SourceError(`テーブル ${t.name} の sqlx が2つある`);
    seen.add(t.name);
  }
  return tables.sort((a, b) => cmp(a.name, b.name));
}

/**
 * 変更履歴: docs/changelog/<テーブル名>.md。`## YYYY-MM-DD 見出し` を1件の変更として読む。
 * 各変更に「影響する期間:」の行が無ければエラーにする（どの期間の数値が変わるかを必ず書かせる）。
 */
function readChangelogs(docsDir, tableNames, repoRoot) {
  const result = new Map();
  for (const file of listFiles(path.join(docsDir, 'changelog'), '.md')) {
    const rel = toPosix(path.relative(repoRoot, file));
    const table = path.basename(file, '.md');
    if (!tableNames.has(table)) {
      throw new SourceError(`${rel}: テーブル ${table} の sqlx がない（ファイル名はテーブル名にする）`);
    }
    const { body } = splitFrontmatter(fs.readFileSync(file, 'utf8'), rel);
    const entries = [];
    const sections = body.split(/^## /m).slice(1);
    for (const section of sections) {
      const [headingLine, ...rest] = section.split('\n');
      const m = headingLine.match(/^(\d{4}-\d{2}-\d{2})\s+(.+?)\s*$/);
      if (!m) throw new SourceError(`${rel}: 見出し「## ${headingLine}」は「## YYYY-MM-DD 内容」の形で書く`);
      const content = rest.join('\n').trim();
      if (!/^-\s*影響する期間:/m.test(content)) {
        throw new SourceError(`${rel}: ${m[1]} の変更に「- 影響する期間:」の行がない`);
      }
      entries.push({ date: m[1], title: m[2], body: content, traps: extractTraps(content) });
    }
    // 新しい順に固定する（書き手の並べ方に左右されないように）。同じ日付は元のファイルでの順。
    entries.sort((a, b) => cmp(b.date, a.date)); // Array.prototype.sort は安定ソート
    result.set(table, { path: rel, entries });
  }
  return result;
}

function readTablesField(value, label, tableNames) {
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
  for (const t of list) {
    if (!tableNames.has(t)) throw new SourceError(`${label}: tables のテーブル ${t} の sqlx がない`);
  }
  return [...new Set(list)].sort();
}

/** 指標定義: docs/metrics/<slug>.md。ファイル名が文書 ID、frontmatter の tables が対応テーブル。 */
function readMetrics(docsDir, tableNames, repoRoot) {
  return listFiles(path.join(docsDir, 'metrics'), '.md').map((file) => {
    const rel = toPosix(path.relative(repoRoot, file));
    const slug = path.basename(file, '.md');
    if (!SLUG.test(slug)) throw new SourceError(`${rel}: ファイル名は英小文字・数字・ハイフンにする`);
    const { data, body } = splitFrontmatter(fs.readFileSync(file, 'utf8'), rel);
    for (const key of ['title', 'description']) {
      if (!data[key]) throw new SourceError(`${rel}: frontmatter に ${key} がない`);
    }
    return {
      slug,
      title: String(data.title),
      description: String(data.description),
      owner: data.owner ? String(data.owner) : undefined,
      tables: readTablesField(data.tables, rel, tableNames),
      body: body.trim(),
      traps: extractTraps(body),
      path: rel,
    };
  });
}

/**
 * 分析ナレッジ: docs/knowledge/*.md。1ファイルの中の `## 見出し` を1件のナレッジとして分割する。
 * 見出しの直後の `<!-- id: <slug>; tables: a, b -->` で文書 ID と対応テーブルを決める。
 */
function readKnowledge(docsDir, tableNames, repoRoot) {
  const items = [];
  for (const file of listFiles(path.join(docsDir, 'knowledge'), '.md')) {
    const rel = toPosix(path.relative(repoRoot, file));
    const { body } = splitFrontmatter(fs.readFileSync(file, 'utf8'), rel);
    for (const section of body.split(/^## /m).slice(1)) {
      const [headingLine, ...rest] = section.split('\n');
      const title = headingLine.trim();
      const text = rest.join('\n');
      const meta = text.match(/<!--([\s\S]*?)-->/);
      if (!meta) throw new SourceError(`${rel}: 「## ${title}」の直後に <!-- id: ...; tables: ... --> がない`);
      const fields = Object.fromEntries(
        meta[1]
          .split(';')
          .map((kv) => kv.split(':'))
          .filter((kv) => kv.length >= 2)
          .map(([k, ...v]) => [k.trim(), v.join(':').trim()]),
      );
      if (!fields.id || !SLUG.test(fields.id)) {
        throw new SourceError(`${rel}: 「## ${title}」の id は英小文字・数字・ハイフンにする`);
      }
      const content = text.replace(meta[0], '').trim();
      const firstParagraph = content.split(/\n\s*\n/)[0].replace(/\n/g, '');
      items.push({
        slug: fields.id,
        title,
        // description は最初の段落の1文目。要約を AI で作らず、書き手の文をそのまま使う。
        description: firstParagraph.split('。')[0] + (firstParagraph.includes('。') ? '。' : ''),
        tables: readTablesField(fields.tables, `${rel}「${title}」`, tableNames),
        body: content,
        traps: extractTraps(content),
        path: rel,
      });
    }
  }
  const seen = new Set();
  for (const k of items) {
    if (seen.has(k.slug)) throw new SourceError(`ナレッジの id ${k.slug} が重複している`);
    seen.add(k.slug);
  }
  return items;
}

/** 素材をすべて読む。`root` はサンプルのディレクトリ（context-set.config.json がある場所）。 */
export function loadSources(root) {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'context-set.config.json'), 'utf8'));
  const dataformDir = path.join(root, config.dataformDir);
  const settings = readDataformSettings(dataformDir);
  const tables = readTables(dataformDir, settings, root);
  const tableNames = new Set(tables.map((t) => t.name));
  const docsDir = path.join(dataformDir, 'docs');
  return {
    config,
    tables,
    changelogs: readChangelogs(docsDir, tableNames, root),
    metrics: readMetrics(docsDir, tableNames, root),
    knowledge: readKnowledge(docsDir, tableNames, root),
  };
}
