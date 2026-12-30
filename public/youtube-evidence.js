// The model's timestamps are approximate suggestions, not verified events.
// Only link canonical source URLs returned by Video Bridge; never link URLs
// or arbitrary HTML supplied by a model.
export function youtubeEvidenceLinks(sourceUrl, outputText) {
  let source;
  try { source = new URL(sourceUrl); } catch { return []; }
  const id = source.searchParams.get('v');
  if (source.origin !== 'https://www.youtube.com' || source.pathname !== '/watch' ||
      source.username || source.password || !/^[A-Za-z0-9_-]{11}$/.test(id || '')) return [];
  const links = [];
  const seen = new Set();
  // Match a time at the start of an observation line, not timestamps inside
  // titles, dates, text quotations or provider-controlled URLs.
  for (const line of String(outputText || '').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:[-*+]\s+|\d{1,2}[.)]\s+)?\*{0,2}\[?(\d{1,3}:\d{2}(?::\d{2})?)(?!\d|:\d)/);
    if (!match) continue;
    const parts = match[1].split(':').map(Number);
    if (parts.at(-1) >= 60 || (parts.length === 3 && parts[1] >= 60)) continue;
    const seconds = parts.reduce((n,p) => n*60+p,0);
    if (seconds > 43200 || seen.has(seconds)) continue;
    seen.add(seconds);
    const url = new URL('https://www.youtube.com/watch');
    url.searchParams.set('v',id);
    url.searchParams.set('t',String(seconds)+'s');
    links.push({label:match[1],seconds,url:url.href});
    if (links.length >= 20) break;
  }
  return links;
}
