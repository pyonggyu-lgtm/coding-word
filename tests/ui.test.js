import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startBrowser, hasChrome, sleep } from './browser.js';

const DOCS = {
  t_git: { term: 'git', reading: '깃', meaning: '이력을 기록하는 도구', confusing: true },
  t_commit: { term: 'commit', reading: '커밋', meaning: '변경을 남기는 것' },
  t_push: { term: 'push', reading: '푸시', meaning: '원격으로 올리는 것' },
};
const ui = (name, run) => test(name, { skip: !hasChrome && '크롬이 없음' }, run);
let browser;
before(async () => { if (hasChrome) browser = await startBrowser(); });
after(() => browser?.close());

ui('목록을 받기 전에는 추가할 수 없고 불러오는 중이라고 알린다', async () => {
  const page = await browser.open({ docs: DOCS, load: 1500 });
  const state = `return [$('add-btn').disabled, $('loading').hidden, $('confusing-btn').hidden, names().length]`;
  assert.deepEqual(await page.run(state), [true, false, true, 0]);
  await sleep(1500);
  assert.deepEqual(await page.run(state), [false, true, false, 3]);
});

ui('서버가 멈추거나 오류를 내도 저장된 앱을 연다', async () => {
  const page = await browser.open({ docs: DOCS }, { host: '127.0.0.1' });
  await page.run(`await navigator.serviceWorker.ready; await wait(300)`);
  for (const mode of ['hang', 'error']) {
    browser.setMode(mode);
    await page.goto(1500);
    assert.equal(await page.run('return names().length'), 3, mode);
  }
  browser.setMode('ok');
});
