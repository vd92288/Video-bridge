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

// Times entered by the viewer, not inferred model timestamps.
export function parseViewerTime(value) {
  const text=String(value??'').trim();
  if(!/^(?:\d{1,5}|\d{1,3}:\d{2}|\d{1,2}:\d{2}:\d{2})$/.test(text)) return null;
  const parts=text.split(':').map(Number);
  if(parts.length>1&&(parts.at(-1)>=60||(parts.length===3&&parts[1]>=60)))return null;
  const seconds=parts.reduce((n,v)=>n*60+v,0);
  return Number.isSafeInteger(seconds)&&seconds>=0&&seconds<=43200?seconds:null;
}
export function buildEvidenceWindowRequest(url,start,end,duration,claim='') {
  let source;
  try{source=new URL(String(url).trim());}catch{throw Error('Paste a public YouTube video link first.');}
  const host=source.hostname.toLowerCase().replace(/^www\./,'');
  if(source.protocol!=='https:'||source.username||source.password||!['youtube.com','m.youtube.com','youtu.be','music.youtube.com'].includes(host))throw Error('Paste a public HTTPS YouTube video link first.');
  const id=host==='youtu.be'?source.pathname.slice(1):source.pathname==='/watch'?source.searchParams.get('v'):null;
  if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))throw Error('Use an ordinary public YouTube video link, not a Shorts or playlist page.');
  const canonical=new URL('https://www.youtube.com/watch');canonical.searchParams.set('v',id);
  const startSeconds=parseViewerTime(start),endSeconds=parseViewerTime(end),referenceDurationSeconds=parseViewerTime(duration);
  if(startSeconds===null||endSeconds===null||referenceDurationSeconds===null)throw Error('Enter start, end and video length in seconds or minutes:seconds.');
  if(referenceDurationSeconds<=0||endSeconds>referenceDurationSeconds||endSeconds-startSeconds<2||endSeconds-startSeconds>15)throw Error('Choose a 2–15 second section within the video length.');
  const evidenceClaim=String(claim??'').trim();
  if(evidenceClaim.length>500)throw Error('Keep the optional claim under 500 characters.');
  return {url:canonical.href,evidenceWindow:{startSeconds,endSeconds},referenceDurationSeconds,evidenceClaim:evidenceClaim||null,detail:'standard',samplingFps:1,thinkingLevel:'minimal'};
}
export function requestedWindowLink(sourceUrl,startSeconds) {
  if(!Number.isSafeInteger(startSeconds)||startSeconds<0||startSeconds>43200)return null;
  const label=String(Math.floor(startSeconds/60)).padStart(2,'0')+':'+String(startSeconds%60).padStart(2,'0');
  return youtubeEvidenceLinks(sourceUrl,'- '+label+': viewer requested section')[0]?.url??null;
}
