// Two independently verified video-only publisher sources. No social embed extraction.
export const SOURCE='https://assets.science.nasa.gov/content/dam/science/missions/hubble/releases/2020/10/STScI-01EVS1ECHP2BTC1EMVJQ12QXHE.mp4';
export const MAX_BYTES=5_000_000;
export const FIXTURES=Object.freeze({
 nasa:Object.freeze({id:'nasa',url:SOURCE,reference:'https://science.nasa.gov/asset/hubble/time-lapse-of-fading-supernova-in-ngc-2525/',title:'NASA Hubble time-lapse',duration:12.178833,frames:365,bitrate:1_650_000}),
 boat:Object.freeze({id:'boat',url:'https://usgs-ocapsv2-public-input-media.s3.us-west-2.amazonaws.com/assets/palladium/production/s3fs-public/media/video/boat_near_sacramento.mp4',reference:'https://www.usgs.gov/media/videos/boat-near-sacramento',title:'USGS boat near Sacramento',duration:18.4,frames:552,bitrate:1_400_000})
});
export function pickFixture(id){return Object.hasOwn(FIXTURES,id)?FIXTURES[id]:null;}
export function chooseMime(supported){
 return ['video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(x=>supported(x))||'';
}
export function outputName(type,id='nasa'){
 const suffix=pickFixture(id)?.id==='boat'?'USGS-boat':'NASA';
 return 'VideoBridge-rebuilt-'+suffix+(type.startsWith('video/mp4')?'.mp4':'.webm');
}
export function validateSource(video,fixture=FIXTURES.nasa){
 if(!Number.isFinite(video.duration)||Math.abs(video.duration-fixture.duration)>.5||video.videoWidth!==1280||video.videoHeight!==720)throw Error('Unexpected test-source metadata. No export created.');
}
export function validateOutput(bytes,frames,fixture=null){
 if(!Number.isInteger(bytes)||bytes<=0||bytes>MAX_BYTES)throw Error('The rebuilt video was empty or exceeded 5 MB. No export created.');
 if(!Number.isInteger(frames)||frames<(fixture?Math.ceil(fixture.frames*.75):60))throw Error('Too few presented video frames were captured. No export created.');
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),start=$('rebuildBtn'),cancel=$('cancelBtn'),status=$('rebuildStatus'),source=$('sourceVideo'),canvas=$('frameCanvas'),preview=$('rebuiltVideo'),download=$('downloadRebuilt'),stats=$('rebuildStats');
 let stopCurrent=null,outputUrl=null;
 const select=$('rebuildSource'),query=new URLSearchParams(location.search).getAll('source');
 if(query.length===1&&pickFixture(query[0]))select.value=query[0];
 function showSource(){const f=pickFixture(select.value);if(!f)return;$('sourceReference').href=f.reference;$('sourceReference').textContent=f.title;$('sourceDescription').textContent=' · 720p · '+f.duration.toFixed(1)+' seconds · silent';}
 showSource();select.addEventListener('change',()=>{showSource();clearOutput();$('sourceWrap').hidden=true;show('Ready. Press Rebuild to start.');});
 const show=(message,cls='')=>{status.textContent=message;status.className='status '+cls;};
 function clearOutput(){if(outputUrl){URL.revokeObjectURL(outputUrl);outputUrl=null;}preview.pause();preview.removeAttribute('src');download.removeAttribute('href');$('rebuiltWrap').hidden=true;}
 cancel.addEventListener('click',()=>stopCurrent?.('Rebuild cancelled.'));
 start.addEventListener('click',async()=>{
  if(start.disabled)return;
  const fixture=pickFixture(select.value);if(!fixture){show('Select a supported test source.','error');return;}
  clearOutput();
  if(typeof MediaRecorder==='undefined'||typeof canvas.captureStream!=='function'||typeof source.requestVideoFrameCallback!=='function'){
   show('This browser does not support the frame reconstruction prototype. Try current Chrome.','error');return;
  }
  const mime=chooseMime(x=>MediaRecorder.isTypeSupported(x));
  if(!mime){show('No supported recording format on this device.','error');return;}
  start.disabled=true;select.disabled=true;cancel.hidden=false;$('sourceWrap').hidden=false;
  let recorder,stream,callback,timer,aborted=false,frames=0,lastTime=-1,chunks=[],rejectRun;
  const ctx=canvas.getContext('2d',{alpha:false});
  function stop(reason){if(aborted)return;aborted=true;source.pause();if(callback!==undefined)source.cancelVideoFrameCallback(callback);if(recorder?.state==='recording')recorder.stop();rejectRun?.(Error(reason));}
  stopCurrent=stop;
  const visibility=()=>{if(document.hidden)stop('Keep the tab visible during reconstruction. Please try again.');};
  document.addEventListener('visibilitychange',visibility);
  try{
   show('Loading the authorized source…');
   await new Promise((resolve,reject)=>{
    rejectRun=reject;source.onloadeddata=()=>resolve();source.onerror=()=>reject(Error('Could not load the source video.'));
    timer=setTimeout(()=>reject(Error('Source load timed out.')),20000);
    source.src='/api/video?'+new URLSearchParams({url:fixture.url});source.load();
   });clearTimeout(timer);rejectRun=null;source.onloadeddata=null;source.onerror=null;
   if(aborted)throw Error('Rebuild cancelled.');
   validateSource(source,fixture);canvas.width=1280;canvas.height=720;if(!ctx)throw Error('Canvas unavailable.');
   ctx.drawImage(source,0,0,1280,720);
   stream=canvas.captureStream(30);
   if(stream.getAudioTracks().length||stream.getVideoTracks().length!==1)throw Error('Expected one canvas video track and no audio.');
   recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:fixture.bitrate});
   const result=await new Promise((resolve,reject)=>{
    rejectRun=reject;
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);if(chunks.reduce((n,c)=>n+c.size,0)>MAX_BYTES)stop('Rebuilt output exceeded the 5 MB limit.');};
    recorder.onerror=()=>stop('Recording failed.');
    recorder.onstop=()=>{if(!aborted)resolve(new Blob(chunks,{type:recorder.mimeType||mime}));};
    source.onerror=()=>stop('Source stopped decoding.');
    source.onended=()=>{if(!aborted&&recorder.state==='recording')recorder.stop();};
    timer=setTimeout(()=>stop('Reconstruction timed out.'),35000);
    const onFrame=(_now,m)=>{
     if(aborted)return;
     if(m.mediaTime>lastTime){ctx.drawImage(source,0,0,1280,720);frames++;lastTime=m.mediaTime;show('Rebuilding frame '+frames+' · '+source.currentTime.toFixed(1)+' / '+source.duration.toFixed(1)+' seconds');}
     callback=source.requestVideoFrameCallback(onFrame);
    };
    show('Rebuilding decoded frames…');recorder.start(1000);callback=source.requestVideoFrameCallback(onFrame);
    source.play().catch(()=>stop('Playback did not start. Try again in an active tab.'));
   });
   validateOutput(result.size,frames,fixture);
   outputUrl=URL.createObjectURL(result);preview.src=outputUrl;download.href=outputUrl;download.download=outputName(result.type,fixture.id);
   stats.textContent=frames+' distinct presentation callbacks captured · 1280×720 · '+(result.size/1e6).toFixed(2)+' MB · silent canvas recording. Exact original frame count and output timing are not guaranteed.';
   $('rebuiltWrap').hidden=false;show('Rebuilt video ready. Preview or download below.','good');
  }catch(e){if(!aborted)show(e.message||'Reconstruction failed.','error');else show(e.message||'Rebuild cancelled.','error');clearOutput();}
  finally{clearTimeout(timer);source.pause();if(callback!==undefined)source.cancelVideoFrameCallback(callback);source.onloadeddata=null;source.onerror=null;source.onended=null;if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());document.removeEventListener('visibilitychange',visibility);stopCurrent=null;start.disabled=false;select.disabled=false;cancel.hidden=true;}
 });
 addEventListener('pagehide',()=>{stopCurrent?.('Page closed.');if(outputUrl)URL.revokeObjectURL(outputUrl);});
}
