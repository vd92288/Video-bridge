import {PUBLISHER_REBUILD_BYTES,SOCIAL_REBUILD_BYTES} from './rebuild-limits.js?v=1.5.97';
import {verifySourceHash} from './frame-core.js?v=1.5.97';
export function validateCopyHeaders(resp,expectedMime="video/mp4",maxBytes=SOCIAL_REBUILD_BYTES){
 if(resp.status===429)throw Error('Publisher is limiting requests. Try later; no automatic retry.');
 if(!resp.ok||String(resp.headers.get('content-type')||'').split(';')[0]!==expectedMime)throw Error('Could not obtain eligible publisher video.');
 const size=Number(resp.headers.get('content-length')),sha=resp.headers.get('x-video-sha256');
 if(!Number.isSafeInteger(size)||size<=0||(![SOCIAL_REBUILD_BYTES,PUBLISHER_REBUILD_BYTES].includes(maxBytes)||size>maxBytes)||!(/^[a-f0-9]{64}$/).test(sha||''))throw Error('Invalid copy size or checksum.');
 return {size,sha};
}
export async function readVerifiedCopy(resp,expectedMime="video/mp4",maxBytes=SOCIAL_REBUILD_BYTES){
 const {size,sha}=validateCopyHeaders(resp,expectedMime,maxBytes),reader=resp.body?.getReader();if(!reader)throw Error('No readable original.');
 // Allocate once after the verified header cap. Do not retain a second
 // full copy of the response chunks on memory-constrained phones.
 const bytes=new Uint8Array(size);let received=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;
  if(value.byteLength>size-received)throw Error('Publisher copy exceeded verified length.');
  bytes.set(value,received);received+=value.byteLength;
 }}catch(e){await reader.cancel().catch(()=>{});throw e;}
 finally{reader.releaseLock();}
 if(received!==size)throw Error('Incomplete verified copy. No download created.');
 await verifySourceHash(bytes,sha);return {bytes,sha};
}

export async function verifyPublisherSha1(bytes,expected){
 if(!/^[a-f0-9]{40}$/.test(expected||''))throw Error('Publisher checksum unavailable.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==expected)throw Error('Publisher checksum mismatch. No copy made.');
 return hash;
}
