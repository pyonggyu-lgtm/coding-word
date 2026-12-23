import { SEED_TERMS } from './seed.js';
import {
  termId, label, sortTerms, searchTerms, cleanTerm, checkTerm, findSimilar, parseBackup,
} from './terms.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const FIELDS = ['term', 'reading', 'meaning'];

let uid = null;
let terms = [];
let original = null; // 수정 창을 열 때의 용어. 새로 추가할 때는 null이다.
let confusingOnly = false;
const revealed = new Set();
const order = new Map(); // 헷갈리는 용어를 섞어 보여줄 때의 순서
let stopWatching = () => {};
let pendingCheck = 0;
let pending = false;

function showMessage(text) {
  $('message-text').textContent = text;
  $('message').hidden = !text;
}
function showFormError(text) {
  $('form-error').textContent = text;
  $('form-error').hidden = !text;
}

let noticeTimer = 0;
function showNotice(text, onUndo) {
  $('notice-text').textContent = text;
  $('notice').hidden = !text;
  $('undo-btn').hidden = !onUndo;
  $('undo-btn').onclick = () => {
    $('notice').hidden = true;
    onUndo();
  };
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 10000);
}

const ERRORS = {
  'permission-denied': '이 계정에는 접근 권한이 없습니다. 로그인한 계정과 Firebase 접근 규칙을 확인해 주세요.',
  'resource-exhausted': '오늘의 무료 사용량을 모두 썼습니다. 내일 다시 시도해 주세요.',
  'auth/popup-blocked': '로그인 창이 차단되었습니다. 이 사이트의 팝업을 허용해 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/unauthorized-domain': 'Firebase의 승인된 도메인에 이 사이트 주소를 추가해 주세요.',
};
const IGNORED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

const errorText = (error) => ERRORS[error.code] ?? `오류가 발생했습니다. (${error.code ?? error.message})`;

function showError(error) {
  console.error(error);
  if (!IGNORED.includes(error.code)) showMessage(errorText(error));
}

// 서버가 모든 변경을 확인할 때까지 "동기화 대기 중"을 보여준다.
function checkPending() {
  const check = ++pendingCheck;
  const show = (on) => {
    pending = on;
    $('pending').hidden = !on;
  };
  show(true);
  store.pendingWrites()
    .catch(() => {}) // 로그아웃하면 대기가 취소된다.
    .then(() => { if (check === pendingCheck) show(false); });
}

// 오프라인에서는 서버 응답이 오지 않으므로 기다리지 않는다.
function write(promise, onFail) {
  showMessage('');
  promise.catch((error) => {
    showError(error);
    onFail?.(error);
  });
  checkPending();
}

// 목록을 받기 전에는 중복을 확인할 수 없으므로 추가를 막는다.
function setLoaded(loaded) {
  $('loading').hidden = loaded;
  $('confusing-btn').hidden = !loaded;
  for (const id of ['add-btn', 'export-btn', 'import-btn']) $(id).disabled = !loaded;
}

// 헷갈리는 것만 볼 때마다 새로 섞고, 보는 동안에는 순서를 유지한다.
function shuffled(list) {
  for (const t of list) if (!order.has(t.id)) order.set(t.id, Math.random());
  return list.sort((a, b) => order.get(a.id) - order.get(b.id));
}

function render() {
  let found = searchTerms(terms, $('search').value, confusingOnly);
  if (confusingOnly) found = shuffled(found);
  const active = document.activeElement;
  const activeId = active.closest('#list li')?.dataset.id;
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
    item.dataset.id = t.id;
    item.append(button, star);
    return item;
  }));
  if (activeId) {
    // 목록을 새로 그리면 초점이 사라지므로 같은 버튼에 돌려준다.
    [...$('list').children].find((li) => li.dataset.id === activeId)
      ?.querySelector(`.${active.className}`).focus({ preventScroll: true });
  }
  const count = terms.filter((t) => t.confusing).length;
  $('confusing-btn').textContent = `★ 헷갈리는 것만 (${count})`;
  $('confusing-btn').setAttribute('aria-pressed', confusingOnly);
  $('empty').textContent = confusingOnly && count === 0
    ? '헷갈리는 용어가 없습니다. 전체 목록에서 용어 옆의 ☆을 눌러 표시해 보세요.'
    : '찾는 용어가 없습니다';
  $('empty').hidden = found.length > 0;
}

// draft는 저장에 실패해 되살릴 입력이다.
function openEditor(t, draft = t) {
  original = t ?? null;
  $('editor-title').textContent = t ? '용어 수정' : '용어 추가';
  for (const f of FIELDS) $(f).value = draft?.[f] ?? '';
  $('delete-btn').hidden = !t;
  showFormError('');
  $('editor').showModal();
}

function closeEditor() {
  const changed = FIELDS.some((f) => $(f).value !== (original?.[f] ?? ''));
  if (!changed || confirm('입력한 내용을 저장하지 않고 닫을까요?')) $('editor').close();
}

