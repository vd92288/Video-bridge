// Shared authorized source and frame preparation for separate viewer and detector surfaces.
export const SOURCE='https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2020/10/STScI-01EVS1ECHP2BTC1EMVJQ12QXHE.mp4';
export const FIXTURES=Object.freeze({
 nasa:Object.freeze({id:'nasa',url:SOURCE,reference:'https://science.nasa.gov/asset/hubble/time-lapse-of-fading-supernova-in-ngc-2525/',title:'NASA Hubble time-lapse',width:1280,height:720,bytes:4189758,credit:'See NASA publisher page for credits',duration:12.178833,frames:365,sha256:'8a547a7a6f81f30070a5b86f7d1cb20259ac7ef3d890a881916d0b4af0c6e19c',bitrate:1_650_000}),
 boat:Object.freeze({id:'boat',url:'https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/video/boat_near_sacramento.mp4',reference:'https://www.usgs.gov/media/videos/boat-near-sacramento',title:'USGS boat near Sacramento',width:1280,height:720,bytes:11219441,credit:'USGS / Steve Ackley (public domain)',duration:18.4,frames:552,sha256:'32aed6052fda93ccabc8bfefab85cbe139860cf599f2d7816bdd216a5ae24c76',bitrate:1_400_000})
});
// Exact-copy support is independent of the re-encoder. New sources are
// admitted only after the publisher download, SHA-256 and silent video track
// were independently checked. No source bytes are bundled with the site.
export const ORIGINALS=Object.freeze({...FIXTURES,
 aurora:Object.freeze({id:'aurora',title:'NASA Hubble Jupiter aurora',url:'https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2016/06/STScI-01EVSGTFYCRMVKN1QV11K6Y3SC.mp4',reference:'https://science.nasa.gov/asset/hubble/hubble-time-lapse-of-aurora-on-jupiter-june-2-2016/',credit:'NASA, ESA, and J. Nichols (University of Leicester)',width:1280,height:720,duration:10.68,bytes:11649596,sha256:'2759ef0ccdd82b473ef2ee01bf7ec8637444ad704b66e58080535321f45f1e49'}),
 jets:Object.freeze({id:'jets',title:'NASA Hubble HH 2 jets',url:'https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2011/08/STScI-01EVSKTX4WTB0KWFS6YEVB82EV.mp4',reference:'https://science.nasa.gov/asset/hubble/time-lapse-of-hh-2-jets/',credit:'NASA, ESA, P. Hartigan (Rice University), and G. Bacon (STScI)',width:1280,height:720,duration:4.003365,bytes:825375,sha256:'74cf0ccb47cc9925d6f62ebe8c8fe3ef92a86826605294b28aca7608a7d3bf88'})
});
export function pickOriginal(id){return Object.hasOwn(ORIGINALS,id)?ORIGINALS[id]:null;}
export function pickFixture(id){return Object.hasOwn(FIXTURES,id)?FIXTURES[id]:null;}
// Direct file URLs must match exactly; a known publisher landing page
// may omit its trailing slash or have a fragment. Always use the fixed registry file.
function matchesRegisteredSource(source,f){
 if(source===f.url)return true;
 const landing=source.split('#',1)[0].replace(/\/$/,'');
 return landing===f.reference.replace(/\/$/,'');
}
export function approvedOriginalDestination(raw){
 if(typeof raw!=='string'||raw.length>2048)return null;
 const source=raw.trim();
 const match=Object.values(ORIGINALS).find(f=>matchesRegisteredSource(source,f));
 return match?'/original-player.html?'+new URLSearchParams({source:match.id}):null;
}
export function approvedRebuildDestination(raw){
 if(typeof raw!=='string'||raw.length>2048)return null;
 const source=raw.trim(),match=Object.values(FIXTURES).find(f=>matchesRegisteredSource(source,f));
 return match?'/reconstruction.html?'+new URLSearchParams({source:match.id}):null;
}
export function validateSource(video,fixture=FIXTURES.nasa){
 if(!Number.isFinite(video.duration)||Math.abs(video.duration-fixture.duration)>.5||video.videoWidth!==fixture.width||video.videoHeight!==fixture.height)throw Error('Unexpected test-source metadata. No export created.');
}
const MAX_SOURCE_BYTES=15_000_000;
export async function verifySourceHash(bytes,expected){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength===0||!(/^[a-f0-9]{64}$/).test(expected))throw Error('Invalid source integrity check.');
 if(!globalThis.crypto?.subtle)throw Error('This browser cannot verify the test source.');
 const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 const actual=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==expected)throw Error('The publisher test file has changed; no analysis or export created.');
 return actual;
}
export async function fetchBounded(fixture,signal){
 if(pickFixture(fixture?.id)!==fixture)throw Error('Select a verified publisher source.');
 return fetchPublisherBytes(fixture,signal);
}
export async function fetchOriginalBounded(fixture,signal){
 if(pickOriginal(fixture?.id)!==fixture)throw Error('Select a verified publisher source.');
 return fetchPublisherBytes(fixture,signal);
}
async function fetchPublisherBytes(fixture,signal){
 const resp=await fetch('/api/video?'+new URLSearchParams({url:fixture.url}),{signal});
 if(resp.status===429)throw Error('The video publisher is limiting requests right now. Try again later; no automatic retry or partial copy is made.');
 if(!resp.ok||(resp.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='video/mp4')throw Error('Could not load the approved source video.');
 const declared=Number(resp.headers.get('content-length')||0);
 if(declared>MAX_SOURCE_BYTES)throw Error('Source exceeded the prototype input limit.');
 const reader=resp.body?.getReader();if(!reader)throw Error('No readable source.');
 const pieces=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_SOURCE_BYTES)throw Error('Source exceeded the prototype input limit.');pieces.push(value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 const bytes=new Uint8Array(total);let offset=0;
 for(const part of pieces){bytes.set(part,offset);offset+=part.byteLength;}
 await verifySourceHash(bytes,fixture.sha256);
 if(bytes.byteLength!==fixture.bytes)throw Error('Verified source size mismatch. No copy created.');
 return bytes;
}
export async function inspectInput(input,fixture){
 const videoTracks=await input.getVideoTracks(),audioTracks=await input.getAudioTracks();
 if(videoTracks.length!==1||audioTracks.length!==0)throw Error('Expected exactly one silent video track.');
 const track=videoTracks[0];
 validateSource({duration:await input.computeDuration(),videoWidth:await track.getDisplayWidth(),videoHeight:await track.getDisplayHeight()},fixture);
 if(!await track.canDecode())throw Error('This device cannot decode the test video.');
 return track;
}

export function nativeSampleIndices(fixture,count=8,maxSpan=14.5){
 if(pickFixture(fixture?.id)!==fixture||!Number.isInteger(count)||count<4||count>16||!Number.isFinite(maxSpan)||maxSpan<=0||maxSpan>15)throw Error('Invalid native sample plan.');
 const last=Math.min(fixture.frames-1,Math.floor(maxSpan*fixture.frames/fixture.duration));
 if(last<count-1)throw Error('Not enough distinct frames.');
 return Array.from({length:count},(_,i)=>Math.round(i*last/(count-1)));
}
// Three exact contiguous source-index ranges, with no gap or duplicate.
// The eight samples per range remain sampling, not all-frame AI inference.
export function wholeSourcePlan(fixture){
 if(pickFixture(fixture?.id)!==fixture||fixture.frames<24||fixture.duration>45)throw Error('Whole-length review is not available for that source.');
 return Array.from({length:3},(_,section)=>{
  const first=Math.floor(section*fixture.frames/3),last=Math.floor((section+1)*fixture.frames/3)-1;
  const indices=Array.from({length:8},(_,i)=>Math.round(first+(last-first)*i/7));
  if(new Set(indices).size!==8)throw Error('Too few source frames per section.');
  return {section:section+1,first,last,indices};
 });
}
export async function prepareApprovedFrames(fixture,signal,onProgress=()=>{},whole=false){
 const plan=whole?wholeSourcePlan(fixture):null;
 const desired=new Set(plan?plan.flatMap(w=>w.indices):nativeSampleIndices(fixture));
 const check=()=>{if(signal?.aborted)throw Error('Frame preparation stopped.');};
 let input,decoded=0,first=null,previous=-Infinity,frames=[];
 try{
  const [lib,bytes]=await Promise.all([import('/mediabunny-1.66.8.js'),fetchBounded(fixture,signal)]);
  check();const {Input,BufferSource,MP4,VideoSampleSink}=lib;
  input=new Input({source:new BufferSource(bytes),formats:[MP4]});
  const track=await inspectInput(input,fixture);
  const c=document.createElement('canvas');c.width=whole?960:640;c.height=whole?540:360;
  const ctx=c.getContext('2d',{alpha:false});if(!ctx)throw Error('Visual sample canvas unavailable.');
  for await(const sample of new VideoSampleSink(track).samples()){
   try{
    check();
    if(decoded>=fixture.frames||!Number.isFinite(sample.timestamp)||sample.timestamp<=previous||sample.displayWidth!==1280||sample.displayHeight!==720)throw Error('Unexpected decoded source frame.');
    if(first===null)first=sample.timestamp;
    if(desired.has(decoded)){
     sample.draw(ctx,0,0,c.width,c.height);
     let data=c.toDataURL('image/jpeg',whole ? .95 : .85).split(',')[1];
     if(whole&&data?.length>500000)data=c.toDataURL('image/jpeg',.89).split(',')[1];
     if(!data||data.length>500000)throw Error('Invalid captured frame.');
     frames.push({timeSeconds:Number((sample.timestamp-first).toFixed(6)),data,frameIndex:decoded});
    }
    previous=sample.timestamp;decoded++;
    if(decoded%30===0||decoded===fixture.frames)onProgress(decoded,fixture.frames);
   }finally{sample.close();}
  }
  if(decoded!==fixture.frames||frames.length!==desired.size)throw Error('Sample coverage could not be verified.');
  if(!plan){if(frames.at(-1).timeSeconds-frames[0].timeSeconds>15)throw Error('Sample span exceeded limit.');return {frames,decoded,sourceFrames:fixture.frames};}
  const sections=plan.map(w=>({...w,frames:frames.filter(f=>w.indices.includes(f.frameIndex))}));
  if(sections.some(w=>w.frames.length!==8||w.frames.at(-1).timeSeconds-w.frames[0].timeSeconds>15))throw Error('Section coverage could not be verified.');
  return {sections,decoded,sourceFrames:fixture.frames};
 }finally{input?.dispose();}
}
