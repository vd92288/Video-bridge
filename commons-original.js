import {createHash} from 'node:crypto';
import {canonicalCommonsPage} from './public/commons-link.js';
export const COMMONS_MAX_BYTES=15_000_000;
export const COMMONS_USER_AGENT='VideoBridge/1.5.101 (https://video-bridge-test.onrender.com/; exact-copy source verification)';
const asText=s=>typeof s==='string'?s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim():'';
const identity=r=>!r.headers['content-encoding']||r.headers['content-encoding'].toLowerCase()==='identity';
const contentType=r=>String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase();
function filenameOf(page){return page.slice('https://commons.wikimedia.org/wiki/File:'.length);}
export function commonsMetadataUrl(raw){
 const page=canonicalCommonsPage(raw);if(!page)throw Error('Enter one Wikimedia Commons video file page.');
 return 'https://commons.wikimedia.org/w/api.php?'+new URLSearchParams({action:'query',format:'json',formatversion:'2',prop:'imageinfo',titles:'File:'+filenameOf(page).replace(/_/g,' '),iiprop:'url|size|sha1|mime|timestamp|user|extmetadata|metadata',iilimit:'1'});
}
export function parseCommonsMetadata(payload,pageRaw){
 const page=canonicalCommonsPage(pageRaw);if(!page)throw Error('Enter a valid Commons file page.');
 const filename=filenameOf(page),pages=payload?.query?.pages;
 if(!Array.isArray(pages)||pages.length!==1||pages[0].missing||pages[0].ns!==6||pages[0].title?.replace(/ /g,'_')!=='File:'+filename||!Array.isArray(pages[0].imageinfo)||pages[0].imageinfo.length!==1)throw Error('Commons file metadata must match the selected page.');
 const i=pages[0].imageinfo[0],m=i.extmetadata;
 if(!m||m.LicenseShortName?.value!=='CC0'||!/^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0(?:\/deed\.en)?\/?$/.test(m.LicenseUrl?.value||'')||
    m.AttributionRequired?.value!=='false'||m.Restrictions?.value!==''||asText(m.Credit?.value)!=='Own work'||
    !/\b(?:no audio|no sound|no audio track)\b/i.test(asText(m.ImageDescription?.value)))throw Error('Only explicitly silent, creator-uploaded CC0 Commons videos are supported.');
 const artist=asText(m.Artist?.value);
 if(!artist||artist.length>120||/[^\x20-\x7e]/.test(artist))throw Error('The Commons creator credit could not be verified.');
 if(i.mime!=='video/webm'||!Number.isSafeInteger(i.size)||i.size<64||i.size>COMMONS_MAX_BYTES||!(/^[a-f0-9]{40}$/).test(i.sha1||''))throw Error('Commons file exceeds 15 MB or lacks a valid published checksum.');
 const rows=i.metadata;if(!Array.isArray(rows)||rows.length>150||rows.some(x=>!x||typeof x.name!=='string'))throw Error('Commons track disclosure could not be verified.');
 const keys=rows.map(x=>x.name);if(keys.includes('audio')||keys.filter(x=>x==='video').length!==1)throw Error('Commons file must have only a video track.');
 const vid=rows.find(x=>x.name==='video').value;
 const streams=Array.isArray(vid)&&vid.filter(x=>x.name==='streams');
 if(!streams||streams.length!==1||!Array.isArray(streams[0].value)||streams[0].value.length!==1)throw Error('Commons file must have exactly one video stream.');
 const u=new URL(i.url),hash=createHash('md5').update(filename).digest('hex');
 const expected='/wikipedia/commons/'+hash[0]+'/'+hash.slice(0,2)+'/'+filename;
 if(u.protocol!=='https:'||u.hostname!=='upload.wikimedia.org'||u.port||u.username||u.password||u.hash||decodeURIComponent(u.pathname)!==expected||
    (u.search!==''&&u.search!=='?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original'))throw Error('Commons source URL does not match the original file.');
 return {page,source:'https://upload.wikimedia.org'+u.pathname,size:i.size,sha1:i.sha1,artist,license:'CC0 1.0',filename};
}
// The official SHA-1 is checked before we return any downloaded media. The
// bounded EBML header proves one video track before we request the full file.
function vint(buf,offset,id=false){
 if(offset>=buf.length)throw Error('Truncated WebM metadata.');
 const first=buf[offset];let width=1;while(width<=8&&!(first&(0x100>>width)))width++;
 if(width>8||(id&&width>4)||offset+width>buf.length)throw Error('Invalid WebM element.');
 let n=0n;for(let i=0;i<width;i++)n=(n<<8n)+BigInt(buf[offset+i]);
 if(id)return {n:Number(n),width,unknown:false};
 n-=1n<<BigInt(7*width);const unknown=n===(1n<<BigInt(7*width))-1n;
 if(!unknown&&n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Oversized WebM element.');
 return {n:unknown?0:Number(n),width,unknown};
}
function element(buf,offset){
 const i=vint(buf,offset,true),s=vint(buf,offset+i.width),data=offset+i.width+s.width;
 return {id:i.n,data,end:s.unknown?null:data+s.n};
}
function children(buf,start,end,max=128){
 const out=[];for(let at=start;at<end;){
  if(out.length>=max)throw Error('Too many WebM metadata elements.');
  const x=element(buf,at);if(x.end===null||x.end>x.data+buf.length||x.end>end||x.end<x.data)throw Error('Invalid WebM metadata bounds.');
  out.push(x);at=x.end;
 }
 return out;
}
function oneVideoTrack(buf,tracks){
 const sub=children(buf,tracks.data,tracks.end);
 const entries=sub.filter(x=>x.id===0xae);
 if(entries.length!==1||sub.some(x=>x.id!==0xae&&x.id!==0xec&&x.id!==0xbf))throw Error('Expected one video-only WebM track.');
 const fields=children(buf,entries[0].data,entries[0].end);
 const types=fields.filter(x=>x.id===0x83),codecs=fields.filter(x=>x.id===0x86);
 if(types.length!==1||types[0].end-types[0].data!==1||buf[types[0].data]!==1||codecs.length!==1||!['V_VP8','V_VP9','V_AV1'].includes(buf.toString('ascii',codecs[0].data,codecs[0].end)))throw Error('Expected one supported video-only WebM track.');
}
export function assertSilentWebm(buf,{full=false}={}){
 if(!Buffer.isBuffer(buf)||buf.length<64)throw Error('Incomplete WebM metadata.');
 const header=element(buf,0);
 if(header.id!==0x1a45dfa3||header.end===null||header.end>buf.length)throw Error('Invalid WebM header.');
 const docs=children(buf,header.data,header.end).filter(x=>x.id===0x4282);
 if(docs.length!==1||buf.toString('ascii',docs[0].data,docs[0].end)!=='webm')throw Error('Not a WebM file.');
 const seg=element(buf,header.end);
 if(seg.id!==0x18538067||(full&&seg.end!==null&&seg.end!==buf.length))throw Error('Unexpected WebM segment layout.');
 let tracks=0,clusters=0,seen=0;const end=full?buf.length:Math.min(seg.end??buf.length,buf.length);
 for(let at=seg.data;at<end;){
  if(++seen>(full?10000:128))throw Error('WebM inspection limit reached.');
  const x=element(buf,at);
  if(x.id===0x1f43b675){clusters++;if(!full)break;}
  if(x.end===null||x.end>end||x.end<x.data)throw Error('Incomplete or unsupported WebM layout.');
  if(x.id===0x1654ae6b){if(++tracks!==1||clusters)throw Error('Unexpected additional WebM tracks.');oneVideoTrack(buf,x);}
  else if(![0x114d9b74,0x1549a966,0x1f43b675,0x1c53bb6b,0x1254c367,0xec,0xbf].includes(x.id))throw Error('Unexpected WebM segment content.');
  at=x.end;
 }
 if(tracks!==1||!clusters)throw Error('WebM must include a verified video track before its media.');
}
async function bounded(r,max,expected=null){const chunks=[];let count=0;
 try{for await(const c of r){count+=c.length;if(count>max)throw Error('Commons transfer exceeds its limit.');chunks.push(c);}}catch(e){r.destroy();throw e;}
 if(expected!==null&&count!==expected)throw Error('Incomplete Commons transfer.');
 return Buffer.concat(chunks,count);
}
export async function fetchCommonsOriginal(page,request,signal,onError){
 const get=async(url,range=null)=>{
  if(signal?.aborted)throw Error('Copy cancelled.');
  const r=await request(url,range,null,signal);
  if(r.statusCode!==(range?206:200)){r.destroy();throw onError(r.statusCode,r.headers['retry-after']);}return r;
 };
 const record=await get(commonsMetadataUrl(page));
 if(contentType(record)!=='application/json'||!identity(record)){record.destroy();throw Error('Commons metadata unavailable.');}
 const info=parseCommonsMetadata(JSON.parse((await bounded(record,250_000)).toString('utf8')),page);
 const n=Math.min(65536,info.size);
 const h=await get(info.source,'bytes=0-'+(n-1));
 if(contentType(h)!=='video/webm'||!identity(h)||h.headers['content-range']!=='bytes 0-'+(n-1)+'/'+info.size){h.destroy();throw Error('Commons source metadata range could not be verified.');}
 assertSilentWebm(await bounded(h,n,n));
 const full=await get(info.source);
 if(contentType(full)!=='video/webm'||!identity(full)||Number(full.headers['content-length'])!==info.size){full.destroy();throw Error('Commons source length changed.');}
 const bytes=await bounded(full,info.size,info.size);
 if(createHash('sha1').update(bytes).digest('hex')!==info.sha1)throw Error('Commons file failed the published checksum. No copy made.');
 assertSilentWebm(bytes,{full:true});
 return {...info,bytes,sha256:createHash('sha256').update(bytes).digest('hex')};
}
