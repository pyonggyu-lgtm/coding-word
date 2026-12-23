import test from 'node:test';
import assert from 'node:assert/strict';
import { termId, label, sortTerms, searchTerms, cleanTerm, checkTerm, findSimilar, parseBackup } from './terms.js';
import { SEED_TERMS } from './seed.js';

const commit = { term: 'commit', reading: '커밋', meaning: '변경을 기록으로 남기는 것' };
const api = { term: 'API', reading: '에이피아이', meaning: '요청하고 답을 받는 창구' };
const env = { term: '환경 변수', reading: '', meaning: '따로 보관하는 설정값' };

test('앞뒤 공백과 대소문자가 달라도 문서 ID가 같다', () => {
  assert.equal(termId(' Commit '), termId('commit'));
  assert.notEqual(termId('commit'), termId('push'));
});

test('문서 ID에 빗금이 들어가지 않는다', () => {
  assert.ok(!termId('CI/CD').includes('/'));
});

test('한글 읽기가 있을 때만 괄호로 보여준다', () => {
  assert.equal(label(commit), 'commit(커밋)');
  assert.equal(label(env), '환경 변수');
});

test('한글 읽기를 기준으로 가나다순으로 정렬하고 원본은 바꾸지 않는다', () => {
  const input = [env, commit, api];
  assert.deepEqual(sortTerms(input), [api, commit, env]);
  assert.deepEqual(input, [env, commit, api]);
});

test('용어, 한글 읽기, 뜻에서 찾는다', () => {
  const all = [commit, api, env];
  assert.deepEqual(searchTerms(all, 'COMM'), [commit]);
  assert.deepEqual(searchTerms(all, '에이피'), [api]);
  assert.deepEqual(searchTerms(all, '설정값'), [env]);
  assert.deepEqual(searchTerms(all, '없는말'), []);
});

test('띄어쓰기가 달라도, 화면에 보이는 이름으로도 찾는다', () => {
  const pr = { term: 'pull request', reading: '풀 리퀘스트', meaning: '합쳐 달라는 요청' };
  assert.deepEqual(searchTerms([env, pr], '환경변수'), [env]);
  assert.deepEqual(searchTerms([env, pr], '풀리퀘스트'), [pr]);
  assert.deepEqual(searchTerms([commit, api], 'commit(커밋)'), [commit]);
});

test('한글 읽기가 없는 문서가 있어도 검색이 멈추지 않는다', () => {
  assert.deepEqual(searchTerms([{ term: 'a', meaning: 'x' }], 'zzz'), []);
});

test('검색어가 비어 있으면 전체를 돌려준다', () => {
  assert.deepEqual(searchTerms([commit, api], '  '), [commit, api]);
});

test('헷갈린다고 표시한 용어만 골라 그 안에서 찾는다', () => {
  const starred = { ...commit, confusing: true };
  const off = { ...api, confusing: false };
  assert.deepEqual(searchTerms([starred, off, env], '', true), [starred]);
  assert.deepEqual(searchTerms([starred, off, env], '커밋', true), [starred]);
  assert.deepEqual(searchTerms([starred, off, env], '에이피', true), []);
});

test('저장할 값을 다듬고 깨진 문자와 너무 긴 값을 걸러 낸다', () => {
  const t = cleanTerm({ term: ' a\ud83d ', reading: undefined, meaning: ' x\r\ny ', confusing: 1 });
  assert.deepEqual(t, { term: 'a\ufffd', reading: '', meaning: 'x\ny', confusing: false });
  assert.ok(termId(t.term));
  assert.equal(checkTerm(t), '');
  assert.ok(checkTerm({ ...t, meaning: '' }));
  assert.ok(checkTerm({ ...t, term: '가'.repeat(101) }));
  assert.ok(checkTerm({ ...t, meaning: '가'.repeat(2001) }));
});

test('띄어쓰기나 한글 읽기가 같은 용어를 찾는다', () => {
  const all = [{ ...commit, id: 'c' }, { ...env, id: 'e' }];
  assert.equal(findSimilar(all, { term: '커밋', reading: '' }).id, 'c');
  assert.equal(findSimilar(all, { term: '환경변수', reading: '' }).id, 'e');
  assert.equal(findSimilar(all, { term: 'push', reading: '푸시' }), undefined);
  assert.equal(findSimilar(all, commit, 'c'), undefined);
});

test('백업 파일을 읽고, 잘못된 파일은 이유와 함께 거부한다', () => {
  assert.deepEqual(parseBackup(JSON.stringify([commit])), [{ ...commit, confusing: false }]);
  for (const bad of ['', 'x', '{}', 'null', '[null]', '[{"term":"a"}]']) assert.throws(() => parseBackup(bad), Error, bad);
});

test('기본 용어는 서로 다른 30개이고 영문에는 한글 읽기가 있다', () => {
  assert.equal(SEED_TERMS.length, 30);
  assert.equal(new Set(SEED_TERMS.map((t) => termId(t.term))).size, 30);
  for (const t of SEED_TERMS) {
    assert.ok(t.meaning);
    if (/^[a-z]/i.test(t.term)) assert.ok(t.reading, t.term);
  }
});
