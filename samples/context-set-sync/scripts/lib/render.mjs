// 読み込んだ素材から OKF v0.2 バンドル（bundle/ 配下のファイル）を組み立てる。
//
// 出力は { "<bundle からの相対パス>": "<内容>" } の Map。並び順と内容は入力だけで決まる。
// 文書の配置は Data Agent Kit（curate-context スキル）の出力形式と同じ
// progressive-disclosure の階層にそろえる:
//
//   agents.md                                   ルート（Context Set の入口。Top traps を載せる）
//   index.md                                    OKF の索引（kcmd は agents.md があるとこれを送らない）
//   assets/bigquery/<project>/<dataset>/<table>.md   テーブル文書（変更履歴を節として含む）
//   documents/concepts/<slug>.md                指標定義
//   documents/knowledge/<slug>.md               分析ナレッジ（1件1文書）
//   <各ディレクトリ>/index.md                   索引（kcmd はディレクトリと同じ ID のエントリにする）
//   _links.yaml                                 エントリ間のリンク

import YAML from 'yaml';

import { cmp } from './sources.mjs';

const KIND_LABEL = {
  table: 'テーブル（Dataform `type: "table"`）',
  incremental: 'インクリメンタルテーブル（Dataform `type: "incremental"`）',
  view: 'ビュー（Dataform `type: "view"`）',
  materialized_view: 'マテリアライズドビュー（Dataform `type: "view"`, `materialized: true`）',
};

const NO_DESCRIPTION = 'No description in source.';

function frontmatter(data) {
  return `---\n${YAML.stringify(data, { lineWidth: 0 })}---\n`;
}

