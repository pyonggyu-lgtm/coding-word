# 바이브 코딩 용어 사전 앱 Implementation Plan

> **처음 만들 때의 계획입니다.** 이후 바뀐 내용은 반영하지 않았습니다. 현재 사용법은 `README.md`, 현재 동작은 설계 문서를 보세요.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 폰과 PC에서 번갈아 저장해도 목록이 같은, 한국어 음성 입력이 되는 개인용 용어 사전 웹앱을 만든다.

**Architecture:** 빌드 과정이 없는 정적 웹앱이다. 화면은 GitHub Pages에서 제공하고, 용어는 Firestore에 저장한다. 오프라인 저장과 동기화는 Firestore의 기기 내 캐시가 맡고, 앱 파일의 오프라인 사용은 서비스 워커가 맡는다.

**Tech Stack:** HTML, CSS, JavaScript(ES 모듈), Firebase JS SDK 13.5.1(CDN), Node 24 기본 테스트 도구, Python 3(로컬 서버와 아이콘 생성)

**설계 문서:** `docs/superpowers/specs/2026-12-22-coding-word-design.md`

## Global Constraints

- npm 패키지와 프레임워크를 설치하지 않는다. `package.json`에는 `"type": "module"`과 테스트 명령만 둔다.
- Firebase SDK 버전은 `13.5.1`이다. `store.js`와 `sw.js` 두 곳의 버전이 항상 같아야 한다.
- 음성 인식 언어는 `ko-KR` 하나다.
- 영문 용어는 `commit(커밋)`처럼 용어와 괄호 사이를 띄우지 않고 표시한다.
- 사용자가 입력한 내용은 `textContent`로만 화면에 넣는다. `innerHTML`은 쓰지 않는다.
- 저장소의 `firestore.rules`에는 실제 UID를 넣지 않고 `YOUR_UID`로 둔다.
- 구글 로그인, Firebase 설정값 입력, 저장소 생성은 사용자가 직접 한다. 공개 업로드 전에는 반드시 승인을 받는다.
- 모든 명령은 `D:\00_projects\coding_word`에서 실행한다.

## 파일 구성

| 파일 | 역할 | 작업 |
|---|---|---|
| `package.json`, `.gitignore`, `.nojekyll` | 테스트 명령, Git과 Pages 설정 | 1 |
| `terms.js`, `terms.test.js` | 표시, 정렬, 검색, 문서 ID와 그 테스트 | 1 |
| `seed.js` | 기본 용어 10개 | 1 |
| `firebase-config.js`, `firestore.rules` | 연결 정보와 접근 규칙 | 2 |
| `store.js` | 로그인, 저장, 동기화 | 3 |
| `index.html`, `style.css`, `app.js` | 화면과 동작 | 3, 4 |
| `make_icons.py`, `icon-192.png`, `icon-512.png` | 아이콘 | 5 |
| `manifest.webmanifest`, `sw.js` | 설치와 오프라인 사용 | 5 |

---

### Task 1: 용어 처리 함수와 기본 용어

**Files:**
- Create: `package.json`, `.gitignore`, `.nojekyll`, `terms.js`, `seed.js`
- Test: `terms.test.js`

**Interfaces:**
- Consumes: 없음
- Produces:
  - 용어 객체: `{ term: string, reading: string, meaning: string }`. 저장 후 읽은 객체에는 `id: string`이 더해진다.
  - `termId(term: string): string`
  - `label(t): string`
  - `sortTerms(terms: array): array`
  - `searchTerms(terms: array, query: string): array`
  - `SEED_TERMS: array` (`seed.js`)

- [ ] **Step 1: Git 저장소를 만들고 공개용 이메일을 정한다**

커밋에 적힌 이메일은 GitHub에 공개된다. 사용자에게 GitHub의 **Settings → Emails**에 나오는 `...@users.noreply.github.com` 주소를 요청해 이 저장소에만 설정한다. 이메일 비공개 설정이 꺼져 있으면 **Keep my email addresses private**를 켜야 주소가 보인다.

```bash
git init -b main
git config user.email "사용자가 알려준 noreply 주소"
git config user.email
```

Expected: 마지막 명령이 `users.noreply.github.com`으로 끝나는 주소를 출력한다. `git config user.name`이 비어 있거나 공개하고 싶지 않은 이름이면 사용자가 정한 이름으로 이 저장소에만 설정한다.

- [ ] **Step 2: 설정 파일을 만든다**

**파일: `package.json`**

```json
{
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
```

**파일: `.gitignore`**

```text
node_modules/
__pycache__/
```

`.nojekyll`은 빈 파일로 만든다. GitHub Pages가 파일을 가공하지 않고 그대로 제공하게 한다.

- [ ] **Step 3: 실패하는 테스트를 작성한다**

