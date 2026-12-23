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