// 저장해도 되는지 확인한다. 사용자가 취소하면 수정 창을 그대로 둔다.
function confirmSave(data) {
  const current = terms.find((t) => t.id === original?.id);
  const renamed = data.term !== original?.term || data.reading !== (original?.reading ?? '');
  const similar = renamed && findSimilar(terms, data, original?.id);
  if (similar && !confirm(`비슷한 용어가 이미 있습니다: ${label(similar)}\n그래도 저장할까요?`)) return false;
  if (original && !current) return confirm('다른 기기에서 삭제된 용어입니다.\n다시 저장할까요?');
  if (original && FIELDS.some((f) => (current[f] ?? '') !== (original[f] ?? ''))) {
    return confirm(`수정하는 동안 다른 기기에서 내용이 바뀌었습니다.\n\n${label(current)}: ${current.meaning}\n\n지금 입력한 내용으로 덮어쓸까요?`);
  }
  return true;
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  const before = original;
  const data = cleanTerm({
    term: $('term').value,
    reading: $('reading').value,
    meaning: $('meaning').value,
    confusing: (terms.find((t) => t.id === before?.id) ?? before)?.confusing,
  });
  const problem = checkTerm(data);
  if (problem) return showFormError(problem);
  const id = termId(data.term);
  if (id !== before?.id && terms.some((t) => t.id === id)) {
    return showFormError('이미 저장된 용어입니다.');
  }
  if (!confirmSave(data)) return;
  write(store.saveTerm(uid, data, before?.id), (error) => {
    if ($('editor').open || !uid) return;
    openEditor(before, data);
    showFormError(errorText(error));
  });
  $('editor').close();
});

$('delete-btn').addEventListener('click', () => {
  if (!confirm(`"${label(original)}" 용어를 삭제할까요?`)) return;
  const { id, ...data } = terms.find((t) => t.id === original.id) ?? original;
  write(store.removeTerm(uid, id), () => showNotice(''));
  $('editor').close();
  showNotice(`${label(data)} 용어를 삭제했습니다.`, () => {
    if (terms.some((t) => t.id === id)) return showNotice('같은 용어가 이미 있어 되돌리지 않았습니다.');
    write(store.saveTerm(uid, data));
  });
});

$('cancel-btn').addEventListener('click', closeEditor);
// Esc 키와 안드로이드의 뒤로 가기도 이 이벤트로 들어온다.
$('editor').addEventListener('cancel', (event) => {
  event.preventDefault();
  closeEditor();
});
$('message-close').addEventListener('click', () => showMessage(''));
$('add-btn').addEventListener('click', () => openEditor());
$('search').addEventListener('input', render);
$('confusing-btn').addEventListener('click', () => {
  confusingOnly = !confusingOnly;
  revealed.clear();
  order.clear();
  render();
});
$('login-btn').addEventListener('click', () => {
  showMessage('');
  store.login().catch(showError);
});
$('logout-btn').addEventListener('click', async () => {
  if (pending && !confirm('아직 동기화되지 않은 변경이 있습니다.\n지금 로그아웃하면 그 변경은 사라집니다. 계속할까요?')) return;
  try {
    if (!await store.logout()) {
      alert('다른 탭이나 창에 이 앱이 열려 있어, 이 기기에 보관된 용어를 지우지 못했습니다.\n지우려면 다른 창을 모두 닫고 다시 로그인한 뒤 로그아웃해 주세요.');
    }
    location.reload();
  } catch (error) {
    showError(error);
  }
});

store.watchUser((user) => {
  stopWatching();
  stopWatching = () => {};
  uid = user?.uid ?? null;
  terms = [];
  confusingOnly = false;
  revealed.clear();
  showNotice('');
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

$('import-btn').addEventListener('click', () => {
  $('menu').open = false;
  $('import-file').click();
});
$('import-file').addEventListener('change', async () => {
  const [file] = $('import-file').files;
  if (!file) return;
  let list;
  try {
    list = parseBackup(await file.text());
  } catch (error) {
    return showMessage(error.message);
  } finally {
    $('import-file').value = ''; // 같은 파일을 다시 고를 수 있게 한다.
  }
  const fresh = new Map();
  for (const t of list) {
    const id = termId(t.term);
    if (!fresh.has(id) && !terms.some((saved) => saved.id === id)) fresh.set(id, t);
  }
  if (!fresh.size) return showNotice('파일의 용어가 모두 이미 있습니다.');
  if (!confirm(`새 용어 ${fresh.size}개를 가져올까요?\n이미 있는 용어는 바꾸지 않습니다.`)) return;
  write(store.addTerms(uid, [...fresh.values()]), () => showNotice(''));
  showNotice(`용어 ${fresh.size}개를 가져왔습니다.`);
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
  for (const id of FIELDS) {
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
