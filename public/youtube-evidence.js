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
export function canonicalOrdinaryYouTubeUrl(url) {
  let source;
  try{source=new URL(String(url).trim());}catch{throw Error('Paste a public YouTube video link first.');}
  const host=source.hostname.toLowerCase().replace(/^www\./,'');
  if(source.protocol!=='https:'||source.username||source.password||!['youtube.com','m.youtube.com','youtu.be','music.youtube.com'].includes(host))throw Error('Paste a public HTTPS YouTube video link first.');
  const id=host==='youtu.be'?source.pathname.slice(1):source.pathname==='/watch'?source.searchParams.get('v'):null;
  if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))throw Error('Use an ordinary public YouTube video link, not a Shorts or playlist page.');
  const canonical=new URL('https://www.youtube.com/watch');canonical.searchParams.set('v',id);
  return canonical.href;
}
export function buildEvidenceWindowRequest(url,start,end,duration,claim='') {
  const canonical=canonicalOrdinaryYouTubeUrl(url);
  const startSeconds=parseViewerTime(start),endSeconds=parseViewerTime(end),referenceDurationSeconds=parseViewerTime(duration);
  if(startSeconds===null||endSeconds===null||referenceDurationSeconds===null)throw Error('Enter start, end and video length in seconds or minutes:seconds.');
  if(referenceDurationSeconds<=0||endSeconds>referenceDurationSeconds||endSeconds-startSeconds<2||endSeconds-startSeconds>15)throw Error('Choose a 2–15 second section within the video length.');
  const evidenceClaim=String(claim??'').trim();
  if(evidenceClaim.length>500)throw Error('Keep the optional claim under 500 characters.');
  return {url:canonical,evidenceWindow:{startSeconds,endSeconds},referenceDurationSeconds,evidenceClaim:evidenceClaim||null,detail:'standard',samplingFps:1,thinkingLevel:'minimal'};
}
export function requestedWindowLink(sourceUrl,startSeconds) {
  if(!Number.isSafeInteger(startSeconds)||startSeconds<0||startSeconds>43200)return null;
  const label=String(Math.floor(startSeconds/60)).padStart(2,'0')+':'+String(startSeconds%60).padStart(2,'0');
  return youtubeEvidenceLinks(sourceUrl,'- '+label+': viewer requested section')[0]?.url??null;
}

// Shared experimental scope validation: explicit disjoint source windows,
// never derive them from model-produced timestamps.
export function validateSegmentWindows(windows,referenceDurationSeconds=null){
 if(!Array.isArray(windows)||windows.length<2||windows.length>4)throw Error('Segment review requires 2–4 ordered source windows.');
 if(referenceDurationSeconds!==null&&(!Number.isFinite(referenceDurationSeconds)||referenceDurationSeconds<=0||referenceDurationSeconds>120))throw Error('Segment review requires a positive reference duration of at most 120 seconds.');
 let priorEnd=0;
 return windows.map((window,index)=>{
  const {startSeconds,endSeconds}=window??{};
  if(!Number.isSafeInteger(startSeconds)||!Number.isSafeInteger(endSeconds)||startSeconds<priorEnd||startSeconds<0||endSeconds-startSeconds<2||endSeconds-startSeconds>15||endSeconds>120||(referenceDurationSeconds!==null&&endSeconds>referenceDurationSeconds))throw Error('Segment windows must be ordered, nonoverlapping 2–15 second intervals within the reference duration.');
  priorEnd=endSeconds;
  return {segmentId:'segment-'+(index+1),startSeconds,endSeconds};
 });
}
export function normalizeSegmentObservations(windows,observations){
 if(!Array.isArray(observations)||observations.length!==windows.length)throw Error('Invalid segment assessment: missing or extra segment.');
 const byId=new Map();
 for(const row of observations){
  if(!row||!windows.some(w=>w.segmentId===row.segmentId)||byId.has(row.segmentId)||typeof row.observations!=='string'||!row.observations.trim()||row.observations.length>1200||typeof row.limitations!=='string'||!row.limitations.trim()||row.limitations.length>600)throw Error('Invalid segment assessment: unknown, duplicate or incomplete observations.');
  byId.set(row.segmentId,{segmentId:row.segmentId,observations:row.observations.trim(),limitations:row.limitations.trim()});
 }
 return windows.map(w=>({...w,...byId.get(w.segmentId)}));
}

