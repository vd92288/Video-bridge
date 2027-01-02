import {validateGeneralYouTubeResult} from './youtube-source.js?v=1.5.101';
import {createReviewState,sampleDimensions,sourceDimensions,sampleTimes,fitRect} from './review-state.js?v=1.5.101';
import { youtubeEvidenceLinks, buildEvidenceWindowRequest, requestedWindowLink, buildPlannedSegmentRequest, segmentReviewViewModel, recordedSegmentExample } from './youtube-evidence.js?v=1.5.101';
const $ = id => document.getElementById(id);
const urlInput=$('videoUrl'), loadBtn=$('loadBtn'), player=$('player'), status=$('status');
let currentSource='', frames=[], analysisMeta=null, selectedFrames=[], youtubeAnalysis=null, sourceContext='';
const reviewState=createReviewState();
function resetReviewOperations(){reviewState.reset();analysisMeta=null;for(const id of ['interpretBtn','shareBtn','shareYouTubeBtn'])$(id).disabled=false;$('lightbox').hidden=true;$('largeFrame').removeAttribute('src');$('largeCaption').textContent='';}
function clearVideoMetadata(){$('durationLabel').textContent='Duration: —';$('sourceLabel').textContent='Source: —';$('resolutionLabel').textContent='Decoded dimensions: —';$('resolutionNotice').textContent='';$('resolutionNotice').hidden=true;}
function resetMedia(){player.onloadedmetadata=null;player.onerror=null;player.pause();player.removeAttribute('src');player.load();$('playerWrap').hidden=true;clearVideoMetadata();}
function setStatus(message,type=''){status.textContent=message;status.className=`status ${type}`;}
function formatTime(seconds){const s=Math.max(0,Math.floor(seconds));return `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;}
function proxyUrl(source){return `/api/video?url=${encodeURIComponent(source)}`;}
function revokeFrames(){for(const f of frames) URL.revokeObjectURL(f.url);frames=[];selectedFrames=[];}
function parseError(response){return response.json().then(x=>x.error||'Could not load this video.').catch(()=>`Could not load this video (HTTP ${response.status}).`);}
function isYouTubeHost(host){const h=host.toLowerCase().replace(/^www\./,'');return ['youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(h);}
function isXHost(host){const h=host.toLowerCase().replace(/^www\./,'');return ['x.com','twitter.com','mobile.x.com','mobile.twitter.com'].includes(h);}
function platformBlock(host){
 const h=host.toLowerCase().replace(/^www\./,'');
 if(h==='x.com'||h.endsWith('.x.com')||h==='twitter.com'||h.endsWith('.twitter.com'))return '';
 if(h==='tiktok.com'||h.endsWith('.tiktok.com'))return 'TikTok link detected. This build recognizes the platform, but its official Display API does not provide arbitrary public-post video downloads. An approved creator authorization flow or a direct publicly downloadable video-file URL is required. No video has been analyzed.';
 if(h==='facebook.com'||h.endsWith('.facebook.com')||h==='fb.watch')return 'Facebook link detected. This build requires an authorized Meta video source permission or a direct publicly downloadable video-file URL. Arbitrary page links do not guarantee media access. No video has been analyzed.';
 if(h==='instagram.com'||h.endsWith('.instagram.com'))return 'Instagram is not a target platform for this build.';
 return '';
}

async function loadVideo(){
 if(loadBtn.disabled)return;
 const source=urlInput.value.trim(); if(!source){setStatus('Paste a YouTube, X, TikTok, Facebook, or direct video-file URL first.','error');return;}
 try{const u=new URL(source);if(!['http:','https:'].includes(u.protocol))throw Error();}catch{setStatus('Enter a valid http or https URL.','error');return;}
 loadBtn.disabled=true;resetReviewOperations();clearVideoMetadata(); $('plannedReviewResult').hidden=true;$('plannedReviewStatus').textContent=''; $('windowReviewResult').hidden=true;$('windowReviewStatus').textContent=''; $('shareStatus').textContent='';$('youtubeShareStatus').textContent=''; $('analysisControls').hidden=true;$('results').hidden=true;$('youtubeResult').hidden=true;$('playerWrap').hidden=true;youtubeAnalysis=null;sourceContext='';revokeFrames();resetMedia();currentSource=source;
 const host=new URL(source).hostname;const blocked=platformBlock(host);
 if(blocked){setStatus(blocked,'error');currentSource='';loadBtn.disabled=false;return;}
 if(isYouTubeHost(host)){
  try{await analyzeYouTube(source);}catch(error){setStatus(error.message||'YouTube analysis failed.','error');currentSource='';}
  finally{loadBtn.disabled=false;}
  return;
 }
 let playbackSource=source, sourceNote='';
 if(isXHost(host)){
  try{
   setStatus('Resolving the X post through the official X API…');
   const lookup=await fetch('/api/resolve-x',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:source})});
   const data=await lookup.json().catch(()=>({error:`X API request failed (HTTP ${lookup.status}).`}));
   if(!lookup.ok)throw Error(data.error||`X API request failed (HTTP ${lookup.status}).`);
   playbackSource=data.mediaUrl;currentSource=data.sourceUrl;sourceContext=data.postText||'';sourceNote=' · resolved through X API';
  }catch(error){setStatus(error.message||'Unable to resolve this X video.','error');currentSource='';loadBtn.disabled=false;return;}
 }
 setStatus('Checking the source and requesting video metadata…');
 try{
  const response=await fetch(proxyUrl(playbackSource),{method:'GET',headers:{Range:'bytes=0-1'}});
  if(!response.ok)throw Error(await parseError(response));
  const type=response.headers.get('content-type')||''; if(!type.startsWith('video/'))throw Error('The URL did not return a video stream.');
  await response.body?.cancel();
  player.src=proxyUrl(playbackSource);$('playerWrap').hidden=false;
  await new Promise((resolve,reject)=>{const finish=error=>{clearTimeout(timer);player.onloadedmetadata=null;player.onerror=null;error?reject(error):resolve();};const timer=setTimeout(()=>finish(Error('The video metadata took too long to load.')),15000);player.onloadedmetadata=()=>finish();player.onerror=()=>finish(Error('The browser could not decode this video.'));});
  if(!player.videoWidth||!player.videoHeight)throw Error('This file did not expose a decodable video track.');
  $('durationLabel').textContent=Number.isFinite(player.duration)?`Duration: ${formatTime(player.duration)}`:'Duration unavailable';$('sourceLabel').textContent=`Type: ${type}${sourceNote}`;const quality=sourceDimensions(player.videoWidth,player.videoHeight);$('resolutionLabel').textContent=quality.text;$('resolutionNotice').textContent=quality.warning;$('resolutionNotice').hidden=!quality.warning;$('analysisControls').hidden=false;
  setStatus('Video loaded. Playback and frame analysis are ready.','good');
 }catch(e){resetMedia();setStatus(e.message||'Unable to load this link.','error');currentSource='';}
 finally{loadBtn.disabled=false;}
}
async function runYouTubeJob(payload,reportStatus){
 const response=await fetch('/api/analyze-youtube/jobs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
 const started=await response.json().catch(()=>({error:`Gemini request failed (HTTP ${response.status}).`}));
 if(!response.ok||!started.jobId)throw Error(started.error||'Could not start video analysis.');
 const deadline=Date.now()+220000; let data, failures=0;
 while(Date.now()<deadline){
  await new Promise(resolve=>setTimeout(resolve,2500));
  let poll, progress;
  try{
   poll=await fetch(`/api/analyze-youtube/jobs/${encodeURIComponent(started.jobId)}`,{cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(poll.status>=500)throw Error('Temporary connection failure.');
   progress=await poll.json();
   failures=0;
  }catch(error){
   if(++failures>=3)throw Error('The server connection was interrupted while checking the analysis. No automatic resubmission was made.');
   reportStatus('Connection interrupted. Reconnecting to the existing analysis…');
   continue;
  }
  if(!poll.ok)throw Error(progress.error||'Analysis could not be retrieved.');
  if(progress.state==='failed')throw Error(progress.error||'Gemini could not analyze this video.');
  if(progress.state==='complete'){data=progress.result;break;}
  reportStatus('Gemini is analyzing the requested visuals. Waiting for the result…');
 }
 if(!data)throw Error('Analysis took longer than expected. No automatic resubmission was made.');
 return data;
}
async function analyzeYouTube(source){
 $('analysisControls').hidden=true;$('playerWrap').hidden=true;$('results').hidden=true;$('youtubeResult').hidden=true;
 setStatus('Sending the public YouTube URL to Google Gemini for sampled visual analysis…');
 const data=validateGeneralYouTubeResult(source,await runYouTubeJob({url:source,prompt:$('analysisPrompt').value},setStatus));
 youtubeAnalysis=data;$('youtubeAnalysisText').textContent=data.outputText;$('youtubeShareStatus').textContent='';$('youtubeResult').hidden=false;
 const evidence=$('youtubeEvidenceLinks');evidence.replaceChildren();
 const links=youtubeEvidenceLinks(data.sourceUrl,data.outputText);
 for(const link of links){const anchor=document.createElement('a');anchor.href=link.url;anchor.target='_blank';anchor.rel='noopener noreferrer';anchor.textContent=link.label;evidence.append(anchor);}
 $('youtubeEvidence').hidden=links.length===0;
 setStatus('Gemini finished analyzing the public YouTube video. Review the timeline and observations below.','good');
}
function canvasBlob(canvas){return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95));}
function waitForFrameData(){
 if(player.readyState>=2)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const finish=(error)=>{clearTimeout(timer);player.removeEventListener('loadeddata',onReady);player.removeEventListener('error',onError);error?reject(error):resolve();};
  const onReady=()=>finish();const onError=()=>finish(Error('Video decoding failed before a frame was ready.'));
  const timer=setTimeout(()=>finish(Error('The first video frame did not become available in time.')),10000);
  player.addEventListener('loadeddata',onReady,{once:true});player.addEventListener('error',onError,{once:true});
 });
}
function seekTo(time){
 return new Promise((resolve,reject)=>{
  if(Math.abs(player.currentTime-time)<0.01){waitForFrameData().then(resolve,reject);return;}
  let settled=false;
  const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);player.removeEventListener('seeked',onSeeked);player.removeEventListener('error',onError);error?reject(error):resolve();};
  const onSeeked=()=>{finish();};
  const onError=()=>finish(Error('Video decoding failed during sampling.'));
  const timer=setTimeout(()=>finish(Error('Seeking timed out. Try a shorter video or a different interval.')),10000);
  player.addEventListener('seeked',onSeeked,{once:true});player.addEventListener('error',onError,{once:true});
  try{player.currentTime=time;}catch(error){finish(error);}
 });
}
async function analyze(){
 if(!player.src||!Number.isFinite(player.duration)||player.duration<=0){setStatus('Load a video before analyzing.','error');return;}
 const button=$('analyzeBtn');button.disabled=true;loadBtn.disabled=true;resetReviewOperations();revokeFrames();$('frames').replaceChildren();$('frameInterpretation').hidden=true;$('frameInterpretation').textContent='';$('interpretStatus').textContent='';$('results').hidden=true;
 const interval=Number($('interval').value),duration=player.duration;let plan,dims;try{plan=sampleTimes(duration,interval);dims=sampleDimensions(player.videoWidth,player.videoHeight);}catch(e){setStatus(e.message,'error');button.disabled=false;loadBtn.disabled=false;return;}const {times,step}=plan;
 const canvas=document.createElement('canvas');canvas.width=dims.width;canvas.height=dims.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx){setStatus('This browser could not create an analysis canvas.','error');button.disabled=false;loadBtn.disabled=false;return;}
 const wasPlaying=!player.paused;player.pause();const oldTime=player.currentTime;
 try{
  let previous=null;
  for(let i=0;i<times.length;i++){
   const t=times[i];await seekTo(t);
   ctx.drawImage(player,0,0,canvas.width,canvas.height);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let score=0;
   if(previous){let changed=0;for(let p=0;p<pixels.length;p+=16){const delta=Math.abs(pixels[p]-previous[p])+Math.abs(pixels[p+1]-previous[p+1])+Math.abs(pixels[p+2]-previous[p+2]);if(delta>65)changed++;}score=changed/Math.ceil(pixels.length/16);}
   previous=new Uint8ClampedArray(pixels);const blob=await canvasBlob(canvas);if(!blob)throw Error('Could not create a frame image.');const url=URL.createObjectURL(blob);
   frames.push({time:Number(t.toFixed(3)),score:Number(score.toFixed(4)),url,blob});setStatus(`Analyzing frame ${i+1} of ${times.length}…`);
  }
  const ranked=[...frames].filter((f,i)=>i>0).sort((a,b)=>b.score-a.score);const threshold=Math.max(.035,ranked[Math.min(4,ranked.length-1)]?.score*.55||.035);
  const minGap=Math.max(step*1.5,duration/32);const eventFrames=[];
  for(const frame of ranked.filter(f=>f.score>=threshold)){if(eventFrames.every(chosen=>Math.abs(chosen.time-frame.time)>=minGap)){eventFrames.push(frame);if(eventFrames.length>=24)break;}}
  const coverageFrames=[];const coverageCount=Math.min(16,frames.length);
  for(let i=0;i<coverageCount;i++){const target=coverageCount===1?0:(duration*i/(coverageCount-1));const nearest=frames.reduce((best,f)=>Math.abs(f.time-target)<Math.abs(best.time-target)?f:best,frames[0]);if(nearest&&!coverageFrames.includes(nearest))coverageFrames.push(nearest);}
  const selected=[...new Set([...eventFrames,...coverageFrames])].sort((a,b)=>a.time-b.time).slice(0,40);
  selectedFrames=selected;
  analysisMeta={source:currentSource,sourceContext,duration,sourcePixelDimensions:{width:player.videoWidth,height:player.videoHeight},samplePixelDimensions:dims,interval:step,sampledAt:new Date().toISOString(),method:'Adjacent-frame sampled pixel-difference triage; candidate scores are not semantic understanding or proof.',sampledFrames:frames.length};
  renderFrames(selected);$('frameCount').textContent=`${selected.length} candidates · ${frames.length} frames sampled`;$('results').hidden=false;setStatus(`Analysis complete. ${frames.length} frames sampled; ${selected.length} moments ranked for review.`,'good');
 }catch(e){setStatus(e.message||'Analysis failed.','error');}
 finally{player.currentTime=Math.min(oldTime,duration);if(wasPlaying)player.play().catch(()=>{});button.disabled=false;loadBtn.disabled=false;}
}
function renderFrames(list){const host=$('frames');host.replaceChildren();for(const f of list){const card=document.createElement('article');card.className='frame';const img=document.createElement('img');img.src=f.url;img.alt=`Frame at ${formatTime(f.time)}`;const meta=document.createElement('div');meta.innerHTML=`<strong>${formatTime(f.time)}</strong><small>Change score: ${(f.score*100).toFixed(1)}%</small>`;card.append(img,meta);card.addEventListener('click',()=>{ $('largeFrame').src=f.url;$('largeCaption').textContent=`${formatTime(f.time)} · visual-change score ${(f.score*100).toFixed(1)}%`;$('lightbox').hidden=false;});host.append(card);}}
function download(blob,name){const a=document.createElement('a');const u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function safeSourceLabel(raw){try{return new URL(raw).hostname;}catch{return 'Video source';}}
function blobDataUrl(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not prepare a frame for sharing.'));reader.readAsDataURL(blob);});}
$('interpretBtn').addEventListener('click',async()=>{
 const button=$('interpretBtn'),output=$('interpretStatus'),report=$('frameInterpretation');
 const samples=selectedFrames.slice(0,40),meta=analysisMeta,focus=$('analysisPrompt').value;
 if(!meta||!samples.length){output.textContent='Sample the video first.';return;}
 const op=reviewState.start('interpret');button.disabled=true;report.hidden=true;output.textContent='Sending selected still frames to Google Gemini…';
 try{
  const rows=await Promise.all(samples.map(async frame=>({timeSeconds:frame.time,data:(await blobDataUrl(frame.blob)).split(',')[1]})));
  if(!reviewState.valid(op))return;
  const response=await fetch('/api/analyze-frames',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:focus,sourceContext:meta.sourceContext,frames:rows}),signal:op.controller.signal});
  const data=await response.json().catch(()=>({error:'Gemini request failed (HTTP '+response.status+').'}));
  if(!reviewState.valid(op)||analysisMeta!==meta)return;
  if(!response.ok)throw Error(data.error||'Gemini frame interpretation failed.');
  if(data.frameCount!==rows.length||typeof data.outputText!=='string'||!data.outputText.trim())throw Error('The interpretation does not match the selected samples.');
  meta.geminiAnalysis=data.outputText;meta.analysisModel=data.model;report.textContent=data.outputText;report.hidden=false;
  output.textContent='Gemini interpreted '+data.frameCount+' selected still frames. Audio and events between frames were not analyzed.';
 }catch(error){if(reviewState.valid(op))output.textContent=error.message||'Gemini frame interpretation failed.';}
 finally{if(reviewState.finish(op))button.disabled=false;}
});
async function finishShare(op,button,output,response){
 const data=await response.json();if(!reviewState.valid(op))return;
 if(!response.ok)throw Error(data.error||'Could not create review link.');
 if(typeof data.url!=='string'||!/^\/review\/[A-Za-z0-9_-]{32}$/.test(data.url))throw Error('Invalid review link.');
 const link=location.origin+data.url;
 let copied=false;try{await navigator.clipboard.writeText(link);copied=true;}catch{}
 if(!reviewState.valid(op))return;
 output.textContent=(copied?'ChatGPT review link copied. It expires in 30 minutes: ':'Review link created (expires in 30 minutes): ')+link;
 const anchor=document.createElement('a');anchor.href=data.url;anchor.target='_blank';anchor.rel='noopener noreferrer';anchor.textContent=' Open review page';output.append(anchor);
}
$('shareYouTubeBtn').addEventListener('click',async()=>{
 const button=$('shareYouTubeBtn'),output=$('youtubeShareStatus'),meta=youtubeAnalysis;
 if(!meta){output.textContent='Analyze a YouTube video first.';return;}
 const op=reviewState.start('youtube-share');button.disabled=true;output.textContent='Creating a temporary review link…';
 try{
  const payload={source:'YouTube',sourceUrl:meta.sourceUrl,analysisText:meta.outputText,analysisModel:meta.model,analysisMode:meta.analysisMode,frames:[]};
  const response=await fetch('/api/reviews',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:op.controller.signal});
  if(reviewState.valid(op))await finishShare(op,button,output,response);
 }catch(error){if(reviewState.valid(op))output.textContent=error.message||'Could not create a review link.';}
 finally{if(reviewState.finish(op))button.disabled=false;}
});
$('shareBtn').addEventListener('click',async()=>{
 const button=$('shareBtn'),output=$('shareStatus'),meta=analysisMeta?{...analysisMeta}:null,samples=selectedFrames.slice(0,40);
 if(!meta||!samples.length){output.textContent='Analyze a video first.';return;}
 const op=reviewState.start('frame-share');button.disabled=true;output.textContent='Preparing selected frames and creating a temporary review link…';
 try{
  const sourceUrl=/^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\//i.test(meta.source)?meta.source:'';
  const rows=await Promise.all(samples.map(async frame=>({timeSeconds:frame.time,score:frame.score,imageData:await blobDataUrl(frame.blob)})));
  if(!reviewState.valid(op))return;
  const payload={source:safeSourceLabel(meta.source),sourceUrl,sourceContext:meta.sourceContext||'',analysisText:meta.geminiAnalysis||'',analysisModel:meta.analysisModel||'',duration:meta.duration,sampledFrames:meta.sampledFrames,frames:rows};
  const response=await fetch('/api/reviews',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:op.controller.signal});
  if(reviewState.valid(op))await finishShare(op,button,output,response);
 }catch(error){if(reviewState.valid(op))output.textContent=error.message||'Could not create a review link.';}
 finally{if(reviewState.finish(op))button.disabled=false;}
});
$('jsonBtn').addEventListener('click',()=>{if(!analysisMeta)return;const payload={...analysisMeta,source:safeSourceLabel(analysisMeta.source),frames:frames.map(({time,score})=>({timeSeconds:time,displayTime:formatTime(time),visualChangeScore:score}))};download(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'video-bridge-review.json');});
$('contactBtn').addEventListener('click',async()=>{const imgs=[...$('frames').querySelectorAll('img')];if(!imgs.length)return;const cols=3,cellW=320,cellH=205,rows=Math.ceil(imgs.length/cols),c=document.createElement('canvas');c.width=cols*cellW;c.height=rows*cellH;const x=c.getContext('2d');x.fillStyle='#0b1220';x.fillRect(0,0,c.width,c.height);for(let i=0;i<imgs.length;i++){const im=imgs[i];const xx=(i%cols)*cellW,yy=Math.floor(i/cols)*cellH;if(im.naturalWidth&&im.naturalHeight){const rect=fitRect(im.naturalWidth,im.naturalHeight,cellW,180);x.drawImage(im,xx+rect.x,yy+rect.y,rect.w,rect.h);}x.fillStyle='#fff';x.font='14px sans-serif';x.fillText(im.alt,xx+8,yy+198);}c.toBlob(b=>{if(b)download(b,'video-bridge-contact-sheet.jpg');},'image/jpeg',.9);});
$('windowReviewForm').addEventListener('submit',async event=>{
 event.preventDefault();
 if(loadBtn.disabled){$('windowReviewStatus').textContent='Wait for the current analysis to finish.';return;}
 const button=$('windowReviewBtn'),progress=$('windowReviewStatus'),result=$('windowReviewResult'),sourceLink=$('windowSourceLink');
 result.hidden=true;sourceLink.hidden=true;
 let payload;
 try{payload=buildEvidenceWindowRequest(urlInput.value,$('windowStart').value,$('windowEnd').value,$('windowDuration').value,$('windowClaim').value);}
 catch(error){progress.textContent=error.message;return;}
 loadBtn.disabled=true;button.disabled=true;progress.textContent='Sending only the requested video section to Gemini…';
 try{
  const data=await runYouTubeJob(payload,message=>{progress.textContent=message;});
  if(data?.analysisMode!=='sampled-visual-window'||data.sourceUrl!==payload.url||data.samplingFps!==1||data.visualDetail!=='standard'||data.thinkingLevel!=='minimal'||data.evidenceWindow?.startSeconds!==payload.evidenceWindow.startSeconds||data.evidenceWindow?.endSeconds!==payload.evidenceWindow.endSeconds||(data.evidenceClaim??null)!==payload.evidenceClaim||typeof data.outputText!=='string'||!data.outputText.trim())
   throw Error('The returned section does not match the request. No automatic resubmission was made.');
  if(payload.evidenceClaim&&!['supported','contradicted','inconclusive'].includes(data.claimAssessment?.assessment))
   throw Error('Gemini did not return a valid claim assessment.');
  const link=requestedWindowLink(data.sourceUrl,payload.evidenceWindow.startSeconds);
  if(!link)throw Error('The returned source link could not be verified.');
  $('windowReviewSource').textContent='Source: '+data.sourceUrl;
  $('windowReviewClaim').textContent=payload.evidenceClaim?'Claim: '+payload.evidenceClaim:'Visual description (no claim supplied)';
  $('windowReviewText').textContent=data.outputText;
  sourceLink.href=link;sourceLink.hidden=false;result.hidden=false;
  progress.textContent='Section analyzed. Check the original video for important details.';
 }catch(error){progress.textContent=error.message||'Section analysis failed. No automatic resubmission was made.';}
 finally{loadBtn.disabled=false;button.disabled=false;}
});
function formatCoverageTime(seconds){const whole=formatTime(seconds);const extra=Number((seconds-Math.floor(seconds)).toFixed(2));return extra?whole+String(extra).slice(1):whole;}
function renderPlannedReview(view,payload){
 const {coverage,segments}=view,chart=$('plannedCoverageChart'),cards=$('plannedCards');
 $('plannedCoverageTitle').textContent=coverage.requestedSeconds+' of '+coverage.referenceDurationSeconds+' seconds requested ('+coverage.requestedPercent+'%)';
 $('plannedEndLabel').textContent=formatCoverageTime(coverage.referenceDurationSeconds);
 $('plannedGaps').textContent=coverage.gaps.length?'Not requested: '+coverage.gaps.map(g=>formatCoverageTime(g.startSeconds)+'–'+formatCoverageTime(g.endSeconds)).join(', ')+'.':'No gaps in requested intervals. Events between sampled frames can still be missed.';
 $('plannedSource').textContent='Source: '+payload.url;
 chart.replaceChildren();cards.replaceChildren();
 chart.setAttribute('aria-label',coverage.requestedPercent+' percent of the video duration requested; '+coverage.gaps.length+' unrequested intervals.');
 const rect=(x,w,fill)=>{const e=document.createElementNS('http://www.w3.org/2000/svg','rect');e.setAttribute('x',String(x));e.setAttribute('y','0');e.setAttribute('width',String(w));e.setAttribute('height','32');e.setAttribute('fill',fill);chart.append(e);};
 rect(0,1000,'#26364d');
 for(const row of segments){
  rect(row.startSeconds/coverage.referenceDurationSeconds*1000,(row.endSeconds-row.startSeconds)/coverage.referenceDurationSeconds*1000,'#65d5e8');
  const card=document.createElement('article');card.className='planned-card';
  const h=document.createElement('h4');h.textContent=formatTime(row.startSeconds)+'–'+formatTime(row.endSeconds)+' · Requested section';card.append(h);
  const observation=document.createElement('p');observation.textContent=row.observations;card.append(observation);
  const limits=document.createElement('p');limits.className='limitation';limits.textContent='Limitations: '+row.limitations;card.append(limits);
  if(row.sourceLink){const a=document.createElement('a');a.href=row.sourceLink;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open requested section on YouTube';card.append(a);}
  cards.append(card);
 }
}
$('plannedExampleBtn').addEventListener('click',()=>{
 if(loadBtn.disabled){$('plannedReviewStatus').textContent='Wait for the current analysis to finish.';return;}
 const example=recordedSegmentExample(),view=segmentReviewViewModel(example.payload,example.result);
 renderPlannedReview(view,example.payload);$('plannedReviewResult').hidden=false;
 $('plannedReviewStatus').textContent='Recorded test example · '+example.elapsedSeconds+' seconds for the original analysis. No new API request was made.';
});
$('plannedReviewForm').addEventListener('submit',async event=>{
 event.preventDefault();
 const progress=$('plannedReviewStatus'),button=$('plannedReviewBtn'),result=$('plannedReviewResult');
 if(loadBtn.disabled){progress.textContent='Wait for the current analysis to finish.';return;}
 result.hidden=true;
 let payload;try{payload=buildPlannedSegmentRequest(urlInput.value,$('plannedDuration').value);}catch(error){progress.textContent=error.message;return;}
 loadBtn.disabled=true;button.disabled=true;progress.textContent='Sending the planned visual sections to Gemini…';
 try{
  const data=await runYouTubeJob(payload,message=>{progress.textContent=message;});
  const view=segmentReviewViewModel(payload,data);
  renderPlannedReview(view,payload);result.hidden=false;
  progress.textContent='Review ready. Compare the requested sections with the original video.';
 }catch(error){progress.textContent=error.message||'Timeline review failed. No automatic resubmission was made.';}
 finally{loadBtn.disabled=false;button.disabled=false;}
});
loadBtn.addEventListener('click',loadVideo);urlInput.addEventListener('keydown',e=>{if(e.key==='Enter')loadVideo();});$('analyzeBtn').addEventListener('click',analyze);$('closeLightbox').addEventListener('click',()=>{$('lightbox').hidden=true;});$('lightbox').addEventListener('click',e=>{if(e.target===$('lightbox'))$('lightbox').hidden=true;});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{}));
