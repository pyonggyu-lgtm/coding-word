const normalize = (text) => text.normalize('NFC').trim().toLowerCase();

export const termId = (term) => `t_${encodeURIComponent(normalize(term))}`;

export const label = (t) => (t.reading ? `${t.term}(${t.reading})` : t.term);

export const sortTerms = (terms) =>
  [...terms].sort((a, b) => (a.reading || a.term).localeCompare(b.reading || b.term, 'ko'));

export function searchTerms(terms, query, confusingOnly = false) {
  const q = normalize(query);
  return terms.filter((t) => (!confusingOnly || t.confusing)
    && [t.term, t.reading, t.meaning].some((v) => normalize(v).includes(q)));
}
