const normalize = (text) => text.normalize('NFC').trim().toLowerCase();
// 문서 ID에는 쓰지 않는다. 이미 저장된 용어의 ID가 바뀌기 때문이다.
const searchKey = (text) => normalize(text).replace(/\s+/g, '');

export const termId = (term) => `t_${encodeURIComponent(normalize(term))}`;

export const label = (t) => (t.reading ? `${t.term}(${t.reading})` : t.term);

export const sortTerms = (terms) =>
  [...terms].sort((a, b) => (a.reading || a.term).localeCompare(b.reading || b.term, 'ko'));

export function searchTerms(terms, query, confusingOnly = false) {
  const q = searchKey(query);
  return terms.filter((t) => (!confusingOnly || t.confusing)
    && [label(t), t.meaning].some((v) => searchKey(v).includes(q)));
}

const clean = (value) => (typeof value === 'string' ? value.toWellFormed().replaceAll('\r\n', '\n').trim() : '');

export const cleanTerm = (t) => ({
  term: clean(t.term),
  reading: clean(t.reading),
  meaning: clean(t.meaning),
  confusing: t.confusing === true,
});

// 저장할 수 없으면 이유를, 저장할 수 있으면 빈 글자를 돌려준다.
export function checkTerm(t) {
  if (!t.term || !t.meaning) return '용어와 뜻을 모두 입력해 주세요.';
  if (t.term.length > 100 || t.reading.length > 100) return '용어와 한글 읽기는 100자까지 저장할 수 있습니다.';
  if (t.meaning.length > 2000) return '뜻은 2,000자까지 저장할 수 있습니다.';
  return '';
}

export function findSimilar(terms, data, exceptId) {
  const names = (t) => [t.term, t.reading].filter(Boolean).map(searchKey);
  const wanted = names(data);
  return terms.find((t) => t.id !== exceptId && names(t).some((n) => wanted.includes(n)));
}

export function parseBackup(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch { /* 아래에서 같은 안내로 처리한다. */ }
  if (!Array.isArray(list)) throw new Error('이 앱에서 내보낸 파일이 아닙니다.');
  return list.map((raw, i) => {
    const t = cleanTerm(raw ?? {});
    const problem = checkTerm(t);
    if (problem) throw new Error(`${i + 1}번째 용어를 가져올 수 없습니다. ${problem}`);
    return t;
  });
}
