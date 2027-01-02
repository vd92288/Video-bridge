import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {PILOT_BYTES_BASE64} from './pilot-master.js';
import {PILOT_MASTER} from './public/pilot-proof.js';
import {inspectSilentMp4Identity,fetchVerifiedSilentMp4} from './usgs-original.js';
const FIELDS=['provider','id','sha256','reviewedByAdmin','creatorPermissionConfirmed','platformPermissionConfirmed','postedExactClipConfirmed'];
export function approvedPilot(post,env){
 if(post?.provider!=='facebook'||!/^\d{5,30}$/.test(post.id||''))return null;
 let review,approved;
 try{review=JSON.parse(env.SOCIAL_REBUILD_PILOT||'null');approved=JSON.parse(env.SOCIAL_REBUILD_APPROVED||'{}');}catch{return null;}
 if(!review||Object.getPrototypeOf(review)!==Object.prototype||Object.keys(review).length!==FIELDS.length||FIELDS.some(k=>!Object.hasOwn(review,k)))return null;
 if(review.provider!=='facebook'||review.id!==post.id||review.sha256!==PILOT_MASTER.sha256||review.reviewedByAdmin!==true||review.creatorPermissionConfirmed!==true||review.platformPermissionConfirmed!==true||review.postedExactClipConfirmed!==true)return null;
 if(!Array.isArray(approved?.facebook)||!approved.facebook.includes(post.id))return null;
 return {ready:true,kind:'registered-pilot',reason:'A reviewed separately supplied silent test master is available. The Facebook player rendition has not been compared.'};
}
export async function fetchPilotMaster(post,env,signal){
 if(!approvedPilot(post,env))throw Error('This exact pilot post has not been approved.');
 if(signal?.aborted)throw Error('Copy cancelled.');
 const bytes=Buffer.from(PILOT_BYTES_BASE64,'base64');
 if(bytes.length!==PILOT_MASTER.bytes||createHash('sha256').update(bytes).digest('hex')!==PILOT_MASTER.sha256)throw Error('Pilot master identity changed.');
 // In-memory, fixed master identity; never resolve a user-supplied media path
 // or call a provider. Use the same validated MP4 preflight as publisher paths.
 const source='local:video-bridge-synthetic-pilot',tag='"'+PILOT_MASTER.sha256+'"';
 const identity={source,page:post.page,credit:PILOT_MASTER.credit,provider:'Video Bridge pilot master',requireShortDuration:true,expectedTag:tag,expectedBytes:PILOT_MASTER.bytes};
 const request=async(raw,range,expected,abort)=>{
  if(abort?.aborted)throw Error('Copy cancelled.');
  if(raw!==source||expected&&expected!==tag)throw Error('Pilot master verification mismatch.');
  let data=bytes,statusCode=200;const headers={'content-type':'video/mp4','content-length':String(bytes.length),etag:tag};
  if(range){const m=/^bytes=(\d+)-(\d+)$/.exec(range);if(!m)throw Error('Invalid pilot range.');const a=Number(m[1]),b=Number(m[2]);if(a>b||b>=bytes.length)throw Error('Pilot range out of bounds.');data=bytes.subarray(a,b+1);statusCode=206;headers['content-range']='bytes '+a+'-'+b+'/'+bytes.length;headers['content-length']=String(data.length);}
  const stream=Readable.from([data]);stream.statusCode=statusCode;stream.headers=headers;return stream;
 };
 const onError=status=>Error('Pilot file verification failed (HTTP '+status+').');
 const inspected=await inspectSilentMp4Identity(identity,request,signal,onError,15_000_000);
 if(inspected.durationSeconds!==PILOT_MASTER.seconds)throw Error('Pilot duration changed.');
 const copy=await fetchVerifiedSilentMp4(inspected,request,signal,onError);
 if(copy.sha256!==PILOT_MASTER.sha256||copy.bytes.length!==PILOT_MASTER.bytes)throw Error('Pilot master checksum changed.');
 return {...copy,kind:'registered-pilot'};
}
