import {verifySourceHash} from './frame-core.js?v=1.5.79';
export function validateCopyHeaders(resp,expectedMime="video/mp4"){
 if(resp.status===429)throw Error('Publisher is limiting requests. Try later; no automatic retry.');
 if(!resp.ok||String(resp.headers.get('content-type')||'').split(';')[0]!==expectedMime)throw Error('Could not obtain eligible publisher video.');
 const size=Number(resp.headers.get('content-length')),sha=resp.headers.get('x-video-sha256');
 if(!Number.isSafeInteger(size)||size<=0||size>15_000_000||!(/^[a-f0-9]{64}$/).test(sha||''))throw Error('Invalid copy size or checksum.');
 return {size,sha};
}
export async function readVerifiedCopy(resp,expectedMime="video/mp4"){
 const {size,sha}=validateCopyHeaders(resp,expectedMime),reader=resp.body?.getReader();if(!reader)throw Error('No readable original.');
 let received=0;const chunks=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;received+=value.byteLength;if(received>size)throw Error('Publisher copy exceeded verified length.');chunks.push(value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 if(received!==size)throw Error('Incomplete verified copy. No download created.');
 const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.byteLength;}
 await verifySourceHash(bytes,sha);return {bytes,sha};
}
