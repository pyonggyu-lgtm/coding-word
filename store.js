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

export const watchTerms = (uid, onChange, onError) =>
  onSnapshot(
    collection(db, 'users', uid, 'terms'),
    (snapshot) => onChange(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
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

// 트랜잭션은 서버와 연결됐을 때만 성공하므로 계정마다 한 번만 넣을 수 있다.
export const seedOnce = (uid, terms) =>
  runTransaction(db, async (tx) => {
    const userDoc = doc(db, 'users', uid);
    if ((await tx.get(userDoc)).exists()) return;
    for (const t of terms) tx.set(termDoc(uid, termId(t.term)), t);
    tx.set(userDoc, { seeded: true });
  });

export const pendingWrites = () => waitForPendingWrites(db);
