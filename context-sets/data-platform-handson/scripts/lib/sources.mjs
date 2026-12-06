// 設定（context-set.config.json）に従って素材を読み、変換に使う形にそろえる。

import fs from 'node:fs';
import path from 'node:path';

import { SourceError, cmp } from './common.mjs';
import { loadDbt } from './dbt.mjs';
import { loadNewsPipeline } from './news-pipeline.mjs';
import { loadTerraform } from './terraform.mjs';

export function readConfig(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'context-set.config.json'), 'utf8'));
}

/** `root` は Context Set のディレクトリ（context-set.config.json がある場所）。 */
export function loadSources(root) {
  const config = readConfig(root);
  const repoRoot = path.resolve(root, config.repoRoot);

  const dbtTables = loadDbt(repoRoot, config.dbt);
  const tfTables = loadTerraform(repoRoot, config.terraform);
  const news = loadNewsPipeline(repoRoot, config.newsPipeline);

  for (const t of tfTables) {
    if (t.dataset !== config.newsPipeline.dataset) continue;
    // README の用途の文は、Terraform に説明が無いときだけ使う（Terraform に書いた説明を優先する）。
    if (!t.description && news.descriptions.has(t.name)) {
      t.description = news.descriptions.get(t.name);
      t.descriptionPath = news.readmePath;
    }
    t.usage = news.usage.get(t.name) ?? [];
    t.bqClientPath = news.bqClientPath;
  }
  for (const t of [...dbtTables, ...tfTables]) {
    if (t.description && !t.descriptionPath) t.descriptionPath = t.ymlPath ?? t.tfPath;
  }

  // README に書いてあるのに Terraform に無いテーブルは、どちらかが古い。黙って捨てずに止める。
  for (const name of news.descriptions.keys()) {
    if (!tfTables.some((t) => t.dataset === config.newsPipeline.dataset && t.name === name)) {
      throw new SourceError(`${news.readmePath}: ${config.newsPipeline.dataset}.${name} が ${config.terraform.file} に無い`);
    }
  }

  const tables = [...dbtTables, ...tfTables].sort((a, b) => cmp(`${a.dataset}.${a.name}`, `${b.dataset}.${b.name}`));
  const seen = new Map();
  for (const t of tables) {
    const id = `${t.project}.${t.dataset}.${t.name}`;
    if (seen.has(id)) throw new SourceError(`${id} が2か所で定義されている（${seen.get(id)} と ${t.sqlPath ?? t.ymlPath ?? t.tfPath}）`);
    seen.set(id, t.sqlPath ?? t.ymlPath ?? t.tfPath);
  }
  for (const n of config.notIncluded ?? []) {
    if (!n.table || !n.reason) throw new SourceError('context-set.config.json: notIncluded の各項目に table と reason を書く');
    if (tables.some((t) => `${t.dataset}.${t.name}` === n.table)) {
      throw new SourceError(`context-set.config.json: notIncluded の ${n.table} は素材に定義がある（載せる対象と重なっている）`);
    }
  }
  return { config, tables };
}
