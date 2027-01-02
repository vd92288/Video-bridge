import {canonicalPublisherPage,canonicalNasaPage,canonicalNasaLibraryPage,reviewedUsgsArchivePart} from './usgs-link.js?v=1.5.102';
import {readVerifiedCopy} from './verified-copy.js?v=1.5.102';
export {readVerifiedCopy,validateCopyHeaders} from './verified-copy.js?v=1.5.102';
export function verifiedDownloadLink(page,metadata){
 const canonical=canonicalPublisherPage(page);
 if(!canonical||!Number.isSafeInteger(metadata?.size)||metadata.size<24||metadata.size>150_000_000||!(/^[a-f0-9]{64}$/).test(metadata.version||''))throw Error('Invalid publisher download verification.');
 if(metadata.variant&&(!canonicalNasaPage(canonical)||!(/^[a-f0-9]{64}$/).test(metadata.variant)))throw Error('Invalid publisher rendition verification.');
 return (canonicalNasaPage(canonical)?'/api/publisher-download?':'/api/usgs-download?')+new URLSearchParams({source:canonical,version:metadata.version,...(metadata.variant?{variant:metadata.variant}:{})});
}
export function publisherPlaybackStatus(width,height,duration,state){
 const messages={ready:'Press Play to watch.',playing:'Playing.',paused:'Paused. Press Play to resume.',ended:'Finished. Replay or seek to watch again.',buffering:'Buffering…'};
 return width+'×'+height+' · '+duration.toFixed(2)+'s · verified publisher file. '+(messages[state]||messages.ready);
}
export function verifiedPlaybackLink(metadata){
 if(!/^[A-Za-z0-9_-]{32}$/.test(metadata?.playToken||''))return null;
 return (metadata.provider==='NASA'?'/api/publisher-play?':'/api/usgs-play?')+new URLSearchParams({token:metadata.playToken});
}
// Explicit Watch is the gesture that requests playback; no metadata or page
// event may start it. A late play() rejection must not alter a newer source.
export async function togglePublisherPlayback(video,url,isCurrent,onLoad,onFailure){
 if(!url||!isCurrent())return;
 try{
  if(!video.getAttribute('src')){
   video.src=url;onLoad();
  }else if(!video.paused){video.pause();return;}
  await video.play();
 }catch(e){if(isCurrent())onFailure();}
}
if(typeof document!=='undefined'&&document.getElementById('publisherLoad')){
 const $=id=>document.getElementById(id),load=$('publisherLoad'),cancel=$('publisherCancel'),status=$('publisherStatus'),wrap=$('publisherWrap'),video=$('publisherVideo'),save=$('publisherSave'),details=$('publisherDetails'),link=$('publisherLink');
 const values=new URLSearchParams(location.search).getAll('source'),page=values.length===1?canonicalPublisherPage(values[0]):null;
 const library=!!canonicalNasaLibraryPage(page),nasa=!!canonicalNasaPage(page),prefix=nasa?'/api/publisher-':'/api/usgs-';
 const inspect=$('publisherInspect'),stream=$('publisherStream'),streamSave=$('publisherStreamSave'),streamDetails=$('publisherStreamDetails');
 const streamWatch=$('publisherStreamWatch'),streamVideo=$('publisherStreamVideo'),streamStatus=$('publisherStreamStatus');
 const choiceBox=$('publisherChoiceBox'),choice=$('publisherChoice');
 const watchLabel=library?'Watch selected publisher file':'Watch original',playLabel=library?'Play selected publisher file':'Play original',pauseLabel=library?'Pause selected publisher file':'Pause original';
 const requestParams=()=>new URLSearchParams({source:page,...(nasa&&choice.value?{variant:choice.value}:{})});
 let gen=0,gesture=0,ctrl=null,objectUrl=null,verified=null,playUrl=null;
 const show=(s,cl='')=>{status.textContent=s;status.className='status '+cl;};
 function reset(){gen++;ctrl?.abort();ctrl=null;verified=null;save.hidden=true;save.removeAttribute('href');save.removeAttribute('download');details.hidden=true;details.textContent='';wrap.hidden=true;video.pause();video.removeAttribute('src');video.load();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;load.disabled=!page;inspect.disabled=!page;stream.hidden=true;streamSave.removeAttribute('href');streamDetails.textContent='';playUrl=null;streamWatch.hidden=true;streamWatch.disabled=false;streamWatch.textContent=watchLabel;streamVideo.pause();streamVideo.removeAttribute('src');streamVideo.load();streamVideo.hidden=true;streamStatus.textContent='';cancel.hidden=true;choice.disabled=false;}
 if(nasa)$('nasaUsage').hidden=false;
 if(reviewedUsgsArchivePart(page))load.hidden=true;
 if(library){
  load.hidden=true;
  $('publisherStreamSave').textContent='Save exact selected publisher file';
  streamWatch.textContent='Watch selected publisher file';
  $('publisherInspect').textContent='Verify selected publisher file (up to 150 MB)';
 }
 $('publisherRefreshChoices').addEventListener('click',()=>{reset();choiceBox.hidden=true;choice.replaceChildren(new Option('Choose a publisher version',''));show('Ready to check the publisher versions again.');});
 choice.addEventListener('change',()=>{reset();show(choice.value?'Selected publisher rendition. Verify before watching or saving.':'Choose a publisher version before verifying.');});
 if(page){link.href=page;link.textContent=page;load.disabled=false;inspect.disabled=false;show('Ready. No publisher request made.');}else show('Enter a qualifying public USGS or NASA video page from Video Bridge.','error');
 cancel.addEventListener('click',()=>{reset();show('Cancelled. No download created.');});
 $('publisherStreamClose').addEventListener('click',()=>{reset();show('Publisher file closed.');});
 streamWatch.addEventListener('click',()=>{
  const token=gen,url=playUrl,attempt=++gesture;
  return togglePublisherPlayback(streamVideo,url,()=>token===gen&&attempt===gesture&&url===playUrl&&!streamWatch.disabled,()=>{
   streamVideo.hidden=false;streamStatus.textContent='Loading verified publisher file…';
  },()=>{
   streamWatch.textContent=playLabel;
   streamStatus.textContent='Playback did not start. Press '+playLabel+' or use the video controls. The verified Save file link remains available.';
  });
 });
 streamVideo.addEventListener('play',()=>{if(playUrl&&streamVideo.getAttribute('src')===playUrl)streamWatch.textContent=pauseLabel;});

 function updatePlaybackStatus(state){
  if(!playUrl||streamVideo.currentSrc!==new URL(playUrl,location.href).href||!Number.isFinite(streamVideo.duration)||streamVideo.duration<=0||!streamVideo.videoWidth||!streamVideo.videoHeight)return;
  if(state==='playing')streamWatch.textContent=pauseLabel;
  else if(state==='paused'||state==='ended'||(state==='ready'&&streamVideo.paused))streamWatch.textContent=playLabel;
  streamStatus.textContent=publisherPlaybackStatus(streamVideo.videoWidth,streamVideo.videoHeight,streamVideo.duration,state);
 }
 for(const [event,state] of [['playing','playing'],['pause','paused'],['ended','ended'],['waiting','buffering']]){
  streamVideo.addEventListener(event,()=>updatePlaybackStatus(streamVideo.ended?'ended':state));
 }
 streamVideo.addEventListener('loadedmetadata',()=>{
  if(!playUrl||streamVideo.currentSrc!==new URL(playUrl,location.href).href)return;
  if(!Number.isFinite(streamVideo.duration)||streamVideo.duration<=0||!streamVideo.videoWidth||!streamVideo.videoHeight){streamWatch.disabled=true;streamStatus.textContent='Playback metadata unavailable. The verified Save file link is still available.';streamVideo.pause();return;}
  updatePlaybackStatus(streamVideo.paused?'ready':'buffering');
 });
 streamVideo.addEventListener('error',()=>{if(playUrl&&streamVideo.getAttribute('src')){streamStatus.textContent='Playback unavailable or session expired. Verify again to retry; the separate Save file link remains available.';streamWatch.disabled=true;streamWatch.textContent=watchLabel;}});

 inspect.addEventListener('click',async()=>{
  if(!page)return;if(!choiceBox.hidden&&!choice.value){show('Choose a publisher version first.','error');return;}reset();const token=gen,abort=new AbortController();ctrl=abort;load.disabled=true;inspect.disabled=true;choice.disabled=true;cancel.hidden=false;show('Checking publisher rights, silent track and source length…');const timer=setTimeout(()=>abort.abort(),85000);
  try{
   const r=await fetch(prefix+'inspect?'+requestParams(),{signal:abort.signal,cache:'no-store'});
   const m=await r.json();if(!r.ok)throw Error(m.error||'Publisher verification failed.');
   if(token!==gen||abort.signal.aborted)return;
   if(Array.isArray(m.choices)){
    if(!nasa||(library?m.choices.length!==1:m.choices.length<2||m.choices.length>8)||m.choices.some(v=>!(/^[a-f0-9]{64}$/).test(v.id||'')||(library?v.label!=='1920 × 1080, 30 FPS (NASA Large rendition; not master)':!(/^\d{2,4} × \d{2,4}, \d{1,3}(?:\.\d{1,3})? FPS$/i).test(v.label||''))))throw Error('Invalid publisher choices.');
    choice.replaceChildren(new Option('Choose a publisher version',''),...m.choices.map(v=>new Option(v.label,v.id)));
    choiceBox.hidden=false;show(canonicalNasaLibraryPage(page)?'Choose the verified Large publisher rendition, not the original master; then press Verify again. No video data fetched.':'Choose the exact publisher resolution, then press Verify again. No video data fetched.');return;
   }
   if(choice.value&&m.variant!==choice.value)throw Error('Publisher rendition verification mismatch.');
   const href=verifiedDownloadLink(page,m);
   streamSave.href=href;playUrl=verifiedPlaybackLink(m);streamWatch.hidden=!playUrl;streamDetails.textContent=(nasa?'Credit: '+m.credit+' · ':'')+(m.quality?m.quality+' · ':'')+m.size.toLocaleString('en-US')+' bytes · verified silent source · unchanged MP4 download';stream.hidden=false;
   show(library?(playUrl?'Selected publisher file checked. Watch or save it unchanged.':'Selected publisher file checked. Playback busy; save it unchanged.'):(playUrl?'Source checked. Watch or save the unchanged original.':'Source checked. Playback busy; save the unchanged original.'),'good');
  }catch(e){if(token===gen){const message=abort.signal.aborted?'Verification cancelled or timed out.':e.message;reset();show(message,'error');}}
  finally{clearTimeout(timer);if(token===gen){ctrl=null;load.disabled=false;inspect.disabled=false;choice.disabled=false;cancel.hidden=true;}}
 });
 $('publisherClose').addEventListener('click',()=>{reset();show('Publisher file closed.');});
 video.addEventListener('loadedmetadata',()=>{
  if(!objectUrl||!verified||video.currentSrc!==objectUrl)return;
  if(video.videoWidth!==verified.width||video.videoHeight!==verified.height||!Number.isFinite(video.duration)||Math.abs(video.duration-verified.duration)>.5){reset();show('Playback metadata differs from the verified original. No download created.','error');return;}
  save.href=objectUrl;save.download=(nasa?'NASA':'USGS')+'-'+page.replace(/\/$/,'').split('/').at(-1)+(verified.quality?'-'+verified.quality.split(',')[0].replace(' × ','x'):'')+'-exact-original.mp4';save.hidden=false;
  details.textContent=(verified.credit?'Credit: '+verified.credit+' · ':'')+(verified.quality?verified.quality+' · ':'')+verified.size.toLocaleString('en-US')+' bytes · SHA-256 transfer verified · one video track, no audio · '+verified.width+'×'+verified.height+' · '+verified.duration.toFixed(2)+'s · '+verified.sha;details.hidden=false;
  show('Original ready. Watch or save the unchanged file.','good');
 });
 video.addEventListener('error',()=>{if(objectUrl){reset();show('This browser could not open the verified original. No download created.','error');}});
 load.addEventListener('click',async()=>{
  if(!page)return;if(!choiceBox.hidden&&!choice.value){show('Choose a publisher version first.','error');return;}reset();const token=gen,abort=new AbortController();ctrl=abort;load.disabled=true;inspect.disabled=true;choice.disabled=true;cancel.hidden=false;show('Checking publisher rights, silent track and exact source bytes…');let input,timer;
  try{
   timer=setTimeout(()=>abort.abort(),85000);const r=await fetch(prefix+'original?'+requestParams(),{signal:abort.signal,cache:'no-store'});
   if(!r.ok){let m='Publisher copy could not be verified.';try{m=(await r.json()).error||m;}catch{}throw Error(m);}
   const [{bytes,sha},lib]=await Promise.all([readVerifiedCopy(r),import('/mediabunny-1.66.8.js')]);if(token!==gen||abort.signal.aborted)return;
   input=new lib.Input({source:new lib.BufferSource(bytes),formats:[lib.MP4]});const tracks=await input.getVideoTracks(),audio=await input.getAudioTracks();
   if(tracks.length!==1||audio.length!==0||!await tracks[0].canDecode())throw Error('Only one browser-decodable video-only track is supported.');
   const width=await tracks[0].getDisplayWidth(),height=await tracks[0].getDisplayHeight(),duration=await input.computeDuration();
   if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||!Number.isFinite(duration)||duration<=0)throw Error('Unknown original dimensions or duration.');
   if(token!==gen||abort.signal.aborted)return;
   objectUrl=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));verified={size:bytes.length,sha,width,height,duration,credit:nasa?r.headers.get('x-video-credit'):null,quality:choice.value?choice.selectedOptions[0]?.textContent:null};video.src=objectUrl;wrap.hidden=false;show('Verified original transferred. Checking playback metadata…');
  }catch(e){if(token===gen){const m=abort.signal.aborted?'Copy cancelled or timed out.':e.message;reset();show(m,'error');}}
  finally{clearTimeout(timer);input?.dispose();if(token===gen){ctrl=null;load.disabled=false;inspect.disabled=false;choice.disabled=false;cancel.hidden=true;}}
 });
 addEventListener('pagehide',reset);
}
