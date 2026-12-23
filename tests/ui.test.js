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

ui('다른 기기에서 바뀐 내용을 덮어쓰기 전에 묻는다', async () => {
  const page = await browser.open({ docs: DOCS });
  const result = await page.run(`
    row('git').querySelector('.term').click();
    __docs.set('t_git', { ...__docs.get('t_git'), meaning: '폰에서 고친 뜻' }); __emit(); await wait();
    $('reading').value = '기트'; __answer = false; await save();
    const kept = [__docs.get('t_git').meaning, $('editor').open, __asked[0].includes('폰에서 고친 뜻')];
    __answer = true; await save();
    return [...kept, __docs.get('t_git').reading, __docs.get('t_git').confusing];`);
  assert.deepEqual(result, ['폰에서 고친 뜻', true, true, '기트', true]);
});

ui('다른 기기에서 삭제된 용어를 되살리기 전에 묻는다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    row('git').querySelector('.term').click(); __docs.delete('t_git'); __emit(); await wait();
    $('meaning').value = '새 뜻'; __answer = false; await save();
    return [__docs.has('t_git'), __asked.length];`), [false, 1]);
});

ui('쓰던 내용이 있으면 닫기 전에 묻고, 없으면 바로 닫는다', async () => {
  const page = await browser.open({ docs: DOCS });
  await page.run(`row('git').querySelector('.term').click()`);
  await page.press('Escape');
  assert.deepEqual(await page.run(`return [$('editor').open, __asked.length]`), [false, 0]);
  await page.run(`$('add-btn').click(); __answer = false`);
  await page.type('meaning', '길게 말한 내용');
  await page.press('Escape');
  assert.deepEqual(await page.run(`$('cancel-btn').click(); return [$('editor').open, __asked.length, $('meaning').value]`),
    [true, 2, '길게 말한 내용']);
});

ui('비슷한 용어가 있으면 알리고, 이름을 바꾸지 않은 수정에는 묻지 않는다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    $('add-btn').click(); fill('커밋', '', 'x'); __answer = false; await save();
    const first = [__asked[0].includes('commit(커밋)'), names().length];
    __answer = true; await save(); first.push(names().length);
    __asked.length = 0; row('commit').querySelector('.term').click(); $('meaning').value = '고침'; await save();
    return [...first, __asked.length, __docs.get('t_commit').meaning];`), [true, 3, 4, 0, '고침']);
});

ui('같은 용어와 빈 값은 저장하지 않고, 이름을 바꿔도 별 표시를 유지한다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    const out = [];
    $('add-btn').click(); fill(' Commit ', '', 'x'); await save(); out.push($('form-error').textContent);
    fill('새것', '', ' '); await save(); out.push($('form-error').textContent);
    $('cancel-btn').click();
    row('git').querySelector('.term').click(); $('term').value = 'git2'; await save();
    return [...out, __docs.has('t_git'), __docs.get('t_git2').confusing];`),
  ['이미 저장된 용어입니다.', '용어와 뜻을 모두 입력해 주세요.', false, true]);
});

ui('삭제한 용어를 별 표시까지 되돌린다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    row('git').querySelector('.term').click(); $('delete-btn').click(); await wait();
    const gone = !__docs.has('t_git'); $('undo-btn').click(); await wait();
    return [gone, __docs.get('t_git'), $('notice').hidden];`), [true, DOCS.t_git, true]);
});

