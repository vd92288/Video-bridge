import {approvedOriginalDestination} from './frame-core.js?v=1.5.50';
import {parsePublicEmbed,parsePlayerInput,inspectPublicPlayerPrefill,defaultPlayerLayout,playerSharePath} from './public-embed.js?v=1.5.50';
import {initialTikTokPlayback,acceptTikTokMessage,updateTikTokPlayback,describeTikTokPlayback} from './tiktok-playback.js?v=1.5.50';
const $=id=>document.getElementById(id);
const host=$('publicFrameHost'),form=$('publicPlayerForm'),input=$('publicVideoUrl'),load=$('publicLoadBtn'),status=$('publicPlayerStatus'),aspect=$('publicAspectBtn');
let generation=0,controller=null,tiktokFrame=null,tiktokState=initialTikTokPlayback(),currentShare='';
const copy=$('publicCopyBtn'),shareField=$('publicShareUrl'),shareStatus=$('publicShareStatus'),original=$('publicSourceLink');
const telemetry=$('publicPlaybackTelemetry'),cancel=$('publicCancelBtn');
let requestTimer=null,frameTimer=null;
window.addEventListener('message',event=>{
 if(!tiktokFrame||!host.contains(tiktokFrame))return;
 const message=acceptTikTokMessage(event,tiktokFrame.contentWindow);if(!message)return;
 tiktokState=updateTikTokPlayback(tiktokState,message,performance.now());
 const description=describeTikTokPlayback(tiktokState);
 if(telemetry.textContent!==description)telemetry.textContent=description;
});
const prefill=inspectPublicPlayerPrefill(location.search);
input.value=prefill.sourceUrl;
function replacePlayerAddress(path){try{history.replaceState(null,'',path);}catch{}}
replacePlayerAddress(input.value?playerSharePath(input.value):'/public-player.html');
if(prefill.invalid)failed('This shared link is invalid or unclear. No player was opened. Paste one full public video link.');
function clearShare(){
 currentShare='';shareField.value='';shareStatus.textContent='';copy.disabled=true;original.removeAttribute('href');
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
function applyLayout(frame,layout){frame.classList.remove('landscape','portrait','widget','post');frame.classList.add(layout);aspect.hidden=layout==='widget'||layout==='post';aspect.textContent=layout==='portrait'?'Switch to wide player':'Switch to tall player';aspect.setAttribute('aria-pressed',String(layout==='portrait'));}
aspect.addEventListener('click',()=>{const frame=host.querySelector('iframe');if(frame&&!aspect.hidden)applyLayout(frame,frame.classList.contains('portrait')?'landscape':'portrait');});
input.addEventListener('input',()=>{reset();show('Link changed. Load the new public player.');status.className='status';});
function failed(text){show(text);status.className='status error';}
$('publicCloseBtn').addEventListener('click',()=>{reset();show('Player closed.');status.className='status';});
cancel.addEventListener('click',()=>{if(!controller)return;reset();show('Loading cancelled. No player was opened.');status.className='status';});
form.addEventListener('submit',async e=>{
 e.preventDefault();reset();const token=generation;
 const approved=approvedOriginalDestination(input.value);if(approved){location.assign(approved);return;}
 let requested;try{requested=parsePlayerInput(input.value);}catch(err){failed(err.message);return;}
 load.disabled=true;status.className='status';show(requested.shareLink?'Resolving public '+requested.provider+' share link…':'Checking '+requested.provider+' public player…');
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
  frame.addEventListener('load',()=>{if(token===generation){clearTimeout(frameTimer);frameTimer=null;show(data.eligibility==='embed_markup_available'?'The platform returned embed markup. The post may still be unavailable; only successful Play confirms playback.':'Provider frame loaded. This does not establish video availability; check the visible player and try Play if available.');}},{once:true});
  original.href=parsed.sourceUrl;
  const path=playerSharePath(parsed.sourceUrl);
  currentShare=new URL(path,location.origin).href;shareField.value=currentShare;copy.disabled=false;replacePlayerAddress(path);
  $('publicPlayerWrap').hidden=false;host.replaceChildren(frame);
  if(parsed.provider==='tiktok'){tiktokFrame=frame;telemetry.hidden=false;telemetry.textContent=describeTikTokPlayback(tiktokState);}
  show('Loading the provider player. This is not an analysis or video download.');
  frameTimer=setTimeout(()=>{if(token===generation)show('The provider frame is taking longer than expected. If Play is visible, try it; otherwise close the player or open the original.');},20000);
 }catch(err){if(token===generation){reset();failed(err.message||'Could not load public player.');}}
 finally{if(token===generation){clearTimeout(requestTimer);requestTimer=null;controller=null;cancel.hidden=true;load.disabled=false;}}
});
