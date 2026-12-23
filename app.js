import { SEED_TERMS } from './seed.js';
import { termId, label, sortTerms, searchTerms } from './terms.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);

let uid = null;
let terms = [];
let editingId = null;
let confusingOnly = false;
const revealed = new Set();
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

// 목록을 받기 전에는 중복을 확인할 수 없으므로 추가를 막는다.
function setLoaded(loaded) {
  $('loading').hidden = loaded;
  $('confusing-btn').hidden = !loaded;
  for (const id of ['add-btn', 'export-btn']) $(id).disabled = !loaded;
}

function render() {
  const found = searchTerms(terms, $('search').value, confusingOnly);
  $('list').replaceChildren(...found.map((t) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'term';
    const name = document.createElement('strong');
    name.textContent = label(t);
    const meaning = document.createElement('span');
    meaning.textContent = t.meaning;
    button.append(name, meaning);
    if (confusingOnly) {
      const show = (on) => {
        meaning.textContent = on ? t.meaning : '눌러서 뜻 보기';
        button.setAttribute('aria-expanded', on);
      };
      show(revealed.has(t.id));
      button.addEventListener('click', () => {
        if (!revealed.delete(t.id)) revealed.add(t.id);
        show(revealed.has(t.id));
      });
    } else {
      button.addEventListener('click', () => openEditor(t));
    }
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'star';
    star.textContent = t.confusing ? '★' : '☆';
    star.setAttribute('aria-label', `${t.term} 헷갈림 표시`);
    star.setAttribute('aria-pressed', !!t.confusing);
    star.addEventListener('click', () => write(store.setConfusing(uid, t.id, !t.confusing)));
    const item = document.createElement('li');
    item.append(button, star);
    return item;
  }));
  const count = terms.filter((t) => t.confusing).length;
  $('confusing-btn').textContent = `★ 헷갈리는 것만 (${count})`;
  $('confusing-btn').setAttribute('aria-pressed', confusingOnly);
  $('empty').textContent = confusingOnly && count === 0
    ? '헷갈리는 용어가 없습니다. 전체 목록에서 용어 옆의 ☆을 눌러 표시해 보세요.'
    : '찾는 용어가 없습니다';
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
    confusing: !!terms.find((t) => t.id === editingId)?.confusing,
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
$('confusing-btn').addEventListener('click', () => {
  confusingOnly = !confusingOnly;
  revealed.clear();
  render();
});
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
  confusingOnly = false;
  revealed.clear();
  $('list').replaceChildren();
  $('empty').hidden = true;
  $('search').value = '';
  $('menu').open = false;
  if ($('editor').open) $('editor').close();
  $('login').hidden = !!user;
  $('main').hidden = !user;
  setLoaded(false);
  if (!user) return;

  showMessage('');
  stopWatching = store.watchTerms(uid, (list, loaded) => {
    if (!loaded) return;
    terms = sortTerms(list);
    setLoaded(true);
    render();
  }, (error) => {
    $('loading').hidden = true;
    showError(error);
  });
  store.seedOnce(uid, SEED_TERMS).catch((error) => {
    if (error.code !== 'unavailable') showError(error); // 오프라인이면 다음 실행 때 다시 확인한다.
  });
  checkPending();
});

$('export-btn').addEventListener('click', () => {
  const data = terms.map(({ term, reading, meaning, confusing }) => ({ term, reading, meaning, confusing: !!confusing }));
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

// 개발할 때는 고친 내용이 바로 보이도록 보관본을 쓰지 않는다.
if (location.hostname === 'localhost') {
  navigator.serviceWorker?.getRegistration().then((r) => r?.unregister());
} else {
  navigator.serviceWorker?.register('sw.js').catch(console.error);
}
