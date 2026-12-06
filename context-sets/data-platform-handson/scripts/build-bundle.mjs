#!/usr/bin/env node
// dbt の YAML と SQL、Terraform、news_pipeline の資料から OKF v0.2 バンドル（bundle/）を作る。
//
//   node scripts/build-bundle.mjs           bundle/ を作り直す（前の出力は消す）
//   node scripts/build-bundle.mjs --check   作り直さずに、bundle/ が素材と一致しているかだけ確かめる
//
// AI による生成は使わない。同じ入力からは常に同じ出力になる（実行時刻などは入れない）。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildBundle } from './lib/render.mjs';
import { loadSources } from './lib/sources.mjs';

export const CONTEXT_SET_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 素材を読み、{ 相対パス: 内容 } の Map を返す（ファイルは書かない）。 */
export function generate(root = CONTEXT_SET_ROOT) {
  return buildBundle(loadSources(root));
}

/** ディレクトリ内のファイルを { 相対パス: 内容 } で読む。 */
export function readTree(dir) {
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.set(path.relative(dir, p).split(path.sep).join('/'), fs.readFileSync(p, 'utf8'));
    }
  };
  walk(dir);
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** bundle/ を消してから書き直す。素材から消えた文書が bundle/ に残らないようにするため。 */
export function writeBundle(files, outDir) {
  if (path.basename(outDir) !== 'bundle') {
    throw new Error(`出力先のディレクトリ名は bundle にする（誤って別の場所を消さないため）: ${outDir}`);
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  for (const [rel, content] of files) {
    const p = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content, 'utf8');
  }
}

/** 期待する出力と bundle/ の差分（追加・変更・削除されるパス）を返す。 */
export function diffTree(expected, actual) {
  const diff = [];
  for (const [p, c] of expected) {
    if (!actual.has(p)) diff.push(`+ ${p}`);
    else if (actual.get(p) !== c) diff.push(`~ ${p}`);
  }
  for (const p of actual.keys()) if (!expected.has(p)) diff.push(`- ${p}`);
  return diff;
}

function main(argv) {
  const check = argv.includes('--check');
  const outDir = path.join(CONTEXT_SET_ROOT, 'bundle');
  const files = generate();
  if (check) {
    const diff = diffTree(files, readTree(outDir));
    if (diff.length) {
      console.error('bundle/ が素材と一致しない。`npm run build` で作り直してコミットする:');
      for (const d of diff) console.error(`  ${d}`);
      return 1;
    }
    console.log(`bundle/ は素材と一致している（${files.size} ファイル）`);
    return 0;
  }
  writeBundle(files, outDir);
  console.log(`bundle/ に ${files.size} ファイルを書いた`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(`エラー: ${err.message}`);
    process.exitCode = 1;
  }
}
