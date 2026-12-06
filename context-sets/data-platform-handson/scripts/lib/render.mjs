// 読み込んだ素材から OKF v0.2 バンドル（bundle/ 配下のファイル）を組み立てる。
//
// 出力は { "<bundle からの相対パス>": "<内容>" } の Map。並び順と内容は入力だけで決まる。
// 配置は samples/context-set-sync と同じ（Data Agent Kit の curate-context スキルの出力形式）:
//
//   agents.md                                        ルート（Context Set の入口）
//   index.md                                         OKF の索引（kcmd は agents.md があるとこれを送らない）
//   assets/bigquery/<project>/<dataset>/<table>.md   テーブル文書（type: Table Context）
//   <各ディレクトリ>/index.md                        索引（kcmd はディレクトリと同じ ID のエントリにする）
//   _links.yaml                                      エントリ間のリンク
//
// 説明は素材に書かれた文だけを使う。素材に無いところは「説明なし」と書き、補わない。

import YAML from 'yaml';

import { cmp } from './common.mjs';

export const NO_DESCRIPTION = '説明なし';

const KIND_LABEL = {
  'dbt-source': () => 'テーブル（dbt の source。dbt の外で作られる）',
  'dbt-model': (t) =>
    ({
      view: 'ビュー（dbt `materialized: view`）',
      table: 'テーブル（dbt `materialized: table`）',
      incremental: '増分テーブル（dbt `materialized: incremental`）',
      materialized_view: 'マテリアライズドビュー（dbt `materialized: materialized_view`）',
    })[t.kind],
  terraform: (t) => (t.kind === 'view' ? 'ビュー（Terraform `google_bigquery_table`）' : 'テーブル（Terraform `google_bigquery_table`）'),
};

function frontmatter(data) {
  return `---\n${YAML.stringify(data, { lineWidth: 0 })}---\n`;
}

function escapeCell(text) {
  return String(text).replace(/\|/g, '\\|').replace(/\n+/g, ' ');
}

/** BigQuery テーブルの Knowledge Catalog エントリ名（@bigquery システムエントリグループ）。 */
export function bigqueryEntryName(t) {
  return (
    `projects/${t.project}/locations/${t.location}/entryGroups/@bigquery/entries/` +
    `bigquery.googleapis.com/projects/${t.project}/datasets/${t.dataset}/tables/${t.name}`
  );
}

export const tableId = (t) => `assets/bigquery/${t.project}/${t.dataset}/${t.name}`;

