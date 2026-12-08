const report = 'https://ntrs.nasa.gov/api/citations/20240005190/downloads/2024%20FINAL%20HRP-F07-ERft%20R2%20Fracture.pdf';
const passages = [
  { page: 6, summary: 'NASA evaluates astronaut fracture risk by studying how spaceflight affects skeletal strength during missions and after return.' },
  { page: 18, summary: 'ISS crews use resistance exercise to support skeletal health. Changes in bone mineral density alone have not been validated as predictors of fragility fractures.' },
  { page: 19, summary: 'Table 2 compares monthly changes in bone mineral density before and after adoption of the Advanced Resistive Exercise Device (ARED), including measurements at the hip and spine.' }
];
const stop = new Set('a an the is are was do does did how what which why in to of on and or can with during from for affect affects impact'.split(' '));
function terms(text) {
  return [...new Set((text.toLowerCase().match(/[a-z0-9]+/g) || []).filter(word => !stop.has(word)))];
}
function searchNASA(words, limit) {
  return passages.map(p => {
    const indexed = terms(p.summary);
    const score = words.filter(word => indexed.includes(word)).length;
    return { ...p, score, title: 'Risk of Bone Fracture due to Spaceflight-induced Changes to Bone', url: report + '#page=' + p.page };
  }).filter(p => p.score > 0).sort((a,b) => b.score - a.score).slice(0, limit);
}
async function ncbi(action, params, format = 'json') {
  const query = new URLSearchParams({ db: 'pubmed', retmode: format, tool: 'space_biology_engine', ...params });
  if (process.env.NCBI_EMAIL) query.set('email', process.env.NCBI_EMAIL);
  if (process.env.NCBI_API_KEY) query.set('api_key', process.env.NCBI_API_KEY);
  const response = await fetch('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/' + action + '.fcgi?' + query, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('PubMed HTTP ' + response.status);
  if (format === 'xml') return response.text();
  const data = await response.json();
  if (data.error) throw new Error('PubMed search failed');
  return data;
}
async function searchPubMed(query, limit) {
  const search = await ncbi('esearch', { term: query, retmax: String(limit), sort: 'relevance' });
  const ids = search.esearchresult.idlist;
  if (!ids.length) return [];
  const { result } = await ncbi('esummary', { id: ids.join(',') });
  return ids.map(id => ({ pmid: id, title: result[id].title, journal: result[id].source, date: result[id].pubdate, url: 'https://pubmed.ncbi.nlm.nih.gov/' + id + '/' }));
}

module.exports = { terms, searchNASA, searchPubMed, ncbi };
