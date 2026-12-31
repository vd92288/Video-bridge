import {parsePublicEmbed} from './public-embed.js?v=1.5.33';
import {pickFixture,prepareApprovedFrames} from './frame-core.js?v=1.5.33';
export function buildYoutubeScreening(raw,duration){
 const parsed=parsePublicEmbed(raw);
 if(parsed.provider!=='youtube')throw Error('Use an ordinary YouTube video link for this review.');
 if(typeof duration!=='number'||!Number.isFinite(duration)||duration<1||duration>120)throw Error('Enter the displayed duration, from 1 to 120 seconds.');
 return {url:parsed.sourceUrl,referenceDurationSeconds:duration,detail:'standard',samplingFps:1,thinkingLevel:'minimal',authenticityReview:true};
}
export function buildFrameScreening(frames){
 if(!Array.isArray(frames)||frames.length!==8)throw Error('Prepare eight verified visual samples.');
 return {authenticityReview:true,frames:frames.map(({timeSeconds,data})=>({timeSeconds,data}))};
}
export function validatedResult(result,mode){
 if(result?.analysisMode!==mode||result?.authenticityReview!==true||result?.provenanceStatus!=='not_checked'||typeof result?.outputText!=='string'||!result.outputText.trim()||typeof result.model!=='string')throw Error('Unexpected review response. No authenticity verdict can be shown.');
 return 'Model: '+result.model+'\n\n'+result.outputText;
}
async function jsonResponse(resp){
 let data;try{data=await resp.json();}catch{throw Error('Unreadable server response; no automatic resubmission.');}
 if(!resp.ok)throw Error(data.error||'Request failed (HTTP '+resp.status+').');
 return data;
}
async function post(path,payload,timeoutMs){
 return jsonResponse(await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(timeoutMs)}));
}
async function youtubeJob(payload,status){
 const data=await post('/api/analyze-youtube/jobs',payload,30000);
 if(typeof data.jobId!=='string'||!data.jobId)throw Error('No analysis job was returned.');
 const deadline=Date.now()+220000;
 while(Date.now()<deadline){
  await new Promise(resolve=>setTimeout(resolve,2500));
  const state=await jsonResponse(await fetch('/api/analyze-youtube/jobs/'+encodeURIComponent(data.jobId),{cache:'no-store',signal:AbortSignal.timeout(12000)}));
  if(state.state==='failed')throw Error(state.error||'Review failed.');
  if(state.state==='complete')return state.result;
  status('Review is running…');
 }
 throw Error('Review did not complete in time. No automatic resubmission.');
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),yt=$('ytReview'),frameSource=$('frameSource'),prepare=$('prepareFrames'),review=$('reviewFrames'),sampleGrid=$('frameSamples');
 let prepared=null,active=false;
 const status=(id,msg,cls='')=>{const el=$(id);el.textContent=msg;el.className='status '+cls;};
 const clear=(id)=>{$(id).textContent='';$(id).hidden=true;};
 const show=(id,msg)=>{$(id).textContent=msg;$(id).hidden=false;};
 yt.addEventListener('submit',async e=>{
  e.preventDefault();if($('ytSubmit').disabled)return;clear('ytResult');
  let payload;try{payload=buildYoutubeScreening($('ytSource').value,Number($('ytDuration').value));}catch(err){status('ytStatus',err.message,'error');return;}
  $('ytSubmit').disabled=true;$('ytSource').disabled=true;$('ytDuration').disabled=true;
  try{status('ytStatus','Starting one sampled visual review…');const result=await youtubeJob(payload,m=>status('ytStatus',m));show('ytResult',validatedResult(result,'sampled-visual-authenticity'));status('ytStatus','Review complete, not a verified AI verdict.','good');}
  catch(err){status('ytStatus',err.message||'Review failed. No automatic resubmission.','error');}
  finally{$('ytSubmit').disabled=false;$('ytSource').disabled=false;$('ytDuration').disabled=false;}
 });
 function invalidate(){prepared=null;review.disabled=true;sampleGrid.replaceChildren();sampleGrid.hidden=true;clear('frameResult');status('frameStatus','No samples prepared.');}
 frameSource.addEventListener('change',invalidate);
 function busy(v){active=v;frameSource.disabled=v;prepare.disabled=v;review.disabled=v||!prepared;}
 prepare.addEventListener('click',async()=>{
  if(active)return;invalidate();const fixture=pickFixture(frameSource.value);
  if(!fixture){status('frameStatus','Select a verified source.','error');return;}
  busy(true);try{
   status('frameStatus','Decoding locally. Nothing sent to Gemini…');
   prepared=await prepareApprovedFrames(fixture,AbortSignal.timeout(90000),(done,total)=>status('frameStatus','Decoded '+done+' / '+total+' source frames locally'));
   for(const f of prepared.frames){const figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');img.src='data:image/jpeg;base64,'+f.data;img.alt='Selected visual frame '+(f.frameIndex+1);caption.textContent='Frame '+(f.frameIndex+1)+' · '+f.timeSeconds.toFixed(2)+' s';figure.append(img,caption);sampleGrid.append(figure);}
   sampleGrid.hidden=false;status('frameStatus','Eight actual frames ready, '+prepared.decoded+' decoded locally. Nothing sent yet.','good');
  }catch(err){prepared=null;status('frameStatus',err.message||'Frame preparation failed.','error');}
  finally{busy(false);}
 });
 review.addEventListener('click',async()=>{
  if(active||!prepared)return;clear('frameResult');busy(true);
  try{status('frameStatus','Sending eight stills for one qualitative review…');const result=await post('/api/analyze-frames',buildFrameScreening(prepared.frames),95000);show('frameResult',validatedResult(result,'supplied-frame-authenticity'));status('frameStatus','Review complete, not a verified AI verdict.','good');}
  catch(err){status('frameStatus',err.message||'Review failed. No automatic resubmission.','error');}
  finally{busy(false);}
 });
}