export function buildBundle({ config, tables }) {
  const cs = config.contextSet;
  const generated = { by: config.generator };
  const url = (p) => config.sourceBaseUrl + p;
  const link = (p) => `[${p}](${url(p)})`;
  const href = (id) => `/${id}.md`;
  const indexHref = (dir) => `/${dir}/index.md`;

  for (const t of tables) {
    // Context Set のリンクは同じロケーション（または global）のエントリにしか張れない。
    if (t.location.toLowerCase() !== cs.location.toLowerCase()) {
      throw new Error(
        `${t.dataset}.${t.name}: BigQuery のロケーション ${t.location} が Context Set のロケーション ${cs.location} と違う。` +
          'reference リンクを張れないので、ロケーションごとに Context Set を分ける',
      );
    }
  }

  const byKey = new Map(tables.map((t) => [t.key, t]));
  const tfByName = new Map(tables.filter((t) => t.origin === 'terraform').map((t) => [`${t.dataset}.${t.name}`, t]));
  const usedBy = new Map(tables.map((t) => [t.key, []]));
  for (const t of tables) for (const d of t.deps ?? []) usedBy.get(d).push(t);
  const tableLink = (t) => `[\`${t.dataset}.${t.name}\`](${href(tableId(t))})`;

  const files = new Map();
  const links = [];
  const related = (a, b) => links.push({ type: 'related', entries: [a, b] });

  // ---- テーブル文書 ----
  for (const t of tables) {
    const id = tableId(t);
    const fqn = `${t.project}.${t.dataset}.${t.name}`;
    const srcs = [];
    const lines = [`# \`${fqn}\``, '', t.description || NO_DESCRIPTION, ''];
    lines.push('## 概要', '');
    lines.push(`- **物理テーブル:** \`${fqn}\``);
    lines.push(`- **種類:** ${KIND_LABEL[t.origin](t)}`);
    if (t.origin === 'dbt-model') {
      lines.push(`- **dbt のモデル:** \`${t.model}\`（${link(t.sqlPath)}）`);
      srcs.push({ id: 'definition', resource: url(t.sqlPath), title: 'dbt のモデルの SQL' });
    } else if (t.origin === 'dbt-source') {
      lines.push(`- **dbt の source:** \`source('${t.group.name}', '${t.name}')\``);
    } else {
      lines.push(`- **定義:** \`${t.tfResource}\`（${link(t.tfPath)}）`);
      srcs.push({ id: 'definition', resource: url(t.tfPath), title: 'Terraform の定義' });
    }
    if (t.ymlPath) srcs.push({ id: 'dbt-yaml', resource: url(t.ymlPath), title: 'dbt の YAML（テーブルと列の説明）' });
    if (t.descriptionPath && !srcs.some((s) => s.resource === url(t.descriptionPath))) {
      srcs.push({ id: 'description', resource: url(t.descriptionPath), title: 'テーブルの説明' });
    }
    if (t.usage?.length) srcs.push({ id: 'code', resource: url(t.bqClientPath), title: 'テーブルを読み書きするコード' });
    lines.push(`- **説明の出典:** ${t.descriptionPath ? link(t.descriptionPath) : 'なし（元の資料にテーブルの説明が無い）'}`);
    lines.push('');

    if (t.header?.length) {
      lines.push('## SQL の冒頭のコメント', '');
      for (const l of t.header) lines.push(l ? `> ${l}` : '>');
      lines.push('');
    }

    if (t.incremental && Object.keys(t.incremental).length) {
      lines.push('## 増分の設定（dbt の config）', '');
      for (const [k, v] of Object.entries(t.incremental)) lines.push(`- \`${k}\`: \`${v}\``);
      lines.push('');
    }

    lines.push('## 列', '');
    if (t.origin === 'terraform') {
      if (t.columns.length) {
        const withDesc = t.columns.some((c) => c.description);
        lines.push(withDesc ? '| 列 | 型 | モード | 説明 |' : '| 列 | 型 | モード |', withDesc ? '| :--- | :--- | :--- | :--- |' : '| :--- | :--- | :--- |');
        for (const c of t.columns) {
          const cells = [`\`${c.name}\``, c.type, c.mode];
          if (withDesc) cells.push(escapeCell(c.description || NO_DESCRIPTION));
          lines.push(`| ${cells.join(' | ')} |`);
        }
        lines.push('');
        if (!withDesc) lines.push(`列の説明は ${link(t.tfPath)} に無い（列名・型・モードだけ）。`, '');
      } else {
        lines.push(`列の定義は ${link(t.tfPath)} に無い。`, '');
      }
    } else if (t.columns.length) {
      lines.push(
        'dbt の YAML に書かれた列だけを載せる。すべての列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。',
        '',
        '| 列 | 説明 | dbt のテスト |',
        '| :--- | :--- | :--- |',
      );
      for (const c of t.columns) {
        lines.push(`| \`${c.name}\` | ${escapeCell(c.description || NO_DESCRIPTION)} | ${escapeCell(c.tests.join('; ')) || '-'} |`);
      }
      lines.push('');
    } else {
      lines.push('列の説明は dbt の YAML に無い。列と型は、このテーブルの BigQuery のエントリ（`resource:`）を見る。', '');
    }

    if (t.deps?.length) {
      lines.push('## 依存テーブル（dbt の ref / source）', '');
      for (const d of t.deps) {
        lines.push(`- ${tableLink(byKey.get(d))}`);
        related(id, tableId(byKey.get(d)));
      }
      lines.push('');
    }
    const users = usedBy.get(t.key);
    if (users.length) {
      lines.push('## このテーブルを参照する dbt のモデル', '');
      for (const u of users) lines.push(`- ${tableLink(u)}`);
      lines.push('');
    }
    if (t.exposures?.length) {
      lines.push('## 使われている先（dbt の exposures）', '');
      lines.push(`${link(t.exposures[0].ymlPath)} に書かれた利用先。`, '');
      for (const e of t.exposures) {
        const meta = [e.type, e.maturity && `maturity: ${e.maturity}`].filter(Boolean).join('、');
        lines.push(`### ${e.name}${meta ? `（${meta}）` : ''}`, '');
        for (const l of e.description.split('\n')) lines.push(l.trim() ? `> ${l.trim()}` : '>');
        lines.push('');
      }
    }
    if (t.usage?.length) {
      lines.push(`## 読み書きするコード（\`${t.bqClientPath}\`）`, '');
      lines.push('関数の中の SQL と `insert_rows_json` の宛先から読んだもの。説明は関数の docstring の1行目。', '');
      lines.push('| 関数 | 操作 | 一緒に参照するテーブル | 説明 |', '| :--- | :--- | :--- | :--- |');
      for (const u of t.usage) {
        const others = u.others.map((o) => {
          const ot = tfByName.get(`${t.dataset}.${o}`);
          return ot ? tableLink(ot) : `\`${o}\``;
        });
        lines.push(`| \`${u.name}\` | ${u.op} | ${others.join('、') || '-'} | ${escapeCell(u.doc) || NO_DESCRIPTION} |`);
        for (const o of u.others) {
          const ot = tfByName.get(`${t.dataset}.${o}`);
          if (ot) related(id, tableId(ot));
        }
      }
      lines.push('');
    }

    const tags = ['bigquery', 'table-context', t.origin, t.kind.replace('_', '-')];
    files.set(
      `${id}.md`,
      frontmatter({
        type: 'Table Context',
        title: fqn,
        description: t.description ? t.description.replace(/\s*\n\s*/g, ' ') : NO_DESCRIPTION,
        resource: bigqueryEntryName(t),
        tags: [...new Set(tags)],
        generated,
        sources: srcs,
      }) +
        '\n' +
        lines.join('\n').replace(/\n+$/, '\n'),
    );
    links.push({ type: 'reference', source: id, target: bigqueryEntryName(t) });
  }

  // ---- 索引（OKF v0.2 §8: frontmatter なし。`* [Title](url) - description`）----
  const indexFile = (dir, heading, intro, items) => {
    const out = [`# ${heading}`, ''];
    for (const l of intro) out.push(l);
    if (intro.length) out.push('');
    for (const it of items) out.push(`* [${it.title}](${it.href}) - ${it.description}`);
    files.set(`${dir}/index.md`, out.join('\n') + '\n');
  };

  const datasets = new Map(); // "project/dataset" -> tables
  for (const t of tables) {
    const k = `${t.project}/${t.dataset}`;
    if (!datasets.has(k)) datasets.set(k, []);
    datasets.get(k).push(t);
  }
  const datasetIntro = (ts) => {
    const out = [];
    const groups = new Map();
    for (const t of ts.filter((x) => x.origin === 'dbt-source')) groups.set(t.group.name, t);
    for (const [name, t] of groups) {
      out.push(`- dbt の source \`${name}\`（${link(t.ymlPath)}）: ${t.group.description || NO_DESCRIPTION}`);
    }
    const models = ts.filter((x) => x.origin === 'dbt-model');
    if (models.length) out.push(`- dbt のモデルが作るテーブル（${link(models[0].projectYmlPath)} の設定でこのデータセットに置かれる）`);
    const tf = ts.find((x) => x.origin === 'terraform');
    if (tf) {
      out.push(`- Terraform の \`${tf.datasetResource ?? tf.tfResource}\` で定義（${link(tf.tfPath)}）: ${tf.datasetDescription || NO_DESCRIPTION}`);
    }
    return out;
  };
  for (const [k, ts] of [...datasets].sort(([a], [b]) => cmp(a, b))) {
    const dir = `assets/bigquery/${k}`;
    indexFile(
      dir,
      `データセット: ${k.replace('/', '.')}`,
      datasetIntro(ts),
      ts.map((t) => ({ title: t.name, href: href(tableId(t)), description: (t.description || NO_DESCRIPTION).replace(/\s*\n\s*/g, ' ') })),
    );
    for (const t of ts) related(dir, tableId(t));
  }
  const projects = [...new Set(tables.map((t) => t.project))].sort(cmp);
  for (const p of projects) {
    const dir = `assets/bigquery/${p}`;
    const keys = [...datasets.keys()].filter((k) => k.startsWith(`${p}/`)).sort(cmp);
    indexFile(
      dir,
      `プロジェクト: ${p}`,
      [],
      keys.map((k) => ({ title: k.split('/')[1], href: indexHref(`assets/bigquery/${k}`), description: `データセット ${k.replace('/', '.')} のテーブル` })),
    );
    for (const k of keys) related(dir, `assets/bigquery/${k}`);
  }
  indexFile(
    'assets/bigquery',
    'BigQuery',
    [],
    projects.map((p) => ({ title: p, href: indexHref(`assets/bigquery/${p}`), description: `プロジェクト ${p} のデータセット` })),
  );
  for (const p of projects) related('assets/bigquery', `assets/bigquery/${p}`);
  indexFile('assets', 'データ資産', [], [
    { title: 'BigQuery', href: indexHref('assets/bigquery'), description: 'BigQuery のテーブル文書' },
  ]);
  related('assets', 'assets/bigquery');

  // ---- ルート ----
  const root = [`# ${cs.title}`, '', cs.description, ''];
  const notIncluded = [...(config.notIncluded ?? [])].sort((a, b) => cmp(a.table, b.table));
  if (notIncluded.length) {
    root.push('## この Context Set に載せていないテーブル', '');
    root.push('同じデータセットにあるが、リポジトリに定義や説明が無いため文書にしていないテーブル。', '');
    for (const n of notIncluded) root.push(`- \`${cs.project}.${n.table}\`: ${n.reason}`);
    root.push('');
  }
  root.push('## 目次', '');
  root.push(`* [データ資産](${indexHref('assets')}) - BigQuery のテーブル文書（説明・列・依存関係・使われ方）`);
  const rootBody = root.join('\n') + '\n';

  // OKF の索引。bundle ルートの index.md に許される frontmatter は okf_version だけ（§8, §12）。
  files.set('index.md', frontmatter({ okf_version: '0.2' }) + rootBody);
  files.set(
    'agents.md',
    frontmatter({ type: 'Context Set', title: cs.title, description: cs.description, generated }) + rootBody,
  );
  related('agents', 'assets');

  files.set('_links.yaml', renderLinks(links));
  return new Map([...files].sort(([a], [b]) => cmp(a, b)));
}

function renderLinks(links) {
  const seen = new Set();
  const out = [];
  for (const l of links) {
    // related は向きを持たないので、端点を並べ替えてから重複を除く。
    const norm = l.type === 'related' ? { type: 'related', entries: [...l.entries].sort(cmp) } : l;
    const key = JSON.stringify(norm);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(norm);
  }
  const typeOrder = { reference: 0, related: 1 };
  const sortKey = (l) => (l.type === 'related' ? l.entries.join('\u0000') : `${l.source}\u0000${l.target}`);
  out.sort((a, b) => typeOrder[a.type] - typeOrder[b.type] || cmp(sortKey(a), sortKey(b)));
  return (
    '# scripts/build-bundle.mjs が生成する。手で編集しない（元の素材を直して再生成する）。\n' +
    YAML.stringify({ links: out }, { lineWidth: 0 })
  );
}
