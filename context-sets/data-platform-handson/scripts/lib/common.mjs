// 変換で共通に使う小さな関数。

import fs from 'node:fs';
import path from 'node:path';

// ロケールに依存しない比較（localeCompare は実行環境の ICU で順序が変わりうる）。
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const TABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export class SourceError extends Error {}

/** dir 以下で ext で終わるファイルを名前順に返す（readdir の順序は OS で変わるため並べ直す）。 */
export function listFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return listFiles(p, ext);
      return e.name.endsWith(ext) ? [p] : [];
    })
    .sort(cmp);
}

export function toPosix(p) {
  return p.split(path.sep).join('/');
}

export function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}
