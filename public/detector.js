import {parsePublicEmbed} from './public-embed.js?v=1.5.102';
import {pickFixture,prepareApprovedFrames} from './frame-core.js?v=1.5.102';
export function buildYoutubeScreening(raw,duration){
 const parsed=parsePublicEmbed(raw);
 if(parsed.provider!=='youtube'||parsed.shorts)throw Error('Use an ordinary YouTube video link for this review.');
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
export function sampleCoverage(prepared){
 const count=prepared?.frames?.length,total=prepared?.sourceFrames;
 if(count!==8||!Number.isInteger(total)||total<count||prepared.decoded!==total)throw Error('Sample coverage could not be verified.');
 let prior=-1;for(const frame of prepared.frames){if(!Number.isInteger(frame.frameIndex)||frame.frameIndex<=prior||frame.frameIndex>=total)throw Error('Invalid sample coverage.');prior=frame.frameIndex;}
 const first=prepared.frames[0].frameIndex,last=prepared.frames.at(-1).frameIndex;
 const after=total-last-1,before=first;
 return `${count} of ${total} decoded frames are selected (${(100*count/total).toFixed(2)}%). ${total-count} source frames are not selected. ${before||after?`${before} before the first sample; ${after} after the last sample. `:''}Intervening frames are not reviewed by the AI.`;
}
export function validatedFrameResult(result,prepared){
 const output=validatedResult(result,'supplied-frame-authenticity');
 const f=prepared?.frames,e=result.frameEvidence;
 if(f?.length!==8||e?.frameCount!==f.length||!Array.isArray(e.callerOffsetsSeconds)||e.callerOffsetsSeconds.length!==f.length||e.callerOffsetsSeconds.some((t,i)=>t!==f[i].timeSeconds))throw Error('Returned frame scope does not match the selected images. No assessment shown.');
 return output;
}
export function wholeCoverage(prepared){
 const sections=prepared?.sections,total=prepared?.sourceFrames;
 if(!Array.isArray(sections)||sections.length!==3||!Number.isInteger(total)||prepared.decoded!==total||total<24)throw Error('Section coverage could not be verified.');
 let expected=0;const selected=new Set();
 for(const [i,w] of sections.entries()){
  if(w.section!==i+1||!Number.isInteger(w.first)||!Number.isInteger(w.last)||w.first!==expected||w.last<w.first+7||w.last>=total||!Array.isArray(w.frames)||w.frames.length!==8)throw Error('Section coverage could not be verified.');
  let prior=w.first-1,t=-1;
  for(const f of w.frames){if(!Number.isInteger(f.frameIndex)||f.frameIndex<=prior||f.frameIndex>w.last||!Number.isFinite(f.timeSeconds)||f.timeSeconds<0||f.timeSeconds<=t||selected.has(f.frameIndex))throw Error('Section samples could not be verified.');selected.add(f.frameIndex);prior=f.frameIndex;t=f.timeSeconds;}
  if(w.frames[0].frameIndex!==w.first||w.frames.at(-1).frameIndex!==w.last||w.frames.at(-1).timeSeconds-w.frames[0].timeSeconds>15||(i&&w.frames[0].timeSeconds<=sections[i-1].frames.at(-1).timeSeconds))throw Error('Section samples could not be verified.');
  expected=w.last+1;
 }
 if(expected!==total||selected.size!==24)throw Error('Section coverage could not be verified.');
 return 'Three sections span the source from beginning to end. '+selected.size+' of '+total+' decoded frames are selected ('+(100*selected.size/total).toFixed(2)+'%). '+(total-selected.size)+' intervening frames are NOT reviewed by the AI. No missing motion is invented.';
}
export async function reviewWholeSections(prepared,send,onProgress=()=>{},pause=ms=>new Promise(r=>setTimeout(r,ms))){
 wholeCoverage(prepared);
 const results=[];
 for(const w of prepared.sections){
  onProgress(w.section,results);
  try{
   const start=Date.now(),raw=await send(buildFrameScreening(w.frames));
   const output=validatedFrameResult(raw,w);results.push({section:w.section,output,status:'complete'});
   if(w.section<3)await pause(Math.max(0,18000-(Date.now()-start)));
  }catch(err){results.push({section:w.section,status:'failed',error:err?.message||'Review failed.'});break;}
 }
 for(const w of prepared.sections.slice(results.length))results.push({section:w.section,status:'not_reviewed'});
 return results;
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
 const $=id=>document.getElementById(id),yt=$('ytReview'),frameSource=$('frameSource'),wholeMode=$('frameReviewMode'),prepare=$('prepareFrames'),review=$('reviewFrames'),sampleGrid=$('frameSamples');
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
 function invalidate(){prepared=null;review.disabled=true;sampleGrid.replaceChildren();sampleGrid.hidden=true;clear('frameResult');clear('frameScope');status('frameStatus','No samples prepared.');}
 frameSource.addEventListener('change',invalidate);wholeMode.addEventListener('change',invalidate);
 function busy(v){active=v;frameSource.disabled=v;wholeMode.disabled=v;prepare.disabled=v;review.disabled=v||!prepared;}
 prepare.addEventListener('click',async()=>{
  if(active)return;invalidate();const fixture=pickFixture(frameSource.value);
  if(!fixture){status('frameStatus','Select a verified source.','error');return;}
  busy(true);try{
   status('frameStatus','Decoding locally. Nothing sent to Gemini…');
   const whole=wholeMode.value==='whole';
   prepared=await prepareApprovedFrames(fixture,AbortSignal.timeout(90000),(done,total)=>status('frameStatus','Decoded '+done+' / '+total+' source frames locally'),whole);
   const groups=whole?prepared.sections:[{section:1,frames:prepared.frames}];
   for(const group of groups)for(const [sampleIndex,f] of group.frames.entries()){const figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');img.src='data:image/jpeg;base64,'+f.data;img.alt='Sample '+(sampleIndex+1)+', source frame '+(f.frameIndex+1);caption.textContent=(whole?'Section '+group.section+' · ':'')+'Sample #'+(sampleIndex+1)+' · Frame '+(f.frameIndex+1)+' · '+f.timeSeconds.toFixed(2)+' s';figure.append(img,caption);sampleGrid.append(figure);}
   sampleGrid.hidden=false;show('frameScope',whole?wholeCoverage(prepared):sampleCoverage(prepared));status('frameStatus',whole?'24 actual frames ready across three sections. Nothing sent yet.':'Eight actual frames ready. Nothing sent yet.','good');
  }catch(err){prepared=null;status('frameStatus',err.message||'Frame preparation failed.','error');}
  finally{busy(false);}
 });
 review.addEventListener('click',async()=>{
  if(active||!prepared)return;clear('frameResult');busy(true);
  try{if(prepared.sections){
     const report=await reviewWholeSections(prepared,p=>post('/api/analyze-frames',p,95000),(section,prior)=>{
      status('frameStatus','Reviewing section '+section+' of 3…');
      if(prior.length)show('frameResult',prior.map(x=>'SECTION '+x.section+'\n'+x.output).join('\n\n'));
     });
     show('frameResult',report.map(x=>'SECTION '+x.section+' · '+x.status.replaceAll('_',' ')+'\n'+(x.output||x.error||'No AI request was made.')).join('\n\n'));
     const completed=report.filter(x=>x.status==='complete').length;
     status('frameStatus',completed+' of 3 sections reviewed; selected stills only, not an AI verdict.',completed===3?'good':'error');
    }else{status('frameStatus','Sending eight stills for one qualitative review…');const result=await post('/api/analyze-frames',buildFrameScreening(prepared.frames),95000);show('frameResult',validatedFrameResult(result,prepared));status('frameStatus','Review complete, not a verified AI verdict.','good');}}
  catch(err){status('frameStatus',err.message||'Review failed. No automatic resubmission.','error');}
  finally{busy(false);}
 });
}
