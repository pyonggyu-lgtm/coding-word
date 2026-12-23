import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { sw, files, version } from './version.js';

const ROOT = path.join(import.meta.dirname, '..');

test('앱 파일을 고쳤으면 sw.js의 버전도 바뀌어 있다 (npm run stamp)', () => {
  assert.equal(sw.match(/VERSION = '(\w*)'/)?.[1], version());
});

test('모든 앱 파일이 오프라인 보관 목록에 있다', () => {
  const needed = readdirSync(ROOT).filter((f) => /\.(html|css|js|png|webmanifest)$/.test(f)
    && f !== 'sw.js' && !f.endsWith('.test.js'));
  assert.deepEqual([...files].sort(), needed.sort());
});

test('store.js와 sw.js의 Firebase 버전이 같다', () => {
  const find = (text) => new Set(text.match(/firebasejs\/[\d.]+/g));
  assert.deepEqual(find(readFileSync(path.join(ROOT, 'store.js'), 'utf8')), find(sw));
});
