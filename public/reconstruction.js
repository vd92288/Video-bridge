import {SOURCE,FIXTURES,pickFixture,validateSource,fetchBounded,inspectInput} from './frame-core.js?v=1.5.100';
export {SOURCE,FIXTURES,pickFixture,validateSource};
// Two independently verified video-only publisher sources. No social embed extraction.
// The website saves a local file, not a ChatGPT mobile upload. Keep a
// separate bounded download cap while targeting a compact encode.
export const CHAT_TARGET_BYTES=5_000_000;
export const MAX_BYTES=25_000_000;
export function exportBitrate(fixture,quality){
 if(pickFixture(fixture?.id)!==fixture||!['compact','fidelity'].includes(quality))throw Error('Invalid reconstruction quality.');
 return quality==='compact'?fixture.bitrate:fixture.id==='boat'?6_000_000:4_500_000;
}
export function compareFrameTiming(expected,time,duration,previous){
 if(!expected||!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0||time<=previous||Math.abs(time-expected.time)>.017||Math.abs(duration-expected.duration)>.017)throw Error('Rebuilt frame timing differs from the source.');
 return Math.abs(time-expected.time);
}
export function sampledLumaDifference(expected,actual){
 if(!expected||!actual||expected.length!==actual.length||!expected.length)throw Error('Missing corresponding frame samples.');
 let sum=0;for(let i=0;i<expected.length;i++)sum+=Math.abs(expected[i]-actual[i]);return sum/expected.length;
}
// Fixed three-index comparison for the two bounded sources. Preserve raw
// decoded canvas RGBA while measuring RGB only (alpha is not video detail).
export function pairedFrameIndices(fixture){
 if(pickFixture(fixture?.id)!==fixture)throw Error('Unsupported comparison source.');
 return [0,Math.floor((fixture.frames-1)/2),fixture.frames-1];
}
export function measurePairedRGB(original,rebuilt){
 if(!original||!rebuilt||!(original.data instanceof Uint8ClampedArray)||!(rebuilt.data instanceof Uint8ClampedArray)||original.width!==rebuilt.width||original.height!==rebuilt.height||!Number.isSafeInteger(original.width)||!Number.isSafeInteger(original.height)||original.width<=0||original.height<=0||original.data.length!==original.width*original.height*4||rebuilt.data.length!==original.data.length)throw Error('Decoded frame pixels do not match dimensions.');
 let total=0,changed=0,max=0;
 for(let i=0;i<original.data.length;i+=4){
  let pixelMax=0;
  for(let c=0;c<3;c++){const diff=Math.abs(original.data[i+c]-rebuilt.data[i+c]);total+=diff;pixelMax=Math.max(pixelMax,diff);}
  if(pixelMax)changed++;max=Math.max(max,pixelMax);
 }
 const pixels=original.width*original.height;
 return {mean:total/(pixels*3),changedPercent:changed/pixels*100,max};
}
export function verifyFramePairs(fixture,pairs){
 if(!(pairs instanceof Map))throw Error('Missing decoded frame comparisons.');
 const indices=pairedFrameIndices(fixture);
 if(pairs.size!==indices.length)throw Error('Missing decoded frame comparisons.');
 for(const index of indices){
  const pair=pairs.get(index);
  if(!pair||pair.index!==index||!pair.original||!pair.rebuilt||pair.original.width!==1280||pair.original.height!==720||pair.rebuilt.width!==1280||pair.rebuilt.height!==720||!Number.isFinite(pair.sourceTime)||!Number.isFinite(pair.outputTime)||Math.abs(pair.sourceTime-pair.outputTime)>.017||!pair.metrics)throw Error('Decoded frame comparison is incomplete.');
 }
 return indices.map(index=>pairs.get(index));
}
export function chooseMime(supported){
 return ['video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(x=>supported(x))||'';
}
export function outputName(type,id='nasa'){
 const suffix=pickFixture(id)?.id==='boat'?'USGS-boat':'NASA';
 return 'VideoBridge-rebuilt-'+suffix+(type.startsWith('video/mp4')?'.mp4':'.webm');
}
export function validateOutput(bytes,frames,fixture=null){
 if(!Number.isInteger(bytes)||bytes<=0)throw Error('The encoder produced an empty video. No export created.');
 if(bytes>MAX_BYTES)throw Error('The rebuilt video is '+(bytes/1e6).toFixed(2)+' MB, above the 25 MB prototype download cap. No export created.');
 if(!Number.isInteger(frames)||frames<(fixture?Math.ceil(fixture.frames*.75):60))throw Error('Too few presented video frames were captured. No export created.');
}

// Exact per-frame diagnostic. The luma data is sampled only from the same
// canvas we encode; it is not an AI-authenticity classifier.
export function measureFrame(rgba,previous=null){
 if(!rgba.length||rgba.length%4!==0)throw Error('Invalid frame pixels.');
 const size=rgba.length/4,values=new Float32Array(size);
 if(previous&&previous.length!==size)throw Error('Mismatched frame sample.');
 let sum=0,diff=0;
 for(let i=0,j=0;i<rgba.length;i+=4,j++){
  const luma=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];
  values[j]=luma;sum+=luma;if(previous)diff+=Math.abs(luma-previous[j]);
 }
 return {values,mean:sum/size,change:previous?diff/size:0};
}
export function verifyExactCounts(fixture,decoded,encoded,verified,duration){
 if(decoded!==fixture.frames||encoded!==fixture.frames||verified!==fixture.frames)
  throw Error('Frame-count verification failed ('+decoded+' decoded, '+encoded+' encoded, '+verified+' verified; expected '+fixture.frames+').');
 if(!Number.isFinite(duration)||Math.abs(duration-fixture.duration)>.06)
  throw Error('Output duration did not match the authorized source.');
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),start=$('rebuildBtn'),cancel=$('cancelBtn'),status=$('rebuildStatus'),canvas=$('frameCanvas'),preview=$('rebuiltVideo'),download=$('downloadRebuilt'),stats=$('rebuildStats'),select=$('rebuildSource'),qualitySelect=$('rebuildQuality'),original=$('originalVideo');
 let active=null,outputUrl=null,originalUrl=null,framePairs=[];
 const pairWrap=$('pairedFrameWrap'),pairSelect=$('pairedFrameSelect'),pairStatus=$('pairedFrameStatus'),pairCanvases=[$('pairedOriginalCanvas'),$('pairedRebuiltCanvas')];
 function clearPairs(){framePairs=[];pairSelect.value='0';pairStatus.textContent='';pairWrap.hidden=true;for(const c of pairCanvases)c.getContext('2d')?.clearRect(0,0,c.width,c.height);}
 function renderPair(){
  const pair=framePairs[Number(pairSelect.value)];if(!pair)return;
  pairCanvases[0].getContext('2d').putImageData(pair.original,0,0);
  pairCanvases[1].getContext('2d').putImageData(pair.rebuilt,0,0);
  const m=pair.metrics;
  pairStatus.textContent='Frame '+(pair.index+1)+' · original '+pair.sourceTime.toFixed(3)+'s, rebuilt '+pair.outputTime.toFixed(3)+'s · mean RGB difference '+m.mean.toFixed(2)+'/255 · '+m.changedPercent.toFixed(1)+'% of pixels differ in at least one RGB channel · max '+m.max+'/255.';
 }
 pairSelect.addEventListener('change',renderPair);
 const query=new URLSearchParams(location.search).getAll('source');
 if(query.length===1&&pickFixture(query[0]))select.value=query[0];
 const show=(message,cls='')=>{status.textContent=message;status.className='status '+cls;};
 function showSource(){const f=pickFixture(select.value);if(!f)return;try{history.replaceState(null,'','/reconstruction.html?'+new URLSearchParams({source:f.id}));}catch{}$('watchOriginalLink').href='/original-player.html?source='+f.id;$('sourceReference').href=f.reference;$('sourceReference').textContent=f.title;$('sourceDescription').textContent=' · 720p · '+f.duration.toFixed(1)+' seconds · silent';}
 function clearOutput(){clearPairs();stats.textContent='';$('sourceWrap').hidden=true;canvas.width=1280;canvas.height=720;for(const video of [preview,original]){video.pause();video.removeAttribute('src');video.load();}if(outputUrl){URL.revokeObjectURL(outputUrl);outputUrl=null;}if(originalUrl){URL.revokeObjectURL(originalUrl);originalUrl=null;}download.removeAttribute('href');$('rebuiltWrap').hidden=true;}
 showSource();
 select.addEventListener('change',()=>{showSource();clearOutput();$('sourceWrap').hidden=true;show('Ready. Press Rebuild to start.');});
 qualitySelect.addEventListener('change',()=>{clearOutput();$('sourceWrap').hidden=true;show('Ready. Press Rebuild to use the selected quality.');});
 $('compareFrameBtn').addEventListener('click',()=>{if(!outputUrl||!originalUrl||original.readyState===0||preview.readyState===0)return;original.pause();preview.pause();original.currentTime=Math.min(preview.currentTime,original.duration);});
 cancel.addEventListener('click',()=>active?.abort());
 start.addEventListener('click',async()=>{
  if(start.disabled)return;
  const fixture=pickFixture(select.value);if(!fixture){show('Select a supported test source.','error');return;}
  const quality=qualitySelect.value,bitrate=exportBitrate(fixture,quality);
  clearOutput();start.disabled=true;select.disabled=true;qualitySelect.disabled=true;cancel.hidden=false;$('sourceWrap').hidden=false;
  const controller=new AbortController();active=controller;
  let input,verifiedInput,output,timer,abortListener;
  let decoded=0,encoded=0,verified=0,first=null,previousTime=-Infinity,previousPixels=null,maxChange=0,meanSum=0,lastEnd=0;
  const pairIndices=new Set(pairedFrameIndices(fixture)),pairs=new Map();
  const sourceSamples=[];let outputFirst=null,previousOutputTime=-Infinity,maxTimingDelta=0,comparisonSum=0,worstComparison=0;
  const check=()=>{if(controller.signal.aborted)throw Error('Rebuild cancelled or exceeded the time limit.');};
  try{
   timer=setTimeout(()=>controller.abort(),180000);
   show('Loading frame codec and approved video…');
   const [lib,bytes]=await Promise.all([import('/mediabunny-1.66.8.js'),fetchBounded(fixture,controller.signal)]);
   check();
   const {Input,BufferSource,MP4,WEBM,VideoSampleSink,CanvasSource,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,canEncodeVideo}=lib;
   input=new Input({source:new BufferSource(bytes),formats:[MP4]});
   const track=await inspectInput(input,fixture);
   check();
   const options={width:1280,height:720,bitrate,frameRate:30,latencyMode:'quality'};
   let codec,format,mime;
   // Prefer broadly compatible H.264. Quality mode and await backpressure rather
   // than forcing a real-time deadline, which caused missed frames in v1.5.28.
   if(await canEncodeVideo('avc',options)){codec='avc';format=new Mp4OutputFormat();mime='video/mp4';}
   else if(await canEncodeVideo('vp9',options)){codec='vp9';format=new Mp4OutputFormat();mime='video/mp4';}
   else if(await canEncodeVideo('vp8',options)){codec='vp8';format=new WebMOutputFormat();mime='video/webm';}
   else throw Error('This device has no supported frame encoder.');
   check();
   canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas unavailable.');
   const analysis=document.createElement('canvas');analysis.width=32;analysis.height=18;const ac=analysis.getContext('2d',{willReadFrequently:true});if(!ac)throw Error('Frame analysis canvas unavailable.');
   const target=new BufferTarget();
   output=new Output({format,target});
   const source=new CanvasSource(canvas,{codec,bitrate,latencyMode:'quality',onEncodedPacket:()=>encoded++});
   output.addVideoTrack(source);await output.start();
   abortListener=()=>{input?.dispose();verifiedInput?.dispose();if(output?.state==='started')output.cancel().catch(()=>{});};
   controller.signal.addEventListener('abort',abortListener,{once:true});
   show('Analyzing and rebuilding every source frame…');
   for await(const sample of new VideoSampleSink(track).samples()){
    try{
     check();
     if(decoded>=fixture.frames||sample.displayWidth!==1280||sample.displayHeight!==720||!Number.isFinite(sample.timestamp)||!Number.isFinite(sample.duration)||sample.duration<=0||sample.timestamp<=previousTime)throw Error('Unexpected decoded frame or timestamp.');
     if(first===null)first=sample.timestamp;
     const time=sample.timestamp-first;
     sample.draw(ctx,0,0,1280,720);
     if(pairIndices.has(decoded))pairs.set(decoded,{index:decoded,sourceTime:time,original:ctx.getImageData(0,0,1280,720)});
     ac.drawImage(canvas,0,0,32,18);
     const m=measureFrame(ac.getImageData(0,0,32,18).data,previousPixels);previousPixels=m.values;meanSum+=m.mean;maxChange=Math.max(maxChange,m.change);
     sourceSamples.push({time,duration:sample.duration,values:m.values});
     // The CanvasSource snapshots the very canvas that was just analyzed.
     await source.add(time,sample.duration);
     decoded++;previousTime=sample.timestamp;lastEnd=time+sample.duration;
     if(decoded%10===0||decoded===fixture.frames)show('Analyzed and rebuilt '+decoded+' / '+fixture.frames+' frames');
    }finally{sample.close();}
   }
   check();
   if(decoded!==fixture.frames||Math.abs(lastEnd-fixture.duration)>.06)throw Error('Source frame coverage did not match its verified reference.');
   show('Finalizing the new video…');await output.finalize();check();
   const buf=target.buffer;if(!buf)throw Error('The encoder did not produce a file ('+encoded+' packets). No export created.');
   validateOutput(buf.byteLength,decoded,fixture);
   show('Verifying the encoded video frame by frame…');
   verifiedInput=new Input({source:new BufferSource(buf),formats:[MP4,WEBM]});
   const verifiedTrack=await inspectInput(verifiedInput,fixture);
   for await(const sample of new VideoSampleSink(verifiedTrack).samples()){
    try{check();if(verified>=fixture.frames||sample.displayWidth!==1280||sample.displayHeight!==720)throw Error('Extra or invalid output frames detected.');
     if(outputFirst===null)outputFirst=sample.timestamp;const time=sample.timestamp-outputFirst;
     maxTimingDelta=Math.max(maxTimingDelta,compareFrameTiming(sourceSamples[verified],time,sample.duration,previousOutputTime));
     sample.draw(ctx,0,0,1280,720);
     if(pairIndices.has(verified)){const pair=pairs.get(verified);if(!pair)throw Error('Missing original comparison frame.');pair.rebuilt=ctx.getImageData(0,0,1280,720);pair.outputTime=time;pair.metrics=measurePairedRGB(pair.original,pair.rebuilt);}
     ac.drawImage(canvas,0,0,32,18);
     const diff=sampledLumaDifference(sourceSamples[verified].values,measureFrame(ac.getImageData(0,0,32,18).data).values);comparisonSum+=diff;worstComparison=Math.max(worstComparison,diff);
     verified++;previousOutputTime=time;
    }finally{sample.close();}
   }
   const duration=await verifiedInput.computeDuration();
   verifyExactCounts(fixture,decoded,encoded,verified,duration);const verifiedPairs=verifyFramePairs(fixture,pairs);check();
   const result=new Blob([buf],{type:mime});
   originalUrl=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));original.src=originalUrl;
   outputUrl=URL.createObjectURL(result);preview.src=outputUrl;download.href=outputUrl;download.download=outputName(mime,fixture.id);
   stats.textContent=decoded+' source frames analyzed · '+verified+' output frames independently decoded · 1280×720 · '+duration.toFixed(2)+'s · '+(result.size/1e6).toFixed(2)+' MB · '+codec.toUpperCase()+' · silent · '+(quality==='fidelity'?'higher fidelity':'compact')+'. Maximum frame timing difference '+(maxTimingDelta*1000).toFixed(2)+' ms. Sampled brightness difference (32×18 pixels per frame, 0=identical): mean '+(comparisonSum/verified).toFixed(2)+'/255, worst frame '+worstComparison.toFixed(2)+'/255. Not a full-pixel fidelity score. Mean luma '+(meanSum/decoded).toFixed(1)+'/255; maximum frame-to-frame luma change '+maxChange.toFixed(1)+'/255 (basic visual metric, not AI detection).'+(result.size>CHAT_TARGET_BYTES?' The file can be downloaded normally; it exceeds the 5 MB mobile-chat upload target.':'');
   framePairs=verifiedPairs;pairSelect.value='0';renderPair();pairWrap.hidden=false;
   $('sourceWrap').hidden=true;$('rebuiltWrap').hidden=false;show('Rebuilt video verified. Preview or download below.','good');
  }catch(e){show(controller.signal.aborted?'Rebuild cancelled or timed out.':(e.message||'Reconstruction failed.'),'error');clearOutput();}
  finally{
   clearTimeout(timer);if(abortListener)controller.signal.removeEventListener('abort',abortListener);
   input?.dispose();verifiedInput?.dispose();if(output?.state==='started')await output.cancel().catch(()=>{});
   active=null;start.disabled=false;select.disabled=false;qualitySelect.disabled=false;cancel.hidden=true;
  }
 });
 addEventListener('pagehide',()=>{active?.abort();clearOutput();$('sourceWrap').hidden=true;show('Ready. Press Rebuild to start.');});
}