ui('저장에 실패하면 입력을 되살리고 오류를 화면 안에 보여준다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    __fail = 'permission-denied'; $('add-btn').click(); fill('lost', '로스트', '긴 내용'); await save();
    const form = [$('editor').open, $('term').value, $('meaning').value, $('form-error').hidden];
    $('cancel-btn').click();
    document.body.style.minHeight = '3000px'; scrollTo(0, 2000); await wait(100);
    document.querySelector('.star').click(); await wait();
    const box = $('message').getBoundingClientRect();
    return [...form, $('message').hidden, box.top >= 0 && box.bottom <= innerHeight];`),
  [true, 'lost', '긴 내용', false, false, true]);
});

ui('말한 내용을 용어에는 바꿔 넣고 뜻에는 이어 붙이며, 창을 닫으면 듣기를 멈춘다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    const say = (i, text) => { document.querySelectorAll('.mic')[i].click(); __voice.onresult({ results: [[{ transcript: text }]] }); __voice.onend(); };
    $('add-btn').click(); fill('a', '이전', '앞'); say(1, '커밋'); say(2, '뒤');
    const out = [$('reading').value, $('meaning').value];
    const mic = document.querySelectorAll('.mic')[2]; mic.click(); out.push(mic.textContent);
    $('cancel-btn').click(); await wait(200); return [...out, mic.textContent];`), ['커밋', '앞 뒤', '듣는 중', '말하기']);
});

ui('입력한 HTML을 실행하지 않는다', async () => {
  const page = await browser.open({ docs: { t_x: { term: '<img src=x onerror=window.__xss=1>', reading: '', meaning: '<b>x</b>' } } });
  assert.deepEqual(await page.run(`await wait(200); return [!!window.__xss, document.querySelectorAll('#list img, #list b').length]`), [false, 0]);
});

ui('백업 파일에서 없는 용어만 가져온다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    const load = async (text) => {
      const files = new DataTransfer(); files.items.add(new File([text], 'b.json'));
      $('import-file').files = files.files; $('import-file').dispatchEvent(new Event('change')); await wait(100);
    };
    await load('{"a":1}'); const bad = [$('message').hidden, names().length]; $('message-close').click();
    await load(JSON.stringify([{ term: 'GIT', meaning: '옛 뜻' }, { term: 'new', reading: '뉴', meaning: 'x', confusing: true }, { term: 'New', meaning: 'y' }]));
    return [...bad, __asked.length, names().length, __docs.get('t_git').meaning, __docs.get('t_new')];`),
  [false, 3, 1, 4, DOCS.t_git.meaning, { term: 'new', reading: '뉴', meaning: 'x', confusing: true }]);
});

ui('헷갈리는 용어를 섞어 보여주고, 목록이 갱신돼도 순서와 펼친 뜻을 유지한다', async () => {
  const docs = Object.fromEntries(Object.entries(DOCS).map(([id, d]) => [id, { ...d, confusing: true }]));
  const page = await browser.open({ docs });
  assert.deepEqual(await page.run(`
    const values = [0.9, 0.1, 0.5]; Math.random = () => values.shift() ?? 0;
    const normal = names(); $('confusing-btn').click(); const mixed = names();
    const hidden = !document.querySelector('#list').textContent.includes('기록하는');
    row('git').querySelector('.term').click(); __emit(); await wait();
    const same = names().join() === mixed.join() && row('git').textContent.includes('기록하는');
    $('confusing-btn').click();
    return [mixed.join() !== normal.join(), [...mixed].sort().join() === [...normal].sort().join(), hidden, same, names().join() === normal.join()];`),
  [true, true, true, true, true]);
});

ui('별을 눌러도 키보드 초점이 그 별에 남는다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    const star = row('push').querySelector('.star'); star.focus(); star.click(); await wait();
    return [document.activeElement.className, document.activeElement.closest('li') === row('push'), document.activeElement.textContent];`),
  ['star', true, '★']);
});

ui('동기화되지 않은 변경이 있으면 로그아웃 전에 묻는다', async () => {
  const page = await browser.open({ docs: DOCS });
  assert.deepEqual(await page.run(`
    __setPending(1); document.querySelector('.star').click(); await wait();
    __answer = false; $('logout-btn').click(); await wait();
    const out = [__asked.length, !!window.__loggedOut, $('pending').hidden];
    __setPending(0); await wait(100); return [...out, $('pending').hidden];`), [1, false, false, true]);
});
