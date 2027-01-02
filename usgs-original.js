import {canonicalUsgsPage,reviewedUsgsArchivePart,canonicalNasaPage,canonicalNasaLibraryPage,NASA_LIBRARY_EARTHRISE_ID,canonicalPublisherPage} from './public/usgs-link.js';
import {createHash} from 'node:crypto';
const HOST='usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com';
export const MAX_PUBLISHER_BYTES=15_000_000;
export const MAX_STREAM_BYTES=150_000_000;
const identityEncoding=r=>!r.headers['content-encoding']||r.headers['content-encoding'].toLowerCase()==='identity';
const asText=x=>x.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim();
const archiveVersions=Object.freeze({
 1:{expectedBytes:56808651,expectedTag:'"a70fe5b8262a51be68d31dfa443a97b3-7"'},
 2:{expectedBytes:48632214,expectedTag:'"cc14e56c6370c76ac4f5853c0753477d-3"'},
 3:{expectedBytes:36782806,expectedTag:'"61f7f781deee7b4e3163d64f2c9fe8e4-5"'},
 4:{expectedBytes:49164159,expectedTag:'"c84ca781231e02ce47f93c9aa2b23566-3"'},
 5:{expectedBytes:30866090,expectedTag:'"adee7c427a0cdb245577736943cd90e8-2"'}
});
export function parseUsgsDownload(pageHtml,page=null){
 if(typeof pageHtml!=='string'||pageHtml.length>500_000)throw Error('Publisher page exceeds the inspection limit.');
 const html=pageHtml.replace(/<!--[^]*?-->/g,'').replace(/<script\b[^>]*>[^]*?<\/script>/gi,'').replace(/<style\b[^>]*>[^]*?<\/style>/gi,'');
 const section=cls=>[...html.matchAll(new RegExp('<section\\s+class=["\\\']'+cls+'["\\\'][^>]*>([\\s\\S]*?)<\\/section>','gi'))];
 const license=section('source'),description=section('description');
 if(license.length!==1||!/^Sources\/Usage Public Domain\.?$/i.test(asText(license[0][1])))throw Error('Publisher page must explicitly identify this video as public domain.');
 const archive=reviewedUsgsArchivePart(page),desc=description.length===1?asText(description[0][1]):'';
 const archiveSilence=archive&&desc.includes('Part '+archive+' of 5 Remarkable silent film, 16mm Kodachrome movie film.')&&desc.includes('Harold T. Stearns, a USGS Hydrologist-Volcanologist.');
 if(!desc||(archive?!archiveSilence:!/(?:This video has no audio|No audio is associated with this video)\./i.test(desc)))throw Error('Publisher page must explicitly identify this video as silent.');
 const links=[...html.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>\s*Download Video\s*<\/a>/gi)].map(m=>m[1]);
 const distinct=[...new Set(links)];
 if(distinct.length!==1)throw Error('Could not identify one original publisher download.');
 const s=distinct[0],u=new URL(s);
 // Historic publisher uses a root MP4 layout. Allow only the five independently
 // reviewed page-to-file mappings; all rights, range and track checks still apply.
 if(archive){
  const expected='https://'+HOST+'/assets/palladium/production/s3fs-public/hawaii_1930_'+archive+'.mp4';
  if(s!==expected||s!==u.href)throw Error('Reviewed USGS archive download changed.');
  return u.href;
 }
 if(u.protocol!=='https:'||u.hostname!==HOST||u.port||u.search||u.hash||u.username||u.password||s!==u.href||!/^\/assets\/palladium\/production\/s3fs-public\/(?:atoms|media)\/video\/[A-Za-z0-9_.-]+\.mp4$/.test(u.pathname))throw Error('Publisher download is not an approved direct MP4 source.');
 return u.href;
}
// NASA's media-use guidelines allow educational/informational use of NASA
// material; reject third-party attribution and any ambiguous rights.
// https://www.nasa.gov/nasa-brand-center/images-and-media/
const nasaCredit=/^(?:NASA|NASA\/(?:JSC|GSFC)|NASA-GSFC)$/i;
const nasaDirect=(raw,allowRendition=false)=>{
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.hostname!=='assets.science.nasa.gov'||u.port||u.search||u.hash||u.username||u.password||raw!==u.href||!/^https:\/\/assets\.science\.nasa\.gov\/content\/dam\/science\/(?:missions|psd)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.mp4(?:\/jcr:content\/renditions\/[A-Za-z0-9_.-]+\.mp4)?$/.test(raw))throw Error('NASA download is not an approved direct MP4.');
 if(!allowRendition&&u.pathname.includes('/jcr:content/renditions/'))throw Error('NASA resource requires a direct original file.');
 return u.href;
};
export function parseNasaDownload(pageHtml,page,selection=null,allowChoices=false){
 if(typeof pageHtml!=='string'||pageHtml.length>500_000||!canonicalNasaPage(page)||canonicalNasaLibraryPage(page))throw Error('Invalid NASA publisher page.');
 const clean=pageHtml.replace(/<!--[^]*?-->/g,'').replace(/<script\b[^>]*>[^]*?<\/script>/gi,'').replace(/<style\b[^>]*>[^]*?<\/style>/gi,'');
 const resource=new URL(page).pathname.startsWith('/resource/');
 const type=resource?'resource':'stma';
 const articles=[...clean.matchAll(/<article\b[^>]*\btype-(?:stma|resource)\b[^>]*>([\s\S]*?)<\/article>/gi)];
 if(articles.length!==1||!articles[0][0].startsWith('<article')||!articles[0][0].split('>')[0].includes('type-'+type))throw Error('NASA page does not have one recognized media article.');
 const article=articles[0][1];
 if(/\b(?:copyright(?:ed)?|all rights reserved|used with permission|courtesy of|licensed under)\b/i.test(asText(article)))throw Error('NASA page contains an additional rights or attribution notice.');
 let credit,source,variant=null,quality=null;
 if(resource){
  const credits=[...article.matchAll(/<span>Credit<\/span>\s*<\/th>\s*<td>\s*<span>([^<]+)<\/span>/gi)];
  if(credits.length!==1||!nasaCredit.test(asText(credits[0][1])))throw Error('NASA-only publisher credit is required.');
  credit=asText(credits[0][1]);
  const links=[...article.matchAll(/<a\b[^>]*aria-label="Download ([^"]+)"[^>]*href="([^"]+\.mp4)"[^>]*\bdownload\s*>/gi)];
  if(links.length!==1)throw Error('NASA page must identify one MP4 download.');
  if(!/\bsilent video\b|\bvideo is silent\/no audio\b/i.test(asText(article))&&!/\(no audio\)/i.test(asText(links[0][1])))throw Error('NASA page must explicitly identify this video as silent.');
  source=nasaDirect(links[0][2]);
 }else{
  const credits=[...article.matchAll(/<span class="[^"]*stma-label[^"]*">Credit<\/span><\/div>\s*<div class="stma-title[^"]*">([^<]+)<\/div>/gi)];
  if(credits.length!==1||! /^(?:Video|Animation): /i.test(asText(credits[0][1])))throw Error('NASA-only video credit is required.');
  credit=asText(credits[0][1]).replace(/^(?:Video|Animation): /i,'');
  if(!nasaCredit.test(credit))throw Error('NASA-only video credit is required.');
  const detail=[...article.matchAll(/<div class="subheading">(?:Video|Animation) Credit<\/div>\s*<\/div>\s*<div class="grid-col-8">[\s\S]*?<p>([^<]+)<\/p>/gi)];
  if(detail.some(x=>asText(x[1])!==credit))throw Error('NASA video credit is inconsistent.');
  const section=[...article.matchAll(/<div class="stma-downloads-wrapper[^"]*">([\s\S]*?)<\/ul>/gi)];
  if(section.length!==1)throw Error('NASA page must have one download list.');
  const list=section[0][1];
  if(!/<div class="padding-top-2 stma-download-name">Captions: No Audio<\/div>/i.test(list))throw Error('NASA page must explicitly identify this video as silent.');
  const rows=[...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(x=>x[1]);
  const videoRows=rows.filter(x=>/<div class="padding-top-2 stma-download-name">Video: [^<]+<\/div>/i.test(x));
  if(videoRows.length<1||videoRows.length>8)throw Error('NASA page has too many or missing video renditions.');
  const options=videoRows.map(row=>{
   const label=/<div class="padding-top-2 stma-download-name">Video: (\d{2,4} × \d{2,4}, \d{1,3}(?:\.\d{1,3})? FPS)<\/div>/i.exec(row)?.[1];
   const mp4=[...row.matchAll(/<a href="([^"]+\.mp4)"[^>]*>/gi)];
   if(!label||mp4.length!==1)throw Error('NASA video rendition is ambiguous.');
   const src=nasaDirect(mp4[0][1],true);
   return {source:src,label,id:createHash('sha256').update(JSON.stringify([page,label,src])).digest('hex')};
  });
  if(new Set(options.map(v=>v.source)).size!==options.length||new Set(options.map(v=>v.label)).size!==options.length)throw Error('NASA video renditions are ambiguous.');
  if(options.length>1&&!selection){
   if(!allowChoices)throw Error('NASA offers multiple video renditions. Verify and choose one explicitly.');
   return {provider:'NASA',credit,choices:options.map(({id,label})=>({id,label}))};
  }
  const chosen=selection?options.find(v=>v.id===selection):options[0];
  if(!chosen)throw Error('Publisher rendition changed. Verify and select again.');
  source=chosen.source;
  if(selection){variant=chosen.id;quality=chosen.label;}
 }
 if(selection&&!variant)throw Error('Unexpected publisher rendition selection.');
 return {source,credit,provider:'NASA',...(variant?{variant,quality}:{})};
}

const EARTHRISE_ID=NASA_LIBRARY_EARTHRISE_ID;
const EARTHRISE_ITEM='https://images-api.nasa.gov/search?'+new URLSearchParams({nasa_id:EARTHRISE_ID,media_type:'video'});
const EARTHRISE_ASSETS='https://images-assets.nasa.gov/video/'+EARTHRISE_ID+'/collection.json';
const EARTHRISE_SOURCE='https://images-assets.nasa.gov/video/'+EARTHRISE_ID+'/'+EARTHRISE_ID+'~large.mp4';
const EARTHRISE_LABEL='1920 × 1080, 30 FPS (NASA Large rendition; not master)';
const EARTHRISE_TAG='"0b09299b4edbca723c78366ceda55fdf-11"';
const EARTHRISE_BYTES=88551448;
const EARTHRISE_META={"center":"JSC","date_created":"2022-11-21T00:00:00Z","description":"art001m1203251305 Nov. 21, 2022 – Earth rises from behind the Moon in this video captured by a camera on one of Orion’s solar array wings. The video was taken at 8:05 a.m. EST on flight day six of the 25.5 day mission, shortly after the outbound powered flyby and six minutes after the spacecraft regained connection with NASA’s Deep Space Network.","description_508":"1 00:00:01,000 --> 00:00:30,000 [video with no audio content]","keywords":["Artemis Resource Reel","Moon","Earthrise","Orion","Artemis"],"media_type":"video","nasa_id":"ART-SAW4_2022_325_1305_SHARED_art001m1203251305","title":"Earth Rise as Seen from Orion Spacecraft"};
function canonicalRecord(x){
 if(Array.isArray(x))return x.map(canonicalRecord);
 if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonicalRecord(x[k])]));
 return x;
}
export function parseReviewedNasaLibrary(item,manifest,page,selection=null,allowChoices=false){
 if(!canonicalNasaLibraryPage(page))throw Error('NASA library item has not been reviewed.');
 const c=item?.collection;
 if(c?.metadata?.total_hits!==1||c?.items?.length!==1||c.items[0].href!==EARTHRISE_ASSETS||c.items[0]?.data?.length!==1||
    JSON.stringify(canonicalRecord(c.items[0].data[0]))!==JSON.stringify(canonicalRecord(EARTHRISE_META)))throw Error('NASA library metadata changed; source requires new review.');
 if(!Array.isArray(manifest)||manifest.length>100||manifest.some(v=>typeof v!=='string')||
    manifest.filter(v=>v===EARTHRISE_SOURCE||v===EARTHRISE_SOURCE.replace('https:','http:')).length!==1)throw Error('NASA reviewed rendition unavailable.');
 const id=createHash('sha256').update(JSON.stringify([page,EARTHRISE_LABEL,EARTHRISE_SOURCE])).digest('hex'),credit='NASA / Johnson Space Center';
 if(!selection){
  if(!allowChoices)throw Error('Choose the NASA Large publisher rendition explicitly; it is not the original master.');
  return {provider:'NASA',credit,choices:[{id,label:EARTHRISE_LABEL}]};
 }
 if(selection!==id)throw Error('Publisher rendition changed. Verify and select again.');
 return {provider:'NASA',credit,source:EARTHRISE_SOURCE,variant:id,quality:EARTHRISE_LABEL,expectedTag:EARTHRISE_TAG,expectedBytes:EARTHRISE_BYTES};
}

