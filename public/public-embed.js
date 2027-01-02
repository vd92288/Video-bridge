// Public presentation only. Never resolve arbitrary URLs into raw media.
const VIDEO_ID=/^[A-Za-z0-9_-]{11}$/;
const POSTS=/^[A-Za-z0-9_-]{5,40}$/;
const NUMERIC=/^\d{5,30}$/;
const USER=/^[A-Za-z0-9_.-]{1,100}$/;
// Validate the original URL text before WHATWG URL normalizes backslashes,
// repeated slashes, percent-encoded dot segments or embedded control characters.
const PATH_ERROR='Use a public HTTPS link without account credentials, encoded or ambiguous paths.';
function checkPathText(raw){
 const pathPart=raw.split(/[?#]/,1)[0];
 if(/[\x00-\x20\x7f]/.test(pathPart)||/[\x00-\x1f\x7f]/.test(raw)||pathPart.includes('\\')||pathPart.includes('%')||/(?:^|\/)\.{1,2}(?:\/|$)/.test(pathPart))throw Error(PATH_ERROR);
}
function parsePublicHttps(raw){
 if(typeof raw!=='string'||raw.length>2048)throw Error('Paste a supported public video or post link.');
 const text=raw.trim();checkPathText(text);
 const parts=/^https:\/\/([^/?#]+)(\/[^?#]*)?/i.exec(text);
 if(!parts)throw Error('Paste a complete public HTTPS link.');
 if(parts[2]?.includes('//'))throw Error(PATH_ERROR);
 let u;try{u=new URL(text);}catch{throw Error('Paste a complete public HTTPS link.');}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname.includes('%')||u.pathname.includes('\\'))throw Error(PATH_ERROR);
 return u;
}
function uniqueVideoQuery(u,pathId=null){
 const values=u.searchParams.getAll('v');
 if(values.length>1||(pathId!==null&&values.length===1&&values[0]!==pathId))throw Error('This link contains conflicting or repeated video IDs. Copy one complete public video link.');
 return pathId??values[0]??null;
}
export function parsePublicEmbed(raw){
 const u=parsePublicHttps(raw);
 const host=u.hostname.toLowerCase(),p=u.pathname.split('/').filter(Boolean);
 const result=(provider,sourceUrl,id=null,embedUrl=null)=>({provider,sourceUrl,id,embedUrl});
 // Meta's own Embedded Video Player configurator exposes this presentation
 // URL; never use the deprecated Graph video embed_html/raw media route.
 const facebook=(sourceUrl,id)=>result('facebook',sourceUrl,id,
  'https://www.facebook.com/plugins/video.php?'+new URLSearchParams({href:sourceUrl,show_text:'0',width:'560'}));
 if(['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(host)){
  const pathRoute=host!=='youtu.be'&&p.length===2&&['shorts','live','embed'].includes(p[0])?p[0]:null;
  // Copying a single-video embed URL is supported, not playlists or channel
  // players. Never forward arbitrary player controls, origin or autoplay.
  if(pathRoute==='embed'&&['list','listType','playlist'].some(key=>u.searchParams.has(key)))throw Error('Use a single YouTube video link, not a playlist player.');
  const id=pathRoute?uniqueVideoQuery(u,p[1]):host==='youtu.be'&&p.length===1?uniqueVideoQuery(u,p[0]):p.length===1&&p[0]==='watch'&&host!=='youtu.be'?uniqueVideoQuery(u):null;
  if(!VIDEO_ID.test(id||''))throw Error('Use a YouTube watch, Shorts, live video, single-video embed or youtu.be link.');
  const sourceUrl=pathRoute==='shorts'||pathRoute==='live'?'https://www.youtube.com/'+pathRoute+'/'+id:'https://www.youtube.com/watch?v='+id;
  return {...result('youtube',sourceUrl,id,'https://www.youtube.com/embed/'+id+'?autoplay=0&playsinline=1&controls=1'),...(pathRoute==='shorts'?{shorts:true}:{}),...(pathRoute==='live'?{liveLink:true}:{})};
 }
 if(['www.tiktok.com','tiktok.com'].includes(host)){
  if(p.length!==3||!p[0].startsWith('@')||!USER.test(p[0].slice(1))||p[1]!=='video'||!NUMERIC.test(p[2]))throw Error('Use a full TikTok video URL, not a short share link or profile.');
  return result('tiktok','https://www.tiktok.com/'+p.join('/'),p[2],'https://www.tiktok.com/player/v1/'+p[2]+'?autoplay=0&controls=1');
 }
 if(['www.facebook.com','facebook.com','m.facebook.com'].includes(host)){
  if(p.length===3&&USER.test(p[0])&&p[1]==='videos'&&NUMERIC.test(p[2]))return facebook('https://www.facebook.com/'+p.join('/')+'/',uniqueVideoQuery(u,p[2]));
  if(p.length===2&&p[0]==='reel'&&NUMERIC.test(p[1]))return facebook('https://www.facebook.com/reel/'+p[1]+'/',uniqueVideoQuery(u,p[1]));
  if(p.length===1&&['watch','video.php'].includes(p[0])){const id=uniqueVideoQuery(u);if(NUMERIC.test(id||''))return facebook('https://www.facebook.com/video.php?v='+id,id);}
  throw Error('Use a full public Facebook video or reel link, not a share link or profile.');
 }
 if(['www.instagram.com','instagram.com'].includes(host)){
  if(p.length!==2||!['reel','p'].includes(p[0])||!POSTS.test(p[1]))throw Error('Use a complete public Instagram reel or post link.');
  return result('instagram','https://www.instagram.com/'+p.join('/')+'/',p[1]);
 }
 if(['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(host)){
  if(!((p.length===3||p.length===5&&p[3]==='video'&&p[4]==='1')&&USER.test(p[0])&&p[1]==='status'&&NUMERIC.test(p[2])))throw Error('Use a full public X post link.');
  // Fixed public presentation iframe observed in X's official Publish preview.
  // No copied session/feature parameters, provider HTML or media URLs.
  return result('x','https://x.com/'+p.slice(0,3).join('/'),p[2],'https://platform.twitter.com/embed/Tweet.html?'+new URLSearchParams({id:p[2],dnt:'true',lang:'en',theme:'light'}));
 }
 throw Error('This player accepts full public YouTube, Facebook, Instagram, TikTok or X post links only.');
}
// Accept platform-owned share routes as input, but do not treat them as media IDs.
// Follow only explicit, unauthenticated HTTP redirects to a validated same-provider
// public video/post URL; never inspect response bodies, log in, or follow login pages.
export function parsePlayerInput(raw){
 try{return parsePublicEmbed(raw);}catch(original){
  let u;try{u=parsePublicHttps(raw);}catch{throw original;}
  const p=u.pathname.split('/').filter(Boolean),host=u.hostname.toLowerCase(),token=/^[A-Za-z0-9_-]{4,100}$/;
  let provider=null,sourceUrl=null;
  if(['www.facebook.com','facebook.com','m.facebook.com'].includes(host)&&p.length===3&&p[0]==='share'&&['v','r'].includes(p[1])&&token.test(p[2])){provider='facebook';sourceUrl='https://www.facebook.com/'+p.join('/')+'/';}
  else if(host==='fb.watch'&&p.length===1&&token.test(p[0])){provider='facebook';sourceUrl='https://fb.watch/'+p[0]+'/';}
  else if(['vm.tiktok.com','vt.tiktok.com'].includes(host)&&p.length===1&&token.test(p[0])){provider='tiktok';sourceUrl='https://'+host+'/'+p[0]+'/';}
  else if(['www.tiktok.com','tiktok.com'].includes(host)&&p.length===2&&p[0]==='t'&&token.test(p[1])){provider='tiktok';sourceUrl='https://www.tiktok.com/'+p.join('/')+'/';}
  if(!provider)throw original;
  if(provider==='facebook'&&u.searchParams.has('v'))throw Error('This share link also contains a video ID. Copy one complete public video or share link.');
  return {provider,sourceUrl,id:null,embedUrl:null,shareLink:true};
 }
}
export const PUBLIC_EMBED_BUDGET_MS=25000;
const abortMessage='The public player check was cancelled or timed out. No player was loaded.';
const checkActive=signal=>{if(signal.aborted)throw Error(abortMessage);};
const perRequest=(signal,ms)=>AbortSignal.any([signal,AbortSignal.timeout(ms)]);
// Report only allowlisted diagnostic categories. Never reveal redirect URLs,
// provider response bodies, query strings, cookies, or transport error details.
const shareFailure=reason=>Error('This share link did not redirect to an eligible public video URL. '+reason+' Copy the complete video link; private or login-only content is not supported.');
export async function resolvePublicShare(requested,fetchImpl=fetch,signal=AbortSignal.timeout(PUBLIC_EMBED_BUDGET_MS)){
 checkActive(signal);
 if(!requested.shareLink)return requested;
 let current=requested;const visited=new Set();
 for(let hop=0;hop<3;hop++){
  checkActive(signal);if(visited.has(current.sourceUrl))throw shareFailure('A redirect loop was detected.');visited.add(current.sourceUrl);
  const requestSignal=perRequest(signal,10000);
  let response;
  try{response=await fetchImpl(current.sourceUrl,{method:'HEAD',redirect:'manual',signal:requestSignal,headers:{accept:'text/html'},credentials:'omit'});}
  catch{checkActive(signal);throw shareFailure(requestSignal.aborted?'The platform request timed out.':'The platform could not be reached (network error).');}
  checkActive(signal);const status=response.status;
  if(![301,302,303,307,308].includes(status)){
   const safeStatus=Number.isInteger(status)&&status>=100&&status<=599?' (HTTP '+status+')':'';
   throw shareFailure('The platform returned a non-redirect response'+safeStatus+'.');
  }
  const location=response.headers?.get('location');
  if(!location)throw shareFailure('The redirect was missing a destination.');
  let next;try{checkPathText(location);next=parsePlayerInput(new URL(location,current.sourceUrl).href);}
  catch{throw shareFailure('The destination was not an eligible public video or share URL.');}
  if(next.provider!==requested.provider)throw shareFailure('The redirect pointed to a different provider.');
  if(!next.shareLink)return {...next,resolvedFrom:requested.sourceUrl};
  if(visited.has(next.sourceUrl))throw shareFailure('A redirect loop was detected.');
  current=next;
 }
 throw shareFailure('The redirect limit was reached.');
}
// Decode a bounded response body, including the post-decompression byte count.
// Provider markup is only inspected for eligibility and is never returned.
export const MAX_PUBLIC_EMBED_JSON_BYTES=1024*1024;
const invalidResponse='Invalid public embed response.';
const oversizedResponse='The platform embed response was too large. No player was loaded.';
function cancelStream(stream){try{void stream?.cancel().catch(()=>{});}catch{}}
export async function readPublicEmbedJson(response,signal){
 const type=response.headers?.get('content-type')?.split(';')[0].trim().toLowerCase();
 const length=response.headers?.get('content-length');
 const fail=message=>{cancelStream(response.body);throw Error(message);};
 if(signal.aborted)fail(abortMessage);
 if(type!=='application/json'&&!/^application\/[a-z0-9.+-]+\+json$/.test(type||''))fail(invalidResponse);
 if(length!==null&&length!==undefined){
  if(!/^\d+$/.test(length))fail(invalidResponse);
  if(Number(length)>MAX_PUBLIC_EMBED_JSON_BYTES)fail(oversizedResponse);
 }
 if(!response.body)throw Error(invalidResponse);
 const reader=response.body.getReader();
 const stop=()=>cancelStream(reader);
 signal.addEventListener('abort',stop,{once:true});
 let total=0,complete=false;
 // Fixed maximum allocation avoids large provider payloads or arbitrarily many
 // tiny stream chunks accumulating unbounded object overhead.
 const bytes=new Uint8Array(MAX_PUBLIC_EMBED_JSON_BYTES);
 try{
  checkActive(signal);
  while(true){
   const {done,value}=await reader.read();checkActive(signal);
   if(done){complete=true;break;}
   if(!(value instanceof Uint8Array))throw Error(invalidResponse);
   if(value.byteLength>MAX_PUBLIC_EMBED_JSON_BYTES-total)throw Error(oversizedResponse);
   bytes.set(value,total);total+=value.byteLength;
  }
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,total)));}catch{throw Error(invalidResponse);}
 }catch(error){
  checkActive(signal);
  if(error.message===oversizedResponse)throw error;
  throw Error(invalidResponse);
 }finally{
  signal.removeEventListener('abort',stop);
  if(!complete)stop();
  reader.releaseLock();
 }
}
export async function verifyPublicEmbed(raw,fetchImpl=fetch,signal=AbortSignal.timeout(PUBLIC_EMBED_BUDGET_MS)){
 const result=await resolvePublicShare(parsePlayerInput(raw),fetchImpl,signal);checkActive(signal);
 if(!['facebook','instagram'].includes(result.provider))return {...result,eligibility:'provider_player_only'};
 const endpoint=new URL('https://graph.facebook.com/v27.0/'+(result.provider==='facebook'?'oembed_video':'instagram_oembed'));
 endpoint.searchParams.set('url',result.sourceUrl);
 endpoint.searchParams.set('omitscript','true');
 endpoint.searchParams.set('maxwidth','550');
 let response;const requestSignal=perRequest(signal,15000);
 try{response=await fetchImpl(endpoint.href,{signal:requestSignal,redirect:'error',credentials:'omit',headers:{accept:'application/json'}});}catch{checkActive(signal);throw Error('The public embed service could not be reached. No player was loaded.');}
 if(signal.aborted){cancelStream(response.body);checkActive(signal);}
 if(!response.ok){cancelStream(response.body);throw Error('The platform did not return public embed permission or availability (HTTP '+response.status+'). Try the original post or another publicly embeddable link.');}
 const data=await readPublicEmbedJson(response,requestSignal);
 checkActive(signal);
 // Only check the provider's presentation response; never return or execute its
 // HTML, collect metadata for analytics, or extract/download the media.
 const expected=result.provider==='facebook'?'Facebook':'Instagram';
 if(data?.provider_name!==expected||typeof data.html!=='string'||!data.html.trim()||data.html.length>200000)throw Error('The platform did not return supported embed markup.');
 return {...result,eligibility:'embed_markup_available'};
}


// A shareable staging test link may prefill a canonical public post, but never
// load the provider automatically. Reject ambiguous or malformed query values.
export function inspectPublicPlayerPrefill(search){
 const values=new URLSearchParams(search).getAll('url');
 if(values.length===0)return {sourceUrl:'',invalid:false};
 if(values.length!==1)return {sourceUrl:'',invalid:true};
 try{return {sourceUrl:parsePlayerInput(values[0]).sourceUrl,invalid:false};}
 catch{return {sourceUrl:'',invalid:true};}
}
export function publicPlayerPrefill(search){return inspectPublicPlayerPrefill(search).sourceUrl;}

// Provider URL shape does not prove actual video orientation. Facebook's
// official player defaults to a 560x315 presentation even for some Reels.
export function defaultPlayerLayout(parsed){
 if(!parsed?.embedUrl)return 'widget';
 if(parsed.provider==='x')return 'post';
 return parsed.provider==='tiktok'||parsed.shorts===true?'portrait':'landscape';
}

// A loaded provider document is not evidence of a playing video. Instagram
// public oEmbed may return only a linked image even for a video/reel.
export function describeEmbedReady(provider,eligibility){
 if(provider==='instagram')return 'Instagram preview opened. If you see Play, try it. Some posts show only a picture; use Open original post to continue on Instagram. Playback is not confirmed.';
 return eligibility==='embed_markup_available'?'The platform answered, but the video may still be blocked. Press Play if you see it. Playback is not confirmed.':'The player window opened. Press Play if you see it. Playback is not confirmed.';
}

// Only accepted public post URLs can be encoded into a shareable player URL.
// This helper does not fetch or load the provider.
export function playerSharePath(raw){
 const {sourceUrl}=parsePlayerInput(raw);
 return '/public-player.html?'+new URLSearchParams({url:sourceUrl});
}
