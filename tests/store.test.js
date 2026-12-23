// Firebase SDK만 메모리로 바꿔 실제 store.js의 저장 규칙을 시험한다.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { SEED_TERMS } from '../seed.js';
import { termId } from '../terms.js';

const docs = globalThis.__docs = new Map();
const SDK = `
  const docs = globalThis.__docs;
  const none = () => ({});
  export const initializeApp = none, getAuth = none, onAuthStateChanged = none, signInWithPopup = none,
    signOut = none, initializeFirestore = none, persistentLocalCache = none, persistentMultipleTabManager = none,
    collection = none, onSnapshot = none, updateDoc = none, deleteDoc = none, waitForPendingWrites = none,
    terminate = none, clearIndexedDbPersistence = none;
  export class GoogleAuthProvider {}
  export const doc = (db, ...parts) => parts.join('/');
  export const writeBatch = () => {
    const work = [];
    return {
      set: (ref, data) => work.push(() => docs.set(ref, data)),
      delete: (ref) => work.push(() => docs.delete(ref)),
      commit: async () => work.forEach((f) => f()),
    };
  };
  export const runTransaction = async (db, body) => {
    let wrote = false;
    await body({
      get: async (ref) => {
        if (wrote) throw new Error('쓴 뒤에는 읽을 수 없다');
        return { ref, exists: () => docs.has(ref), data: () => docs.get(ref) };
      },
      set: (ref, data) => { wrote = true; docs.set(ref, data); },
    });
  };`;
registerHooks({
  resolve: (name, context, next) => (name.startsWith('https://www.gstatic.com/')
    ? { url: `data:text/javascript,${encodeURIComponent(SDK)}`, shortCircuit: true }
    : next(name, context)),
});
const store = await import('../store.js');

const ref = (term) => `users/me/terms/${termId(term)}`;
const count = () => [...docs.keys()].filter((k) => k.includes('/terms/')).length;
beforeEach(() => docs.clear());

test('새 계정에는 기본 용어를 모두 넣고, 다시 실행해도 지운 용어를 되살리지 않는다', async () => {
  await store.seedOnce('me', SEED_TERMS);
  assert.equal(count(), SEED_TERMS.length);
  docs.delete(ref('MCP'));
  await store.seedOnce('me', SEED_TERMS);
  assert.ok(!docs.has(ref('MCP')));
});

test('처음 10개만 받은 계정에는 새 용어만 더하고 사용자가 쓴 내용은 유지한다', async () => {
  docs.set('users/me', { seeded: true });
  docs.set(ref('refactoring'), { term: 'refactoring', meaning: '내가 쓴 뜻' });
  await store.seedOnce('me', SEED_TERMS);
  assert.equal(count(), SEED_TERMS.length - 10);
  assert.equal(docs.get(ref('refactoring')).meaning, '내가 쓴 뜻');
});

test('용어가 많아도 모두 가져온다', async () => {
  await store.addTerms('me', Array.from({ length: 900 }, (_, i) => ({ term: `t${i}`, meaning: 'x' })));
  assert.equal(count(), 900);
});

test('이름을 바꾸면 이전 문서를 지우고, 그대로면 덮어쓴다', async () => {
  await store.saveTerm('me', { term: 'a', meaning: '1' });
  await store.saveTerm('me', { term: 'A', meaning: '2' }, termId('a'));
  assert.deepEqual([count(), docs.get(ref('a')).meaning], [1, '2']);
  await store.saveTerm('me', { term: 'b', meaning: '3' }, termId('a'));
  assert.deepEqual([count(), docs.has(ref('a')), docs.get(ref('b')).meaning], [1, false, '3']);
});