**파일: `terms.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { termId, label, sortTerms, searchTerms } from './terms.js';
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

test('검색어가 비어 있으면 전체를 돌려준다', () => {
  assert.deepEqual(searchTerms([commit, api], '  '), [commit, api]);
});

test('기본 용어는 서로 다른 10개이고 영문에는 한글 읽기가 있다', () => {
  assert.equal(SEED_TERMS.length, 10);
  assert.equal(new Set(SEED_TERMS.map((t) => termId(t.term))).size, 10);
  for (const t of SEED_TERMS) {
    assert.ok(t.meaning);
    if (/^[a-z]/i.test(t.term)) assert.ok(t.reading, t.term);
  }
});
```

- [ ] **Step 4: 테스트가 실패하는지 확인한다**

Run: `npm test`
Expected: FAIL, `Cannot find module` 오류에 `terms.js`가 나온다.

- [ ] **Step 5: 함수와 기본 용어를 작성한다**

**파일: `terms.js`**

```js
const normalize = (text) => text.normalize('NFC').trim().toLowerCase();

export const termId = (term) => `t_${encodeURIComponent(normalize(term))}`;

export const label = (t) => (t.reading ? `${t.term}(${t.reading})` : t.term);

export const sortTerms = (terms) =>
  [...terms].sort((a, b) => (a.reading || a.term).localeCompare(b.reading || b.term, 'ko'));

export function searchTerms(terms, query) {
  const q = normalize(query);
  return terms.filter((t) => [t.term, t.reading, t.meaning].some((v) => normalize(v).includes(q)));
}
```

**파일: `seed.js`**

```js
export const SEED_TERMS = [
  {
    term: 'frontend',
    reading: '프론트엔드',
    meaning: '버튼, 글자, 입력창처럼 사용자가 직접 보고 누르는 화면 쪽. 식당으로 치면 손님이 앉는 홀이다.',
  },
  {
    term: 'backend',
    reading: '백엔드',
    meaning: '화면 뒤에서 데이터를 저장하고 처리하는 쪽. 식당으로 치면 주방이다.',
  },
  {
    term: 'API',
    reading: '에이피아이',
    meaning: '프로그램끼리 정해진 방식으로 요청하고 답을 받는 창구. 예: 날씨 앱이 기상 서비스에서 기온을 받아 온다.',
  },
  {
    term: 'framework',
    reading: '프레임워크',
    meaning: '앱의 뼈대와 규칙을 미리 갖춘 틀. 그 틀에 맞춰 내 코드를 채운다. 필요할 때 꺼내 쓰는 도구 모음인 라이브러리와 구분한다.',
  },
  {
    term: 'git',
    reading: '깃',
    meaning: '파일의 변경 이력을 기록하고 이전 상태로 되돌릴 수 있게 하는 프로그램. 내 컴퓨터에서 동작한다.',
  },
  {
    term: 'GitHub',
    reading: '깃허브',
    meaning: '깃으로 관리하는 프로젝트를 인터넷에 올려 보관하고 공유하는 서비스. 깃은 도구, 깃허브는 보관 장소다.',
  },
  {
    term: 'commit',
    reading: '커밋',
    meaning: '지금까지의 변경을 설명과 함께 하나의 기록으로 남기는 것. 내 컴퓨터에 남으며, 아직 인터넷에 올라간 것은 아니다.',
  },
  {
    term: 'push',
    reading: '푸시',
    meaning: '내 컴퓨터에 남긴 커밋을 깃허브 같은 원격 저장소로 올리는 것. 커밋 다음에 한다.',
  },
  {
    term: 'deploy',
    reading: '디플로이',
    meaning: '배포. 만든 앱을 실제로 접속해 쓸 수 있는 곳에 올리는 것. 설정에 따라 푸시하면 자동으로 배포되기도 한다.',
  },
  {
    term: '환경 변수',
    reading: '',
    meaning: 'API(에이피아이) 키처럼 코드에 직접 적지 않고 따로 보관하는 설정값. 비밀 값이 담긴 .env(닷이엔브이) 파일은 깃허브에 올리지 않는다.',
  },
];
```

- [ ] **Step 6: 테스트가 통과하는지 확인한다**

Run: `npm test`
Expected: `pass 7`, `fail 0`

- [ ] **Step 7: 커밋한다**

```bash
git add package.json .gitignore .nojekyll terms.js terms.test.js seed.js docs
git commit -m "feat: add term logic and starter terms"
```

---

### Task 2: Firebase 준비 (사용자 작업)

**Files:**
- Create: `firebase-config.js`, `firestore.rules`

**Interfaces:**
- Consumes: 없음
- Produces: `firebaseConfig: object` (`firebase-config.js`)

