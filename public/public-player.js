import {canonicalPublisherPage,canonicalNasaPage} from './usgs-link.js?v=1.5.97';
import {approvedOriginalDestination} from './frame-core.js?v=1.5.97';
import {parsePublicEmbed,parsePlayerInput,inspectPublicPlayerPrefill,defaultPlayerLayout,playerSharePath,describeEmbedReady} from './public-embed.js?v=1.5.97';
import {initialTikTokPlayback,acceptTikTokMessage,updateTikTokPlayback,describeTikTokPlayback} from './tiktok-playback.js?v=1.5.97';
import {rebuildLinkPath} from './rebuild-entry.js?v=1.5.97';
const $=id=>document.getElementById(id);
const host=$('publicFrameHost'),form=$('publicPlayerForm'),input=$('publicVideoUrl'),load=$('publicLoadBtn'),status=$('publicPlayerStatus'),aspect=$('publicAspectBtn');
let generation=0,controller=null,tiktokFrame=null,tiktokState=initialTikTokPlayback(),currentShare='';
const copy=$('publicCopyBtn'),shareField=$('publicShareUrl'),shareStatus=$('publicShareStatus'),original=$('publicSourceLink');
const telemetry=$('publicPlaybackTelemetry'),cancel=$('publicCancelBtn'),rebuildLink=$('publicRebuildLink'),rebuildHint=$('publicRebuildHint');
let requestTimer=null,frameTimer=null;
window.addEventListener('message',event=>{
 if(!tiktokFrame||!host.contains(tiktokFrame))return;
 const message=acceptTikTokMessage(event,tiktokFrame.contentWindow);if(!message)return;
 tiktokState=updateTikTokPlayback(tiktokState,message,performance.now());
 const description=describeTikTokPlayback(tiktokState);
 if(telemetry.textContent!==description)telemetry.textContent=description;
 showProviderStatus();
});
const prefill=inspectPublicPlayerPrefill(location.search);
input.value=prefill.sourceUrl;
function replacePlayerAddress(path){try{history.replaceState(null,'',path);}catch{}}
replacePlayerAddress(input.value?playerSharePath(input.value):'/public-player.html');
if(prefill.invalid)failed('This shared link is invalid or unclear. No player was opened. Paste one full public video link.');
else if(prefill.sourceUrl)show('Link ready. Press Load public player. Nothing has been opened yet.');
else show('Paste a public video link, then press Load public player.');
function clearShare(){
 currentShare='';shareField.value='';shareStatus.textContent='';copy.disabled=true;original.removeAttribute('href');
 if(rebuildLink){rebuildLink.removeAttribute('href');rebuildLink.hidden=true;}if(rebuildHint)rebuildHint.hidden=true;
 replacePlayerAddress('/public-player.html');
}
copy.addEventListener('click',async()=>{
 const link=currentShare,token=generation;if(!link)return;
 try{
  await navigator.clipboard.writeText(link);
  if(token===generation&&link===currentShare)shareStatus.textContent='Player link copied.';
 }catch{
  if(token!==generation||link!==currentShare)return;
  shareField.focus();shareField.select();
  shareStatus.textContent='Copy the selected link manually.';
 }
});
function reset(){clearTimeout(requestTimer);requestTimer=null;clearTimeout(frameTimer);frameTimer=null;cancel.hidden=true;clearShare();tiktokFrame=null;tiktokState=initialTikTokPlayback();telemetry.hidden=true;telemetry.textContent='';generation++;controller?.abort();controller=null;host.replaceChildren();$('publicPlayerWrap').hidden=true;aspect.hidden=true;load.disabled=false;}
function show(s){status.textContent=s;}
function showProviderStatus(){
 if(!tiktokFrame||!host.contains(tiktokFrame)||tiktokState.state==='waiting')return false;
 if(tiktokState.state==='error')failed(describeTikTokPlayback(tiktokState)+' Close the player or open the original post.');
 else{status.className='status';show(describeTikTokPlayback(tiktokState));}
 return true;
}
function applyLayout(frame,layout){frame.classList.remove('landscape','portrait','widget','post');frame.classList.add(layout);aspect.hidden=layout==='widget'||layout==='post';aspect.textContent=layout==='portrait'?'Switch to wide player':'Switch to tall player';aspect.setAttribute('aria-pressed',String(layout==='portrait'));}
aspect.addEventListener('click',()=>{const frame=host.querySelector('iframe');if(frame&&!aspect.hidden)applyLayout(frame,frame.classList.contains('portrait')?'landscape':'portrait');});
input.addEventListener('input',()=>{reset();show(input.value.trim()?'Link changed. Press Load public player to check it.':'Paste a public video link, then press Load public player.');status.className='status';});
function failed(text){show(text);status.className='status error';}
$('publicCloseBtn').addEventListener('click',()=>{reset();show('Player closed. Press Load public player to try again.');status.className='status';});
cancel.addEventListener('click',()=>{if(!controller)return;reset();show('Loading cancelled. No player was opened. Press Load public player to try again.');status.className='status';});
form.addEventListener('submit',async e=>{
 e.preventDefault();reset();const token=generation;
 const approved=approvedOriginalDestination(input.value),usgs=canonicalPublisherPage(input.value);if(approved||usgs){location.assign(approved||('/publisher-original.html?'+new URLSearchParams({source:usgs})));return;}
 let requested;try{requested=parsePlayerInput(input.value);}catch(err){failed(err.message);return;}
 load.disabled=true;status.className='status';show(requested.shareLink?'Finding the video in your '+requested.provider+' share link…':'Checking your '+requested.provider+' link…');
 controller=new AbortController();cancel.hidden=false;
 requestTimer=setTimeout(()=>{if(token===generation){reset();failed('The player check took too long. No player was opened. Try again or use the full public video link.');}},30000);
 try{
  const resp=await fetch('/api/public-embed',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:requested.sourceUrl}),signal:controller.signal});
  const data=await resp.json();if(token!==generation)return;
  if(!resp.ok)throw Error(data.error||'The public embed service did not respond.');
  // Re-parse returned URL; no provider-supplied executable HTML or arbitrary src.
  const parsed=parsePublicEmbed(data.sourceUrl);
  if(parsed.provider!==requested.provider||(requested.shareLink?data.resolvedFrom!==requested.sourceUrl:parsed.id!==requested.id||parsed.sourceUrl!==requested.sourceUrl))throw Error('Player source mismatch.');
  input.value=parsed.sourceUrl;
  const frame=document.createElement('iframe');
  frame.title=parsed.provider+' public embedded player';
  frame.className='public-embed-frame';applyLayout(frame,defaultPlayerLayout(parsed));
  frame.allow='fullscreen; picture-in-picture; encrypted-media';frame.allowFullscreen=true;
  frame.referrerPolicy='strict-origin-when-cross-origin';
  if(parsed.embedUrl)frame.src=parsed.embedUrl;
  else{
   frame.sandbox='allow-scripts allow-forms allow-popups allow-presentation';
   frame.src='/public-widget.html?'+new URLSearchParams({url:parsed.sourceUrl});
  }
  frame.addEventListener('load',()=>{if(token===generation){clearTimeout(frameTimer);frameTimer=null;if(!showProviderStatus())show(describeEmbedReady(parsed.provider,data.eligibility));}},{once:true});
  original.href=parsed.sourceUrl;
  if(rebuildLink){try{rebuildLink.href=rebuildLinkPath(parsed.sourceUrl);rebuildLink.hidden=false;if(rebuildHint)rebuildHint.hidden=false;}catch{rebuildLink.removeAttribute('href');rebuildLink.hidden=true;if(rebuildHint)rebuildHint.hidden=true;}}
  const path=playerSharePath(parsed.sourceUrl);
  currentShare=new URL(path,location.origin).href;shareField.value=currentShare;copy.disabled=false;replacePlayerAddress(path);
  $('publicPlayerWrap').hidden=false;
  if(parsed.provider==='tiktok'){tiktokFrame=frame;telemetry.hidden=false;telemetry.textContent=describeTikTokPlayback(tiktokState);}
  show(requested.shareLink?'Share link found. Opening the player…':'Opening the player…');
  host.replaceChildren(frame);
  frameTimer=setTimeout(()=>{if(token===generation&&!showProviderStatus())show('The player is taking longer than expected. If you see Play, try it. Otherwise close the player or open the original post.');},20000);
 }catch(err){if(token===generation){reset();failed(err instanceof TypeError?'Could not reach the video service. Check your connection or try again.':err.message||'Could not open the public player.');}}
 finally{if(token===generation){clearTimeout(requestTimer);requestTimer=null;controller=null;cancel.hidden=true;load.disabled=false;}}
});

// Enable only after prefill, status and all event handlers are initialized.
input.disabled=false;load.disabled=false;
