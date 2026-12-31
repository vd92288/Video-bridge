// Shared single-video identity validation for analysis and browser UI.
// Canonicalize only a recognized YouTube video, never a playlist or ambiguous path.
const ID=/^[A-Za-z0-9_-]{11}$/;
export function canonicalYouTubeSource(raw,{ordinary=false,httpsOnly=false}={}){
 if(typeof raw!=='string'||raw.length>2048)throw Error('Enter a valid YouTube video URL.');
 const text=raw.trim(),pathText=text.split(/[?#]/,1)[0];
 if(/[\x00-\x20\x7f]/.test(pathText)||/[\x00-\x1f\x7f]/.test(text)||pathText.includes('\\')||pathText.includes('%')||/(?:^|\/)\.{1,2}(?:\/|$)/.test(pathText))throw Error('Use an unambiguous single YouTube video link.');
 const rawPath=/^https?:\/\/([^/?#]+)(\/[^?#]*)?/i.exec(text);
 if(!rawPath||rawPath[2]?.includes('//'))throw Error('Use an unambiguous single YouTube video link.');
 let u;try{u=new URL(text);}catch{throw Error('Enter a valid YouTube video URL.');}
 if(!['http:','https:'].includes(u.protocol)||(httpsOnly&&u.protocol!=='https:'))throw Error('Only public YouTube video URLs are supported.');
 if(u.username||u.password||u.port)throw Error('Links containing embedded credentials or nonstandard ports are not accepted.');
 const host=u.hostname.toLowerCase().replace(/^www\./,'');
 if(!['youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(host))throw Error('This is not a supported YouTube URL.');
 const parts=u.pathname.split('/').filter(Boolean),values=u.searchParams.getAll('v');
 if(values.length>1)throw Error('This link contains repeated video IDs. Copy a single video link.');
 let id=null;
 if(host==='youtu.be'&&parts.length===1)id=parts[0];
 else if(host!=='youtu.be'&&u.pathname==='/watch'&&values.length===1)id=values[0];
 else if(host!=='youtu.be'&&!ordinary&&parts.length===2&&['shorts','live','embed','v'].includes(parts[0])){
  if(parts[0]==='embed'&&['list','listType','playlist'].some(key=>u.searchParams.has(key)))throw Error('Use a single YouTube video link, not a playlist player.');
  id=parts[1];
 }
 if(id&&values.length===1&&values[0]!==id)throw Error('This link contains conflicting video IDs. Copy a single video link.');
 if(!ID.test(id||''))throw Error('Could not identify a valid YouTube video ID in that link.');
 return 'https://www.youtube.com/watch?v='+id;
}
export function validateGeneralYouTubeResult(requested,result){
 const expected=canonicalYouTubeSource(requested);
 if(result?.sourceUrl!==expected||result?.analysisMode!=='sampled-visual-frames'||typeof result?.outputText!=='string'||!result.outputText.trim())throw Error('The returned analysis does not match the requested video. No automatic retry was made.');
 return result;
}