콘솔의 메뉴 이름은 바뀔 수 있다. 화면이 다르면 사용자가 보는 화면을 기준으로 안내한다.

- [ ] **Step 1: 사용자가 프로젝트를 만든다**

[Firebase 콘솔](https://console.firebase.google.com/)에서 본인 구글 계정으로 로그인하고 프로젝트를 만든다. Google Analytics는 끈다. 요금제는 무료인 Spark를 그대로 둔다.

- [ ] **Step 2: 사용자가 구글 로그인을 켠다**

**Authentication → Sign-in method → Google**을 사용 설정한다. 이어서 **Authentication → Settings → Authorized domains**에 `localhost`를 추가한다. 새 프로젝트에는 기본으로 들어 있지 않다.

- [ ] **Step 3: 사용자가 데이터베이스를 만든다**

**Firestore Database → 데이터베이스 만들기**에서 Standard 버전, 위치 `asia-northeast3 (Seoul)`, **프로덕션 모드**를 고른다. 위치는 나중에 바꿀 수 없다. 프로덕션 모드는 처음에 모든 접근을 막는다.

- [ ] **Step 4: 접근 규칙 파일을 만든다**

**파일: `firestore.rules`**

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null
        && request.auth.uid == uid
        && uid == 'YOUR_UID';
    }
  }
}
```

UID는 처음 로그인해야 생기므로, 규칙은 Task 3 Step 6에서 게시한다.

- [ ] **Step 5: 연결 정보를 넣는다**

아래 틀을 만든 뒤, 사용자가 **프로젝트 설정 → 일반 → 내 앱 → 웹 앱 추가**에서 나온 `firebaseConfig`의 값을 직접 붙여 넣는다. Firebase Hosting은 선택하지 않는다.

**파일: `firebase-config.js`**

```js
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  appId: '',
};
```

이 값들은 앱을 식별하는 공개용 정보다. 데이터는 접근 규칙이 보호한다. GitHub가 API 키 경고를 보낼 수 있지만, 서비스 계정 키가 아닌 이 웹 설정값이면 정상이다.

- [ ] **Step 6: 빈 값이 없는지 확인한다**

```bash
node -e "import('./firebase-config.js').then(({firebaseConfig:c})=>console.log(Object.entries(c).filter(([,v])=>!v).map(([k])=>k).join() || 'OK'))"
```

Expected: `OK`

- [ ] **Step 7: 커밋한다**

```bash
git add firebase-config.js firestore.rules
git commit -m "chore: add firebase config and access rules"
```

---

### Task 3: 로그인, 용어 관리, 동기화

**Files:**
- Create: `store.js`, `index.html`, `style.css`, `app.js`

**Interfaces:**
- Consumes: Task 1의 `termId`, `label`, `sortTerms`, `searchTerms`, `SEED_TERMS`, Task 2의 `firebaseConfig`
- Produces:
  - `store.js`: `watchUser(cb)`, `login(): Promise`, `logout(): Promise`, `watchTerms(uid, onChange, onError): unsubscribe`, `saveTerm(uid, data, oldId): Promise`, `removeTerm(uid, id): Promise`, `seedOnce(uid, terms): Promise`, `pendingWrites(): Promise`
  - `app.js` 최상위: `$(id)`, `terms`(정렬된 배열), `showFormError(text)`
  - `index.html`: 입력칸 ID `term`, `reading`, `meaning`(각각 `.field` 안), 창 ID `editor`, 메뉴 ID `menu`, 메뉴 버튼 묶음 `.menu-items`

- [ ] **Step 1: 저장 모듈을 작성한다**

**파일: `store.js`**

```js
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, writeBatch, deleteDoc, runTransaction, waitForPendingWrites,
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
```

- [ ] **Step 2: 화면을 작성한다**

**파일: `index.html`**

```html
<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#1f6f5c">
  <title>코딩 용어 사전</title>
  <link rel="stylesheet" href="style.css">
  <script type="module" src="app.js"></script>
