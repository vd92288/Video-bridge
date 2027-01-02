import {pickFixture,pickOriginal,fetchOriginalBounded,inspectInput,validateSource} from './frame-core.js?v=1.5.101';

// A seek or an initial decoded frame does not count as playback. Require
// consecutive native presented-frame and media-time increases while playing.
export function countPresentedAdvance(previous,next){
 if(!previous||!next||!Number.isFinite(previous.time)||!Number.isFinite(next.time)||!Number.isSafeInteger(previous.frames)||!Number.isSafeInteger(next.frames)||!Number.isFinite(previous.wall)||!Number.isFinite(next.wall))return 0;
 const delta=next.time-previous.time,elapsed=(next.wall-previous.wall)/1000,frames=next.frames-previous.frames;
 if(elapsed<=0||delta<=0||frames<=0||delta>elapsed*2+.15||delta>1.5)return 0;
 return frames;
}
// Only the already-verified playback object can be saved. These helpers do
// not fetch or encode anything, and reset removes the old link and identity.
export function clearOriginalDownload(link,details){
 link.hidden=true;link.removeAttribute('href');link.removeAttribute('download');
 details.hidden=true;details.textContent='';
}
export function showOriginalDownload(link,details,verified,video,fixture){
 clearOriginalDownload(link,details);
 if(!verified||pickOriginal(fixture?.id)!==fixture||verified.fixture!==fixture||!Number.isSafeInteger(verified.bytes)||verified.bytes!==fixture.bytes||verified.bytes>15_000_000||typeof verified.url!=='string'||!verified.url.startsWith('blob:')||video.currentSrc!==verified.url)throw Error('Original file is not ready to save.');
 validateSource(video,fixture);
 link.href=verified.url;
 link.download='video-bridge-'+fixture.id+'-exact-original.mp4';
 details.textContent=verified.bytes.toLocaleString('en-US')+' bytes · SHA-256 verified · one silent video track · no AI or encoding. SHA-256: '+fixture.sha256;
 details.hidden=false;link.hidden=false;
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id),video=$('originalPlayer'),select=$('originalSource'),status=$('originalStatus'),progress=$('originalProgress'),load=$('originalLoadBtn'),cancel=$('originalCancelBtn'),play=$('originalPlayBtn'),download=$('originalDownload'),downloadDetails=$('originalDownloadDetails');
 let controller=null,objectUrl=null,verifiedOriginal=null,callback=null,generation=0,previous=null,count=0,advance=0,lastShown=-1;
 const vals=new URLSearchParams(location.search).getAll('source');if(vals.length===1&&pickOriginal(vals[0]))select.value=vals[0];
 function show(text,style=''){status.textContent=text;status.className='status '+style;}
 function describe(){const f=pickOriginal(select.value);try{history.replaceState(null,'','/original-player.html?'+new URLSearchParams({source:f.id}));}catch{}$('originalReference').href=f.reference;$('originalReference').textContent=f.title;$('originalCredit').textContent=f.credit;$('originalRebuildLink').hidden=!pickFixture(f.id);$('originalRebuildLink').href='/reconstruction.html?source='+f.id;$('copyOnlyNotice').hidden=!!pickFixture(f.id);}
 function stopCallback(){if(callback!==null&&typeof video.cancelVideoFrameCallback==='function')video.cancelVideoFrameCallback(callback);callback=null;previous=null;}
 function reset(){
  generation++;controller?.abort();controller=null;stopCallback();clearOriginalDownload(download,downloadDetails);verifiedOriginal=null;const old=objectUrl;objectUrl=null;video.pause();video.removeAttribute('src');video.load();if(old)URL.revokeObjectURL(old);
  count=0;advance=0;lastShown=-1;$('originalWrap').hidden=true;play.disabled=true;play.textContent='Play original';load.disabled=false;cancel.hidden=true;progress.textContent='No playback observed.';
 }
 function render(force=false){
  if(!objectUrl)return;
  const t=video.currentTime;
  if(!force&&Math.floor(t)===lastShown)return;lastShown=Math.floor(t);
  progress.textContent=count>0?'Local playback observed: '+count+' advancing presented frames · '+advance.toFixed(2)+' seconds of advancing media time · position '+t.toFixed(2)+'s.':'No advancing presented frames observed yet · position '+t.toFixed(2)+'s.';
  if(typeof video.requestVideoFrameCallback!=='function')progress.textContent='Native frame evidence is unavailable in this browser · position '+t.toFixed(2)+'s (time only).';
 }
 function monitor(){
  if(!objectUrl||typeof video.requestVideoFrameCallback!=='function'||callback!==null)return;
  const token=generation;
  const onFrame=(wall,metadata)=>{
   callback=null;if(token!==generation||!objectUrl||video.paused||video.seeking||video.ended){previous=null;return;}
   const current={wall,time:metadata.mediaTime,frames:metadata.presentedFrames},step=countPresentedAdvance(previous,current);
   if(step>0){count+=step;advance+=current.time-previous.time;}previous=current;render();callback=video.requestVideoFrameCallback(onFrame);
  };
  callback=video.requestVideoFrameCallback(onFrame);
 }
 video.addEventListener('loadedmetadata',()=>{if(!objectUrl)return;try{showOriginalDownload(download,downloadDetails,verifiedOriginal,video,pickOriginal(select.value));show('Exact publisher file verified. Play or save the unchanged original.','good');play.disabled=false;}catch(e){reset();show(e.message,'error');}});
 video.addEventListener('playing',()=>{if(!objectUrl)return;play.textContent='Pause original';monitor();});
 for(const event of ['pause','ended','waiting','seeking'])video.addEventListener(event,()=>{if(!objectUrl)return;stopCallback();if(event==='pause'||event==='ended')play.textContent='Play original';render(true);});
 video.addEventListener('seeked',()=>{if(!objectUrl)return;render(true);if(!video.paused)monitor();});
 video.addEventListener('timeupdate',()=>render());
 video.addEventListener('error',()=>{if(objectUrl){reset();show('The browser could not play the verified file.','error');}});
 play.addEventListener('click',async()=>{if(!objectUrl||play.disabled)return;if(!video.paused){video.pause();return;}try{await video.play();}catch(e){show('Playback did not start. Use the video controls to try again.','error');}});
 select.addEventListener('change',()=>{reset();describe();show('Source changed. Load the new verified original.');});
 cancel.addEventListener('click',()=>{reset();show('Loading cancelled.');});$('originalCloseBtn').addEventListener('click',()=>{reset();show('Original closed.');});
 load.addEventListener('click',async()=>{
  reset();const token=generation,fixture=pickOriginal(select.value);if(!fixture)return;
  const abort=new AbortController();controller=abort;load.disabled=true;cancel.hidden=false;show('Fetching and verifying the publisher file…');
  let input,timer;
  try{
   timer=setTimeout(()=>abort.abort(),60000);
   const [lib,bytes]=await Promise.all([import('/mediabunny-1.66.8.js'),fetchOriginalBounded(fixture,abort.signal)]);
   if(token!==generation||abort.signal.aborted)return;
   input=new lib.Input({source:new lib.BufferSource(bytes),formats:[lib.MP4]});await inspectInput(input,fixture);
   if(token!==generation||abort.signal.aborted)return;
   objectUrl=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));verifiedOriginal={fixture,bytes:bytes.byteLength,url:objectUrl};video.src=objectUrl;$('originalWrap').hidden=false;show('File integrity and silent track verified. Waiting for player metadata…');
  }catch(e){if(token===generation){const message=abort.signal.aborted?'Loading timed out.':(e.message||'Could not load the verified source.');reset();show(message,'error');}}
  finally{clearTimeout(timer);input?.dispose();if(token===generation){controller=null;load.disabled=false;cancel.hidden=true;if(abort.signal.aborted&&!objectUrl)show('Loading timed out.','error');}}
 });describe();addEventListener('pagehide',reset);
}