function escapeCell(text) {
  return String(text).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

/** 本文中の見出しを n 段下げる（文書の中に節として埋め込むため）。コードブロックの中は触らない。 */
function demoteHeadings(markdown, n) {
  let inFence = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (/^```/.test(line)) inFence = !inFence;
      if (inFence) return line;
      return line.replace(/^(#{1,6}) /, (_, hashes) => `${'#'.repeat(Math.min(6, hashes.length + n))} `);
    })
    .join('\n');
}

function sourceEntry(config, id, relPath, title) {
  return { id, resource: config.sourceBaseUrl + relPath, title };
}

/** BigQuery テーブルの Knowledge Catalog エントリ名（@bigquery システムエントリグループ）。 */
export function bigqueryEntryName(t) {
  return (
    `projects/${t.project}/locations/${t.location}/entryGroups/@bigquery/entries/` +
    `bigquery.googleapis.com/projects/${t.project}/datasets/${t.dataset}/tables/${t.name}`
  );
}

/**
 * Context Set の文書のエントリの画面（Google Cloud コンソール）の URL。
 * エントリ ID の / は %2F にする（/ のままだとコンソールは「見つかりません」になる）。
 */
export function entryConsoleUrl(cs, id) {
  return (
    `https://console.cloud.google.com/dataplex/dp-entries/projects/${cs.project}/locations/${cs.location}` +
    `/entryGroups/${cs.id}/entries/${encodeURIComponent(id)}?project=${cs.project}`
  );
}

export function buildBundle(sources) {
  const { config, tables, changelogs, metrics, knowledge } = sources;
  const cs = config.contextSet;
  const generated = { by: config.generator };

  for (const t of tables) {
    // Context Set のリンクは同じロケーション（または global）のエントリにしか張れない。
    if (t.location.toLowerCase() !== cs.location.toLowerCase()) {
      throw new Error(
        `${t.name}: BigQuery のロケーション ${t.location} が Context Set のロケーション ${cs.location} と違う。` +
          'reference リンクを張れないので、ロケーションごとに Context Set を分ける',
      );
    }
  }

  const tableId = (t) => `assets/bigquery/${t.project}/${t.dataset}/${t.name}`;
  const byName = new Map(tables.map((t) => [t.name, t]));
  const conceptId = (m) => `documents/concepts/${m.slug}`;
  const knowledgeId = (k) => `documents/knowledge/${k.slug}`;
  // 本文中の文書へのリンクは、コンソール（Knowledge Catalog）のエントリの画面の URL にする。
  // OKF のルートからのパス（/documents/...md）は、Knowledge Studio の画面では
  // console.cloud.google.com/documents/... を開いて切れ、GitHub でもリポジトリのルートからのパスになって切れる。
  // kcmd も lookup_context も本文のリンクは読まない（エントリ間のつながりは _links.yaml で渡す）。
  const link = (text, id) => `[${text}](${entryConsoleUrl(cs, id)})`;

  // テーブル → そのテーブルを参照する指標・ナレッジ
  const usedBy = new Map(tables.map((t) => [t.name, []]));
  for (const m of metrics) for (const t of m.tables) usedBy.get(t).push({ id: conceptId(m), title: m.title });
  for (const k of knowledge) for (const t of k.tables) usedBy.get(t).push({ id: knowledgeId(k), title: k.title });

  const files = new Map();
  const traps = []; // { text, id, title }
  const links = [];
  const related = (a, b) => links.push({ type: 'related', entries: [a, b] });

  // ---- テーブル文書 ----
  for (const t of tables) {
    const id = tableId(t);
    const fqn = `${t.project}.${t.dataset}.${t.name}`;
    const changelog = changelogs.get(t.name);
    const srcs = [
      sourceEntry(config, 'table-docs', t.docsPath, 'テーブルと列の説明（Dataform includes）'),
      sourceEntry(config, 'definition', t.sqlxPath, 'テーブル定義（Dataform sqlx）'),
    ];
    if (changelog) srcs.push(sourceEntry(config, 'changelog', changelog.path, '変更履歴'));

    const lines = [`# \`${fqn}\``, '', t.description || NO_DESCRIPTION, ''];
    lines.push('## 概要', '');
    lines.push(`- **物理テーブル:** \`${fqn}\``);
    lines.push(`- **種類:** ${KIND_LABEL[t.kind]}`);
    lines.push(`- **定義:** [${t.sqlxPath}](${config.sourceBaseUrl}${t.sqlxPath})`);
    lines.push('');
    lines.push('## 列', '');
    if (t.columns.length) {
      lines.push('| 列 | 説明 |', '| :--- | :--- |');
      for (const c of t.columns) lines.push(`| \`${c.name}\` | ${escapeCell(c.description || NO_DESCRIPTION)} |`);
    } else {
      lines.push('列の説明は元の資料に無い。');
    }
    lines.push('');
    if (t.refs.length) {
      lines.push('## 依存テーブル', '');
      for (const r of t.refs) {
        const up = byName.get(r);
        lines.push(up ? `- ${link(`\`${up.dataset}.${up.name}\``, tableId(up))}` : `- \`${r}\`（この Context Set には含まない）`);
      }
      lines.push('');
    }
    const users = usedBy.get(t.name);
    if (users.length) {
      lines.push('## 関係する指標とナレッジ', '');
      for (const u of users) lines.push(`- ${link(u.title, u.id)}`);
      lines.push('');
    }
    if (changelog?.entries.length) {
      lines.push('## 変更履歴', '', '新しい順。数値の比較では「影響する期間」を確かめる。', '');
      for (const e of changelog.entries) {
        lines.push(`### ${e.date} ${e.title}`, '', demoteHeadings(e.body, 2), '');
        for (const text of e.traps) traps.push({ order: 1, text, id, title: `${t.name} の変更履歴（${e.date}）` });
      }
    }

    files.set(
      `${id}.md`,
      frontmatter({
        type: 'Table Context',
        title: fqn,
        description: t.description || NO_DESCRIPTION,
        resource: bigqueryEntryName(t),
        tags: ['bigquery', 'table-context', t.kind.replace('_', '-')],
        generated,
        sources: srcs,
      }) +
        '\n' +
        lines.join('\n').replace(/\n+$/, '\n'),
    );
    links.push({ type: 'reference', source: id, target: bigqueryEntryName(t) });
    for (const r of t.refs) if (byName.has(r)) related(id, tableId(byName.get(r)));
  }

  // ---- 指標定義 ----
  for (const m of metrics) {
    const id = conceptId(m);
    const body = [m.body, '', '## 関係するテーブル', ''];
    for (const name of m.tables) {
      const t = byName.get(name);
      body.push(`- ${link(`\`${t.dataset}.${t.name}\``, tableId(t))}`);
      related(id, tableId(t));
    }
    const fm = {
      type: 'Concept',
      title: m.title,
      description: m.description,
      tags: ['concept', 'metric'],
      generated,
      sources: [sourceEntry(config, 'metric-definition', m.path, `指標定義: ${m.title}`)],
    };
    if (m.owner) fm.owner = m.owner;
    files.set(`${id}.md`, frontmatter(fm) + '\n' + body.join('\n') + '\n');
    for (const text of m.traps) traps.push({ order: 0, text, id, title: m.title });
  }

  // ---- 分析ナレッジ ----
  for (const k of knowledge) {
    const id = knowledgeId(k);
    const body = [`# ${k.title}`, '', demoteHeadings(k.body, 0), '', '## 関係するテーブル', ''];
    for (const name of k.tables) {
      const t = byName.get(name);
      body.push(`- ${link(`\`${t.dataset}.${t.name}\``, tableId(t))}`);
      related(id, tableId(t));
    }
    files.set(
      `${id}.md`,
      frontmatter({
        type: 'Knowledge Base',
        title: k.title,
        description: k.description,
        tags: ['knowledge'],
        generated,
        sources: [sourceEntry(config, 'analysis-knowledge', k.path, '分析ナレッジ集')],
      }) +
        '\n' +
        body.join('\n') +
        '\n',
    );
    for (const text of k.traps) traps.push({ order: 2, text, id, title: k.title });
  }

  // ---- 索引（OKF v0.2 §8: frontmatter なし。`* [Title](url) - description`。url はエントリの画面）----
  const indexFile = (dir, heading, intro, items) => {
    const out = [`# ${heading}`, ''];
    if (intro) out.push(intro, '');
    for (const it of items) out.push(`* ${link(it.title, it.id)} - ${it.description}`);
    files.set(`${dir}/index.md`, out.join('\n') + '\n');
  };

  const datasets = new Map(); // "project/dataset" -> tables
  for (const t of tables) {
    const key = `${t.project}/${t.dataset}`;
    if (!datasets.has(key)) datasets.set(key, []);
    datasets.get(key).push(t);
  }
  const projects = [...new Set(tables.map((t) => t.project))].sort();

  for (const [key, ts] of [...datasets].sort(([a], [b]) => cmp(a, b))) {
    const dir = `assets/bigquery/${key}`;
    indexFile(
      dir,
      `データセット: ${key.replace('/', '.')}`,
      null,
      ts.map((t) => ({ title: t.name, id: tableId(t), description: t.description || NO_DESCRIPTION })),
    );
    for (const t of ts) related(dir, tableId(t));
  }
  for (const p of projects) {
    const dir = `assets/bigquery/${p}`;
    const keys = [...datasets.keys()].filter((k) => k.startsWith(`${p}/`)).sort();
    indexFile(
      dir,
      `プロジェクト: ${p}`,
      null,
      keys.map((k) => ({ title: k.split('/')[1], id: `assets/bigquery/${k}`, description: `データセット ${k.replace('/', '.')} のテーブル` })),
    );
    for (const k of keys) related(dir, `assets/bigquery/${k}`);
  }
  indexFile(
    'assets/bigquery',
    'BigQuery',
    null,
    projects.map((p) => ({ title: p, id: `assets/bigquery/${p}`, description: `プロジェクト ${p} のデータセット` })),
  );
  for (const p of projects) related('assets/bigquery', `assets/bigquery/${p}`);
  indexFile('assets', 'データ資産', null, [
    { title: 'BigQuery', id: 'assets/bigquery', description: 'BigQuery のテーブル文書' },
  ]);
  related('assets', 'assets/bigquery');

  indexFile(
    'documents/concepts',
    '指標定義',
    null,
    metrics.map((m) => ({ title: m.title, id: conceptId(m), description: m.description })),
  );
  for (const m of metrics) related('documents/concepts', conceptId(m));
  indexFile(
    'documents/knowledge',
    '分析ナレッジ',
    null,
    knowledge.map((k) => ({ title: k.title, id: knowledgeId(k), description: k.description })),
  );
  for (const k of knowledge) related('documents/knowledge', knowledgeId(k));
  indexFile('documents', '業務文書と指標', null, [
    { title: '指標定義', id: 'documents/concepts', description: '指標の定義と計算方法。部門で定義が違う指標はその違いも書く' },
    { title: '分析ナレッジ', id: 'documents/knowledge', description: '分析でつまずいた点と、その避け方' },
  ]);
  related('documents', 'documents/concepts');
  related('documents', 'documents/knowledge');

  // ---- ルート（Top traps を含む）----
  // 並び: 指標定義 → テーブルの変更履歴 → 分析ナレッジ。同じ種類の中は文書 ID の順・文書内の出現順。
  const sortedTraps = traps
    .map((t, i) => ({ ...t, i }))
    .sort((a, b) => a.order - b.order || cmp(a.id, b.id) || a.i - b.i);
  const root = [`# ${cs.title}`, '', cs.description, ''];
  root.push('## つまずきやすい点（Top traps）', '');
  root.push('数値を出す前に確かめる。詳しくはリンク先の文書を読む。', '');
  sortedTraps.forEach((t, n) => root.push(`${n + 1}. ${t.text}（${link(t.title, t.id)}）`));
  root.push('');
  root.push('## 目次', '');
  root.push(`* ${link('データ資産', 'assets')} - BigQuery のテーブル文書（列の説明・変更履歴）`);
  root.push(`* ${link('業務文書と指標', 'documents')} - 指標定義と分析ナレッジ`);
  const rootBody = root.join('\n') + '\n';

  // OKF の索引。bundle ルートの index.md に許される frontmatter は okf_version だけ（§8, §12）。
  files.set('index.md', frontmatter({ okf_version: '0.2' }) + rootBody);
  // Knowledge Catalog 向けのルート。kcmd は agents.md を ID `agents`（Context Set の入口）にし、
  // 型を持たない index.md は送らない。
  files.set(
    'agents.md',
    frontmatter({ type: 'Context Set', title: cs.title, description: cs.description, generated }) + rootBody,
  );
  related('agents', 'assets');
  related('agents', 'documents');

  files.set('_links.yaml', renderLinks(links));

  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function renderLinks(links) {
  const seen = new Set();
  const out = [];
  for (const l of links) {
    // related は向きを持たないので、端点を並べ替えてから重複を除く。
    const norm = l.type === 'related' ? { type: 'related', entries: [...l.entries].sort() } : l;
    const key = JSON.stringify(norm);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(norm);
  }
  const typeOrder = { reference: 0, related: 1 };
  const sortKey = (l) => (l.type === 'related' ? l.entries.join('\u0000') : `${l.source}\u0000${l.target}`);
  out.sort((a, b) => typeOrder[a.type] - typeOrder[b.type] || (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
  return (
    '# scripts/build-bundle.mjs が生成する。手で編集しない（元の素材を直して再生成する）。\n' +
    YAML.stringify({ links: out }, { lineWidth: 0 })
  );
}