// Deterministic review plan from known duration. Whole seconds only:
// preserve fractional tail as an explicit uncovered interval.
export function planSegmentWindows(referenceDurationSeconds){
 if(!Number.isFinite(referenceDurationSeconds)||referenceDurationSeconds<4||referenceDurationSeconds>120)throw Error('Planned segment review requires a reference duration from 4 to 120 seconds.');
 const length=Math.floor(referenceDurationSeconds);
 let windows;
 if(length<=60){
  const count=Math.max(2,Math.ceil(length/15),Math.min(3,Math.floor(length/2)));
  windows=Array.from({length:count},(_,i)=>({startSeconds:Math.floor(i*length/count),endSeconds:Math.floor((i+1)*length/count)}));
 }else{
  windows=Array.from({length:4},(_,i)=>{const startSeconds=Math.round((length-15)*i/3);return {startSeconds,endSeconds:startSeconds+15};});
 }
 return validateSegmentWindows(windows,referenceDurationSeconds);
}
export function segmentRequestCoverage(windows,referenceDurationSeconds){
 if(!Number.isFinite(referenceDurationSeconds)||referenceDurationSeconds<=0||referenceDurationSeconds>120)throw Error('Coverage requires a known positive reference duration of at most 120 seconds.');
 const ranges=validateSegmentWindows(windows,referenceDurationSeconds),gaps=[];
 let previous=0,requestedSeconds=0;
 for(const w of ranges){
  if(w.startSeconds>previous)gaps.push({startSeconds:previous,endSeconds:w.startSeconds});
  requestedSeconds+=w.endSeconds-w.startSeconds;previous=w.endSeconds;
 }
 if(previous<referenceDurationSeconds)gaps.push({startSeconds:previous,endSeconds:referenceDurationSeconds});
 return {referenceDurationSeconds,requestedSeconds,requestedPercent:Math.floor(requestedSeconds/referenceDurationSeconds*1000)/10,gaps};
}

// A visual plan is computed before the model call; the chart is never
// constructed from model-provided timing or media URLs.
export function buildPlannedSegmentRequest(url,duration){
 const canonical=canonicalOrdinaryYouTubeUrl(url),referenceDurationSeconds=parseViewerTime(duration);
 if(referenceDurationSeconds===null)throw Error('Enter the visible video length in seconds or minutes:seconds.');
 const evidenceWindows=planSegmentWindows(referenceDurationSeconds);
 return {url:canonical,evidenceWindows,referenceDurationSeconds,detail:'standard',samplingFps:1,thinkingLevel:'minimal'};
}
export function segmentReviewViewModel(payload,result){
 if(result?.analysisMode!=='sampled-visual-segments'||result.sourceUrl!==payload.url||result.samplingFps!==1||result.visualDetail!=='standard'||result.thinkingLevel!=='minimal')throw Error('Returned review does not match the requested source or settings.');
 const windows=validateSegmentWindows(payload.evidenceWindows,payload.referenceDurationSeconds),coverage=segmentRequestCoverage(windows,payload.referenceDurationSeconds);
 if(JSON.stringify(result.evidenceWindows)!==JSON.stringify(windows)||JSON.stringify(result.segmentCoverage)!==JSON.stringify(coverage))throw Error('Returned review intervals or coverage do not match the requested plan.');
 const segments=normalizeSegmentObservations(windows,result.segmentObservations);
 if(JSON.stringify(segments)!==JSON.stringify(result.segmentObservations))throw Error('Returned segment observations do not match their requested intervals.');
 return {coverage,segments:segments.map(row=>({...row,sourceLink:requestedWindowLink(payload.url,row.startSeconds)}))};
}

// Recorded v1.5.15 staging result (2026-12-30 19:38 ET).
// This example never makes a provider request and is labeled separately.
export function recordedSegmentExample(){
 const url='https://www.youtube.com/watch?v=-lmhapQ0Glk',referenceDurationSeconds=102.84;
 const evidenceWindows=validateSegmentWindows([{startSeconds:19,endSeconds:22},{startSeconds:26,endSeconds:29},{startSeconds:40,endSeconds:47},{startSeconds:95,endSeconds:99}],referenceDurationSeconds);
 const observations=[
  ['POV camera footage showing a polar bear eating meat on ice.','Short duration, limited camera angle.'],
  ['Black screen with white text stating that an adult female polar bear is equipped with a point of view camera to study behavior and feeding rates.','Text-only frame.'],
  ['POV underwater camera footage showing a polar bear swimming near the surface and ice floes.','Turbid underwater visibility and shaky camera motion.'],
  ['Black screen with white text showing credits and acknowledgments.','Text-only frame.']
 ];
 const payload={url,referenceDurationSeconds,evidenceWindows,detail:'standard',samplingFps:1,thinkingLevel:'minimal'};
 const result={analysisMode:'sampled-visual-segments',sourceUrl:url,samplingFps:1,visualDetail:'standard',thinkingLevel:'minimal',evidenceWindows,segmentCoverage:segmentRequestCoverage(evidenceWindows,referenceDurationSeconds),segmentObservations:evidenceWindows.map((w,i)=>({...w,observations:observations[i][0],limitations:observations[i][1]}))};
 return {payload,result,elapsedSeconds:5.38};
}