</head>
<body>
  <p id="message" role="alert" hidden></p>

  <section id="login" hidden>
    <h1>코딩 용어 사전</h1>
    <button id="login-btn" class="primary" type="button">구글로 로그인</button>
  </section>

  <main id="main" hidden>
    <header>
      <h1>코딩 용어 사전</h1>
      <details id="menu">
        <summary>메뉴</summary>
        <div class="menu-items">
          <button id="logout-btn" type="button">로그아웃</button>
        </div>
      </details>
    </header>
    <div class="bar">
      <input id="search" type="search" placeholder="용어나 뜻 검색" aria-label="검색">
      <button id="add-btn" class="primary" type="button">추가</button>
    </div>
    <p id="pending" role="status" hidden>동기화 대기 중</p>
    <ul id="list"></ul>
    <p id="empty" hidden>찾는 용어가 없습니다</p>
  </main>

  <dialog id="editor" aria-labelledby="editor-title">
    <form id="form" novalidate>
      <h2 id="editor-title"></h2>
      <div class="field">
        <label for="term">용어</label>
        <input id="term" maxlength="100" autocomplete="off" autocapitalize="off">
      </div>
      <div class="field">
        <label for="reading">한글 읽기 (선택)</label>
        <input id="reading" maxlength="100" autocomplete="off">
      </div>
      <div class="field">
        <label for="meaning">뜻</label>
        <textarea id="meaning" rows="5" maxlength="2000"></textarea>
      </div>
      <p id="form-error" role="alert" hidden></p>
      <div class="actions">
        <button id="delete-btn" class="danger" type="button">삭제</button>
        <button id="cancel-btn" type="button">취소</button>
        <button class="primary" type="submit">저장</button>
      </div>
    </form>
  </dialog>
