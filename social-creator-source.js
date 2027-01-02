import {createHash} from 'node:crypto';
import {publisherSocialAlias} from './public/publisher-social-alias.js';
import {parsePublicEmbed,parsePlayerInput,resolvePublicShare,PUBLIC_EMBED_BUDGET_MS} from './public/public-embed.js';
import {inspectSilentMp4Identity,fetchVerifiedSilentMp4,MAX_PUBLISHER_BYTES} from './usgs-original.js';

const numeric=/^\d{5,30}$/;
const providers=new Set(['x','facebook','youtube','tiktok']);
export function socialPost(raw){
 const parsed=parsePublicEmbed(raw);
 if(!providers.has(parsed.provider)||!parsed.id)throw Error('Use a full public video post link from X, Facebook, YouTube or TikTok.');
 return {provider:parsed.provider,id:parsed.id,page:parsed.sourceUrl};
}
// Resolve only an explicit Facebook/TikTok public share URL into a canonical
// post. This identifies a post, never its media or its download eligibility.
export async function normalizeCreatorShare(raw,fetchImpl=fetch,signal=AbortSignal.timeout(PUBLIC_EMBED_BUDGET_MS)){
 const input=parsePlayerInput(raw);
 if(!input.shareLink||!['facebook','tiktok'].includes(input.provider))throw Error('Use a supported Facebook or TikTok shared video link.');
 const normalized=await resolvePublicShare(input,fetchImpl,signal);
 const post=socialPost(normalized.sourceUrl);
 if(post.provider!==input.provider||!post.id)throw Error('Shared post identity could not be verified.');
 return {provider:post.provider,sourceUrl:post.page};
}
function settings(env){
 let approved={};
 try{const value=JSON.parse(env.SOCIAL_REBUILD_APPROVED||'{}');if(value&&Object.getPrototypeOf(value)===Object.prototype)approved=value;}catch{}
 return approved;
}
// A creator can supply an independently hosted original, registered by the
// deployment administrator with its exact checksum. This does not extract
// media from a platform or certify that the embed depicts identical frames.
const plainObject=value=>value!==null&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype;
function registeredCreatorSource(post,env){
 // Distinguish absent from malformed. A broken independent-source setup must
 // never silently switch to an official API (which may cost money or return a
 // different rendition). Only an intentional absence can use that path.
 const invalid={state:'invalid'},missing={state:'missing'};
 let registry;try{registry=JSON.parse(env.SOCIAL_REBUILD_SOURCES||'{}');}catch{return invalid;}
 if(!plainObject(registry)||Object.keys(registry).some(k=>!providers.has(k)||!plainObject(registry[k])))return invalid;
 if(!Object.hasOwn(registry,post.provider))return missing;
 const provider=registry[post.provider];
 if(!Object.hasOwn(provider,post.id))return missing;
 const record=provider[post.id];
 if(!plainObject(record)||typeof record.url!=='string'||typeof record.sha256!=='string'||!(/^[a-f0-9]{64}$/.test(record.sha256)))return invalid;
 let u;try{u=new URL(record.url);}catch{return invalid;}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.search||!u.pathname.toLowerCase().endsWith('.mp4')||u.href.length>2048)return invalid;
 const hosts=(env.SOCIAL_REBUILD_SOURCE_HOSTS||'').split(',').map(s=>s.trim().toLowerCase());
 // Registration cannot be used as a way to copy directly from a social
 // platform CDN or other arbitrary unapproved host.
 const blocked=['youtube.com','youtu.be','googlevideo.com','googleusercontent.com','ytimg.com','tiktok.com','tiktokcdn.com','tiktokv.com','byteoversea.com','facebook.com','fbcdn.net','fb.watch','instagram.com','cdninstagram.com','x.com','twitter.com','twimg.com'];
 if(!hosts.includes(u.hostname)||blocked.some(h=>u.hostname===h||u.hostname.endsWith('.'+h))||!(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(u.hostname))||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname))return invalid;
 return {state:'valid',identity:{source:u.href,page:post.page,provider:'Registered creator source',credit:'Administrator-registered creator file',sha256:record.sha256,kind:'registered'}};
}
// Bind the explicit readiness check to one exact independently reviewed source.
// This is an opaque revision identifier, never a credential or permission grant.
function sourceVersion(post,identity){
 return createHash('sha256').update(JSON.stringify([post.provider,post.id,identity.kind,identity.source,identity.sha256,identity.expectedBytes??null,identity.expectedTag??null])).digest('hex');
}
export function socialEligibility(post,env=process.env){
 const publisher=publisherSocialAlias(post);
 if(publisher)return {ready:true,kind:publisher.kind,version:sourceVersion(post,publisher),reason:'A reviewed NASA publisher file is associated with this YouTube ID. The YouTube player is not the media source.',publisherPage:publisher.page,credit:publisher.credit};
 const approved=settings(env)[post.provider];
 const creatorApproved=Array.isArray(approved)&&approved.includes(post.id);
 const registered=creatorApproved?registeredCreatorSource(post,env):{state:'missing'};
 if(registered.state==='invalid')return {ready:false,reason:'The registered creator source configuration is invalid. No platform lookup or download was made. Ask the administrator to review the exact source registration.'};
 if(registered.state==='valid')return {ready:true,kind:'registered',version:sourceVersion(post,registered.identity),reason:'A creator-registered, checksum-pinned file is available. Matching the social player visually is not independently verified.'};
 if(post.provider==='youtube'||post.provider==='tiktok')return {ready:false,reason:'This platform provides embedded playback or metadata, not an authorized downloadable source in this integration. A creator-registered original is required.'};
 if(!creatorApproved)return {ready:false,reason:'This exact post has not been approved for creator-authorized reconstruction.'};
 if(post.provider==='x'){
  if(env.SOCIAL_REBUILD_ENABLE_X!=='true'||!env.X_BEARER_TOKEN||!numeric.test(env.X_REBUILD_CREATOR_ID||'')||!(/^(?:[1-9]|10)$/.test(env.SOCIAL_REBUILD_X_DAILY_MAX||'')))return {ready:false,reason:'X creator access is not configured; pay-per-use requests are disabled.'};
 }else if(!env.FACEBOOK_PAGE_ACCESS_TOKEN||!numeric.test(env.FACEBOOK_REBUILD_PAGE_ID||'')||!/^v\d{1,2}\.0$/.test(env.FACEBOOK_GRAPH_VERSION||''))return {ready:false,reason:'Facebook creator Page access is not configured.'};
 return {ready:true,kind:'official',reason:'A registered creator source can be checked for a silent MP4 track before reconstruction.'};
}
function assertMediaUrl(raw,provider){
 if(typeof raw!=='string'||raw.length>4096)throw Error('Invalid official media URL.');
 let u;try{u=new URL(raw);}catch{throw Error('Invalid official media URL.');}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!u.pathname.toLowerCase().endsWith('.mp4'))throw Error('Invalid official MP4 source.');
 const host=u.hostname;
 if(provider==='x'?host!=='video.twimg.com':!(host==='fbcdn.net'||host.endsWith('.fbcdn.net')))throw Error('Media URL is not an official provider video host.');
 return u.href;
}
async function officialJson(endpoint,token,fetchImpl,signal){
 const response=await fetchImpl(endpoint,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
 if(!response.ok){const error=Error('Official media lookup was refused (HTTP '+response.status+').');if(response.status===429)error.statusCode=429;throw error;}
 const reader=response.body?.getReader();if(!reader)throw Error('Official media metadata is unavailable.');
 let length=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>256_000)throw Error('Official media metadata was too large.');chunks.push(value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 try{return JSON.parse(Buffer.concat(chunks,length).toString('utf8'));}catch{throw Error('Official media metadata was invalid.');}
}
export function parseXCreatorMedia(data,post,creatorId){
 if(data?.data?.id!==post.id||data.data.author_id!==creatorId)throw Error('X post or creator identity does not match the approved registration.');
 const keys=data.data.attachments?.media_keys;
 if(!Array.isArray(keys)||!keys.length||keys.length>4||new Set(keys).size!==keys.length)throw Error('X post attachment identity could not be verified.');
 const items=data.includes?.media;
 if(!Array.isArray(items))throw Error('X did not return attached media.');
 const attached=keys.map(key=>{const matches=items.filter(item=>item?.media_key===key);if(matches.length!==1)throw Error('X attachment metadata is missing or ambiguous.');return matches[0];});
 const videos=attached.filter(item=>item.type==='video'||item.type==='animated_gif');
 if(videos.length!==1)throw Error('One unambiguous attached video is required.');
 const video=videos[0],duration=Number(video.duration_ms);
 if(!Number.isFinite(duration)||duration<=0||duration>30000)throw Error('Only creator videos up to 30 seconds can be reconstructed.');
 const variants=Array.isArray(video.variants)?video.variants.filter(v=>v.content_type==='video/mp4'):[];
 const eligible=[];for(const variant of variants){try{eligible.push({source:assertMediaUrl(variant.url,'x'),bitrate:Number(variant.bit_rate)||0});}catch{}}
 if(!eligible.length)throw Error('X did not supply a valid official MP4 variant.');
 eligible.sort((a,b)=>b.bitrate-a.bitrate);
 return {source:eligible[0].source,page:post.page,provider:'X creator',credit:'Registered creator source'};
}
export function parseFacebookCreatorMedia(data,post,pageId){
 if(data?.id!==post.id||data?.from?.id!==pageId)throw Error('Facebook video or owning Page identity does not match the approved registration.');
 if(!Number.isFinite(data.length)||data.length<=0||data.length>30)throw Error('Only creator videos up to 30 seconds can be reconstructed.');
 return {source:assertMediaUrl(data.source,'facebook'),page:post.page,provider:'Facebook creator',credit:'Registered creator Page'};
}
export async function resolveCreatorMedia(post,env,fetchImpl=fetch,signal=AbortSignal.timeout(25000)){
 const gate=socialEligibility(post,env);if(!gate.ready)throw Error(gate.reason);
 if(gate.kind==='publisher-parallel')return publisherSocialAlias(post);
 if(gate.kind==='registered'){const current=registeredCreatorSource(post,env);if(current.state!=='valid'||sourceVersion(post,current.identity)!==gate.version)throw Error('Creator source version changed. Check the link again.');return current.identity;}
 if(post.provider==='x'){
  const endpoint=new URL('https://api.x.com/2/tweets/'+post.id);
  endpoint.searchParams.set('expansions','attachments.media_keys,author_id');
  endpoint.searchParams.set('post.fields','attachments');
  endpoint.searchParams.set('media.fields','media_key,type,variants,duration_ms');
  return parseXCreatorMedia(await officialJson(endpoint,env.X_BEARER_TOKEN,fetchImpl,signal),post,env.X_REBUILD_CREATOR_ID);
 }
 const endpoint=new URL('https://graph.facebook.com/'+env.FACEBOOK_GRAPH_VERSION+'/'+post.id);
 endpoint.searchParams.set('fields','id,from,length,source');
 return parseFacebookCreatorMedia(await officialJson(endpoint,env.FACEBOOK_PAGE_ACCESS_TOKEN,fetchImpl,signal),post,env.FACEBOOK_REBUILD_PAGE_ID);
}
export async function fetchCreatorRebuild(post,env,request,signal,onError,fetchImpl=fetch,expectedVersion){
 const gate=socialEligibility(post,env);
 if(expectedVersion!==undefined&&(!gate.ready||gate.version!==expectedVersion))throw Error('Creator source version changed. Check the link again.');
 const identity=await resolveCreatorMedia(post,env,fetchImpl,signal);
 const version=identity.kind?sourceVersion(post,identity):undefined;
 if(gate.version!==version)throw Error('Creator source version changed. Check the link again.');
 // No complete media body is fetched unless an independently parsed MP4
 // metadata header confirms exactly one silent video track and a stable version.
 const info=await inspectSilentMp4Identity({...identity,requireShortDuration:true},request,signal,onError,Math.min(MAX_PUBLISHER_BYTES,15_000_000));
 const copy=await fetchVerifiedSilentMp4(info,request,signal,onError);
 if(['registered','publisher-parallel'].includes(identity.kind)&&copy.sha256!==identity.sha256)throw Error('Reviewed source file checksum changed. No export created.');
 return {...copy,kind:identity.kind||'official',...(version?{version}:{})};
}