function boxes(buf,start=0,end=buf.length){
 const result=[];let off=start;
 while(off<end){
  if(result.length>=128||off+8>end)throw Error('Invalid MP4 box layout.');
  let n=buf.readUInt32BE(off),head=8;const type=buf.toString('latin1',off+4,off+8);
  if(n===1){if(off+16>end)throw Error('Invalid MP4 box.');const big=buf.readBigUInt64BE(off+8);if(big>BigInt(end-off))throw Error('Oversized MP4 box.');n=Number(big);head=16;}
  if(n===0)n=end-off;
  if(n<head||off+n>end)throw Error('Invalid MP4 box bounds.');
  result.push({type,data:off+head,end:off+n});off+=n;
 }
 return result;
}
export function assertSilentMoov(buf){
 const root=boxes(buf);
 if(root.length!==1||root[0].type!=='moov')throw Error('Missing MP4 track metadata.');
 const children=boxes(buf,root[0].data,root[0].end);
 if(children.some(x=>x.type==='mvex'))throw Error('Fragmented video is not supported.');
 const tracks=children.filter(x=>x.type==='trak');
 if(tracks.length!==1)throw Error('Expected one silent video track.');
 const media=boxes(buf,tracks[0].data,tracks[0].end).filter(x=>x.type==='mdia');
 if(media.length!==1)throw Error('Missing track metadata.');
 const h=boxes(buf,media[0].data,media[0].end).filter(x=>x.type==='hdlr');
 if(h.length!==1||h[0].data+12>h[0].end||buf.toString('latin1',h[0].data+8,h[0].data+12)!=='vide')throw Error('The publisher file is not one silent video track.');
}
// A bounded movie header gives playback lifetime for reviewed long archives.
// Keep legacy behavior for files without a recognized duration.
export function mp4MovieDuration(buf){
 const root=boxes(buf);if(root.length!==1||root[0].type!=='moov')return null;
 const headers=boxes(buf,root[0].data,root[0].end).filter(x=>x.type==='mvhd');
 if(headers.length!==1)return null;
 const {data,end}=headers[0];if(data+4>end)return null;
 const v=buf[data];let duration,scale;
 if(v===0&&data+20<=end){scale=buf.readUInt32BE(data+12);duration=buf.readUInt32BE(data+16);if(duration===0xffffffff)return null;}
 else if(v===1&&data+32<=end){scale=buf.readUInt32BE(data+20);const n=buf.readBigUInt64BE(data+24);if(n>BigInt(Number.MAX_SAFE_INTEGER))return null;duration=Number(n);}
 else return null;
 const seconds=duration/scale;return Number.isFinite(seconds)&&seconds>0&&seconds<=24*3600?seconds:null;
}
async function boundedBody(response,max,expected=null){
 const parts=[];let size=0;
 try{for await(const c of response){size+=c.length;if(size>max)throw Error('Publisher response exceeds the copy limit.');parts.push(c);}}
 catch(e){response.destroy();throw e;}
 if(expected!==null&&size!==expected)throw Error('Publisher response was incomplete. No copy made.');
 return Buffer.concat(parts,size);
}
export async function inspectUsgsOriginal(raw,request,signal,onError,max=MAX_PUBLISHER_BYTES){
 if(!canonicalUsgsPage(raw))throw Error('Enter a canonical public USGS video page.');
 return inspectPublisherOriginal(raw,request,signal,onError,max);
}
export async function inspectPublisherOriginal(raw,request,signal,onError,max=MAX_PUBLISHER_BYTES,selection=null,allowChoices=false){
 const page=canonicalPublisherPage(raw);if(!page)throw Error('Enter a canonical public USGS or NASA video page.');
 const get=async(url,range=null,etag=null)=>{
  if(signal?.aborted)throw Error('Copy cancelled.');
  const r=await request(url,range,etag,signal);
  const expected=range?206:200;
  if(r.statusCode!==expected){r.destroy();throw onError(r.statusCode,r.headers['retry-after']);}
  return r;
 };
 let identity;
 if(canonicalNasaLibraryPage(page)){
  const readJson=async url=>{
   const r=await get(url);if(String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase()!=='application/json'||!identityEncoding(r)){r.destroy();throw Error('NASA library metadata is unavailable.');}
   return JSON.parse((await boundedBody(r,200_000)).toString('utf8'));
  };
  const record=await readJson(EARTHRISE_ITEM),manifest=await readJson(EARTHRISE_ASSETS);
  identity=parseReviewedNasaLibrary(record,manifest,page,selection,allowChoices);
 }else{
  const pageResponse=await get(page);
  if(!(pageResponse.headers['content-type']||'').toLowerCase().startsWith('text/html')){pageResponse.destroy();throw Error('Publisher page is not HTML.');}
  const html=(await boundedBody(pageResponse,500_000)).toString('utf8');
  if(selection&&canonicalUsgsPage(page))throw Error('USGS does not accept rendition selection.');
  const archive=reviewedUsgsArchivePart(page);
  identity=canonicalUsgsPage(page)?{source:parseUsgsDownload(html,page),credit:'USGS',provider:'USGS',...(archive?{archiveReviewed:true,...archiveVersions[archive]}:{})}:parseNasaDownload(html,page,selection,allowChoices);
 }
 if(identity.choices)return {...identity,page};
 return inspectSilentMp4Identity({...identity,page},request,signal,onError,max);
}
// Shared, bounded metadata-only verification before any full media transfer.
// Callers must establish a source's authorization and identity independently.
const strongTag=tag=>/^"[^"\r\n]{1,100}"$/.test(tag||'');
// A reviewed, hash-pinned counterpart has a known strong ETag, size and
// Last-Modified. Some publisher range edges omit ETag. ONLY for this exact
// reviewed file, retain the original If-Match request and require the pinned
// Last-Modified if the response omits ETag; a changed/weak tag is never accepted.
// Full SHA-256 is verified before any bytes are passed to the browser.
const pinnedCounterpart=identity=>identity.kind==='publisher-counterpart'&&strongTag(identity.expectedTag)&&Number.isSafeInteger(identity.expectedBytes)&&identity.expectedBytes>0&&/^[a-f0-9]{64}$/.test(identity.sha256||'')&&typeof identity.expectedModified==='string'&&Number.isFinite(Date.parse(identity.expectedModified));
function counterpartVersionMatches(identity,headers){
 return pinnedCounterpart(identity)&&(headers.etag===identity.expectedTag||(!headers.etag&&headers['last-modified']===identity.expectedModified));
}
export async function inspectSilentMp4Identity(identity,request,signal,onError,max=MAX_PUBLISHER_BYTES){
 const {source,page}=identity;
 const get=async(url,range=null,etag=null)=>{
  if(signal?.aborted)throw Error('Copy cancelled.');
  const r=await request(url,range,etag,signal);
  if(r.statusCode!==(range?206:200)){
   r.destroy();const error=onError(r.statusCode,r.headers['retry-after']);
   if(identity.kind==='publisher-counterpart')error.message+=' Publisher metadata check: '+(range||'full request')+'.';
   throw error;
  }
  return r;
 };
 const pinned=pinnedCounterpart(identity);let total=null,etag=pinned?identity.expectedTag:null;
 if(pinned){
  // HEAD contains no media body. Independently confirm the reviewed strong
  // ETag and length before the first conditional GET. Never reset the pin
  // or retry on a refusal; all ranges and the full transfer keep If-Match.
  if(signal?.aborted)throw Error('Copy cancelled.');
  const head=await request(source,null,null,signal,'HEAD');
  const status=head.statusCode,headers=head.headers;head.destroy();
  if(status!==200){const error=onError(status,headers['retry-after']);error.message+=' Publisher HEAD version check.';throw error;}
  if(!identityEncoding({headers})||headers.etag!==identity.expectedTag||headers['last-modified']!==identity.expectedModified||Number(headers['content-length'])!==identity.expectedBytes||String(headers['content-type']||'').split(';')[0].toLowerCase()!=='video/mp4'){
   throw Error('Reviewed publisher HEAD version or length changed. No export created.');
  }
 }
 const range=async(start,end)=>{
  const r=await get(source,'bytes='+start+'-'+end,etag);
  const match=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers['content-range']||'');
  const tag=r.headers.etag;
  const matchesVersion=pinned?counterpartVersionMatches(identity,r.headers):strongTag(tag)&&(!etag||tag===etag);
  if(!identityEncoding(r)||!match||Number(match[1])!==start||Number(match[2])!==end||!matchesVersion||String(r.headers['content-type']||'').split(';')[0].toLowerCase()!=='video/mp4'){
   r.destroy();throw Error('Publisher could not verify one unchanged MP4 version'+(!matchesVersion?' (version evidence missing or changed)':' (range or content mismatch)')+'.');
  }
  const n=Number(match[3]);if(!Number.isSafeInteger(n)||n>max||n<24||(total!==null&&n!==total)){r.destroy();throw Error('Publisher file exceeds the '+(max/1_000_000)+' MB copy limit or changed.');}
  if((identity.expectedTag&&!pinned&&tag!==identity.expectedTag)||(identity.expectedBytes&&n!==identity.expectedBytes)){r.destroy();throw Error('Reviewed publisher source changed; new review required.');}
  total=n;etag=pinned?identity.expectedTag:tag;return boundedBody(r,end-start+1,end-start+1);
 };
 let header=await range(0,15),off=0,moov=null,ftyp=false,mdat=false,count=0;
 while(off<total){
  if(++count>32||total-off<8)throw Error('Unsupported MP4 layout.');
  if(off!==0)header=await range(off,Math.min(total-1,off+15));
  let n=header.readUInt32BE(0),head=8;const type=header.toString('latin1',4,8);
  if(n===1){if(header.length<16)throw Error('Invalid extended MP4 box.');const b=header.readBigUInt64BE(8);if(b>BigInt(total-off))throw Error('Oversized MP4 box.');n=Number(b);head=16;}
  if(n===0)n=total-off;
  if(n<head||off+n>total)throw Error('Invalid MP4 box bounds.');
  if(type==='ftyp')ftyp=true;
  if(type==='mdat')mdat=true;
  if(type==='moof')throw Error('Fragmented video is not supported.');
  if(type==='moov'){
   if(moov||n>2_000_000)throw Error('Invalid or oversized MP4 metadata.');
   moov=await range(off,off+n-1);assertSilentMoov(moov);
  }
  off+=n;
 }
 if(!ftyp||!mdat||!moov)throw Error('Incomplete MP4 container.');
 const version=createHash('sha256').update(JSON.stringify([source,etag,total])).digest('hex');
 const durationSeconds=identity.archiveReviewed||identity.requireShortDuration?mp4MovieDuration(moov):null;
 if(identity.requireShortDuration&&(!durationSeconds||durationSeconds>30))throw Error('Creator source duration cannot be verified within 30 seconds.');
 if(identity.archiveReviewed&&(!durationSeconds||durationSeconds>28*60))throw Error('Reviewed archive duration cannot be verified within the playback session limit.');
 return {...identity,page,total,etag,version,...(durationSeconds?{durationSeconds}:{})};
}
export async function openUsgsOriginal(info,request,signal,onError){
 if(signal?.aborted)throw Error('Copy cancelled.');
 const {source,etag,total}=info;
 const full=await request(source,null,etag,signal);
 if(full.statusCode!==200){
  full.destroy();const error=onError(full.statusCode,full.headers['retry-after']);
  if(info.kind==='publisher-counterpart')error.message+=' Publisher source transfer.';
  throw error;
 }
 if(!identityEncoding(full)||(pinnedCounterpart(info)?!counterpartVersionMatches(info,full.headers):full.headers.etag!==etag)||Number(full.headers['content-length'])!==total||String(full.headers['content-type']||'').split(';')[0].toLowerCase()!=='video/mp4'){
  full.destroy();throw Error('Publisher file version changed. No copy made.');
 }
 return full;
}
export async function fetchUsgsOriginal(raw,request,signal,onError){
 if(!canonicalUsgsPage(raw))throw Error('Enter a canonical public USGS video page.');
 return fetchPublisherOriginal(raw,request,signal,onError);
}
export async function fetchPublisherOriginal(raw,request,signal,onError,selection=null){
 const info=await inspectPublisherOriginal(raw,request,signal,onError,MAX_PUBLISHER_BYTES,selection);
 return fetchVerifiedSilentMp4(info,request,signal,onError);
}
export async function fetchVerifiedSilentMp4(info,request,signal,onError){
 const full=await openUsgsOriginal(info,request,signal,onError);
 const bytes=await boundedBody(full,MAX_PUBLISHER_BYTES,info.total);
 const sha256=createHash('sha256').update(bytes).digest('hex');
 if(pinnedCounterpart(info)&&sha256!==info.sha256)throw Error('Reviewed publisher source checksum changed. No export created.');
 return {source:info.source,page:info.page,provider:info.provider,credit:info.credit,bytes,sha256};
}
// Stream one exact version to the native download manager with backpressure.
// Never buffer the complete file. A short/overlong response aborts the transfer.
export async function* exactBodyChunks(full,total,signal,consume=null){
 let received=0;
 try{
  for await(const c of full){
   if(signal?.aborted)throw Error('Copy cancelled.');
   received+=c.length;
   if(received>total)throw Error('Publisher response exceeded the verified length.');
   if(consume&&!consume(c.length))throw Error('Playback byte budget exhausted.');
   yield c;
  }
  if(received!==total)throw Error('Publisher response was incomplete.');
 }finally{if(!full.destroyed)full.destroy();}
}