</body>
</html>
```

**파일: `style.css`**

```css
:root {
  color-scheme: light dark;
  --bg: light-dark(#f6f7f5, #161a19);
  --card: light-dark(#ffffff, #202625);
  --text: light-dark(#1d2422, #e8ecea);
  --muted: light-dark(#56625e, #a3b0ab);
  --line: light-dark(#d5dbd8, #3a4441);
  --accent: #1f6f5c;
  --danger: light-dark(#b3261e, #ff9c94);
}

* { box-sizing: border-box; }
[hidden] { display: none !important; }

body {
  max-width: 720px;
  margin: 0 auto;
  padding: 16px;
  background: var(--bg);
  color: var(--text);
  font: 16px/1.6 system-ui, "Malgun Gothic", sans-serif;
  word-break: keep-all;
  overflow-wrap: anywhere;
}

h1 { margin: 0; font-size: 1.3rem; }
h2 { margin: 0 0 12px; font-size: 1.15rem; }

button, input, textarea {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: inherit;
  font: inherit;
}
input, textarea { width: 100%; }
button { cursor: pointer; white-space: nowrap; }
.primary { border-color: var(--accent); background: var(--accent); color: #fff; }
.danger { margin-right: auto; color: var(--danger); }
:focus-visible { outline: 3px solid #4aa58e; outline-offset: 2px; }

#login { padding-top: 25vh; text-align: center; }
#login h1 { margin-bottom: 20px; }
#message, #form-error { color: var(--danger); }
#pending, #empty { color: var(--muted); }
#pending { margin: 8px 0 0; font-size: 0.9rem; }
#empty { padding: 32px 0; text-align: center; }

header { display: flex; align-items: center; justify-content: space-between; }
#menu { position: relative; }
#menu summary { padding: 10px; cursor: pointer; }
.menu-items { position: absolute; right: 0; z-index: 2; display: grid; }

.bar {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  gap: 8px;
  padding: 8px 0;
  background: var(--bg);
}

#list { display: grid; gap: 8px; margin: 8px 0; padding: 0; list-style: none; }
#list button { width: 100%; padding: 12px 14px; text-align: left; white-space: normal; }
#list strong { display: block; }
#list span { color: var(--muted); white-space: pre-line; }

dialog {
  width: min(560px, calc(100% - 24px));
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  color: inherit;
}
dialog::backdrop { background: rgb(0 0 0 / 50%); }
.field { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-bottom: 12px; }
.field label { flex-basis: 100%; }
.field input, .field textarea { flex: 1; width: auto; min-width: 0; }
.actions { display: flex; justify-content: flex-end; gap: 8px; }
```

- [ ] **Step 3: 화면 동작을 작성한다**

**파일: `app.js`**

```js
import { SEED_TERMS } from './seed.js';
import { termId, label, sortTerms, searchTerms } from './terms.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);

let uid = null;
let terms = [];
let editingId = null;
let stopWatching = () => {};
let pendingCheck = 0;

function showText(id, text) {
  $(id).textContent = text;
  $(id).hidden = !text;
}
const showMessage = (text) => showText('message', text);
const showFormError = (text) => showText('form-error', text);

const ERRORS = {
  'permission-denied': '이 계정에는 접근 권한이 없습니다. 로그인한 계정과 Firebase 접근 규칙을 확인해 주세요.',
  'resource-exhausted': '오늘의 무료 사용량을 모두 썼습니다. 내일 다시 시도해 주세요.',
  'auth/popup-blocked': '로그인 창이 차단되었습니다. 이 사이트의 팝업을 허용해 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/unauthorized-domain': 'Firebase의 승인된 도메인에 이 사이트 주소를 추가해 주세요.',
};
const IGNORED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

function showError(error) {
  console.error(error);
  if (IGNORED.includes(error.code)) return;
  showMessage(ERRORS[error.code] ?? `오류가 발생했습니다. (${error.code ?? error.message})`);
}

// 서버가 모든 변경을 확인할 때까지 "동기화 대기 중"을 보여준다.
function checkPending() {
  const check = ++pendingCheck;
  $('pending').hidden = false;
  store.pendingWrites()
    .catch(() => {}) // 로그아웃하면 대기가 취소된다.
    .then(() => { if (check === pendingCheck) $('pending').hidden = true; });
}

// 오프라인에서는 서버 응답이 오지 않으므로 기다리지 않는다.
function write(promise) {
  showMessage('');
  promise.catch(showError);
  checkPending();
}

function render() {
  const found = searchTerms(terms, $('search').value);
  $('list').replaceChildren(...found.map((t) => {
    const button = document.createElement('button');
    button.type = 'button';
    const name = document.createElement('strong');
    name.textContent = label(t);
    const meaning = document.createElement('span');
    meaning.textContent = t.meaning;
    button.append(name, meaning);
    button.addEventListener('click', () => openEditor(t));
    const item = document.createElement('li');
    item.append(button);
    return item;
  }));
  $('empty').hidden = found.length > 0;
}

function openEditor(t) {
  editingId = t?.id ?? null;
  $('editor-title').textContent = t ? '용어 수정' : '용어 추가';
  $('term').value = t?.term ?? '';
  $('reading').value = t?.reading ?? '';
  $('meaning').value = t?.meaning ?? '';
  $('delete-btn').hidden = !t;
  showFormError('');
  $('editor').showModal();
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = {
    term: $('term').value.trim(),
    reading: $('reading').value.trim(),
    meaning: $('meaning').value.trim(),
  };
  if (!data.term || !data.meaning) return showFormError('용어와 뜻을 모두 입력해 주세요.');
  const id = termId(data.term);
  if (id !== editingId && terms.some((t) => t.id === id)) {
    return showFormError('이미 저장된 용어입니다.');
  }
  write(store.saveTerm(uid, data, editingId));
  $('editor').close();
});

$('delete-btn').addEventListener('click', () => {
  if (!confirm(`"${$('term').value}" 용어를 삭제할까요?`)) return;
  write(store.removeTerm(uid, editingId));
  $('editor').close();
});

$('cancel-btn').addEventListener('click', () => $('editor').close());
$('add-btn').addEventListener('click', () => openEditor());
$('search').addEventListener('input', render);
$('login-btn').addEventListener('click', () => {
  showMessage('');
  store.login().catch(showError);
});
$('logout-btn').addEventListener('click', () => store.logout().catch(showError));

store.watchUser((user) => {
  stopWatching();
  stopWatching = () => {};
  uid = user?.uid ?? null;
  terms = [];
  $('list').replaceChildren();
  $('empty').hidden = true;
  $('search').value = '';
  $('menu').open = false;
  if ($('editor').open) $('editor').close();
  $('login').hidden = !!user;
  $('main').hidden = !user;
  if (!user) return;

  showMessage('');
  stopWatching = store.watchTerms(uid, (list) => {
    terms = sortTerms(list);
    render();
  }, showError);
  store.seedOnce(uid, SEED_TERMS).catch((error) => {
    if (error.code !== 'unavailable') showError(error); // 오프라인이면 다음 실행 때 다시 확인한다.
  });
  checkPending();
});
```

- [ ] **Step 4: 문법과 기존 테스트를 확인한다**

```bash
node --check app.js && node --check store.js && npm test
```

Expected: 문법 오류 없음, `pass 7`

- [ ] **Step 5: 로컬 서버로 첫 화면을 연다**

`.claude/launch.json`을 만들어 미리보기 도구로 실행한다.

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "coding-word",
      "runtimeExecutable": "python",
      "runtimeArgs": ["-m", "http.server", "8123", "--bind", "127.0.0.1"],
      "port": 8123
    }
  ]
}
```

주소는 `http://localhost:8123`을 쓴다. `127.0.0.1`은 승인된 도메인이 아니다.
Expected: "구글로 로그인" 버튼만 보이고 콘솔 오류가 없다.

- [ ] **Step 6: 사용자가 로그인하고 접근 규칙을 게시한다**

1. 사용자가 PC 크롬에서 `http://localhost:8123`을 열고 구글로 로그인한다. 아직 접근이 막혀 있으므로 "이 계정에는 접근 권한이 없습니다"가 나오는 것이 정상이다.
2. **Firebase 콘솔 → Authentication → Users**에서 본인의 사용자 UID를 복사한다.
3. **Firestore Database → 규칙**에 `firestore.rules` 내용을 붙여 넣고, `YOUR_UID`를 복사한 UID로 바꿔 게시한다. 저장소의 파일은 바꾸지 않는다.
4. 앱을 새로고침한다.

Expected: 기본 용어 10개가 나오고, 첫 항목은 `git(깃)`이다. "동기화 대기 중"은 잠시 뒤 사라진다.

- [ ] **Step 7: 본인 외 접근이 막히는지 확인한다**

Firestore 규칙 화면의 **규칙 플레이그라운드**에서 `/users/본인UID/terms/test` 경로의 `get`을 세 번 시뮬레이션한다.

| 인증 상태 | Expected |
|---|---|
| 인증 끔 | 거부 |
| 인증 켬, UID `someone-else` | 거부 |
| 인증 켬, 본인 UID | 허용 |

- [ ] **Step 8: 용어 관리를 확인한다**

| 동작 | Expected |
|---|---|
| `refactoring` / `리팩토링` / `동작은 그대로 두고 코드를 정리하는 것` 추가 | `refactoring(리팩토링)`이 가나다순 위치에 나온다 |
| "리팩", "REFACT", "정리"로 각각 검색 | 매번 이 용어가 나온다 |
| `zzz` 검색 | "찾는 용어가 없습니다" |
| ` Commit ` 추가 | "이미 저장된 용어입니다."가 나오고 저장되지 않는다 |
| 뜻을 비우고 저장 | "용어와 뜻을 모두 입력해 주세요." |
| `refactoring`을 `refactor`로 이름 변경 | 이전 이름은 없고 새 이름만 있다 |
| 새로고침 | 내용이 그대로다 |
| 삭제 확인 창에서 취소, 다시 삭제 후 확인 | 취소하면 남고, 확인하면 사라진다 |
| 탭 두 개를 열고 한쪽에서 추가 | 다른 탭에 새로고침 없이 나온다 |
| 개발자 도구를 Offline으로 바꾸고 추가 | 바로 목록에 나오고 "동기화 대기 중"이 유지된다 |
| Offline 해제 | "동기화 대기 중"이 사라진다 |
| 기본 용어 하나를 삭제하고 새로고침 | 다시 생기지 않는다 |

확인하면서 만든 용어는 지우고, 삭제한 기본 용어는 다시 추가한다.

- [ ] **Step 9: 커밋한다**

```bash
git add store.js index.html style.css app.js .claude/launch.json
git commit -m "feat: add synced glossary with login"
```

---

### Task 4: 음성 입력과 내보내기

**Files:**
- Modify: `index.html` (메뉴), `style.css` (맨 끝), `app.js` (맨 끝)

**Interfaces:**
- Consumes: Task 3의 `$`, `terms`, `showFormError`, 입력칸·창·메뉴 ID
- Produces: 없음

- [ ] **Step 1: 메뉴에 내보내기 버튼을 넣는다**

`index.html`에서 `<div class="menu-items">` 바로 다음 줄에 추가한다.

```html
          <button id="export-btn" type="button">내보내기</button>
```

- [ ] **Step 2: 내보내기를 작성한다**

**추가: `app.js` 맨 끝**

```js

$('export-btn').addEventListener('click', () => {
  const data = terms.map(({ term, reading, meaning }) => ({ term, reading, meaning }));
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `coding-word-${new Date().toLocaleDateString('sv-SE')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('menu').open = false;
});
```

- [ ] **Step 3: 음성 입력을 작성한다**

지원하지 않는 브라우저에서는 마이크 버튼을 아예 만들지 않는다.

**추가: `app.js` 맨 끝**

```js

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const VOICE_ERRORS = {
  'not-allowed': '마이크 사용을 허용해 주세요. 직접 입력할 수도 있습니다.',
  'audio-capture': '마이크를 찾을 수 없습니다. 직접 입력해 주세요.',
  network: '음성 입력에는 인터넷이 필요합니다. 직접 입력해 주세요.',
  'no-speech': '말소리가 들리지 않았습니다. 다시 눌러 말해 주세요.',
};
let listening = null;

function toggleVoice(button, input) {
  if (listening) return listening.stop();
  const recognition = new Recognition();
  recognition.lang = 'ko-KR';
  recognition.onresult = (event) => {
    const text = event.results[0][0].transcript.trim();
    const before = input.value.trim();
    input.value = input.id === 'meaning' && before ? `${before} ${text}` : text;
  };
  recognition.onerror = (event) => {
    if (event.error === 'aborted') return;
    showFormError(VOICE_ERRORS[event.error] ?? `음성 입력에 실패했습니다. (${event.error})`);
  };
  recognition.onend = () => {
    listening = null;
    button.textContent = '말하기';
    button.classList.remove('on');
  };
  showFormError('');
  recognition.start();
  listening = recognition;
  button.textContent = '듣는 중';
  button.classList.add('on');
}

if (Recognition) {
  for (const id of ['term', 'reading', 'meaning']) {
    const input = $(id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mic';
    button.textContent = '말하기';
    button.addEventListener('click', () => toggleVoice(button, input));
    input.after(button);
  }
  $('editor').addEventListener('close', () => listening?.abort());
}
```

**추가: `style.css` 맨 끝**

```css

.mic { align-self: flex-start; min-width: 84px; }
.mic.on { border-color: var(--danger); color: var(--danger); }
```

- [ ] **Step 4: 문법과 테스트를 확인한다**

```bash
node --check app.js && npm test
```

Expected: 문법 오류 없음, `pass 7`

- [ ] **Step 5: 내보내기를 확인한다**

메뉴에서 **내보내기**를 누른다.
Expected: `coding-word-오늘날짜.json`이 내려받아진다. 열면 한글이 깨지지 않고, 항목 수가 화면의 용어 수와 같으며, 항목마다 `term`, `reading`, `meaning`만 있다.

- [ ] **Step 6: 사용자가 PC 크롬에서 음성 입력을 확인한다**

| 동작 | Expected |
|---|---|
| 한글 읽기 칸의 **말하기**를 누르고 "커밋" | 버튼이 "듣는 중"으로 바뀌고, 글자가 들어간 뒤 돌아온다 |
| 같은 칸에서 "푸시" | 이전 내용이 "푸시"로 바뀐다 |
| 뜻 칸에서 두 번 나눠 말하기 | 두 번째 내용이 뒤에 붙는다 |
| 듣는 중에 **취소** | 창이 닫히고, 다시 열면 버튼이 "말하기"다 |
| 마이크 권한을 차단하고 누르기 | 권한 안내가 나오고 직접 입력은 된다 |

확인 후 마이크 권한을 다시 허용한다.

- [ ] **Step 7: 커밋한다**

```bash
git add index.html style.css app.js
git commit -m "feat: add Korean voice input and export"
```

---

### Task 5: 설치와 오프라인 사용

**Files:**
- Create: `make_icons.py`, `icon-192.png`, `icon-512.png`, `manifest.webmanifest`, `sw.js`
- Modify: `index.html` (head), `app.js` (맨 끝)

**Interfaces:**
- Consumes: Task 1~4의 모든 앱 파일 이름, SDK 버전 `13.5.1`
- Produces: 없음

- [ ] **Step 1: 아이콘을 만든다**

초록 바탕에 흰 카드와 글줄 두 개가 있는 그림이다. 안드로이드가 원형으로 잘라도 카드가 남도록 가운데에 둔다.

**파일: `make_icons.py`**

```python
import struct
import zlib

GREEN, WHITE = b"\x1f\x6f\x5c", b"\xff\xff\xff"


def color(x, y):
    if 0.36 <= x < 0.64 and 0.38 <= y < 0.44:
        return GREEN
    if 0.36 <= x < 0.55 and 0.52 <= y < 0.58:
        return GREEN
    if 0.27 <= x < 0.73 and 0.27 <= y < 0.73:
        return WHITE
    return GREEN


def chunk(kind, data):
    body = kind + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))


for size in (192, 512):
    rows = b"".join(
        b"\0" + b"".join(color(x / size, y / size) for x in range(size)) for y in range(size)
    )
    with open(f"icon-{size}.png", "wb") as f:
        f.write(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows, 9))
            + chunk(b"IEND", b"")
        )
```

Run: `python make_icons.py`
Expected: `icon-192.png`와 `icon-512.png`가 생기고, 열면 초록 바탕의 흰 카드가 보인다.

- [ ] **Step 2: 설치 정보를 작성한다**

**파일: `manifest.webmanifest`**

```json
{
  "name": "코딩 용어 사전",
  "short_name": "용어 사전",
  "lang": "ko",
  "start_url": "./",
  "scope": "./",
  "display": "standalone",
  "background_color": "#f6f7f5",
  "theme_color": "#1f6f5c",
  "icons": [
    { "src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

`index.html`의 `<link rel="stylesheet" href="style.css">` 바로 앞에 추가한다.

```html
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="icon-192.png">
```

- [ ] **Step 3: 서비스 워커를 작성한다**

앱 파일은 인터넷에서 먼저 받아 새 버전을 바로 쓰고, 실패하면 보관본을 쓴다. 버전이 고정된 SDK는 보관본을 먼저 쓴다. 로그인과 Firestore 요청은 건드리지 않는다.

**파일: `sw.js`**

```js
const PREFIX = 'coding-word-';
const CACHE = `${PREFIX}v1`;
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'store.js', 'terms.js', 'seed.js',
  'firebase-config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  `${SDK}firebase-app.js`, `${SDK}firebase-auth.js`, `${SDK}firebase-firestore.js`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()),
  );
});

// 같은 github.io 주소를 쓰는 다른 앱의 보관본은 지우지 않는다.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

async function fromNetwork(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.url.startsWith(SDK)) {
    event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)));
  } else if (request.url.startsWith(self.registration.scope)) {
    event.respondWith(fromNetwork(request));
  }
});
```

**추가: `app.js` 맨 끝**

```js

navigator.serviceWorker?.register('sw.js').catch(console.error);
```

- [ ] **Step 4: 문법, 테스트, SDK 버전을 확인한다**

```bash
node --check sw.js && node --check app.js && npm test
grep -oh "firebasejs/[0-9.]*" store.js sw.js | sort -u
```

Expected: 문법 오류 없음, `pass 7`, 마지막 명령은 `firebasejs/13.5.1` 한 줄만 출력

- [ ] **Step 5: 오프라인 사용을 확인한다**

Claude 앱의 내장 브라우저에서는 서비스 워커 등록이 실패하므로, 반드시 일반 크롬에서 확인한다.

로그인된 PC 크롬에서 앱을 두 번 새로고침한다. 개발자 도구의 **Application**에서 서비스 워커가 실행 중이고 Manifest 오류가 없는지 본다. **Network**를 Offline으로 바꾸고 새로고침한다.
Expected: 앱이 열리고 용어 검색과 추가가 된다. Offline을 해제하면 동기화된다.

- [ ] **Step 6: 커밋한다**

```bash
git add make_icons.py icon-192.png icon-512.png manifest.webmanifest sw.js index.html app.js
git commit -m "feat: make app installable and offline-ready"
```

---

### Task 6: 배포와 두 기기 확인

**Files:** 없음(배포와 확인만 한다)

**Interfaces:**
- Consumes: 완성된 앱
- Produces: `https://사용자ID.github.io/coding-word/`

- [ ] **Step 1: 공개해도 되는 내용인지 점검한다**

```bash
git status --short
git ls-files
git log --format='%an <%ae>' | sort -u
grep -c YOUR_UID firestore.rules
```

Expected: 커밋되지 않은 파일이 없다. 작성자 이메일은 noreply 주소 하나다. 마지막 명령은 `1`이다.

- [ ] **Step 2: 공개 업로드 승인을 받는다**

사용자에게 다음을 알리고 명확한 승인을 받는다.
- 앱 코드, 기본 용어, Firebase 연결 정보, `docs`의 설계·계획 문서, 커밋 작성자 이름이 누구에게나 공개된다.
- 저장한 용어는 공개되지 않는다.

- [ ] **Step 3: 사용자가 저장소를 만들고 업로드한다**

사용자가 GitHub에서 `coding-word`라는 **Public** 저장소를 만든다. README 등은 추가하지 않는다. 승인을 받은 뒤 실행하며, 로그인 창이 나오면 사용자가 처리한다.

```bash
git remote add origin https://github.com/사용자ID/coding-word.git
git push -u origin main
```

- [ ] **Step 4: 사용자가 사이트를 켠다**

1. GitHub 저장소의 **Settings → Pages**에서 **Deploy from a branch**, `main`, `/ (root)`를 고르고 저장한다.
2. Firebase의 **Authentication → Settings → Authorized domains**에 `사용자ID.github.io`를 추가한다.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://사용자ID.github.io/coding-word/
```

Expected: 몇 분 안에 `200`

- [ ] **Step 5: 사용자가 두 기기에 설치한다**

폰과 PC 모두 크롬으로 주소를 열어 **먼저 로그인한 뒤** 설치한다. 설치된 앱 안에서는 로그인 창이 잘 열리지 않을 수 있기 때문이다.
- 폰: 크롬 메뉴 → **홈 화면에 추가** → **설치**
- PC: 주소창 오른쪽의 설치 아이콘

- [ ] **Step 6: 사용자가 두 기기에서 확인한다**

| 동작 | Expected |
|---|---|
| 폰에서 음성으로 용어 추가 | PC 목록에 자동으로 나온다 |
| PC에서 그 용어를 수정 | 폰에 자동으로 반영된다 |
| 폰에서 삭제 | PC에서도 사라진다 |
| 폰을 비행기 모드로 두고 앱을 완전히 닫았다가 열기 | 용어 검색이 된다 |
| 비행기 모드에서 추가한 뒤 해제하고 앱 열기 | PC에 나온다 |
| 설치된 앱을 닫았다가 다시 열기 | 로그인이 유지된다 |

확인용 용어는 지운다. 문제가 있으면 superpowers:systematic-debugging으로 원인을 찾아 고친 뒤 다시 확인한다.

- [ ] **Step 7: 개발용 도메인을 정리한다**

앱을 더 고칠 계획이 없으면 Firebase의 승인된 도메인에서 `localhost`를 뺀다. 나중에 로컬에서 고칠 때 다시 추가하면 된다.
