async function searchReports(query, limit) {
  const params = new URLSearchParams({ q: query, 'page.size': String(limit) });
  const response = await fetch('https://ntrs.nasa.gov/api/citations/search?' + params, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('NASA NTRS HTTP ' + response.status);
  const { results } = await response.json();
  if (!Array.isArray(results)) throw new Error('Unexpected NASA response');
  return results.filter(item => /^\d+$/.test(String(item.id))).slice(0, limit).map(item => ({
    id: 'NTRS-' + item.id,
    title: item.title,
    kind: 'NASA NTRS',
    url: 'https://ntrs.nasa.gov/citations/' + item.id,
    evidence: typeof item.abstract === 'string' ? item.abstract.trim().slice(0, 6000) : ''
  }));
}
module.exports = { searchReports };
