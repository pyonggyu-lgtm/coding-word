import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, writeBatch, updateDoc, deleteDoc, runTransaction, waitForPendingWrites,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { termId } from './terms.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

const termDoc = (uid, id) => doc(db, 'users', uid, 'terms', id);

export const watchUser = (callback) => onAuthStateChanged(auth, callback);
export const login = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logout = () => signOut(auth);

// 새 기기의 빈 캐시는 "용어가 없음"이 아니라 "아직 받지 못함"이므로 loaded를 false로 알린다.
export const watchTerms = (uid, onChange, onError) =>
  onSnapshot(
    collection(db, 'users', uid, 'terms'),
    { includeMetadataChanges: true },
    (snapshot) => onChange(
      snapshot.docs.map((d) => ({ id: d.id, ...d.data() })),
      !(snapshot.empty && snapshot.metadata.fromCache),
    ),
    onError,
  );

// 이름이 바뀌면 문서 ID도 바뀌므로 새 문서 저장과 이전 문서 삭제를 함께 처리한다.
export function saveTerm(uid, data, oldId) {
  const id = termId(data.term);
  const batch = writeBatch(db);
  batch.set(termDoc(uid, id), data);
  if (oldId && oldId !== id) batch.delete(termDoc(uid, oldId));
  return batch.commit();
}

export const setConfusing = (uid, id, confusing) => updateDoc(termDoc(uid, id), { confusing });

export const removeTerm = (uid, id) => deleteDoc(termDoc(uid, id));

// 트랜잭션은 서버와 연결됐을 때만 성공하므로 용어마다 한 번만 넣을 수 있다.
// seeded에는 넣은 기본 용어 수를 적는다. 처음 10개만 있던 때에는 true로 적었다.
export const seedOnce = (uid, terms) =>
  runTransaction(db, async (tx) => {
    const userDoc = doc(db, 'users', uid);
    const { seeded = 0 } = (await tx.get(userDoc)).data() ?? {};
    const fresh = terms.slice(seeded === true ? 10 : seeded);
    if (!fresh.length) return;
    const saved = await Promise.all(fresh.map((t) => tx.get(termDoc(uid, termId(t.term)))));
    fresh.forEach((t, i) => { if (!saved[i].exists()) tx.set(saved[i].ref, t); });
    tx.set(userDoc, { seeded: terms.length });
  });

export const pendingWrites = () => waitForPendingWrites(db);
