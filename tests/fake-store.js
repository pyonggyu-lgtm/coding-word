// store.js 대신 쓰는 메모리 저장소. 시험은 window.__opt, __docs, __emit, __fail로 상황을 만든다.
import { termId } from './terms.js';

const opt = window.__opt;
const docs = new Map(Object.entries(opt.docs ?? {}));
let onList = null;
let onUser = null;
let pending = 0;

const emit = () => onList?.([...docs].map(([id, d]) => ({ id, ...d })), true);
const change = async (apply) => {
  if (window.__fail) throw Object.assign(new Error('fail'), { code: window.__fail });
  apply();
  emit();
};
Object.assign(window, { __docs: docs, __emit: emit, __setPending: (n) => { pending = n; } });

export const watchUser = (callback) => { onUser = callback; setTimeout(() => callback({ uid: 'me' })); };
export const login = async () => onUser({ uid: 'me' });
export const logout = async () => { window.__loggedOut = true; onUser(null); return true; };
export const watchTerms = (uid, onChange) => {
  setTimeout(() => { onList = onChange; emit(); }, opt.load ?? 0);
  return () => { onList = null; };
};
export const saveTerm = (uid, data, oldId) => change(() => {
  const id = termId(data.term);
  if (oldId && oldId !== id) docs.delete(oldId);
  docs.set(id, data);
});
export const addTerms = (uid, list) => change(() => list.forEach((t) => docs.set(termId(t.term), t)));
export const setConfusing = (uid, id, confusing) => change(() => docs.set(id, { ...docs.get(id), confusing }));
export const removeTerm = (uid, id) => change(() => docs.delete(id));
export const seedOnce = async () => {};
export const pendingWrites = () => new Promise((resolve) => {
  const timer = setInterval(() => { if (!pending) { clearInterval(timer); resolve(); } }, 20);
});