// Native playback uses only a preflighted publisher version. Never accept a
// raw media URL or a multipart range from the client.
export function normalizePlaybackRange(header,total){
 if(!Number.isSafeInteger(total)||total<24||total>MAX_STREAM_BYTES)throw Error('Invalid source length.');
 if(header===undefined||header===null)return null;
 if(typeof header!=='string'||header.length>64)throw Error('Invalid byte range.');
 const m=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!m||(!m[1]&&!m[2]))throw Error('Use one valid byte range.');
 const length=BigInt(total);let start,end;
 if(!m[1]){
  const count=BigInt(m[2]);if(count===0n)throw Error('Invalid suffix byte range.');
  start=count>=length?0n:length-count;end=length-1n;
 }else{
  start=BigInt(m[1]);end=m[2]?BigInt(m[2]):length-1n;
  if(start>=length||end<start)throw Error('Unsatisfiable byte range.');
  if(end>=length)end=length-1n;
 }
 return {start:Number(start),end:Number(end),length:Number(end-start+1n),header:'bytes='+start+'-'+end};
}
export async function openUsgsRange(info,range,request,signal,onError){
 if(!range)return openUsgsOriginal(info,request,signal,onError);
 if(signal?.aborted)throw Error('Playback cancelled.');
 const r=await request(info.source,range.header,info.etag,signal);
 if(r.statusCode!==206){r.destroy();throw onError(r.statusCode,r.headers['retry-after']);}
 if(!identityEncoding(r)||r.headers.etag!==info.etag||Number(r.headers['content-length'])!==range.length||r.headers['content-range']!==('bytes '+range.start+'-'+range.end+'/'+info.total)||String(r.headers['content-type']||'').split(';')[0].toLowerCase()!=='video/mp4'){
  r.destroy();throw Error('Publisher range changed or could not be verified.');
 }
 return r;
}
export class PlaybackSessions{
 constructor({clock=Date.now,createToken,max=24,ttl=600000}={}){
  this.clock=clock;this.createToken=createToken;this.max=max;this.ttl=ttl;this.sessions=new Map();
 }
 clean(){const now=this.clock();for(const [key,s] of this.sessions)if(s.expires<=now&&!s.active)this.sessions.delete(key);}
 issue(info){
  this.clean();if(this.sessions.size>=this.max)throw Error('Playback session limit reached. Try later.');
  const id=this.createToken();if(!/^[A-Za-z0-9_-]{32}$/.test(id)||this.sessions.has(id))throw Error('Could not create a playback session.');
  const ttl=info.archiveReviewed&&Number.isFinite(info.durationSeconds)&&info.durationSeconds>0?
   Math.max(this.ttl,Math.min(30*60_000,Math.ceil(info.durationSeconds*1000)+120_000)):this.ttl;
  this.sessions.set(id,{info:Object.freeze({...info}),expires:this.clock()+ttl,used:0,requests:0,active:0,limit:3*info.total+8_000_000});
  return id;
 }
 get(id){this.clean();const s=this.sessions.get(id);return s&&s.expires>this.clock()?s:null;}
 start(id){
  const s=this.get(id);if(!s||s.active>=2||s.requests>=48||s.used>=s.limit)return null;
  s.active++;s.requests++;return s;
 }
 consume(s,count){if(!Number.isSafeInteger(count)||count<0||s.used+count>s.limit)return false;s.used+=count;return true;}
 finish(s){s.active=Math.max(0,s.active-1);this.clean();}
}

