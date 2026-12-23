// 앱 파일 내용으로 버전을 만든다. `npm run stamp`는 그 값을 sw.js에 적는다.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const read = (name) => readFileSync(path.join(ROOT, name));
export const sw = read('sw.js').toString();
export const files = sw.match(/const FILES = \[(.*?)\];/s)[1].match(/'[^']+'/g)
  .map((s) => s.slice(1, -1)).filter((f) => f !== './');

export function version() {
  const hash = createHash('sha256').update(sw.replace(/VERSION = '\w*'/, '').replaceAll('\r\n', '\n'));
  for (const f of files) hash.update(f.endsWith('.png') ? read(f) : read(f).toString().replaceAll('\r\n', '\n'));
  return hash.digest('hex').slice(0, 12);
}

if (process.argv[1] === import.meta.filename) {
  writeFileSync(path.join(ROOT, 'sw.js'), sw.replace(/VERSION = '\w*'/, `VERSION = '${version()}'`));
}
